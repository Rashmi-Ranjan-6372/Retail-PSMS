from datetime import timedelta
from django.db import transaction, IntegrityError
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework import serializers
from rest_framework.exceptions import PermissionDenied, ValidationError
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from accounts.views import create_audit_log
from config.pagination import paginate
from .models import RetailerSubscription, SubscriptionRenewal, cycle_expiry
from .pauses import OPEN, allowance, request_pause, review_pause, sync_pauses


class PauseInput(serializers.Serializer):
    action = serializers.ChoiceField(
        choices=[
            "request",
            "approve",
            "reject",
            "cancel",
            "resume",
            "renew",
            "manual_renew",
        ]
    )
    start = serializers.DateField(required=False)
    days = serializers.IntegerField(min_value=1, max_value=365, required=False)
    reason = serializers.CharField(max_length=500, required=False)
    exception = serializers.BooleanField(default=False)
    pause = serializers.IntegerField(min_value=1, required=False)
    billing_cycle = serializers.ChoiceField(
        choices=RetailerSubscription.BILLING_CYCLE_CHOICES, required=False
    )
    expected_expiry = serializers.DateField(required=False)
    payment = serializers.IntegerField(min_value=1, required=False)

    def validate(self, data):
        action = data["action"]
        required = {
            "request": ["start", "days", "reason"],
            "renew": ["payment"],
            "manual_renew": ["billing_cycle", "expected_expiry"],
            "reject": ["pause", "reason"],
        }.get(action, ["pause"])
        for field in required:
            if field not in data:
                raise ValidationError({field: "This field is required."})
        return data


def check_renewal(sub):
    if (
        sub.status not in ("active", "expired")
        or sub.cancelled_at
        or sub.pauses.filter(state__in=OPEN).exists()
    ):
        raise ValidationError(
            "Finish any pause request and clear any suspension before renewal."
        )


def renew(sub, payment_id):
    check_renewal(sub)
    payment = (
        sub.payment_history.select_for_update(of=("self",))
        .filter(
            pk=payment_id,
            retailer=sub.retailer,
            payment_status="success",
            amount=sub.amount,
            amount__gt=0,
            subscriptionrenewal__isnull=True,
        )
        .first()
    )
    if not payment:
        raise ValidationError(
            "Select an unused successful renewal payment for the exact plan price."
        )
    previous = (
        SubscriptionRenewal.objects.filter(payment__subscription=sub)
        .order_by("-pk")
        .first()
    )
    if previous and payment.payment_date <= previous.payment.payment_date:
        raise ValidationError("This payment predates the last renewal.")
    extend_subscription(sub, sub.billing_cycle)
    return payment


def renewal_expiry(sub, cycle, today):
    start = max(today, sub.expiry_date + timedelta(days=1))
    return cycle_expiry(start, cycle)


def extend_subscription(sub, cycle):
    sub.expiry_date = renewal_expiry(sub, cycle, timezone.localdate())
    sub.billing_cycle = cycle
    sub.status = "active"
    sub.pause_cycle += 1
    sub.save()


def summary(sub, today):
    current = sub.pauses.filter(state__in=OPEN).first()
    days = max(0, (sub.expiry_date - today).days + 1)
    if current and current.state == "paused":
        days = (sub.expiry_date - current.start).days + 1
    return dict(
        id=sub.id,
        retailer=sub.retailer.name,
        plan=sub.plan.name,
        billing=sub.billing_cycle,
        status="expired" if sub.status == "active" and sub.is_expired() else sub.status,
        expiry=sub.expiry_date,
        days_left=days,
        current=current.state if current else "",
        today=today,
        **allowance(sub, today),
    )


def history_row(row):
    return dict(
        id=row.id,
        subscription=row.subscription_id,
        retailer=row.subscription.retailer.name,
        requester=row.requested_by.username if row.requested_by else "Former user",
        start=row.start,
        resume_on=row.resume_on,
        state=row.state,
        reason=row.reason,
        used=row.used_days,
        resumed_on=row.resumed_on,
        exception=row.exception,
        decision=row.decision,
        cycle=row.cycle,
    )


class PauseView(APIView):
    permission_classes = [IsAuthenticated]

    def scope(self, user):
        if not user.is_active or user.is_deleted:
            raise PermissionDenied()
        if user.is_superuser:
            return RetailerSubscription.objects.all()
        if not user.retailer_id or user.role not in ("superadmin", "admin"):
            raise PermissionDenied()
        return RetailerSubscription.objects.filter(retailer_id=user.retailer_id)

    def get(self, request):
        user = request.user
        subs = self.scope(user)
        sync_pauses(None if user.is_superuser else user.retailer_id)
        options = list(subs.order_by("retailer__name").values("id", "retailer__name"))
        selected = request.query_params.get("subscription")
        if selected:
            key = serializers.IntegerField(min_value=1).run_validation(selected)
            subs = subs.filter(pk=key)
        sub = (
            subs.select_related("plan", "retailer").first()
            if selected or not user.is_superuser
            else None
        )
        if not sub and (selected or not user.is_superuser):
            return Response({"detail": "No subscription found."}, status=404)
        from .models import SubscriptionPause

        rows = SubscriptionPause.objects.filter(subscription__in=subs).select_related(
            "subscription__retailer", "requested_by"
        )
        if request.query_params.get("current") == "true":
            rows = rows.filter(state__in=OPEN)
        page, info = paginate(request, rows, always=True)
        result = dict(
            data=[history_row(row) for row in page],
            **info,
            options=options,
            summary=summary(sub, timezone.localdate()) if sub else None,
        )
        if user.is_superuser and sub:
            result["summary"]["renewals"] = [
                {
                    "cycle": cycle,
                    "label": label,
                    "expiry": renewal_expiry(sub, cycle, timezone.localdate()),
                }
                for cycle, label in RetailerSubscription.BILLING_CYCLE_CHOICES
            ]
        return Response(result)

    def post(self, request):
        user = request.user
        subs = self.scope(user)
        key = serializers.IntegerField(min_value=1).run_validation(
            request.data.get("subscription")
        )
        sub = get_object_or_404(subs, pk=key)
        sync_pauses(sub.retailer_id)
        form = PauseInput(data=request.data)
        form.is_valid(raise_exception=True)
        data = form.validated_data
        action = data["action"]
        try:
            with transaction.atomic():
                sub = subs.select_for_update().get(pk=key)
                description = f"Subscription {action} · {sub.retailer.name}"
                if action == "manual_renew":
                    if not user.is_superuser:
                        raise PermissionDenied()
                    check_renewal(sub)
                    if sub.expiry_date != data["expected_expiry"]:
                        raise ValidationError(
                            "Expiry changed. Refresh before renewing again."
                        )
                    sub.auto_renew = False
                    extend_subscription(sub, data["billing_cycle"])
                    description = (
                        f"Manual renewal · {sub.retailer.name} · {sub.billing_cycle} · "
                        f"{data['expected_expiry']} to {sub.expiry_date}"
                    )
                elif action == "request":
                    request_pause(sub, user, data)
                elif action == "renew":
                    if not user.is_superuser:
                        raise PermissionDenied()
                    payment = renew(sub, data["payment"])
                    SubscriptionRenewal.objects.create(
                        payment=payment, verified_by=user, expiry_date=sub.expiry_date
                    )
                else:
                    review_pause(sub, user, data)
                create_audit_log(
                    user=user,
                    action="update",
                    model_name="RetailerSubscription",
                    object_id=sub.pk,
                    description=description,
                    request=request,
                )
        except IntegrityError as error:
            raise ValidationError(
                "The subscription changed. Refresh before trying again."
            ) from error
        return Response({"summary": summary(sub, timezone.localdate())})

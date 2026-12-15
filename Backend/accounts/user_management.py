from django.core.paginator import Paginator
from django.db import transaction
from django.db.models import Count, F, Q
from django.shortcuts import get_object_or_404
from rest_framework import serializers
from rest_framework.response import Response
from rest_framework.views import APIView

from branches.models import Branch
from subscriptions.utils import check_subscription_write_access
from .models import AuditLog, LoginLog, User, UserSession
from .permissions import IsRetailerOwner
from .serializers import STAFF_ROLES
from .views import blacklist_user_sessions, create_audit_log


class StaffUpdate(serializers.ModelSerializer):
    role = serializers.ChoiceField(choices=STAFF_ROLES)

    class Meta:
        model = User
        fields = ("phone", "role", "branch")

    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        self.fields["branch"].allow_null = False
        self.fields["branch"].queryset = Branch.objects.filter(
            retailer=self.instance.retailer, is_active=True, deleted_at__isnull=True,
        )


def staff(owner, pk):
    return get_object_or_404(
        User.objects.select_for_update(), pk=pk, retailer=owner.retailer,
        is_deleted=False, is_superuser=False, role__in=STAFF_ROLES,
    )


class EditStaffView(APIView):
    permission_classes = [IsRetailerOwner]

    @transaction.atomic
    def patch(self, request, pk):
        check_subscription_write_access(request.user.retailer)
        user = staff(request.user, pk)
        before = user.role, user.branch_id
        form = StaffUpdate(user, data=request.data, partial=True)
        form.is_valid(raise_exception=True)
        form.save()
        if before != (user.role, user.branch_id):
            blacklist_user_sessions(user)
        create_audit_log(request.user, "update", "User", pk, f"Updated {user.username}", request)
        return Response({"success": True})


class EndSessionsView(APIView):
    permission_classes = [IsRetailerOwner]

    @transaction.atomic
    def post(self, request, pk):
        user = staff(request.user, pk)
        blacklist_user_sessions(user)
        create_audit_log(request.user, "logout", "User", pk, f"Ended all sessions for {user.username}", request)
        return Response({"success": True})


class ActivityView(APIView):
    permission_classes = [IsRetailerOwner]
    sections = {
        "sessions": (UserSession, "created_at", ("last_activity", "is_active", "revoked_at", "user_agent"), "is_active", (True, False)),
        "login-logs": (LoginLog, "login_time", ("status", "logout_time", "user_agent"), "status", ("success", "failed")),
        "audit-logs": (AuditLog, "timestamp", ("action", "model_name", "object_id", "description"), "action", ("create", "update")),
    }

    def get(self, request, section):
        model, date, fields, key, pair = self.sections[section]
        rows = model.objects.filter(retailer=request.user.retailer, user__retailer=request.user.retailer,
                                    user__is_superuser=False)
        stats = rows.aggregate(total=Count("pk"), users=Count("user", distinct=True),
                               first=Count("pk", filter=Q(**{key: pair[0]})),
                               second=Count("pk", filter=Q(**{key: pair[1]})))
        search = request.query_params.get("search", "").strip()
        if search:
            condition = Q(user__username__icontains=search) | Q(branch__name__icontains=search)
            if model is AuditLog:
                condition |= Q(description__icontains=search) | Q(model_name__icontains=search)
            rows = rows.filter(condition)
        value = request.query_params.get("status")
        if value:
            if model is UserSession:
                value = value == "true"
            rows = rows.filter(**{key: value})
        rows = rows.order_by("-" + date, "-pk").values(
            "id", "user_id", "ip_address", date, *fields, username=F("user__username"),
            role=F("user__role"), branch_name=F("branch__name"),
        )
        page = Paginator(rows, 10).get_page(request.query_params.get("page", 1))
        return Response({"stats": stats, "data": list(page), "page": page.number,
                         "pages": page.paginator.num_pages, "count": page.paginator.count})

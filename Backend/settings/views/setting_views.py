from config.pagination import paginate
from django.conf import settings
from django.core.exceptions import ValidationError as DjangoValidationError
from django.db import IntegrityError
from django.db.models import Q

from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework import status
from rest_framework.exceptions import ValidationError
from rest_framework.permissions import IsAuthenticated

from settings.models import GeneralSetting, FinancialYear

from settings.serializers.serializers import CreateFinancialYearSerializer, FinancialYearSerializer, GeneralSettingSerializer

from settings.services.services import FinancialYearService, GeneralSettingService

from accounts.permissions import IsAdmin, IsPlatformOwner, IsSameRetailerAndBranch, IsRetailerOwner, is_retailer_owner
from accounts.models import AuditLog
from accounts.views import create_audit_log
from email_config.audit import PLATFORM_EMAIL_AUDIT_MODEL, PLATFORM_EMAIL_EVENTS


class PlatformSettingView(APIView):
    permission_classes = [IsAuthenticated, IsPlatformOwner]

    def get(self, request):
        return Response({
            "success": True,
            "data": {
                "language": settings.LANGUAGE_CODE,
                "timezone": settings.TIME_ZONE,
                "default_from_email": settings.DEFAULT_FROM_EMAIL,
            },
        })


class PlatformSettingsActivityView(APIView):
    permission_classes = [IsAuthenticated, IsPlatformOwner]

    def get(self, request):
        email_events = {description for _, description in PLATFORM_EMAIL_EVENTS.values()}
        events = (
            AuditLog.objects.filter(retailer__isnull=True, branch__isnull=True)
            .filter(
                Q(model_name="BackupSchedule", action__in=("create", "update"))
                | Q(model_name=PLATFORM_EMAIL_AUDIT_MODEL, description__in=email_events)
            )
            .select_related("user")
            .order_by("-timestamp", "-id")[:5]
        )
        return Response({
            "success": True,
            "data": [
                {
                    "id": entry.pk,
                    "event": (
                        "Backup schedule created" if entry.action == "create" else "Backup schedule updated"
                    ) if entry.model_name == "BackupSchedule" else entry.description,
                    "actor": entry.user.get_username() if entry.user else None,
                    "timestamp": entry.timestamp,
                }
                for entry in events
            ],
        })


class FinancialYearView(APIView):

    permission_classes = [IsAuthenticated, IsAdmin, IsSameRetailerAndBranch]

    # =========================
    # GET FINANCIAL YEARS
    # =========================
    def get(self, request):

        retailer = request.user.retailer
        branch = None if request.user.role == "superadmin" else request.user.branch

        if not retailer:
            return Response(
                {"success": False, "message": "Retailer not found"},
                status=status.HTTP_400_BAD_REQUEST,
            )

        queryset = FinancialYear.objects.filter(retailer=retailer).select_related("branch")

        # Branch users can view their branch years
        # and retailer-wide financial years.
        if branch:
            queryset = queryset.filter(Q(branch=branch) | Q(branch__isnull=True))
        else:
            queryset = queryset.filter(branch__isnull=True)

        queryset = queryset.order_by("-start_date", "-id")

        queryset, pagination = paginate(request, queryset)
        serializer = FinancialYearSerializer(queryset, many=True)
        effective_year = FinancialYearService.get_active_financial_year(retailer, branch)

        create_audit_log(
            user=request.user,
            action="view",
            model_name="FinancialYear",
            object_id=None,
            description=(
                f"Viewed Financial Years "
                f"(Retailer: {retailer.id}, "
                f"Branch: {branch.id if branch else None})"
            ),
            request=request,
        )

        return Response(
            {
                "success": True,
                "message": "Financial years fetched successfully",
                **pagination,
                "data": serializer.data,
                "scope": {
                    "branch_id": branch.pk if branch else None,
                    "branch_name": branch.name if branch else None,
                    "can_apply_all": is_retailer_owner(request.user),
                },
                "effective_year_id": effective_year.pk if effective_year else None,
                "next_year": FinancialYearService.suggest_next_financial_year(retailer, branch),
            },
            status=status.HTTP_200_OK,
        )

    # =========================
    # CREATE FINANCIAL YEAR
    # =========================
    def post(self, request):

        retailer = request.user.retailer
        branch = None if request.user.role == "superadmin" else request.user.branch

        if not retailer:
            return Response(
                {"success": False, "message": "Retailer not found"},
                status=status.HTTP_400_BAD_REQUEST,
            )

        serializer = CreateFinancialYearSerializer(
            data=request.data, context={"request": request, "retailer": retailer}
        )

        serializer.is_valid(raise_exception=True)

        # Branch is assigned from the logged-in user.
        # Client cannot create a financial year for another branch.
        validated_data = serializer.validated_data
        validated_data.pop("branch", None)
        validated_data["branch"] = branch
        apply_all = validated_data.pop("apply_all")
        if apply_all and not is_retailer_owner(request.user):
            return Response({"detail": "Only the retailer owner can apply a year to all branches."}, status=403)

        try:
            financial_year = FinancialYearService.create_financial_year(
                validated_data=validated_data, retailer=retailer, user=request.user, apply_all=apply_all
            )
        except DjangoValidationError as error:
            raise ValidationError(error.message_dict) from error
        except IntegrityError as error:
            raise ValidationError("Financial year conflicts with an existing year in this scope.") from error

        response_serializer = FinancialYearSerializer(financial_year)

        create_audit_log(
            user=request.user,
            action="create",
            model_name="FinancialYear",
            object_id=financial_year.id,
            description=f"Created financial year {financial_year.name}" + (" for all branches" if apply_all else ""),
            request=request,
        )

        return Response(
            {
                "success": True,
                "message": "Financial year created and applied to all branches" if apply_all else "Financial year created successfully",
                "data": response_serializer.data,
            },
            status=status.HTTP_201_CREATED,
        )

    # =========================
    # UPDATE FINANCIAL YEAR
    # =========================
    def put(self, request, pk):

        retailer = request.user.retailer
        branch = None if request.user.role == "superadmin" else request.user.branch

        queryset = FinancialYear.objects.filter(id=pk, retailer=retailer)

        # A branch user can update only their own branch's
        # financial year, not the retailer-wide financial year.
        if branch:
            queryset = queryset.filter(branch=branch)
        else:
            queryset = queryset.filter(branch__isnull=True)

        instance = queryset.first()
        if instance and instance.closed_at:
            raise ValidationError({"detail": "Closed financial years cannot be changed."})

        if not instance:
            return Response(
                {"success": False, "message": "Financial year not found"},
                status=status.HTTP_404_NOT_FOUND,
            )

        serializer = FinancialYearSerializer(
            instance,
            data=request.data,
            partial=True,
            context={"request": request, "retailer": retailer},
        )

        serializer.is_valid(raise_exception=True)

        validated_data = serializer.validated_data

        # Prevent changing the financial year's ownership.
        validated_data.pop("retailer", None)
        validated_data.pop("created_by", None)
        validated_data.pop("branch", None)

        try:
            financial_year = FinancialYearService.update_financial_year(
                instance=instance, validated_data=validated_data
            )
        except DjangoValidationError as error:
            raise ValidationError(error.message_dict) from error
        except IntegrityError as error:
            raise ValidationError("Financial year conflicts with an existing year in this scope.") from error

        response_serializer = FinancialYearSerializer(financial_year)

        create_audit_log(
            user=request.user,
            action="update",
            model_name="FinancialYear",
            object_id=financial_year.id,
            description=(f"Updated Financial Year " f"(ID: {financial_year.id})"),
            request=request,
        )

        return Response(
            {
                "success": True,
                "message": "Financial year updated successfully",
                "data": response_serializer.data,
            },
            status=status.HTTP_200_OK,
        )

    # =========================
    # DELETE FINANCIAL YEAR
    # =========================
    def delete(self, request, pk):

        retailer = request.user.retailer
        branch = None if request.user.role == "superadmin" else request.user.branch

        queryset = FinancialYear.objects.filter(id=pk, retailer=retailer)

        if branch:
            queryset = queryset.filter(branch=branch)
        else:
            queryset = queryset.filter(branch__isnull=True)

        instance = queryset.first()
        if instance and instance.closed_at:
            raise ValidationError({"detail": "Closed financial years cannot be changed."})

        if not instance:
            return Response(
                {"success": False, "message": "Financial year not found"},
                status=status.HTTP_404_NOT_FOUND,
            )

        financial_year_id = instance.id

        FinancialYearService.delete_financial_year(instance=instance)

        create_audit_log(
            user=request.user,
            action="delete",
            model_name="FinancialYear",
            object_id=financial_year_id,
            description=(f"Deleted Financial Year " f"(ID: {financial_year_id})"),
            request=request,
        )

        return Response(
            {"success": True, "message": "Financial year deleted successfully"},
            status=status.HTTP_200_OK,
        )


class GeneralSettingView(APIView):
    permission_classes = [IsAuthenticated, IsRetailerOwner]

    def get(self, request):
        retailer = request.user.retailer
        current = GeneralSettingService.get_settings(retailer) or GeneralSetting(retailer=retailer)
        return Response({"success": True, "data": GeneralSettingSerializer(current).data,
                         "gst_number": retailer.gst_number})

    def post(self, request):
        from subscriptions.utils import check_subscription_write_access

        retailer = request.user.retailer
        check_subscription_write_access(retailer)
        serializer = GeneralSettingSerializer(data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        current, created = GeneralSettingService.create_or_update_settings(
            retailer, serializer.validated_data, request.user,
        )
        create_audit_log(request.user, "create" if created else "update", "GeneralSetting",
                         current.pk, "Saved retailer settings", request)
        return Response({"success": True, "data": GeneralSettingSerializer(current).data,
                         "gst_number": retailer.gst_number}, status=201 if created else 200)

    put = post

class CloseFinancialYearView(APIView):
    permission_classes = FinancialYearView.permission_classes

    def post(self, request, pk):
        from accounts.models import Retailer
        from django.db import transaction
        from django.utils import timezone

        user = request.user
        branch = None if user.role == "superadmin" else user.branch
        with transaction.atomic():
            if not user.retailer_id:
                raise ValidationError({"detail": "A retailer is required."})
            Retailer.objects.select_for_update().get(pk=user.retailer_id)
            year = FinancialYear.objects.select_for_update().filter(
                pk=pk, retailer=user.retailer, branch=branch
            ).first()
            if not year:
                return Response({"detail": "Financial year not found."}, status=404)
            if year.closed_at or year.end_date >= timezone.localdate():
                raise ValidationError({"detail": "Only an ended, open financial year can be closed."})
            from reports.periods import freeze_balances
            year.closing_balances = freeze_balances(year)
            year.closed_at = timezone.now()
            year.closed_by = user
            year.is_active = False
            year.save()
            create_audit_log(user=user, action="update", model_name="FinancialYear",
                             object_id=year.pk, description=f"Closed financial year {year.name}", request=request)
        return Response({"data": FinancialYearSerializer(year).data})


class ApplyYearToAllBranchesView(APIView):
    permission_classes = [IsAuthenticated, IsRetailerOwner]

    def post(self, request, pk):
        from accounts.models import Retailer
        from django.db import transaction

        retailer = request.user.retailer
        with transaction.atomic():
            Retailer.objects.select_for_update().get(pk=retailer.pk)
            years = FinancialYear.objects.filter(retailer=retailer)
            year = years.select_for_update().filter(pk=pk, branch__isnull=True).first()
            if not year:
                return Response({"detail": "Retailer-wide financial year not found."}, status=404)
            if year.closed_at:
                raise ValidationError({"detail": "A closed financial year cannot be activated."})

            year.is_active = True
            year.save(update_fields=["is_active", "updated_at"])
            count = FinancialYearService.clear_branch_overrides(retailer)
            create_audit_log(
                user=request.user, action="update", model_name="FinancialYear", object_id=year.pk,
                description=f"Applied {year.name} to all branches. Cleared {count} branch overrides.",
                request=request,
            )
        return Response({"success": True, "effective_year_id": year.pk, "overrides_cleared": count})

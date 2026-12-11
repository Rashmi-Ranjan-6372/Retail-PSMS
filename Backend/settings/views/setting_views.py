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

from settings.serializers.serializers import FinancialYearSerializer, GeneralSettingSerializer

from settings.services.services import FinancialYearService, GeneralSettingService

from accounts.permissions import IsAdmin, IsPlatformOwner, IsSameRetailerAndBranch, IsSameRetailer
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
        branch = request.user.branch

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
                "data": serializer.data,
                "scope": {"branch_id": request.user.branch_id, "branch_name": branch.name if branch else None},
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
        branch = request.user.branch

        if not retailer:
            return Response(
                {"success": False, "message": "Retailer not found"},
                status=status.HTTP_400_BAD_REQUEST,
            )

        serializer = FinancialYearSerializer(
            data=request.data, context={"request": request, "retailer": retailer}
        )

        serializer.is_valid(raise_exception=True)

        # Branch is assigned from the logged-in user.
        # Client cannot create a financial year for another branch.
        validated_data = serializer.validated_data
        validated_data.pop("branch", None)
        validated_data["branch"] = branch

        try:
            financial_year = FinancialYearService.create_financial_year(
                validated_data=validated_data, retailer=retailer, user=request.user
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
            description=(f"Created Financial Year " f"(Name: {financial_year.name})"),
            request=request,
        )

        return Response(
            {
                "success": True,
                "message": "Financial year created successfully",
                "data": response_serializer.data,
            },
            status=status.HTTP_201_CREATED,
        )

    # =========================
    # UPDATE FINANCIAL YEAR
    # =========================
    def put(self, request, pk):

        retailer = request.user.retailer
        branch = request.user.branch

        queryset = FinancialYear.objects.filter(id=pk, retailer=retailer)

        # A branch user can update only their own branch's
        # financial year, not the retailer-wide financial year.
        if branch:
            queryset = queryset.filter(branch=branch)
        else:
            queryset = queryset.filter(branch__isnull=True)

        instance = queryset.first()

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
        branch = request.user.branch

        queryset = FinancialYear.objects.filter(id=pk, retailer=retailer)

        if branch:
            queryset = queryset.filter(branch=branch)
        else:
            queryset = queryset.filter(branch__isnull=True)

        instance = queryset.first()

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

    permission_classes = [IsAuthenticated, IsAdmin, IsSameRetailer]

    # =========================
    # GET SETTINGS
    # =========================
    def get(self, request):

        retailer = request.user.retailer

        if not retailer:
            return Response(
                {"success": False, "message": "Retailer not found"},
                status=status.HTTP_400_BAD_REQUEST,
            )

        settings_obj = GeneralSettingService.get_settings(retailer=retailer)

        if not settings_obj:
            return Response(
                {"success": False, "message": "Settings not found"},
                status=status.HTTP_404_NOT_FOUND,
            )

        serializer = GeneralSettingSerializer(settings_obj)

        create_audit_log(
            user=request.user,
            action="view",
            model_name="GeneralSetting",
            object_id=settings_obj.id,
            description=(f"Viewed General Settings " f"(Retailer: {retailer.id})"),
            request=request,
        )

        return Response(
            {
                "success": True,
                "message": "Settings fetched successfully",
                "data": serializer.data,
            },
            status=status.HTTP_200_OK,
        )

    # =========================
    # CREATE SETTINGS
    # =========================
    def post(self, request):

        retailer = request.user.retailer

        if not retailer:
            return Response(
                {"success": False, "message": "Retailer not found"},
                status=status.HTTP_400_BAD_REQUEST,
            )

        serializer = GeneralSettingSerializer(data=request.data)

        serializer.is_valid(raise_exception=True)

        settings_obj, created = GeneralSettingService.create_or_update_settings(
            retailer=retailer,
            validated_data=serializer.validated_data,
            user=request.user,
        )

        response_serializer = GeneralSettingSerializer(settings_obj)

        create_audit_log(
            user=request.user,
            action="create" if created else "update",
            model_name="GeneralSetting",
            object_id=settings_obj.id,
            description=(
                f"{'Created' if created else 'Updated'} "
                f"General Settings (Retailer: {retailer.id})"
            ),
            request=request,
        )

        return Response(
            {
                "success": True,
                "message": (
                    "Settings created successfully"
                    if created
                    else "Settings updated successfully"
                ),
                "data": response_serializer.data,
            },
            status=(status.HTTP_201_CREATED if created else status.HTTP_200_OK),
        )

    # =========================
    # UPDATE SETTINGS
    # =========================
    def put(self, request):

        retailer = request.user.retailer

        if not retailer:
            return Response(
                {"success": False, "message": "Retailer not found"},
                status=status.HTTP_400_BAD_REQUEST,
            )

        settings_obj = GeneralSettingService.get_settings(retailer=retailer)

        if not settings_obj:
            return Response(
                {"success": False, "message": "Settings not found"},
                status=status.HTTP_404_NOT_FOUND,
            )

        serializer = GeneralSettingSerializer(
            settings_obj, data=request.data, partial=True
        )

        serializer.is_valid(raise_exception=True)

        updated_settings, created = GeneralSettingService.create_or_update_settings(
            retailer=retailer,
            validated_data=serializer.validated_data,
            user=request.user,
        )

        response_serializer = GeneralSettingSerializer(updated_settings)

        create_audit_log(
            user=request.user,
            action="update",
            model_name="GeneralSetting",
            object_id=updated_settings.id,
            description=(f"Updated General Settings " f"(Retailer: {retailer.id})"),
            request=request,
        )

        return Response(
            {
                "success": True,
                "message": "Settings updated successfully",
                "data": response_serializer.data,
            },
            status=status.HTTP_200_OK,
        )

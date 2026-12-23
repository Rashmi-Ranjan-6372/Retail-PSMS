from config.fsm import set_active
from datetime import date

from django.db import transaction
from django.utils import timezone

from accounts.models import Retailer

from settings.models.models import FinancialYear, GeneralSetting

class FinancialYearService:

    @staticmethod
    def get_all(retailer, branch=None):

        queryset = FinancialYear.objects.filter(retailer=retailer)

        if branch is not None:
            queryset = queryset.filter(branch=branch)

        return queryset.order_by("-id")

    @staticmethod
    def clear_branch_overrides(retailer):
        return FinancialYear.objects.filter(
            retailer=retailer, branch__isnull=False, is_active=True, closed_at__isnull=True
        ).update(is_active=False, updated_at=timezone.now())

    @staticmethod
    def create_financial_year(validated_data, retailer, user=None, apply_all=False):

        with transaction.atomic():

            if apply_all:
                validated_data["is_active"] = True
            financial_year = FinancialYear.objects.create(
                **validated_data, retailer=retailer, created_by=user
            )

            if apply_all:
                FinancialYearService.clear_branch_overrides(retailer)

        return financial_year

    @staticmethod
    def update_financial_year(instance, validated_data):

        with transaction.atomic():

            Retailer.objects.select_for_update().get(pk=instance.retailer_id)
            instance = FinancialYear.objects.get(pk=instance.pk)
            for key, value in validated_data.items():
                if key == "is_active":
                    set_active(instance, value)
                else:
                    setattr(instance, key, value)

            if validated_data:
                instance.save(update_fields=[*validated_data, "updated_at"])

        return instance

    @staticmethod
    def delete_financial_year(instance):

        with transaction.atomic():
            instance.delete()

    @staticmethod
    def get_active_financial_year(retailer, branch=None):

        queryset = FinancialYear.objects.filter(retailer=retailer, is_active=True)

        if branch is not None:

            branch_year = queryset.filter(branch=branch).first()

            if branch_year:
                return branch_year

            return queryset.filter(branch__isnull=True).first()

        return queryset.filter(branch__isnull=True).first()

    @staticmethod
    def suggest_next_financial_year(retailer, branch=None):
        today = timezone.localdate()
        latest_end = (
            FinancialYear.objects.filter(retailer=retailer, branch=branch)
            .order_by("-end_date")
            .values_list("end_date", flat=True)
            .first()
        )
        cutoff = max(today, latest_end or today)
        start_year = cutoff.year + (cutoff.month >= 4)
        if start_year >= date.max.year:
            return None
        return {
            "name": f"{start_year}–{start_year + 1}",
            "start_date": date(start_year, 4, 1),
            "end_date": date(start_year + 1, 3, 31),
        }


class GeneralSettingService:

    @staticmethod
    def get_settings(retailer):

        return GeneralSetting.objects.filter(retailer=retailer).first()

    @staticmethod
    def create_or_update_settings(retailer, validated_data, user=None):

        with transaction.atomic():

            settings_obj, created = GeneralSetting.objects.select_for_update().get_or_create(
                retailer=retailer, defaults={**validated_data, "created_by": user}
            )

            if not created:

                for key, value in validated_data.items():
                    setattr(settings_obj, key, value)

                settings_obj.save()

        return settings_obj, created

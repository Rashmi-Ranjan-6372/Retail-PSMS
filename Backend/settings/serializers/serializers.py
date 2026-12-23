from rest_framework import serializers

from settings.models.models import FinancialYear, GeneralSetting

class FinancialYearSerializer(serializers.ModelSerializer):
    branch_name = serializers.CharField(source="branch.name", read_only=True, allow_null=True)

    class Meta:
        model = FinancialYear
        exclude = ("closing_balances",)

        read_only_fields = (
            "id",
            "retailer",
            "created_by",
            "created_at",
            "updated_at",
        )

    def validate(self, attrs):

        start_date = attrs.get("start_date", getattr(self.instance, "start_date", None))

        end_date = attrs.get("end_date", getattr(self.instance, "end_date", None))

        if start_date and end_date and start_date >= end_date:
            raise serializers.ValidationError(
                {"end_date": "End date must be greater than start date."}
            )

        branch = attrs.get("branch", getattr(self.instance, "branch", None))

        retailer = self.context.get("retailer")

        if branch and retailer:
            if branch.retailer_id != retailer.id:
                raise serializers.ValidationError(
                    {"branch": "Selected branch does not belong to your retailer."}
                )

        return attrs


class CreateFinancialYearSerializer(FinancialYearSerializer):
    apply_all = serializers.BooleanField(default=False, write_only=True)


class GeneralSettingSerializer(serializers.ModelSerializer):
    currency = serializers.RegexField(r"^[A-Za-z]{3}$")
    low_stock_limit = serializers.IntegerField(min_value=0, max_value=2147483647)

    def validate_currency(self, value):
        return value.upper()

    def validate_timezone(self, value):
        from zoneinfo import ZoneInfo, ZoneInfoNotFoundError
        try:
            ZoneInfo(value)
        except (ZoneInfoNotFoundError, ValueError):
            raise serializers.ValidationError("Choose a valid time zone.")
        return value


    class Meta:
        model = GeneralSetting
        fields = "__all__"

        read_only_fields = (
            "id",
            "retailer",
            "created_by",
            "created_at",
            "updated_at",
        )

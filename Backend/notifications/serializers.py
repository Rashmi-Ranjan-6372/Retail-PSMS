from rest_framework import serializers

from notifications.models import Notification, NotificationPreferences
from django.utils import timezone


class NotificationSerializer(serializers.ModelSerializer):

    subscription = serializers.IntegerField(
        source="pause.subscription_id", read_only=True, default=None
    )
    retailer_name = serializers.CharField(
        source="retailer.name",
        read_only=True,
        allow_null=True,
    )
    branch_name = serializers.CharField(
        source="branch.name",
        read_only=True,
        allow_null=True,
    )
    recipient_name = serializers.CharField(
        source="recipient.get_full_name",
        read_only=True,
    )
    recipient_email = serializers.EmailField(
        source="recipient.email",
        read_only=True,
    )
    notification_type_display = serializers.CharField(
        source="get_notification_type_display",
        read_only=True,
    )
    priority_display = serializers.CharField(
        source="get_priority_display",
        read_only=True,
    )
    scope_display = serializers.CharField(
        source="get_scope_display",
        read_only=True,
    )

    class Meta:
        model = Notification

        fields = [
            "id",
            "scope",
            "scope_display",
            "retailer",
            "retailer_name",
            "branch",
            "branch_name",
            "recipient",
            "recipient_name",
            "recipient_email",
            "title",
            "message",
            "notification_type",
            "notification_type_display",
            "priority",
            "priority_display",
            "pinned",
            "archived",
            "resolved",
            "snoozed_until",
            "deleted_at",
            "expense",
            "pause",
            "subscription",
            "is_read",
            "read_at",
            "created_at",
            "updated_at",
        ]

        read_only_fields = fields


class BulkDeleteNotificationSerializer(serializers.Serializer):
    ids = serializers.ListField(
        child=serializers.IntegerField(min_value=1, max_value=2**63 - 1),
        allow_empty=False,
    )


class NotificationFilters(serializers.Serializer):
    folder = serializers.ChoiceField(
        choices=["inbox", "archive", "snoozed", "trash"], default="inbox"
    )
    notification_type = serializers.ChoiceField(
        choices=Notification.NOTIFICATION_TYPES, required=False
    )
    priority = serializers.ChoiceField(
        choices=Notification.PRIORITY_CHOICES, required=False
    )
    is_read = serializers.BooleanField(required=False)
    start = serializers.DateField(required=False)
    end = serializers.DateField(required=False)
    search = serializers.CharField(required=False, max_length=200)

    def validate(self, data):
        if data.get("start") and data.get("end") and data["start"] > data["end"]:
            raise serializers.ValidationError(
                "Start date must come before the end date."
            )
        return data


class NotificationChange(BulkDeleteNotificationSerializer):
    action = serializers.ChoiceField(
        choices=[
            "pin",
            "unpin",
            "archive",
            "restore",
            "snooze",
            "wake",
            "undo",
            "resolve",
            "reopen",
        ]
    )
    until = serializers.DateTimeField(required=False)

    def validate(self, data):
        if (
            data["action"] == "snooze"
            and data.get("until", timezone.now()) <= timezone.now()
        ):
            raise serializers.ValidationError("Choose a future reminder time.")
        return data


class PreferencesSerializer(serializers.ModelSerializer):
    channels = serializers.DictField(
        child=serializers.ChoiceField(choices=["app", "email", "both"])
    )

    class Meta:
        model = NotificationPreferences
        fields = ["channels", "quiet_start", "quiet_end"]

    def validate(self, data):
        start, end = data.get("quiet_start"), data.get("quiet_end")
        if bool(start) != bool(end) or (start and start == end):
            raise serializers.ValidationError("Choose two different quiet hours.")
        if data["channels"].keys() - dict(Notification.NOTIFICATION_TYPES).keys():
            raise serializers.ValidationError("Unknown notification type.")
        if not self.instance.user.email and any(
            c != "app" for c in data["channels"].values()
        ):
            raise serializers.ValidationError("Add an account email address first.")
        return data

from config.pagination import paginate
from django.core.exceptions import ValidationError as DjangoValidationError

from rest_framework.views import APIView
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework import status
from rest_framework.exceptions import NotFound, ValidationError

from django.db.models import Q
from django.utils import timezone
from notifications.models import Notification, NotificationPreferences
from notifications.serializers import (
    BulkDeleteNotificationSerializer,
    NotificationSerializer,
    NotificationFilters,
    NotificationChange,
    PreferencesSerializer,
)

from notifications.services import (
    get_user_notifications,
    notification_summary,
    mark_notification_as_read,
    mark_all_notifications_as_read,
    delete_notification,
)

# =====================================================
# NOTIFICATION LIST VIEW
# =====================================================


class NotificationListView(APIView):

    permission_classes = [IsAuthenticated]

    def get(self, request):

        filters = NotificationFilters(data=request.query_params.dict())
        filters.is_valid(raise_exception=True)
        params = filters.validated_data.copy()
        notifications = get_user_notifications(request.user, params.pop("folder"))
        search = params.pop("search", "")
        if search:
            notifications = notifications.filter(
                Q(title__icontains=search) | Q(message__icontains=search)
            )
        if "start" in params:
            notifications = notifications.filter(
                created_at__date__gte=params.pop("start")
            )
        if "end" in params:
            notifications = notifications.filter(
                created_at__date__lte=params.pop("end")
            )
        notifications = notifications.filter(**params)
        types = dict(Notification.NOTIFICATION_TYPES)
        notifications, pagination = paginate(request, notifications)
        serializer = NotificationSerializer(
            notifications,
            many=True,
        )

        return Response(
            {
                "success": True,
                "message": "Notifications retrieved successfully.",
                **pagination,
                "notification_types": types,
                "data": serializer.data,
            },
            status=status.HTTP_200_OK,
        )


# =====================================================
# NOTIFICATION DETAIL VIEW
# =====================================================


class NotificationDetailView(APIView):

    permission_classes = [IsAuthenticated]

    def get(self, request, pk):

        notification = get_user_notifications(request.user, "all").filter(pk=pk).first()

        if notification is None:
            raise NotFound("Notification not found.")

        serializer = NotificationSerializer(notification)

        return Response(
            {
                "success": True,
                "message": "Notification retrieved successfully.",
                "data": serializer.data,
            },
            status=status.HTTP_200_OK,
        )


# =====================================================
# UNREAD NOTIFICATION COUNT VIEW
# =====================================================


class UnreadNotificationCountView(APIView):

    permission_classes = [IsAuthenticated]

    def get(self, request):

        return Response(
            {
                "success": True,
                "message": "Unread notification count retrieved successfully.",
                "data": notification_summary(request.user),
            },
            status=status.HTTP_200_OK,
        )


# =====================================================
# MARK SINGLE NOTIFICATION AS READ
# =====================================================


class MarkNotificationReadView(APIView):

    permission_classes = [IsAuthenticated]

    def patch(self, request, pk):

        try:
            notification = mark_notification_as_read(
                notification_id=pk,
                user=request.user,
            )

        except DjangoValidationError as exc:
            raise ValidationError(exc.messages)

        serializer = NotificationSerializer(notification)

        return Response(
            {
                "success": True,
                "message": "Notification marked as read successfully.",
                "data": serializer.data,
            },
            status=status.HTTP_200_OK,
        )


# =====================================================
# MARK ALL NOTIFICATIONS AS READ
# =====================================================


class MarkAllNotificationsReadView(APIView):

    permission_classes = [IsAuthenticated]

    def patch(self, request):

        updated_count = mark_all_notifications_as_read(request.user)

        return Response(
            {
                "success": True,
                "message": "All notifications marked as read successfully.",
                "data": {
                    "updated_count": updated_count,
                },
            },
            status=status.HTTP_200_OK,
        )


# =====================================================
# DELETE NOTIFICATION VIEW
# =====================================================


class NotificationDeleteView(APIView):

    permission_classes = [IsAuthenticated]

    def delete(self, request, pk):

        try:
            delete_notification(
                notification_id=pk,
                user=request.user,
            )

        except DjangoValidationError as exc:
            raise ValidationError(exc.messages)

        return Response(
            {
                "success": True,
                "message": "Notification deleted successfully.",
                "data": None,
            },
            status=status.HTTP_200_OK,
        )


class NotificationBulkDeleteView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request):

        serializer = BulkDeleteNotificationSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        ids = serializer.validated_data["ids"]
        notifications = get_user_notifications(request.user, "all")
        now = timezone.now()
        deleted = notifications.filter(pk__in=ids).update(
            deleted_at=now, updated_at=now
        )

        return Response(
            {
                "success": True,
                "message": "Notifications deleted successfully.",
                "deleted": deleted,
            },
            status=200,
        )


class NotificationChangeView(APIView):
    permission_classes = [IsAuthenticated]

    def patch(self, request):
        serializer = NotificationChange(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data
        action = data["action"]
        rows = get_user_notifications(
            request.user, "trash" if action == "undo" else "all"
        )
        rows = rows.filter(pk__in=data["ids"])
        if action in ("resolve", "reopen"):
            rows = rows.filter(expense=None, pause=None)
        changes = {
            "pin": {"pinned": True},
            "unpin": {"pinned": False},
            "archive": {"archived": True, "snoozed_until": None},
            "restore": {"archived": False},
            "undo": {"deleted_at": None},
            "snooze": {
                "snoozed_until": data.get("until"),
                "is_read": False,
                "read_at": None,
            },
            "wake": {"snoozed_until": None},
            "resolve": {"resolved": True, "is_read": True, "read_at": timezone.now()},
            "reopen": {"resolved": False},
        }
        updated = rows.update(updated_at=timezone.now(), **changes[action])
        return Response({"updated": updated})


class NotificationPreferencesView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        prefs = NotificationPreferences.objects.filter(user=request.user).first()
        return Response(
            {
                "types": dict(Notification.NOTIFICATION_TYPES),
                "preferences": PreferencesSerializer(
                    prefs or NotificationPreferences()
                ).data,
                "timezone": timezone.get_current_timezone_name(),
            }
        )

    def put(self, request):
        prefs, _ = NotificationPreferences.objects.get_or_create(user=request.user)
        serializer = PreferencesSerializer(prefs, data=request.data)
        serializer.is_valid(raise_exception=True)
        serializer.save()
        return Response(serializer.data)

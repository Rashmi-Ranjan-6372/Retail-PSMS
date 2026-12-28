from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from .services import sidebar_for_role


class SidebarView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        user = request.user
        role = "platform_owner" if user.is_superuser else user.role
        if role == "platform_owner" and not user.is_superuser:
            return Response(status=403)
        return Response(
            {"role": role, "data": sidebar_for_role(role)},
            headers={"Cache-Control": "private, no-store"},
        )

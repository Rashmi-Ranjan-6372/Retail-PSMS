import json
from pathlib import Path

from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView


class SidebarView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        user = request.user
        role = "platform_owner" if user.is_superuser else user.role
        if role == "platform_owner" and not user.is_superuser:
            return Response(status=403)
        menus = json.loads(Path(__file__).with_name("sidebar.json").read_text(encoding="utf-8"))
        return Response(
            {"role": role, "data": menus.get(role, [])},
            headers={"Cache-Control": "private, no-store"},
        )

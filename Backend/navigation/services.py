from collections import defaultdict

from .models import RoleMenuPermission
from .serializers import MenuSerializer


def sidebar_for_role(role):
    permissions = (
        RoleMenuPermission.objects.filter(
            role=role,
            is_visible=True,
            menu__is_active=True,
        )
        .select_related("menu")
        .order_by("order", "pk")
    )

    serializer = MenuSerializer()
    roots = []
    children = defaultdict(list)
    for permission in permissions:
        menu = permission.menu
        item = serializer.to_representation(permission)
        if menu.parent_id:
            children[menu.parent_id].append(item)
        else:
            roots.append((menu.pk, item))

    result = []
    for menu_id, item in roots:
        if children[menu_id]:
            item["children"] = children[menu_id]
        if "path" in item or "children" in item:
            result.append(item)
    return result

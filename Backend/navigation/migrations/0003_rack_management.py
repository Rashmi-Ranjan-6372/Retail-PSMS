from django.db import migrations
from django.db.models import F


def add_rack_menu(apps, schema_editor):
    database = schema_editor.connection.alias
    menus = apps.get_model("navigation", "Menu").objects.using(database)
    permissions = apps.get_model("navigation", "RoleMenuPermission").objects.using(database)
    inventory = menus.filter(code="inventory", parent=None, path="").first()
    if not inventory:
        return
    menu, _ = menus.get_or_create(
        code="rack-management", parent=inventory, path="/inventory/racks",
        defaults={"name": "Rack Management"},
    )
    for role in ("admin", "superadmin", "staff"):
        items = permissions.filter(role=role, menu__parent=inventory)
        anchor = items.filter(menu__code="stock-batches").first()
        if not anchor or items.filter(menu=menu).exists():
            continue
        items.filter(order__gt=anchor.order).update(order=F("order") + 1)
        permissions.create(role=role, menu=menu, order=anchor.order + 1, is_visible=anchor.is_visible)


class Migration(migrations.Migration):
    dependencies = [("navigation", "0002_seed_menus")]
    operations = [migrations.RunPython(add_rack_menu, migrations.RunPython.noop)]

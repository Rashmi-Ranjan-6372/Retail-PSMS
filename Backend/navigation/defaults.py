import json
from pathlib import Path


def load_defaults():
    return json.loads(
        Path(__file__).with_name("sidebar.json").read_text(encoding="utf-8")
    )


def seed_defaults(apps, database):
    menus = apps.get_model("navigation", "Menu").objects.using(database)
    permissions = apps.get_model("navigation", "RoleMenuPermission").objects.using(
        database
    )

    def add_items(role, items, parent=None):
        for order, item in enumerate(items, start=1):
            menu, _ = menus.get_or_create(
                parent=parent,
                code=item["id"],
                path=item.get("path", ""),
                defaults={"name": item["label"]},
            )
            permissions.get_or_create(
                menu=menu,
                role=role,
                defaults={
                    "order": order,
                    "label": item["label"] if item["label"] != menu.name else "",
                },
            )
            if item.get("children"):
                add_items(role, item["children"], menu)

    for role, items in load_defaults().items():
        add_items(role, items)

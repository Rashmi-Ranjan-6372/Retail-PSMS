from rest_framework import serializers


class MenuSerializer(serializers.BaseSerializer):
    def to_representation(self, permission):
        menu = permission.menu
        item = {"id": menu.code, "label": permission.label or menu.name}
        if menu.path:
            item["path"] = menu.path
        return item

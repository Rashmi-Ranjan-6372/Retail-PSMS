from django.contrib import admin

from .models import Menu, RoleMenuPermission


class PermissionInline(admin.TabularInline):
    model = RoleMenuPermission
    extra = 0
    fields = ("role", "order", "label", "is_visible")


@admin.register(Menu)
class MenuAdmin(admin.ModelAdmin):
    list_display = ("name", "code", "parent", "path", "is_active")
    list_filter = ("is_active", "parent")
    list_editable = ("is_active",)
    list_select_related = ("parent",)
    search_fields = ("name", "code", "path")
    inlines = (PermissionInline,)

    def get_readonly_fields(self, request, obj=None):
        return ("code", "parent", "path") if obj else ()


@admin.register(RoleMenuPermission)
class RoleMenuPermissionAdmin(admin.ModelAdmin):
    list_display = ("menu", "role", "group", "label", "order", "is_visible")
    list_filter = ("role", "is_visible", "menu__parent")
    list_editable = ("label", "order", "is_visible")
    list_select_related = ("menu", "menu__parent")
    search_fields = ("menu__name", "menu__code", "label")
    autocomplete_fields = ("menu",)
    ordering = ("role", "menu__parent_id", "order", "pk")

    @admin.display(description="Parent")
    def group(self, obj):
        return obj.menu.parent


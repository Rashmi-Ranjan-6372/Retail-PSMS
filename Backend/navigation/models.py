from django.core.exceptions import ValidationError
from django.db import models
from django.db.models import Q

from accounts.models import User


class Menu(models.Model):
    code = models.SlugField(max_length=100)
    name = models.CharField(max_length=150)
    path = models.CharField(max_length=255, blank=True, help_text="Leave blank for a group.")
    parent = models.ForeignKey(
        "self", null=True, blank=True, related_name="children", on_delete=models.PROTECT,
        limit_choices_to={"parent__isnull": True, "path": ""},
    )
    is_active = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["name", "pk"]
        constraints = [
            models.UniqueConstraint(fields=["code", "path"], condition=Q(parent=None),
                                    name="unique_navigation_root"),
            models.UniqueConstraint(fields=["parent", "code", "path"],
                                    name="unique_navigation_child"),
        ]

    def clean(self):
        if self.parent_id and (self.parent_id == self.pk or self.parent.parent_id or self.parent.path):
            raise ValidationError({"parent": "Select a top-level menu group."})
        if self.parent_id and not self.path:
            raise ValidationError({"path": "A submenu needs a registered page path."})
        if self.path and (not self.path.startswith("/") or self.path.startswith("//")):
            raise ValidationError({"path": "Use a local path starting with a single slash."})

    def __str__(self):
        return f"{self.name} ({self.path or self.code})"


class RoleMenuPermission(models.Model):
    role = models.CharField(max_length=20, choices=User.ROLE_CHOICES)
    menu = models.ForeignKey("navigation.Menu", on_delete=models.CASCADE, related_name="permissions")
    is_visible = models.BooleanField(default=True)
    order = models.PositiveIntegerField(default=0)
    label = models.CharField(max_length=150, blank=True, help_text="Optional role-specific label.")

    class Meta:
        ordering = ["role", "order", "pk"]
        constraints = [
            models.UniqueConstraint(fields=["role", "menu"], name="unique_navigation_role_menu"),
        ]

    def __str__(self):
        return f"{self.get_role_display()} – {self.menu}"

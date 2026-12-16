from rest_framework.exceptions import PermissionDenied

from branches.models import Branch
from subscriptions.utils import check_subscription_write_access


def active_branches(retailer):
    return Branch.objects.filter(
        retailer=retailer, is_active=True, deleted_at__isnull=True
    )


def check_inventory_write(user):
    retailer = user.retailer
    if not retailer or not retailer.is_active:
        raise PermissionDenied("An active retailer account is required.")
    subscription = check_subscription_write_access(retailer)
    branches = active_branches(retailer)
    if user.role != "superadmin":
        branches = branches.filter(pk=user.branch_id)
    if not branches.exists():
        raise PermissionDenied("An active branch is required to update inventory.")
    return subscription


def check_transfer_access(subscription):
    plan = subscription.plan
    if plan.max_branches == 1:
        raise PermissionDenied(
            f"{plan.name} allows one branch. Transfers require a multi-branch plan."
        )
    if active_branches(subscription.retailer).count() < 2:
        raise PermissionDenied("Activate a second branch to transfer stock.")

from rest_framework.exceptions import PermissionDenied
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from accounts.permissions import is_admin
from inventory.access import check_inventory_write, check_transfer_access
from subscriptions.utils import get_subscription, get_current_branch_count, get_current_product_count


class InventoryAccessView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        user = request.user
        if not is_admin(user) or not user.retailer_id:
            raise PermissionDenied()
        write_error = transfer_error = None
        try:
            subscription = check_inventory_write(user)
        except PermissionDenied as exc:
            subscription = get_subscription(user.retailer)
            write_error = str(exc.detail)
        else:
            try:
                check_transfer_access(subscription)
            except PermissionDenied as exc:
                transfer_error = str(exc.detail)

        plan = subscription.plan if subscription else None
        return Response({
            "plan": plan.name if plan else None,
            "branches": get_current_branch_count(user.retailer),
            "max_branches": plan.max_branches if plan else None,
            "products": get_current_product_count(user.retailer),
            "max_products": plan.max_products if plan else None,
            "write_error": write_error,
            "transfer_error": write_error or transfer_error,
        })

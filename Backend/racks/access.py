from branches.models import Branch


def accessible_branches(user):
    branches = Branch.objects.all()
    if not user or not user.is_authenticated or not user.is_active or user.is_deleted:
        return branches.none()
    if user.is_superuser:
        return branches
    if not user.retailer_id:
        return branches.none()
    branches = branches.filter(retailer_id=user.retailer_id)
    if user.role == "superadmin":
        return branches
    return branches.filter(pk=user.branch_id)

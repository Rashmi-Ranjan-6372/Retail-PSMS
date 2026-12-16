from rest_framework import serializers

from inventory.models.payment_models import Payment

from accounts.models import Retailer
from accounts.permissions import is_platform_owner

# =====================================================
# PAYMENT SERIALIZER
# =====================================================


class PaymentEntrySerializer(serializers.Serializer):
    transaction_no = serializers.CharField()
    transaction_type = serializers.CharField()
    transaction_date = serializers.DateTimeField()
    amount = serializers.DecimalField(max_digits=12, decimal_places=2)
    payment_method = serializers.CharField()
    reference_no = serializers.CharField(allow_null=True)


class PaymentSerializer(serializers.ModelSerializer):
    transactions = PaymentEntrySerializer(many=True, read_only=True)

    retailer_name = serializers.CharField(
        source="retailer.name",
        read_only=True,
    )

    branch_name = serializers.CharField(
        source="branch.name",
        read_only=True,
        allow_null=True,
    )

    supplier_name = serializers.CharField(
        source="supplier.name",
        read_only=True,
    )

    created_by_name = serializers.CharField(
        source="created_by.username",
        read_only=True,
        allow_null=True,
    )

    class Meta:

        model = Payment

        fields = [
            "transactions",
            "id",
            "retailer",
            "retailer_name",
            "branch",
            "branch_name",
            "payment_no",
            "supplier",
            "supplier_name",
            "amount",
            "paid_amount",
            "due_amount",
            "payment_method",
            "status",
            "reference_no",
            "remarks",
            "created_by",
            "created_by_name",
            "created_at",
            "updated_at",
        ]

        read_only_fields = [
            "id",
            "payment_no",
            "due_amount",
            "status",
            "created_by",
            "created_at",
            "updated_at",
        ]

    # =================================================
    # VALIDATION
    # =================================================

    def validate(self, attrs):

        request = self.context.get("request")
        instance = self.instance

        if not request or not request.user.is_authenticated:
            raise serializers.ValidationError("Authenticated user is required.")

        user = request.user

        platform_owner = is_platform_owner(user)

        # ---------------------------------------------
        # RETAILER VALIDATION
        # ---------------------------------------------

        if instance:

            retailer = instance.retailer

            if "retailer" in attrs and attrs["retailer"].id != retailer.id:
                raise serializers.ValidationError(
                    {"retailer": "Payment retailer cannot be changed."}
                )

        elif platform_owner:

            retailer = attrs.get("retailer")

            if not retailer:
                raise serializers.ValidationError(
                    {"retailer": "Please select a retailer."}
                )

        else:

            retailer = getattr(user, "retailer", None)

            if not retailer:
                raise serializers.ValidationError(
                    {"retailer": "Retailer account is required."}
                )

            submitted_retailer = attrs.get("retailer")

            if submitted_retailer and submitted_retailer.id != retailer.id:
                raise serializers.ValidationError(
                    {"retailer": "You cannot create a payment for another retailer."}
                )

            attrs["retailer"] = retailer

        # ---------------------------------------------
        # BRANCH VALIDATION
        # ---------------------------------------------

        if instance:

            branch = instance.branch

            if "branch" in attrs:

                submitted_branch = attrs["branch"]

                if submitted_branch and (
                    not branch or submitted_branch.id != branch.id
                ):
                    raise serializers.ValidationError(
                        {"branch": "Payment branch cannot be changed."}
                    )

        else:

            branch = attrs.get("branch")

            if not platform_owner:

                user_branch = getattr(user, "branch", None)

                if user_branch:

                    if not branch or branch.id != user_branch.id:
                        raise serializers.ValidationError(
                            {
                                "branch": "You can create payments only for your assigned branch."
                            }
                        )

                    branch = user_branch

                elif not branch:
                    raise serializers.ValidationError({"branch": "Branch is required."})

            if branch:

                if branch.retailer_id != retailer.id:
                    raise serializers.ValidationError(
                        {"branch": "Branch does not belong to this retailer."}
                    )

                if not branch.is_active or branch.deleted_at is not None:
                    raise serializers.ValidationError(
                        {"branch": "Selected branch is inactive or deleted."}
                    )

            attrs["branch"] = branch

        # ---------------------------------------------
        # SUPPLIER VALIDATION
        # ---------------------------------------------

        supplier = attrs.get(
            "supplier",
            instance.supplier if instance else None,
        )

        if not supplier:
            raise serializers.ValidationError({"supplier": "Supplier is required."})

        if supplier.retailer_id != retailer.id:
            raise serializers.ValidationError(
                {"supplier": "Supplier does not belong to this retailer."}
            )

        if not supplier.is_active or supplier.deleted_at is not None:
            raise serializers.ValidationError(
                {"supplier": "Selected supplier is inactive or deleted."}
            )

        if branch and not supplier.branches.filter(pk=branch.pk).exists():
            raise serializers.ValidationError(
                {"supplier": "Supplier is not assigned to this branch."}
            )

        # ---------------------------------------------
        # AMOUNT VALIDATION
        # ---------------------------------------------

        amount = attrs.get(
            "amount",
            instance.amount if instance else None,
        )

        paid_amount = attrs.get(
            "paid_amount",
            instance.paid_amount if instance else None,
        )

        if amount is not None and amount <= 0:
            raise serializers.ValidationError(
                {"amount": "Payment amount must be greater than zero."}
            )

        if paid_amount is not None and paid_amount < 0:
            raise serializers.ValidationError(
                {"paid_amount": "Paid amount cannot be negative."}
            )

        if amount is not None and paid_amount is not None and paid_amount > amount:
            raise serializers.ValidationError(
                {"paid_amount": "Paid amount cannot exceed total amount."}
            )

        return attrs

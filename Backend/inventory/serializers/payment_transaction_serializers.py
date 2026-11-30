from rest_framework import serializers

from inventory.models.payment_transaction_models import PaymentTransaction


class PaymentTransactionSerializer(serializers.ModelSerializer):

    payment_no = serializers.CharField(source="payment.payment_no", read_only=True)

    supplier_name = serializers.CharField(
        source="payment.supplier.name", read_only=True
    )

    retailer_name = serializers.CharField(
        source="payment.retailer.name", read_only=True
    )

    branch_name = serializers.CharField(
        source="payment.branch.name", read_only=True, allow_null=True
    )

    created_by_name = serializers.CharField(
        source="created_by.username", read_only=True, allow_null=True
    )

    reversal_transaction_no = serializers.CharField(
        source="reversal_of.transaction_no", read_only=True, allow_null=True
    )

    class Meta:
        model = PaymentTransaction

        fields = [
            "id",
            "transaction_no",
            "payment",
            "payment_no",
            "supplier_name",
            "retailer_name",
            "branch_name",
            "transaction_type",
            "amount",
            "payment_method",
            "reference_no",
            "transaction_date",
            "remarks",
            "reversal_of",
            "reversal_transaction_no",
            "created_by",
            "created_by_name",
            "created_at",
        ]

        read_only_fields = [
            "id",
            "transaction_no",
            "transaction_type",
            "reversal_of",
            "created_by",
            "created_at",
        ]

    def validate_amount(self, value):

        if value is None or value <= 0:
            raise serializers.ValidationError(
                "Transaction amount must be greater than zero."
            )

        if value.as_tuple().exponent < -2:
            raise serializers.ValidationError(
                "Transaction amount cannot have more than two decimal places."
            )

        return value

    def validate(self, attrs):

        payment = attrs.get("payment")

        if not payment:
            raise serializers.ValidationError({"payment": "Payment is required."})

        if payment.amount <= 0:
            raise serializers.ValidationError({"payment": "Invalid payment amount."})

        if payment.status == "CANCELLED":
            raise serializers.ValidationError(
                {"payment": "Transactions cannot be added to a cancelled payment."}
            )

        return attrs


class PaymentTransactionReversalSerializer(serializers.Serializer):

    remarks = serializers.CharField(required=False, allow_blank=True, max_length=500)

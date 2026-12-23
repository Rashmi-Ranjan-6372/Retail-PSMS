from config.pagination import paginate
from uuid import uuid4
from pathlib import Path
from django.db import transaction
from django.db.models import Prefetch
from django.http import FileResponse
from django.utils import timezone
from .models import ExpenseAttachment, ExpensePayment, RecurringExpense
from .serializers import ExpenseAttachmentSerializer, RecurringExpenseSerializer
from .tasks import generate_due
from django.shortcuts import get_object_or_404

from rest_framework.views import APIView
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework import status
from rest_framework.exceptions import PermissionDenied, ValidationError

from .models import Expense, ExpenseCategory

from .serializers import (
    ExpenseSerializer,
    ExpenseCategorySerializer,
)

from .services import (
    is_platform_owner,
    check_expense_write,
    validate_user,
    validate_expense_access,
    validate_create_permission,
    create_expense,
    update_expense,
    approve_expense,
    mark_expense_paid,
    cancel_expense,
)

# ==========================================================
#                    COMMON RESPONSE
# ==========================================================


def success_response(
    message,
    data=None,
    status_code=status.HTTP_200_OK,
    **pagination,
):
    return Response(
        {
            "success": True,
            "message": message,
            "data": data,
            **pagination,
        },
        status=status_code,
    )


# ==========================================================
#                  EXPENSE QUERYSET
# ==========================================================


def get_expense_queryset(user):
    validate_user(user)

    queryset = Expense.objects.select_related(
        "retailer",
        "branch",
        "category",
        "created_by",
        "approved_by",
        "cancelled_by",
    )

    # Platform Owner: platform expenses only.
    if is_platform_owner(user):
        return queryset.filter(
            scope="platform",
            retailer__isnull=True,
            branch__isnull=True,
        )

    # Retailer ownership.
    if not getattr(user, "retailer_id", None):
        return queryset.none()

    queryset = queryset.filter(
        scope="retailer",
        retailer_id=user.retailer_id,
    )

    role = getattr(user, "role", None)

    if role == "superadmin":
        return queryset

    # Other users:
    # Only their assigned branch.
    user_branch_id = getattr(user, "branch_id", None)

    if not user_branch_id:
        return queryset.none()

    return queryset.filter(
        branch_id=user_branch_id,
    )


# ==========================================================
#                EXPENSE CATEGORY QUERYSET
# ==========================================================


def get_category_queryset(user):
    validate_user(user)

    queryset = ExpenseCategory.objects.select_related(
        "retailer",
        "created_by",
    )

    # Platform Owner: platform categories only.
    if is_platform_owner(user):
        return queryset.filter(
            scope="platform",
            retailer__isnull=True,
        )

    # Retailer users: their own retailer categories only.
    if not getattr(user, "retailer_id", None):
        return queryset.none()

    return queryset.filter(
        scope="retailer",
        retailer_id=user.retailer_id,
    )


# ==========================================================
#              EXPENSE LIST AND CREATE API
# ==========================================================


class ExpenseView(APIView):
    def initial(self, request, *args, **kwargs):
        super().initial(request, *args, **kwargs)
        if request.method not in ("GET", "HEAD", "OPTIONS"):
            check_expense_write(request.user)


class ExpenseListCreateView(ExpenseView):

    permission_classes = [IsAuthenticated]

    def get(self, request):
        expenses = get_expense_queryset(request.user).select_related(
            "vendor", "rejected_by",
        ).prefetch_related(
            "attachments",
            Prefetch("payments", queryset=ExpensePayment.objects.filter(status="completed"),
                     to_attr="completed_payments"),
        ).order_by(
            "-expense_date",
            "-created_at",
        )

        if "financial_year" in request.query_params and request.user.retailer_id:
            from reports.periods import resolve_year
            branch = None if request.user.role == "superadmin" else request.user.branch
            year = resolve_year(request, request.user.retailer, branch)
            if year:
                expenses = expenses.filter(expense_date__range=(year.start_date, year.end_date))

        if request.query_params.get("status") == "pending_approval":
            expenses = expenses.filter(status="pending_approval")

        expenses, pagination = paginate(request, expenses)
        serializer = ExpenseSerializer(
            expenses,
            many=True,
            context={"request": request},
        )

        return success_response(
            "Expenses retrieved successfully.",
            serializer.data,
            **pagination,
        )

    @transaction.atomic
    def post(self, request):
        user = request.user

        validate_create_permission(user)

        serializer = ExpenseSerializer(
            data=request.data,
            context={"request": request},
        )

        serializer.is_valid(raise_exception=True)

        # Create through service layer.
        # This applies ownership, branch, status,
        # model validation, and audit logging.
        expense = create_expense(
            user=user,
            validated_data=dict(serializer.validated_data),
            request=request,
        )

        direct = user.role == "superadmin" and not is_platform_owner(user)
        method = request.data.get("payment_method")
        if direct and method and method not in dict(Expense.PAYMENT_METHOD_CHOICES):
            raise ValidationError("Invalid payment method.")
        if direct and not expense.branch_id:
            raise ValidationError("Select a branch.")
        if direct and not isinstance(request.data.get("payment_reference", ""), str):
            raise ValidationError("Invalid payment reference.")
        if direct and expense.expense_date > timezone.localdate():
            raise ValidationError("Use a recurring schedule for future expenses.")
        bill = request.FILES.get("file")
        if bill:
            original = bill.name
            bill.name = uuid4().hex + Path(original).suffix.lower()
            attachment = ExpenseAttachmentSerializer(
                data={"file": bill, "expense": expense.pk, "file_name": original},
                context={"request": request},
            )
            attachment.is_valid(raise_exception=True)
        if direct:
            expense = approve_expense(user=user, expense_id=expense.pk, request=request)
            if method:
                expense = mark_expense_paid(
                    user=user, expense_id=expense.pk, payment_method=method,
                    payment_reference=request.data.get("payment_reference"), request=request,
                )
        if bill:
            attachment.save()

        response_serializer = ExpenseSerializer(
            expense,
            context={"request": request},
        )

        return success_response(
            "Expense created successfully.",
            response_serializer.data,
            status.HTTP_201_CREATED,
        )


# ==========================================================
#                  EXPENSE DETAIL API
# ==========================================================


class ExpenseDetailView(ExpenseView):

    permission_classes = [IsAuthenticated]

    def get_object(self, request, pk):
        expense = get_object_or_404(
            get_expense_queryset(request.user),
            pk=pk,
        )

        validate_expense_access(
            request.user,
            expense,
        )

        return expense

    def get(self, request, pk):
        expense = self.get_object(
            request,
            pk,
        )

        serializer = ExpenseSerializer(
            expense,
            context={"request": request},
        )

        return success_response(
            "Expense details retrieved successfully.",
            serializer.data,
        )

    def patch(self, request, pk):
        expense = self.get_object(
            request,
            pk,
        )

        serializer = ExpenseSerializer(
            expense,
            data=request.data,
            partial=True,
            context={"request": request},
        )

        serializer.is_valid(raise_exception=True)

        # Update through service layer.
        # This checks whether the user can update
        # this particular draft expense.
        expense = update_expense(
            expense_id=expense.id,
            user=request.user,
            validated_data=dict(serializer.validated_data),
            request=request,
        )

        response_serializer = ExpenseSerializer(
            expense,
            context={"request": request},
        )

        return success_response(
            "Expense updated successfully.",
            response_serializer.data,
        )


# ==========================================================
#            EXPENSE CATEGORY LIST AND CREATE API
# ==========================================================


class ExpenseCategoryListCreateView(ExpenseView):

    permission_classes = [IsAuthenticated]

    def get(self, request):
        categories = get_category_queryset(request.user).order_by(
            "name",
        )

        categories, pagination = paginate(request, categories)
        serializer = ExpenseCategorySerializer(
            categories,
            many=True,
            context={"request": request},
        )

        return success_response(
            "Expense categories retrieved successfully.",
            serializer.data,
            **pagination,
        )

    def post(self, request):
        user = request.user

        validate_user(user)

        # Platform Owner can create platform categories.
        if not is_platform_owner(user):

            if not getattr(user, "retailer_id", None):
                raise PermissionDenied("You are not associated with any retailer.")

            # Only retailer-level administrators
            # can create retailer expense categories.
            if getattr(user, "role", None) not in (
                "superadmin",
                "admin",
            ):
                raise PermissionDenied(
                    "You do not have permission to create expense categories."
                )

        serializer = ExpenseCategorySerializer(
            data=request.data,
            context={"request": request},
        )

        serializer.is_valid(raise_exception=True)

        category = serializer.save(
            created_by=user,
        )

        response_serializer = ExpenseCategorySerializer(
            category,
            context={"request": request},
        )

        return success_response(
            "Expense category created successfully.",
            response_serializer.data,
            status.HTTP_201_CREATED,
        )


# ==========================================================
#                   APPROVE EXPENSE API
# ==========================================================


class ApproveExpenseView(ExpenseView):

    permission_classes = [IsAuthenticated]

    def post(self, request, pk):
        expense = approve_expense(
            expense_id=pk,
            user=request.user,
            request=request,
        )

        serializer = ExpenseSerializer(
            expense,
            context={"request": request},
        )

        return success_response(
            "Expense approved successfully.",
            serializer.data,
        )


# ==========================================================
#                 MARK EXPENSE AS PAID API
# ==========================================================


class MarkExpensePaidView(ExpenseView):

    permission_classes = [IsAuthenticated]

    def post(self, request, pk):
        payment_method = request.data.get("payment_method")

        payment_reference = request.data.get(
            "payment_reference",
            "",
        )

        if not payment_method:
            raise ValidationError({"payment_method": ("Payment method is required.")})

        if not isinstance(payment_reference, str):
            raise ValidationError(
                {"payment_reference": ("Payment reference must be a string.")}
            )

        # Validate against the actual model field choices.
        allowed_methods = dict(Expense._meta.get_field("payment_method").choices)

        if payment_method not in allowed_methods:
            raise ValidationError(
                {
                    "payment_method": (
                        "Invalid payment method. Choose one of: "
                        + ", ".join(allowed_methods.keys())
                    )
                }
            )

        expense = mark_expense_paid(
            expense_id=pk,
            user=request.user,
            payment_method=payment_method,
            payment_reference=payment_reference.strip(),
            request=request,
        )

        serializer = ExpenseSerializer(
            expense,
            context={"request": request},
        )

        return success_response(
            "Expense marked as paid successfully.",
            serializer.data,
        )


# ==========================================================
#                    CANCEL EXPENSE API
# ==========================================================


class CancelExpenseView(ExpenseView):

    permission_classes = [IsAuthenticated]

    def post(self, request, pk):
        cancellation_reason = request.data.get(
            "cancellation_reason",
            "",
        )

        if not isinstance(cancellation_reason, str) or not cancellation_reason.strip():
            raise ValidationError(
                {"cancellation_reason": ("Cancellation reason is required.")}
            )

        expense = cancel_expense(
            expense_id=pk,
            user=request.user,
            cancellation_reason=cancellation_reason.strip(),
            request=request,
        )

        serializer = ExpenseSerializer(
            expense,
            context={"request": request},
        )

        return success_response(
            "Expense cancelled successfully.",
            serializer.data,
        )

class BillDownload(ExpenseView):
    permission_classes = [IsAuthenticated]

    def get(self, request, filename):
        bills = ExpenseAttachment.objects.filter(expense__in=get_expense_queryset(request.user))
        bill = get_object_or_404(bills, file__endswith="/" + filename)
        return FileResponse(bill.file.open("rb"), as_attachment=True, filename=bill.file_name)


class RecurringView(ExpenseView):
    permission_classes = [IsAuthenticated]

    def initial(self, request, *args, **kwargs):
        super().initial(request, *args, **kwargs)
        if request.user.role != "superadmin" or not request.user.retailer_id:
            raise PermissionDenied()
        self.rows = RecurringExpense.objects.filter(scope="retailer", retailer=request.user.retailer)

    def get(self, request):
        rows = self.rows.select_related("category", "branch", "created_by", "retailer")
        rows, pagination = paginate(request, rows)
        return success_response("Schedules loaded.", RecurringExpenseSerializer(rows, many=True).data, **pagination)

    @transaction.atomic
    def post(self, request):
        form = RecurringExpenseSerializer(data={**request.data, "next_run_date": request.data.get("start_date")},
                                          context={"request": request})
        form.is_valid(raise_exception=True)
        fields = form.validated_data
        if not fields.get("branch") or fields["start_date"] < timezone.localdate():
            raise ValidationError("Select a branch and a start date from today onwards.")
        if fields.get("end_date") and fields["end_date"] < fields["start_date"]:
            raise ValidationError("End date precedes the first expense.")
        schedule = form.save()
        generate_due(schedule.pk)
        schedule.refresh_from_db()
        return success_response("Schedule created.", RecurringExpenseSerializer(schedule).data, 201)

    @transaction.atomic
    def patch(self, request):
        schedule = get_object_or_404(self.rows.select_for_update(), pk=request.data.get("id"))
        schedule.is_active = False
        schedule.save(update_fields=["is_active", "updated_at"])
        return success_response("Schedule stopped.")

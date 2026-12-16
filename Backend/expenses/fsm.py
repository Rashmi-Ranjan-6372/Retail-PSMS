"""Expense status rules. Each action maps the current status to the next one."""

from rest_framework.exceptions import ValidationError


# Read each row as: current status -> action -> next status.
TRANSITIONS = {
    "draft": {"approve": "approved", "cancel": "cancelled"},
    "pending_approval": {"approve": "approved", "cancel": "cancelled"},
    "approved": {"pay": "paid", "cancel": "cancelled"},
    "partially_paid": {"pay": "paid"},
    "paid": {},
    "cancelled": {},
    "rejected": {},
}


def available_actions(status):
    return list(TRANSITIONS.get(status, {}))


def change_status(expense, action):
    """The service checks permissions, locks the expense and saves it."""
    if action not in available_actions(expense.status):
        raise ValidationError(f"Cannot {action} an expense with status {expense.status}.")

    expense.status = TRANSITIONS[expense.status][action]

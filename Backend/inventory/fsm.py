"""Inventory, purchases, billing and returns."""

from config.fsm import next_state


# Transfers and adjustments must change stock only once.
TRANSFER = {
    "PENDING": {"receive": "RECEIVED"},
    "RECEIVED": {},
    "CANCELLED": {},
}

ADJUSTMENT = {
    False: {"process": True},
    True: {},
}

# Sales and both kinds of return use the same status names.
INVOICE = {
    "DRAFT": {"complete": "COMPLETED"},
    "COMPLETED": {"collect": "COMPLETED", "return": "COMPLETED"},
    "CANCELLED": {},
}

RETURN = {
    "DRAFT": {"complete": "COMPLETED"},
    "COMPLETED": {},
    "CANCELLED": {},
}

PURCHASE = {
    "DRAFT": {"post": "POSTED"},
    "POSTED": {},
    "CANCELLED": {},
}

# A supplier payment can be reversed. A customer receipt can only collect a balance.
PAYMENT = {
    "UNPAID": {"pay_part": "PARTIAL", "pay_full": "PAID"},
    "PARTIAL": {"pay_part": "PARTIAL", "pay_full": "PAID",
                "reverse_part": "PARTIAL", "reverse_all": "UNPAID"},
    "PAID": {"reverse_part": "PARTIAL", "reverse_all": "UNPAID"},
}


def payment_state(current, paid, total, change):
    if change > 0:
        action = "pay_full" if paid == total else "pay_part"
    else:
        action = "reverse_all" if paid == 0 else "reverse_part"
    return next_state(PAYMENT, current, action)

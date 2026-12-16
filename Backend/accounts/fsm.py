"""Staff accounts have three states. Deleted accounts stay deleted."""

from rest_framework.exceptions import ValidationError

from config.fsm import next_state


USER = {
    "active": {"deactivate": "inactive", "delete": "deleted"},
    "inactive": {"reactivate": "active", "delete": "deleted"},
    "deleted": {},
}


def user_state(user):
    if user.is_deleted:
        return "deleted"
    if user.is_active:
        return "active"
    return "inactive"


def change_user_state(user, action):
    current = user_state(user)
    try:
        state = next_state(USER, current, action)
    except ValueError as error:
        raise ValidationError(str(error)) from error

    user.is_active = state == "active"
    user.is_deleted = state == "deleted"

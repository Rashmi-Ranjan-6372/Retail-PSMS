"""Small state tables shared by the retailer modules."""

# Current state -> action -> next state.
ACTIVITY = {
    True: {"deactivate": False},
    False: {"activate": True},
}


def next_state(rules, current, action):
    """Check the action before changing a record or writing to the database."""
    actions = rules.get(current, {})
    if action not in actions:
        raise ValueError(f"Cannot {action} from state {current}.")
    return actions[action]


def set_active(record, active):
    """Repeated requests for the same setting are harmless."""
    if record.is_active == active:
        return
    action = "activate" if active else "deactivate"
    record.is_active = next_state(ACTIVITY, record.is_active, action)

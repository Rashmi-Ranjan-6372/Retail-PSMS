"""Allowed changes to the retailer settings backup schedule."""

from config.fsm import next_state


SCHEDULE = {
    "off": {"daily": "daily", "weekly": "weekly"},
    "daily": {"off": "off", "weekly": "weekly"},
    "weekly": {"off": "off", "daily": "daily"},
}


def change_frequency(schedule, frequency):
    if schedule.frequency != frequency:
        schedule.frequency = next_state(SCHEDULE, schedule.frequency, frequency)

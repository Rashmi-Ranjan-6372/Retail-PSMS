from celery import shared_task
from .pauses import sync_pauses


@shared_task
def update_subscription_pauses():
    sync_pauses()

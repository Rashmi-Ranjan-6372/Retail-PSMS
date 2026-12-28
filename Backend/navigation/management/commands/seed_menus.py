from django.apps import apps
from django.core.management.base import BaseCommand
from django.db import DEFAULT_DB_ALIAS, transaction

from navigation.defaults import seed_defaults


class Command(BaseCommand):
    help = "Add missing sidebar menus and role permissions without overwriting existing settings."

    @transaction.atomic
    def handle(self, *args, **options):
        seed_defaults(apps, DEFAULT_DB_ALIAS)
        self.stdout.write(self.style.SUCCESS("Default navigation entries are available."))

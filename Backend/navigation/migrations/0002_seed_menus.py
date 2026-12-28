from django.db import migrations

from navigation.defaults import seed_defaults


def seed_menus(apps, schema_editor):
    seed_defaults(apps, schema_editor.connection.alias)


class Migration(migrations.Migration):
    dependencies = [("navigation", "0001_initial")]
    operations = [migrations.RunPython(seed_menus, migrations.RunPython.noop)]

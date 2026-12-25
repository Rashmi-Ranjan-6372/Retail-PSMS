from django.db import migrations, models


class Migration(migrations.Migration):
    dependencies = [("masters", "0009_retire_manufacturer")]
    operations = [
        migrations.AddField("product", "minimum_stock", models.PositiveIntegerField(null=True, blank=True)),
        migrations.AddField("product", "reorder_quantity", models.PositiveIntegerField(null=True, blank=True)),
        migrations.AddField("product", "preferred_supplier", models.ForeignKey(
            to="masters.supplier", on_delete=models.SET_NULL, null=True, blank=True,
            related_name="preferred_products",
        )),
    ]

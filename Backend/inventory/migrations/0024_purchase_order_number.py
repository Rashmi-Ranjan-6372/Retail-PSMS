from django.db import migrations, models


class Migration(migrations.Migration):
    dependencies = [
        ("inventory", "0023_order_schedule_and_cash_summary"),
        ("masters", "0010_product_reorder_settings"),
    ]
    operations = [
        migrations.AddField("purchaseorder", "order_number",
                            models.PositiveBigIntegerField(null=True, blank=True, db_index=True)),
    ]

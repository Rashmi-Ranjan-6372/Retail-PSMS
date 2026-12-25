from django.db import migrations, models
from django.db.models.functions import Lower


def check_product_identity(apps, schema_editor):
    alias = schema_editor.connection.alias
    products = apps.get_model("masters", "Product").objects.using(alias)
    offers = apps.get_model("masters", "SalesOffer").objects.using(alias)
    duplicates = (
        products.order_by()
        .values("retailer_id", product_name=Lower("name"), dose=Lower("strength"))
        .annotate(total=models.Count("pk"))
        .filter(total__gt=1)
    )
    if duplicates.exists():
        raise RuntimeError("Resolve duplicate retailer product names and strengths before migration.")
    if offers.filter(offer_type="MANUFACTURER_DISCOUNT").exists():
        raise RuntimeError("Resolve manufacturer-specific sales offers before migration.")


def remove_obsolete_permissions(apps, schema_editor):
    # Removing the obsolete content type also removes its model permissions.
    content_types = apps.get_model("contenttypes", "ContentType")
    content_types.objects.using(schema_editor.connection.alias).filter(
        app_label="masters", model="manufacturer",
    ).delete()


class Migration(migrations.Migration):
    dependencies = [
        ("accounts", "0010_passwordsetuptoken_purpose"),
        ("auth", "0012_alter_user_first_name_max_length"),
        ("admin", "0003_logentry_add_action_flag_choices"),
        ("masters", "0008_retail_operations"),
    ]

    operations = [
        migrations.RunPython(check_product_identity),
        migrations.RemoveConstraint("product", "unique_product_per_retailer"),
        migrations.RemoveField("salesoffer", "manufacturer"),
        migrations.RemoveField("product", "manufacturer"),
        migrations.AlterField(
            model_name="salesoffer",
            name="offer_type",
            field=models.CharField(max_length=30, choices=[
                ("PRODUCT_DISCOUNT", "Product Discount"),
                ("CATEGORY_DISCOUNT", "Category Discount"),
                ("BUY_X_GET_Y", "Buy X Get Y"),
                ("QUANTITY_DISCOUNT", "Quantity Discount"),
                ("FLAT_DISCOUNT", "Flat Discount"),
                ("BILL_AMOUNT_DISCOUNT", "Bill Amount Discount"),
                ("EXPIRY_CLEARANCE", "Expiry Clearance"),
                ("FESTIVAL_OFFER", "Festival Offer"),
                ("MEMBER_DISCOUNT", "Member Discount"),
            ]),
        ),
        migrations.AddConstraint(
            model_name="product",
            constraint=models.UniqueConstraint(
                fields=("retailer", "name", "strength"), name="unique_product_per_retailer",
            ),
        ),
        migrations.DeleteModel("Manufacturer"),
        migrations.RunPython(remove_obsolete_permissions),
    ]

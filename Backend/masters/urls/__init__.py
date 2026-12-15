from . import (
    customers_urls, manufacturers_urls, products_category_urls,
    product_variants_urls, products_urls, sales_offer_urls, suppliers_urls,
)

urlpatterns = [
    *customers_urls.urlpatterns,
    *manufacturers_urls.urlpatterns,
    *products_category_urls.urlpatterns,
    *products_urls.urlpatterns,
    *product_variants_urls.urlpatterns,
    *sales_offer_urls.urlpatterns,
    *suppliers_urls.urlpatterns,
]

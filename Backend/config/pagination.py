from rest_framework.pagination import PageNumberPagination
from django.core.paginator import Paginator
from django.db.models import QuerySet
from rest_framework.exceptions import ValidationError


def paginate(request, rows, *, include_count=False, always=False):
    """Keep existing full-list consumers working until they request a page."""
    params = getattr(request, "query_params", {})
    if not always and "page" not in params and "page_size" not in params:
        return rows, {"count": len(rows)} if include_count else {}
    try:
        number = int(params.get("page", 1))
        size = int(params.get("page_size", 10))
        if number < 1 or not 1 <= size <= 100:
            raise ValueError
    except (TypeError, ValueError, OverflowError):
        raise ValidationError("Use a positive page and a page_size between 1 and 100.")

    if isinstance(rows, QuerySet) and not rows.query.is_sliced:
        ordering = rows.query.order_by or rows.model._meta.ordering or ()
        rows = rows.order_by(*ordering, "pk")
    paginator = Paginator(rows, size)
    page = paginator.get_page(number)
    return page.object_list, {
        "count": paginator.count,
        "page": page.number,
        "page_size": size,
        "pages": paginator.num_pages,
    }


class TablePagination(PageNumberPagination):
    page_size_query_param = "page_size"
    max_page_size = 100

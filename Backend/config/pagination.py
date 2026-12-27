from rest_framework.pagination import PageNumberPagination
from django.core.paginator import Paginator
from django.db.models import QuerySet
from rest_framework.exceptions import ValidationError


def paginate(request, rows, *, include_count=False, always=False):
    """Bound implicit requests while preserving small legacy responses."""
    params = getattr(request, "query_params", {})
    implicit = not always and "page" not in params and "page_size" not in params
    try:
        number = int(params.get("page", 1))
        size = int(params.get("page_size", 100 if implicit else 10))
        if number < 1 or not 1 <= size <= 100:
            raise ValueError
    except (TypeError, ValueError, OverflowError):
        raise ValidationError("Use a positive page and a page_size between 1 and 100.")

    if isinstance(rows, QuerySet) and not rows.query.is_sliced:
        ordering = rows.query.order_by or rows.model._meta.ordering or ()
        rows = rows.order_by(*ordering, "pk")
    paginator = Paginator(rows, size)
    first = None
    if implicit and include_count and isinstance(rows, QuerySet):
        # One extra row tells us whether we need a separate total count.
        first = list(rows[:size + 1])
        if len(first) <= size:
            return first, {"count": len(first)}
    elif implicit and paginator.count <= size:
        return rows, {"count": paginator.count} if include_count else {}
    page = paginator.get_page(number)
    items = first[:size] if first is not None else page.object_list
    return items, {
        **({"auto_paginated": True} if implicit else {}),
        "count": paginator.count,
        "page": page.number,
        "page_size": size,
        "pages": paginator.num_pages,
    }


class TablePagination(PageNumberPagination):
    page_size_query_param = "page_size"
    max_page_size = 100

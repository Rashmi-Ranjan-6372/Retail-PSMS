from types import SimpleNamespace

from django.test import SimpleTestCase
from rest_framework.exceptions import ValidationError

from .pagination import paginate


class PaginationTests(SimpleTestCase):
    def test_page_and_total(self):
        rows, meta = paginate(SimpleNamespace(query_params={"page": "2", "page_size": "2"}), [1, 2, 3])
        self.assertEqual(rows, [3])
        self.assertEqual(meta, {"count": 3, "page": 2, "page_size": 2, "pages": 2})

    def test_unpaged_and_empty(self):
        request = SimpleNamespace(query_params={})
        self.assertEqual(paginate(request, [1, 2]), ([1, 2], {}))
        rows, meta = paginate(request, [], always=True)
        self.assertEqual((rows, meta["page"], meta["count"]), ([], 1, 0))

    def test_invalid_parameters(self):
        for params in ({"page": "0"}, {"page_size": "101"}, {"page": "abc"}):
            with self.assertRaises(ValidationError):
                paginate(SimpleNamespace(query_params=params), [])

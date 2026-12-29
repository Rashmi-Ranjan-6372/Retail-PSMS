from unittest.mock import patch

from django.db import DatabaseError
from django.test import SimpleTestCase, override_settings


@override_settings(MAINTENANCE_MODE=False)
class AvailabilityTests(SimpleTestCase):
    @patch("config.availability.connection")
    def test_health_is_public_and_uncached(self, database):
        response = self.client.get("/health/")
        self.assertEqual(response.json(), {"status": "ok"})
        self.assertIn("no-store", response["Cache-Control"])
        database.cursor.return_value.__enter__.return_value.execute.assert_called_once_with("SELECT 1")

    @patch("config.availability.connection")
    def test_database_error_is_not_exposed(self, database):
        database.cursor.side_effect = DatabaseError("private details")
        response = self.client.get("/health/")
        self.assertEqual(response.status_code, 503)
        self.assertEqual(response.json(), {"code": "unavailable"})

    @override_settings(MAINTENANCE_MODE=True)
    def test_maintenance_blocks_requests_before_processing(self):
        for response in (self.client.get("/health/"), self.client.post("/inventory/operations/")):
            self.assertEqual(response.status_code, 503)
            self.assertEqual(response.json(), {"code": "maintenance"})
            self.assertEqual(response["Retry-After"], "60")

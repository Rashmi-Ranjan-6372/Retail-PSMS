import sqlite3
from contextlib import closing
from pathlib import Path
from tempfile import TemporaryDirectory

from django.test import SimpleTestCase
from rest_framework.test import APITestCase

from accounts.models import Retailer, User
from .models import BackupLog, BackupSchedule
from .views import BackupHelperMixin


class BackupTests(APITestCase):
    def setUp(self):
        self.owner = User.objects.create(username="owner", role="platform_owner", is_superuser=True)
        self.shop = Retailer.objects.create(name="Main", owner_name="Test", mobile="9876543210", email="test@example.com")
        self.client.force_authenticate(self.owner)

    def test_history_only_lists_global_backups(self):
        BackupLog.objects.create(backup_type="manual", file_name="global.zip", file_path="private/global.zip")
        BackupLog.objects.create(backup_type="manual", retailer=self.shop, file_name="shop.zip")
        response = self.client.get("/backups/history/")
        self.assertEqual(response.status_code, 200)
        row, = response.json()["data"]
        self.assertEqual(row["file_name"], "global.zip")
        self.assertNotIn("file_path", row)

    def test_schedule_create_and_update(self):
        url = "/backups/schedule/"
        self.assertEqual(self.client.get(url).status_code, 404)
        result = self.client.post(url, {"frequency": "daily", "backup_time": "03:00:00", "backup_scope": "database"})
        self.assertEqual(result.status_code, 201, result.data)
        self.assertEqual(self.client.post(url, {"frequency": "weekly"}).status_code, 200)
        saved = self.client.get(url)
        self.assertEqual(saved.status_code, 200, saved.data)
        self.assertEqual(saved.data["data"]["frequency"], "weekly")
        self.assertEqual(BackupSchedule.objects.get().updated_by, self.owner)

    def test_invalid_schedule_is_rejected(self):
        response = self.client.post("/backups/schedule/", {"frequency": "hourly", "backup_time": "99:90"})
        self.assertEqual(response.status_code, 400)
        self.assertFalse(BackupSchedule.objects.exists())

    def test_retailer_cannot_manage_global_backups(self):
        user = User.objects.create(username="shop", retailer=self.shop, role="superadmin")
        self.client.force_authenticate(user)
        for url in ("/backups/history/", "/backups/schedule/"):
            self.assertEqual(self.client.get(url).status_code, 403)
        self.assertEqual(self.client.post("/backups/schedule/", {}).status_code, 403)


class DatabaseBackupTests(SimpleTestCase):
    def test_backup_keeps_snapshot_after_source_changes(self):
        with TemporaryDirectory() as directory:
            source = Path(directory) / "source.sqlite3"
            snapshot = Path(directory) / "backup.sqlite3"
            with closing(sqlite3.connect(source)) as database:
                database.execute("CREATE TABLE items (name TEXT)")
                database.execute("INSERT INTO items VALUES ('Soap')")
                database.commit()
                BackupHelperMixin().create_database_backup(source, snapshot)
                database.execute("DELETE FROM items")
                database.commit()

            with closing(sqlite3.connect(snapshot)) as backup:
                self.assertEqual(backup.execute("SELECT name FROM items").fetchall(), [("Soap",)])

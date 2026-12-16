from types import SimpleNamespace

from django.test import SimpleTestCase
from rest_framework.exceptions import ValidationError

from accounts.fsm import change_user_state
from backups.fsm import BACKUP
from config.fsm import next_state, set_active
from inventory.fsm import ADJUSTMENT, INVOICE, PURCHASE, RETURN, TRANSFER, payment_state
from settings.fsm import change_frequency


class WorkflowTests(SimpleTestCase):
    def test_master_and_branch_activation(self):
        record = SimpleNamespace(is_active=True)
        set_active(record, False)
        self.assertFalse(record.is_active)
        set_active(record, True)
        self.assertTrue(record.is_active)

    def test_deleted_user_stays_deleted(self):
        user = SimpleNamespace(is_deleted=False, is_active=True)
        change_user_state(user, "deactivate")
        change_user_state(user, "reactivate")
        change_user_state(user, "delete")
        with self.assertRaises(ValidationError):
            change_user_state(user, "reactivate")
        self.assertFalse(user.is_active)

    def test_stock_moves_only_once(self):
        self.assertEqual(next_state(TRANSFER, "PENDING", "receive"), "RECEIVED")
        with self.assertRaises(ValueError):
            next_state(TRANSFER, "RECEIVED", "receive")
        with self.assertRaises(ValueError):
            next_state(ADJUSTMENT, True, "process")

    def test_posted_records_cannot_be_posted_again(self):
        self.assertEqual(next_state(PURCHASE, "DRAFT", "post"), "POSTED")
        with self.assertRaises(ValueError):
            next_state(PURCHASE, "POSTED", "post")
        with self.assertRaises(ValueError):
            next_state(RETURN, "COMPLETED", "complete")
        with self.assertRaises(ValueError):
            next_state(INVOICE, "CANCELLED", "collect")

    def test_supplier_payment_and_reversal(self):
        self.assertEqual(payment_state("UNPAID", 5, 10, 5), "PARTIAL")
        self.assertEqual(payment_state("PARTIAL", 10, 10, 5), "PAID")
        self.assertEqual(payment_state("PAID", 5, 10, -5), "PARTIAL")
        self.assertEqual(payment_state("PARTIAL", 0, 10, -5), "UNPAID")

    def test_backup_and_schedule(self):
        row = SimpleNamespace(frequency="off")
        change_frequency(row, "weekly")
        self.assertEqual(row.frequency, "weekly")
        change_frequency(row, "off")
        self.assertEqual(row.frequency, "off")
        self.assertEqual(next_state(BACKUP, "in_progress", "finish"), "success")
        with self.assertRaises(ValueError):
            next_state(BACKUP, "failed", "restore")

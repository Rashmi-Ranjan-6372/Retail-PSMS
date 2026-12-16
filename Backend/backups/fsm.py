"""A backup can be restored only after it was created successfully."""

BACKUP = {
    "pending": {"start": "in_progress"},
    "in_progress": {"finish": "success", "fail": "failed"},
    "success": {"restore": "restored"},
    "restored": {"restore": "restored"},
    "failed": {},
}

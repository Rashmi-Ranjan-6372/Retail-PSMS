from django.db import models


class ScheduledJob(models.Model):
    task = models.CharField(max_length=255, unique=True)
    state = models.CharField(max_length=24)
    last_run = models.DateTimeField(auto_now=True)

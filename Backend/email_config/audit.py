from accounts.views import create_audit_log


PLATFORM_EMAIL_AUDIT_MODEL = "PlatformEmailConfiguration"
PLATFORM_EMAIL_EVENTS = {
    "recovered": ("update", "Platform SMTP restored using a recovery code"),
    "codes_generated": ("update", "Platform SMTP recovery codes replaced"),
    "code_used": ("update", "Platform SMTP recovery code redeemed"),
    "tested_and_activated": ("update", "Platform SMTP tested and activated"),
    "created": ("create", "Platform email settings created"),
    "updated": ("update", "Platform email settings updated"),
    "activated": ("update", "Platform email activated"),
    "deactivated": ("update", "Platform email deactivated"),
    "updated_and_deactivated": ("update", "Platform email settings updated and deactivated"),
    "test_sent": ("view", "Platform SMTP test email sent"),
    "deleted": ("delete", "Platform email settings deleted"),
}


def record_platform_email_activity(request, configuration_id, event, *, actor=None):
    action, description = PLATFORM_EMAIL_EVENTS[event]
    create_audit_log(
        user=actor or request.user,
        action=action,
        model_name=PLATFORM_EMAIL_AUDIT_MODEL,
        object_id=configuration_id,
        description=description,
        request=request,
    )

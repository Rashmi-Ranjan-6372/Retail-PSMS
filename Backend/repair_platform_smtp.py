
import os
import sys
import getpass

import django

os.environ.setdefault(
    "DJANGO_SETTINGS_MODULE",
    "config.settings",
)

django.setup()

from django.core.mail import EmailMessage, get_connection
from django.db import transaction
from django.utils import timezone

from email_config.models import PlatformEmailConfiguration
from email_config.encryption import (
    encrypt_password,
    decrypt_password,
    get_fernet,
)


def repair_platform_smtp():

    print("\n========== PLATFORM SMTP REPAIR ==========\n")

    # Validate the current encryption key
    get_fernet()

    print("Encryption key is valid.")

    configuration = (
        PlatformEmailConfiguration.objects
        .filter(pk=1)
        .first()
    )

    if not configuration:
        print("Platform SMTP configuration does not exist.")
        return False

    print("SMTP Host:", configuration.smtp_host)
    print("SMTP Port:", configuration.smtp_port)
    print("SMTP Email:", configuration.email_host_user)
    print("Active:", configuration.is_active)
    print("Verified:", configuration.is_verified)

    # Securely enter the SMTP password
    password = getpass.getpass(
        "\nEnter SMTP Password / Gmail App Password: "
    ).strip()

    if not password:
        raise ValueError("SMTP password is required.")

    if configuration.smtp_host.lower() == "smtp.gmail.com":
        password = password.replace(" ", "")

    # Encrypt using the current environment key
    encrypted_password = encrypt_password(password)

    # Verify encryption and decryption
    if decrypt_password(encrypted_password) != password:
        raise ValueError("Password encryption verification failed.")

    print("Password encryption verified successfully.")

    # Test SMTP credentials before updating the database
    connection = get_connection(
        backend="django.core.mail.backends.smtp.EmailBackend",
        host=configuration.smtp_host,
        port=configuration.smtp_port,
        username=configuration.email_host_user,
        password=password,
        use_tls=configuration.use_tls,
        use_ssl=configuration.use_ssl,
        timeout=20,
        fail_silently=False,
    )

    print("\nTesting SMTP connection...")

    try:

        connection.open()

        print("SMTP authentication successful.")

        email = EmailMessage(
            subject="Retail-PSMS SMTP Verification",
            body=(
                "Platform SMTP configuration has been "
                "successfully verified."
            ),
            from_email=configuration.from_email,
            to=[configuration.email_host_user],
            connection=connection,
        )

        sent = email.send(fail_silently=False)

        if sent != 1:
            raise RuntimeError("Test email could not be sent.")

        print("Test email accepted by SMTP server.")

    finally:

        connection.close()

    # Save only after successful SMTP verification
    with transaction.atomic():

        configuration.encrypted_email_host_password = (
            encrypted_password
        )

        configuration.is_active = True
        configuration.is_verified = True
        configuration.last_tested_at = timezone.now()

        configuration.save()

    print("\n========== REPAIR SUCCESSFUL ==========")
    print("SMTP Email:", configuration.email_host_user)
    print("Active:", configuration.is_active)
    print("Verified:", configuration.is_verified)
    print("Last Tested:", configuration.last_tested_at)
    print("=======================================\n")

    return True


if __name__ == "__main__":

    try:

        success = repair_platform_smtp()

        sys.exit(0 if success else 1)

    except Exception as exc:

        print("\n========== REPAIR FAILED ==========")
        print("Error:", str(exc))
        print("SMTP configuration was not updated.")
        print("===================================\n")

        sys.exit(1)

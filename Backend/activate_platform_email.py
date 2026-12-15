import os
import django
import getpass
import sys

os.environ.setdefault("DJANGO_SETTINGS_MODULE", "config.settings")
django.setup()

from django.core.mail import EmailMessage, get_connection
from django.utils import timezone
from django.db import transaction

from email_config.models import PlatformEmailConfiguration
from email_config.encryption import encrypt_password, get_fernet


def activate_platform_email():

    print("\n========== PLATFORM SMTP SETUP ==========\n")

    get_fernet()
    print("Encryption key is valid.\n")

    host = input("SMTP Host [smtp.gmail.com]: ").strip() or "smtp.gmail.com"

    port = int(input("SMTP Port [587]: ").strip() or "587")

    if port not in (465, 587):
        raise ValueError("Please use port 465 or 587.")

    email = input("SMTP Email: ").strip()

    from_email = (
        input("From Email [same as SMTP Email]: ").strip()
        or email
    )

    password = getpass.getpass(
        "SMTP App Password: "
    ).replace(" ", "")

    if not email or not password:
        raise ValueError("Email and password are required.")

    use_tls = port == 587
    use_ssl = port == 465

    print("\n========== TESTING SMTP ==========")

    connection = get_connection(
        backend="django.core.mail.backends.smtp.EmailBackend",
        host=host,
        port=port,
        username=email,
        password=password,
        use_tls=use_tls,
        use_ssl=use_ssl,
        timeout=30,
        fail_silently=False,
    )

    try:

        connection.open()

        print("SMTP authentication successful.")

        test_email = EmailMessage(
            subject="Retail-PSMS Platform SMTP Verification",
            body=(
                "Your Retail-PSMS platform SMTP "
                "configuration is working successfully."
            ),
            from_email=from_email,
            to=[email],
            connection=connection,
        )

        sent = test_email.send(fail_silently=False)

        if sent != 1:
            raise RuntimeError("Test email could not be sent.")

        print("Test email sent successfully.")

    finally:
        connection.close()

    print("\n========== SAVING CONFIGURATION ==========")

    with transaction.atomic():

        configuration = (
            PlatformEmailConfiguration.objects
            .filter(pk=1)
            .first()
        )

        if configuration is None:
            configuration = PlatformEmailConfiguration(pk=1)

        configuration.smtp_host = host
        configuration.smtp_port = port
        configuration.email_host_user = email

        configuration.encrypted_email_host_password = (
            encrypt_password(password)
        )

        configuration.from_email = from_email
        configuration.use_tls = use_tls
        configuration.use_ssl = use_ssl
        configuration.is_active = True
        configuration.is_verified = True
        configuration.last_tested_at = timezone.now()

        configuration.save()

    print("\n========== CONFIGURATION SUCCESS ==========")

    print("SMTP Host:", configuration.smtp_host)
    print("SMTP Port:", configuration.smtp_port)
    print("SMTP Email:", configuration.email_host_user)
    print("TLS:", configuration.use_tls)
    print("SSL:", configuration.use_ssl)
    print("Active:", configuration.is_active)
    print("Verified:", configuration.is_verified)

    print("\nPlatform SMTP configured successfully.")
    print("Check your Gmail inbox for the test email.")


if __name__ == "__main__":

    try:
        activate_platform_email()

    except Exception as error:

        print("\nSMTP CONFIGURATION FAILED")
        print("Error Type:", type(error).__name__)
        print("Error:", error)

        sys.exit(1)

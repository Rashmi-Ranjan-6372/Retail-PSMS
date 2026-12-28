from ipaddress import IPv4Address, IPv4Network
from urllib.parse import urlsplit

from django.conf import settings
from django.core.management.base import BaseCommand, CommandError
from django.core.servers.basehttp import run
from django.core.wsgi import get_wsgi_application
from django.urls import path, reverse

from inventory.views.purchases_views import InvoiceUploadView
from inventory.views.sales_views import PrescriptionUploadView


class Command(BaseCommand):
    help = "Serve only signed phone uploads on a trusted development LAN."

    def handle(self, *args, **options):
        origin = urlsplit(settings.INVOICE_UPLOAD_ORIGIN)
        try:
            host = IPv4Address(origin.hostname)
            port = origin.port
        except ValueError as exc:
            raise CommandError("Configure a private IPv4 upload address.") from exc
        networks = ("10.0.0.0/8", "172.16.0.0/12", "192.168.0.0/16")
        if not (
            settings.DEBUG and origin.scheme == "http" and port
            and any(host in IPv4Network(network) for network in networks)
        ):
            raise CommandError("Requires DEBUG and a private HTTP origin with a port.")

        # Restrict this process to the two upload routes, even for local requests.
        routes = (
            path(reverse("invoice-upload").lstrip("/"), InvoiceUploadView.as_view()),
            path(reverse("prescription-upload").lstrip("/"), PrescriptionUploadView.as_view()),
        )
        settings.ROOT_URLCONF = routes
        settings.ALLOWED_HOSTS = [str(host)]
        settings.DEBUG = False
        self.stdout.write(f"Phone uploads on {host}:{port} (trusted Wi-Fi only)")
        run(str(host), port, get_wsgi_application(), threading=True)

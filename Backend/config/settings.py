import os
from pathlib import Path
from datetime import timedelta

from decouple import config, Csv

# ============================================================
#                         BASE
# ============================================================

BASE_DIR = Path(__file__).resolve().parent.parent


# ============================================================
#                       SECURITY
# ============================================================

SECRET_KEY = config("DJANGO_SECRET_KEY")

DEBUG = config("DEBUG", default=False, cast=bool)
MAINTENANCE_MODE = config("MAINTENANCE_MODE", default=False, cast=bool)

ALLOWED_HOSTS = config(
    "ALLOWED_HOSTS",
    default="localhost,127.0.0.1,0.0.0.0",
    cast=Csv(),
)

# ============================================================
#                         CORS
# ============================================================

FRONTEND_ORIGINS = config(
    "FRONTEND_ORIGINS",
    default="http://localhost:3000,http://localhost:5173",
)

CORS_ALLOWED_ORIGINS = config(
    "CORS_ALLOWED_ORIGINS",
    default=FRONTEND_ORIGINS,
    cast=Csv(),
)

CORS_ALLOW_ALL_ORIGINS = False

CSRF_TRUSTED_ORIGINS = config(
    "CSRF_TRUSTED_ORIGINS",
    default=FRONTEND_ORIGINS,
    cast=Csv(),
)


# ============================================================
#                     APPLICATIONS
# ============================================================


INSTALLED_APPS = [
    "django.contrib.admin",
    "django.contrib.auth",
    "django.contrib.contenttypes",
    "django.contrib.sessions",
    "django.contrib.messages",
    "django.contrib.staticfiles",
    "rest_framework",
    "rest_framework_simplejwt",
    "rest_framework_simplejwt.token_blacklist",
    "corsheaders",
    "accounts",
    "navigation",
    "branches",
    "masters",
    "inventory",
    "racks",
    "reports.apps.ReportsConfig",
    "settings.apps.SettingsConfig",
    "backups",
    "subscriptions",
    "support",
    "email_config",
    "notifications",
    "expenses",
]


# ============================================================
#                       MIDDLEWARE
# ============================================================

MIDDLEWARE = [
    "reports.monitor.RequestTiming",
    "corsheaders.middleware.CorsMiddleware",
    "django.middleware.security.SecurityMiddleware",
    "config.availability.maintenance",
    "django.contrib.sessions.middleware.SessionMiddleware",
    "django.middleware.common.CommonMiddleware",
    "django.middleware.csrf.CsrfViewMiddleware",
    "django.contrib.auth.middleware.AuthenticationMiddleware",
    "reports.dashboard_cache.invalidate_dashboard",
    "django.contrib.messages.middleware.MessageMiddleware",
    "django.middleware.clickjacking.XFrameOptionsMiddleware",
    # Add SessionValidationMiddleware only after
    # implementing proper JWT session-ID validation.
]


# ============================================================
#                         URLS
# ============================================================

ROOT_URLCONF = "config.urls"


# ============================================================
#                       TEMPLATES
# ============================================================

TEMPLATES = [
    {
        "BACKEND": "django.template.backends.django.DjangoTemplates",
        "DIRS": [],
        "APP_DIRS": True,
        "OPTIONS": {
            "context_processors": [
                "django.template.context_processors.request",
                "django.contrib.auth.context_processors.auth",
                "django.contrib.messages.context_processors.messages",
            ],
        },
    },
]


# ============================================================
#                          WSGI
# ============================================================

WSGI_APPLICATION = "config.wsgi.application"


# ============================================================
#                        DATABASE
# ============================================================

DATABASES = {
    "default": {
        "ENGINE": "django.db.backends.sqlite3",
        "NAME": BASE_DIR / "db.sqlite3",
    }
}


# ============================================================
#                       AUTH USER
# ============================================================

AUTH_USER_MODEL = "accounts.User"


# ============================================================
#                  PASSWORD VALIDATION
# ============================================================

AUTH_PASSWORD_VALIDATORS = [
    {
        "NAME": "django.contrib.auth.password_validation.UserAttributeSimilarityValidator",
    },
    {
        "NAME": "django.contrib.auth.password_validation.MinimumLengthValidator",
    },
    {
        "NAME": "django.contrib.auth.password_validation.CommonPasswordValidator",
    },
    {
        "NAME": "django.contrib.auth.password_validation.NumericPasswordValidator",
    },
]


# ============================================================
#                  INTERNATIONALIZATION
# ============================================================

LANGUAGE_CODE = "en-us"

TIME_ZONE = "Asia/Kolkata"

USE_I18N = True

USE_TZ = True


# ============================================================
#                     STATIC FILES
# ============================================================

STATIC_URL = "/static/"

STATIC_ROOT = BASE_DIR / "staticfiles"


# ============================================================
#                      MEDIA FILES
# ============================================================

MEDIA_URL = "/media/"

MEDIA_ROOT = BASE_DIR / "media"


# ============================================================
#                     BACKUP STORAGE
# ============================================================

# Keep private backups outside the public media directory.

BACKUP_ROOT = BASE_DIR / "private_backups"


# ============================================================
#                    DEFAULT PRIMARY KEY
# ============================================================

DEFAULT_AUTO_FIELD = "django.db.models.BigAutoField"


# ============================================================
#                     DRF CONFIGURATION
# ============================================================

CACHE_URL = config("CACHE_URL", default="")
CACHES = {
    "default": {
        "BACKEND": (
            "django.core.cache.backends.redis.RedisCache"
            if CACHE_URL
            else "django.core.cache.backends.locmem.LocMemCache"
        ),
        "LOCATION": CACHE_URL or "retail-local",
        "KEY_PREFIX": "retail-psms",
    }
}
DASHBOARD_CACHE_SECONDS = config("DASHBOARD_CACHE_SECONDS", default=10, cast=int)
INVOICE_OCR_QUEUE = config("INVOICE_OCR_QUEUE", default="local" if DEBUG else "celery")
if INVOICE_OCR_QUEUE not in ("local", "celery"):
    raise ValueError("INVOICE_OCR_QUEUE must be local or celery")

if config("TRUST_TLS_PROXY", default=False, cast=bool):
    SECURE_PROXY_SSL_HEADER = ("HTTP_X_FORWARDED_PROTO", "https")

REST_FRAMEWORK = {
    "NUM_PROXIES": config("API_PROXY_COUNT", default=0, cast=int),
    "DEFAULT_THROTTLE_CLASSES": (
        "rest_framework.throttling.AnonRateThrottle",
        "config.throttles.AccountRateThrottle",
        "rest_framework.throttling.ScopedRateThrottle",
    ),
    "DEFAULT_THROTTLE_RATES": {
        "anon": config("API_ANON_RATE", default="120/min"),
        "user": config("API_USER_RATE", default="600/min"),
        # These limits apply to views with a matching throttle_scope.
        "auth_login": "10/min",
        "auth_otp": "5/min",
        "auth_password_reset": "3/hour",
        "auth_password_setup": "5/min",
    },
    "DEFAULT_AUTHENTICATION_CLASSES": (
        "accounts.authentication.CustomJWTAuthentication",
    ),
    "DEFAULT_PERMISSION_CLASSES": ("rest_framework.permissions.IsAuthenticated",),
    "DEFAULT_PAGINATION_CLASS": ("config.pagination.TablePagination"),
    "PAGE_SIZE": 20,
}


# ============================================================
#                     JWT CONFIGURATION
# ============================================================

SIMPLE_JWT = {
    "ACCESS_TOKEN_LIFETIME": timedelta(minutes=15),
    "REFRESH_TOKEN_LIFETIME": timedelta(days=7),
    "ROTATE_REFRESH_TOKENS": True,
    "BLACKLIST_AFTER_ROTATION": True,
    "ALGORITHM": "HS256",
    "SIGNING_KEY": SECRET_KEY,
    "AUTH_HEADER_TYPES": ("Bearer",),
    "USER_ID_FIELD": "id",
    "USER_ID_CLAIM": "user_id",
    "AUTH_TOKEN_CLASSES": ("rest_framework_simplejwt.tokens.AccessToken",),
    "SLIDING_TOKEN_REFRESH_EXP_CLAIM": "refresh_exp",
    "UPDATE_LAST_LOGIN": True,
}


# ============================================================
#                 DYNAMIC EMAIL CONFIGURATION
# ============================================================

DEFAULT_FROM_EMAIL = config("DEFAULT_FROM_EMAIL", default="noreply@example.com")

PASSWORD_SETUP_URL = config(
    "PASSWORD_SETUP_URL",
    default="http://localhost:5173/set-password",
)

PASSWORD_RESET_URL = config(
    "PASSWORD_RESET_URL",
    default="http://localhost:5173/reset-password",
)

SMTP_ENCRYPTION_KEY = config("SMTP_ENCRYPTION_KEY")


# ============================================================
#                  PRODUCTION SECURITY
# ============================================================

if not DEBUG:

    SECURE_SSL_REDIRECT = True

    SESSION_COOKIE_SECURE = True

    CSRF_COOKIE_SECURE = True

    SECURE_CONTENT_TYPE_NOSNIFF = True

    SECURE_BROWSER_XSS_FILTER = True

    X_FRAME_OPTIONS = "DENY"

    SECURE_HSTS_SECONDS = 31536000

    SECURE_HSTS_INCLUDE_SUBDOMAINS = True

    SECURE_HSTS_PRELOAD = True


# =====================================================
# CELERY CONFIGURATION
# =====================================================

CELERY_BROKER_URL = config("CELERY_BROKER_URL", default="redis://127.0.0.1:6379/0")

CELERY_RESULT_BACKEND = config(
    "CELERY_RESULT_BACKEND", default="redis://127.0.0.1:6379/1"
)

CELERY_ACCEPT_CONTENT = ["json"]

CELERY_TASK_SERIALIZER = "json"

CELERY_RESULT_SERIALIZER = "json"

CELERY_TIMEZONE = "Asia/Kolkata"

CELERY_ENABLE_UTC = True

# Check the saved backup schedule without restarting Beat when it changes.
CELERY_BEAT_SCHEDULE = {
    "branch-reports": {"task": "inventory.tasks.send_branch_reports", "schedule": 3600.0},
    "subscription-pauses": {
        "task": "subscriptions.tasks.update_subscription_pauses",
        "schedule": 60.0,
    },
    "daily-branch-checks": {
        "task": "inventory.tasks.daily_branch_checks",
        "schedule": 3600.0,
    },
    "inventory-expiry-alerts": {
        "task": "inventory.tasks.check_batch_expiry",
        "schedule": 3600.0,
        "options": {"expires": 3600},
    },
    "recurring-retailer-expenses": {
        "task": "expenses.tasks.generate_recurring_expenses",
        "schedule": 3600.0,
    },
    "retailer-settings-backups": {
        "task": "settings.tasks.run_settings_backups",
        "schedule": 60.0,
    },
    "notification-delivery": {
        "task": "notifications.tasks.deliver_notifications",
        "schedule": 60.0,
    },
    "check-expiring-subscriptions": {
        "task": "notifications.tasks.notify_expiring_subscriptions",
        "schedule": 3600.0,
        "options": {"expires": 3600},
    },
    "check-platform-backup-schedule": {
        "task": "backups.tasks.execute_scheduled_backup",
        "schedule": 60.0,
        "options": {"expires": 60},
    },
}

# Production requires HTTPS. Local HTTP testing requires DEBUG and an explicit private IP.
INVOICE_UPLOAD_ORIGIN = config("INVOICE_UPLOAD_ORIGIN", default="").rstrip("/")
OPENAI_API_KEY = config("OPENAI_API_KEY", default="")
INVOICE_VISION_MODEL = config("INVOICE_VISION_MODEL", default="gpt-4.1-mini")

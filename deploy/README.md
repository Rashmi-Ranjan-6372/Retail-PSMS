# Retail PSMS API and invoice workers

Development uses the existing Django server, process-local cache and a bounded
two-thread OCR pool when DEBUG is enabled. Restart the API and any standalone
run_phone_uploads process after updating. A server restart can interrupt local
jobs. Start another scan if a pending job expires.

## Single-host Linux deployment

The two Gunicorn services share the same Backend directory, database and media.
Keep ports 8101 and 8102 on loopback. SQLite still serializes writes. Benchmark
stock updates and plan a separate PostgreSQL migration before heavy production
traffic. Do not put SQLite on a network share.

1. Deploy the repository under /srv/retail with a retail service account.
   Use a Linux virtual environment in /srv/retail/venv with deploy/requirements.txt.
   Provision Redis on a private interface, Tesseract with English data, Poppler,
   Nginx, and a TLS certificate. Give the service user access to the existing
   database and file storage. Keep backend credentials outside the web root.
2. Keep the existing application settings and secrets. Create a protected
   /etc/retail/runtime.env shared by the API and Celery services. Replace the
   example hosts and use dedicated Redis databases. Restrict Redis to trusted
   processes. Django's Redis cache serializes Python objects.

   ```dotenv
   DEBUG=False
   ALLOWED_HOSTS=api.example.com
   CORS_ALLOWED_ORIGINS=https://shop.example.com
   INVOICE_UPLOAD_ORIGIN=https://api.example.com
   TRUST_TLS_PROXY=True
   API_PROXY_COUNT=1
   API_ANON_RATE=120/min
   API_USER_RATE=600/min
   DASHBOARD_CACHE_SECONDS=10
   CACHE_URL=redis://127.0.0.1:6379/2
   CELERY_BROKER_URL=redis://127.0.0.1:6379/0
   CELERY_RESULT_BACKEND=redis://127.0.0.1:6379/1
   INVOICE_OCR_QUEUE=celery
   ```

3. Set the web build's VITE_API_BASE_URL to https://api.example.com. Replace
   api.example.com and the certificate paths in retail-api.conf. Install that
   file in the Nginx http context, for example under /etc/nginx/conf.d/.
   Trust the forwarded headers only behind the configured proxy, which replaces
   both headers. Retain the existing frontend and static file hosting.
4. Install both .service files under /etc/systemd/system/ and run

   ```sh
   sudo systemctl daemon-reload
   sudo systemctl enable --now retail-ocr retail-api@8101 retail-api@8102
   sudo nginx -t && sudo systemctl reload nginx
   ```

   Keep ordinary Celery workers and the existing single beat scheduler separate.
   Only the dedicated worker should consume the ocr queue. Each task carries
   the scan ID. The worker reads the files from the same database.

5. In staging check both upstreams through the proxy, then stop each one in
   turn and verify read availability. Check signed uploads return 202, then poll
   from the desktop for results. Test 429 responses and Retry-After with low
   staging limits. DRF's cache-based throttling is approximate under concurrency.
   Redis availability is required for distributed throttling. Monitor Redis,
   OCR queue depth, response latency, errors and database locks before scaling.

Dashboard data expires after 10 seconds by default. Successful authenticated
retailer writes invalidate that retailer's dashboard. Background changes may
take up to the TTL to appear. Set DASHBOARD_CACHE_SECONDS=0 to disable caching.

Custom collection endpoints using config.pagination return at most 100 entries
on an implicit first page. Large implicit responses include auto_paginated,
page, pages, count and page_size. Pass page and page_size (1 to 100) explicitly
for list screens. Legacy web consumers assemble all pages for complete lists.
DRF generic lists keep their results and next fields. Report totals may still
require processing the full filtered data set.

## Service availability

Deploy the Django health endpoint before the frontend. Check that the configured API responds to
`GET /health/` with HTTP 200 and `{"status":"ok"}`. Keep the frontend available separately.

For scheduled maintenance, set `MAINTENANCE_MODE=True` in the Django environment and restart
all API workers. Django returns HTTP 503 with `{"code":"maintenance"}`, including for health
checks and admin requests. Keep the proxy forwarding these responses during maintenance.
This does not pause background jobs. To reopen, set the flag to `False`, restart the workers,
and verify the health endpoint. The flag defaults to off.

# Phase 10 — Render deployment and release operations

GreeLooker runs in one Git repository. The Render Blueprint adds a static site
with SPA rewrites, a Node web service, a private Python inference service with
a persistent model disk, and paid PostgreSQL 18. Singapore is selected for the
India-only shop. Review the current Render plan costs before creating resources.

## First deployment

1. Commit the verified Phase 0–10 changes to the main repository. Create a
   Blueprint in the Render dashboard from the root render.yaml. Use the existing
   service configuration if those services already exist. Review the resource
   names, paid plans and region before confirming creation.
2. Enter the actual public frontend HTTPS origin in CORS_ORIGIN on the API
   service. The static site's VITE_API_URL must be the API's HTTPS URL followed
   by /api. Set the same approved Google OAuth web client ID on frontend and
   backend, and configure the actual monitored privacy/support address in
   VITE_PRIVACY_CONTACT and PRIVACY_CONTACT. Static site environment changes
   require a rebuild.
3. Render generates JWT_SECRET and the private AI token. Use new credentials
   for deployment and rotate any credentials exposed in earlier exports.
   Do not copy the old database password or JWT secret. The API pre-deploy
   command applies migrations 001–012 transactionally, with an advisory lock.
4. Configure the merchant's verified credentials and approved policies before
   enabling checkout. Configure actual shipping PIN codes and stock through
   the admin dashboard. Payment and SMS flags start disabled; the product
   continues to support recommendations and care during staged verification.
5. The private AI service has no public endpoint. Its model disk stores
   versioned, evaluated weights. Enable AI_LEARNING_WORKER_ENABLED only after
   the privacy notice and consent flow have been approved for publication,
   the training role has been configured, and the preflight is successful.
6. Confirm the application in a staging environment, run the preflight from
   a Render API shell and check the launch acceptance list below.

    node backend/scripts/launch-preflight.js

The preflight outputs only named checks and their status. It checks production
mode, migrated encrypted database connection, local model readiness,
configuration of live merchant/notification providers, configured inventory
and delivery, admin presence, privacy contact and Google configuration.
It does not charge a payment, send a message or assert that providers have
approved this business. The actual live-provider checks below are separate.

## Database TLS and recovery

Render uses a self-signed certificate for private PostgreSQL endpoints. The
Blueprint opts into TLS without certificate verification only when the process
is running on Render and the database URL matches a Render private hostname.
External database access is disabled through the Blueprint's IP allowlist.
For deployments that require full certificate and host verification, supply an
external managed-Postgres URL and DB_SSL_MODE=verify-full, with an appropriately
restricted network allowlist and the provider CA file when required. Never add
URL SSL options, which can override the explicit driver settings.

The default portable deployment uses verified TLS. Production plaintext
connections are rejected. The database pool is bounded, and request and
migration queries have timeouts. PostgreSQL-backed rate limiting is enabled in the
Blueprint for general, auth, webhook and plant identification requests. Rate
limit keys are HMACs rather than stored client IPs.

Render's paid PostgreSQL provides continuous backups with a plan-dependent
recovery window. Test recovery into a separate instance and verify the data
before switching application traffic. Record the recovery timestamp and
duration. Never restore over the active database.

Use the supplied logical backup script for additional protected retention.
Configure libpq tools of the same PostgreSQL major version and the database
environment, then provide an encrypted, access-controlled destination:

    GL_BACKUP_DIR=/protected/greelooker-backups node backend/scripts/backup.js

The script creates a restricted custom-format archive, validates its table of
contents and atomically renames it. Store backup files off the application host
under the business's retention policy. Restore drills should target a new
database using pg_restore, then rerun the migration, inspect key row counts
and complete the application smoke tests. Configure automated Render point-in-
time backups and off-host retention before go-live.

## Authentication and provider setup

* Configure Google Identity Services authorized JavaScript origins to include
  the actual frontend URL. Existing Google users match their verified subject.
  A matching email alone cannot link accounts. Publish the approved consent
  screen and verify sign-in in a real browser.
* Configure the approved Razorpay live key ID, key secret and separate webhook
  secret in the API environment; add the HTTPS API endpoint
  /api/orders/webhook. Enable RAZORPAY_ENABLED only when merchant approval,
  inventory and delivery configuration are complete. Verify a real authorized
  low-value order, settlement, capture, cancellation/refund as applicable and
  signed webhook delivery through the merchant's test and live dashboards.
* Configure NOTIFICATIONS_ENABLED, NOTIFICATIONS_ORIGIN, a distinct
  NOTIFICATIONS_ENCRYPTION_KEY (64 hexadecimal digits), MSG91_AUTH_KEY,
  MSG91_WEBHOOK_SECRET and the approved five template IDs from the Phase 8
  instructions. Verify the approved reset message, contact code,
  order update and reminder with an authorized handset. Confirm delivery
  report status in GreeLooker. Never submit production credentials to chat.

## AI operations and privacy

No external AI service is configured or called. The bundled recommendation
ranker, retrieval index and eight-species vision artifact load locally. A
failed or unavailable model returns the tested rules fallback or an explicit
unknown/unavailable identification response. Model health exposes only status
and versions on the private network. The three-species expansion candidate failed the unsupported-image release gate. Independent Indian photo validation and
broader species coverage remain tracked in the product backlog.

Optional learning starts off for every account. Consent is recorded with a
notice version and can be withdrawn from Settings. Future exports exclude
unconsented accounts and exposures before the current opt-in. The production
worker uses an ephemeral export, runs local user-disjoint evaluation and
publishes only a qualifying artifact. Insufficient/rejected datasets retain
the prior artifact. Previously trained aggregate weights are not automatically
reversed. Restrict access to exports and model directories; no images are
included in feedback exports. When enabling training, provide a dedicated
PostgreSQL role with SELECT on the recommendation, event, outcome, consent and
user identifier tables required by the exporter; pass its internal URL to the
AI service. It does not need application write privileges.

The privacy notice covers data actually handled by GreeLooker. The business
must provide its identity, contact, retention and deletion procedures, approved
commercial terms, return/refund and shipping policy, and review the published
notice for applicable Indian requirements, including language availability,
before public launch.

## Monitoring and change management

Use Render service logs and metrics, plus an external uptime monitor for the
public API /health/ready and the static frontend. Alert on repeated 5xx,
slow requests, unavailable services, DB connection usage, disk space and
provider failure/uncertain-delivery counts. The request ID is returned in
X-Request-ID and logged with route pattern, status and elapsed time. Request
bodies, query strings, tokens and arbitrary URLs are excluded. Monitor the
admin dashboard for orders in payment review and failed/uncertain SMS jobs.
Forward operational alerts to an actual monitored team channel.

Run the full CI check for every release. Roll back by redeploying a known
working build that supports the current migrations. A schema rollback is a
separate recovery operation; use a restored isolated backup and validate before
traffic cutover. The migrations are forward-only and transactional.

## Acceptance checks

- [ ] Render Blueprint created and actual HTTPS domains set.
- [ ] Production secrets rotated and service origins verified.
- [ ] Managed DB recovery drill completed.
- [ ] Actual stock, approved prices and delivery PIN rates entered.
- [ ] Live Razorpay and MSG91 tests completed with authorized merchant accounts.
- [ ] Google sign-in and consent screen approved.
- [ ] Business identity, support/privacy contact and commercial policies supplied and approved.
- [ ] Local AI private service health, latency and resource usage reviewed on Render.
- [ ] Public device/accessibility smoke tests completed against deployed URLs.

Automated tests use disposable data and simulated payment and SMS transport.
They do not represent provider approval or payment settlement.

## References

- Render Blueprint reference: https://render.com/docs/blueprint-spec
- Render private network: https://render.com/docs/private-network
- Render PostgreSQL TLS: https://render.com/docs/postgresql-creating-connecting
- Render backup and recovery: https://render.com/docs/postgresql-backups
- Google Identity Services setup: https://developers.google.com/identity/gsi/web/guides/get-google-api-clientid
- Razorpay integration: https://razorpay.com/docs/payments/payment-gateway/quick-integration/integration-steps
- India DPDP Act 2023: https://www.meity.gov.in/static/uploads/2024/02/Digital-Personal-Data-Protection-Act-2023.pdf
- India DPDP Rules 2025: https://www.meity.gov.in/static/uploads/2025/11/53450e6e5dc0bfa85ebd78686cadad39.pdf

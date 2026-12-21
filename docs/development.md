# Development and debugging

## Reproducible setup

Use Node 24, npm 11 and the root `package-lock.json`. All commands in the root
README work on Windows and Linux. Add dependencies to their owner with
`npm install <package> --workspace @greelooker/frontend` or
`npm install <package> --workspace @greelooker/backend`; shared tooling is installed
at the root. AI will manage its own Python dependencies when implemented.

## Locate a bug

1. Reproduce it and record the browser URL, API request/response and input.
2. Use the architecture feature table to find the screen and matching API module.
3. For request failures, follow route -> validation/auth middleware -> controller -> database or feature logic.
4. Add a focused regression test for the behavior being fixed, then run `npm run check`.
5. Keep user-visible changes separate from structural cleanup and request approval for product decisions.

The API health endpoint is `GET /`. It confirms the HTTP process is alive, not
database readiness. Existing DB configuration and production limitations are
listed in the backlog.

## What the checks mean

- Backend tests use real Express HTTP listeners, middleware, validators and controllers with a substituted database boundary. They never write to the developer database.
- Path tests exercise environment loading and schema lookup from different working directories. The migration runner receives a fake pool; it does not execute SQL against Postgres.
- Workspace tests verify imports and asset paths with exact case, and preserve registered browser URLs and guards.
- Vite's production build checks the complete frontend import graph.
- Chromium tests exercise real Accessories/Gifting desktop and mobile pages: checkbox selection, section expansion, clear/apply actions, price presets, sorting controls and price-input focus across updates.
- These checks do not cover live Postgres, checkout/payment, auth-provider integration or full application E2E behavior.

Lint now requires zero findings across frontend, backend and tooling. The shop
refactor removed all 48 remaining findings and the temporary baseline. Keep
filter components at module scope: declaring them during a parent's render
causes React to remount their DOM on updates and can drop input focus.

Install the test browser once with `npm run test:install` from the root. On Linux,
use `npm exec --workspace @greelooker/frontend -- playwright install --with-deps chromium`
if system dependencies are needed; CI runs this step on both platforms. Run
`npm test` for the full suite or `npm test --workspace @greelooker/frontend` for
browser tests alone. Tests start an isolated Vite server on port 4175 and fail
if that port is occupied. External images/fonts/Google scripts/API calls are
blocked so the shop tests need no credentials, network services or database.

Playwright runs desktop (1440px) and mobile (390px) projects. The two mobile
price-typing cases are intentionally skipped because the existing mobile UI
has price presets rather than text inputs. Failure screenshots and traces are
saved to ignored `frontend/test-results/`; use Playwright's trace viewer to
inspect a failure. UI markup and style comparisons against the previous code
were also captured as separate patch-verification artifacts.

## Plant assistant

The floating assistant and `/chatbot` share a provider and the authenticated
`POST /api/chat` endpoint. History and the guided recommendation step are stored
in session storage per user, so they survive navigation and refresh in the same
tab. Logging out clears that user's history. Guests see a login link.

Intent matching and recommendations use the existing rule engine. Chat tests
cover guided answers, cancellation, shortened plant names, desktop and mobile
navigation, and adding a recommendation to My Plants. Browser tests mock the API.

## Environment and database

- Frontend values live in `frontend/.env`; API values live in `backend/.env`.
- A shell/deployment variable overrides a backend `.env` value.
- Tests deliberately skip `.env` loading.
- Never copy the backend environment into the frontend or commit real environment files.
- `npm run db:migrate` targets the configured database. Versioned migrations and the catalog import run atomically once; back up the database and apply before deploying Phase 2.
- Set `NODE_ENV=production` in an actual API deployment. Local configuration has been preserved rather than silently switched to production.
- Production startup requires a JWT secret of at least 32 characters and explicit HTTPS origins in `CORS_ORIGIN`. Generate a random secret and store it in the deployment secret manager.
- Set `TRUST_PROXY_HOPS` to the number of trusted reverse proxies only after confirming the deployment network. It defaults to `0` for direct connections. Incorrect values can allow spoofed client IPs or shared rate limits.
- Reset links are returned only in explicit development mode. Production requires a real delivery provider before password recovery works. Tokens are never logged.
- Rotate any previously exposed database password and JWT secret at their source, update deployment secrets, and restart the API. JWT rotation invalidates existing sessions. Git history may still contain previously committed configuration.

## Migration history and rollback

The migration preserves current working files, including uncommitted chatbot
changes. The main repository retains its original frontend Git history. The
original `greelooker-backend` sibling remains untouched, including its Git history
and uncommitted files. It is a recovery source, not the active backend.

Use the separately delivered migration instructions for backup locations, the
sanitized patch baseline and verified patch commands. Backups include local
environment files and must remain private. The patch excludes these files.
Removing the old root `.env` from tracking does not erase its historical commits.

## Commerce operations (Phase 8)

Apply `npm run db:migrate` before starting the updated API. The migration carries
over the 28 Accessories and Gifting products and existing displayed prices. It
starts every product with zero stock and creates no shipping rates. Historical
orders are retained with `legacy_unverified` status.

Use the operator command from the repository root, using the deployment database
connection for the intended environment. Amounts are in integer paise. Configure
tax-inclusive sale prices and actual delivery charges before opening checkout.

- `node backend/scripts/commerce.js list` lists SKUs, prices, on-hand and reserved stock.
- `node backend/scripts/commerce.js stock accessories 1 12 "Warehouse count"`
  sets the physical on-hand total (including reservations) and logs the change.
  The quantity and reason here are examples; replace them with verified stock.
- `node backend/scripts/commerce.js price gifting 1 69900` sets the sale price
  and removes the previous comparison price.
- `node backend/scripts/commerce.js shipping 411001 5000` configures a serviceable
  PIN and its delivery charge. These are example values, not an actual rate.
- `node backend/scripts/commerce.js shipping-disable 411001` stops new quotes for that PIN.
- `node backend/scripts/commerce.js orders` lists recent order states.
- `node backend/scripts/commerce.js order 123` displays the delivery address,
  line items, gift messages and payment references for an authorized operator.
- `node backend/scripts/commerce.js fulfil 123 shipped` then
  `node backend/scripts/commerce.js fulfil 123 delivered` advances a captured
  live order. Test-mode orders cannot be fulfilled through this command.
- `node backend/scripts/commerce.js reconcile` runs one reconciliation cycle,
  or append an order ID to query that order. Review any payment_review status
  in the Razorpay dashboard before processing or adjusting inventory. After the
  provider confirms there is no outstanding charge,
  `node backend/scripts/commerce.js resolve-review 123` safely closes the review.

### Razorpay setup

Keep `RAZORPAY_ENABLED=false` until the merchant account, prices, stock and
shipping zones are configured. In a separate staging database, set
`RAZORPAY_KEY_ID` to the merchant test key, `RAZORPAY_KEY_SECRET` and
`RAZORPAY_WEBHOOK_SECRET` to separate server-only secrets, then enable
`RAZORPAY_ENABLED=true`. Never place the API secret or webhook secret in the
frontend environment. Test-mode orders are labelled and cannot be fulfilled.

In the Razorpay Dashboard configure automatic capture and a webhook pointing at
the public HTTPS API URL `/api/orders/webhook`. Subscribe to
`payment.captured`, `order.paid`, `refund.created`, `refund.processed` and
`refund.failed`. Verify the test checkout and webhook in staging before
configuring live-mode credentials and a separate production database. The
frontend loads Razorpay's hosted payment UI, so GreeLooker never collects card
or UPI payment credentials.

The API recalculates totals and verifies stock in a DB transaction. One mixed
cart reserves inventory for 30 minutes. The backend uses the verified captured
payment to commit stock and mark the order paid. A cancelled or expired order
releases its reservation; an associated later capture initiates an idempotent
full refund. The API process reconciles payment state every 30 seconds while
payments are enabled. Run at least one API process continuously, monitor
reconciliation errors and subscribe to signed webhooks. Refunds are reported
as pending until processed. Do not fulfil pending, expired, cancelled,
refund-pending, refunded, review or legacy orders.

The included live-database integration test uses a simulated Razorpay transport
and does not charge a real account. Run it only against a disposable database
after migration, with NODE_ENV=test and PHASE2_DISPOSABLE_DB=yes:

`node backend/scripts/verify-commerce.js`

Official integration references:
- https://razorpay.com/docs/api/orders/create
- https://razorpay.com/docs/webhooks
- https://razorpay.com/docs/api/refunds/create-normal

## Administration and notifications (remaining Phase 8)

Apply migrations 007 and 008 with `npm run db:migrate` before deploying the
updated API. Existing users remain customers by default. No account is
automatically granted administrative access.

### Admin access and operations

A trusted operator with database access can grant a particular existing account:

`node backend/scripts/admin-role.js USER_ID admin`

Use the actual user ID of the authorized operator. The role change revokes the
account's previous sessions. Sign in again and open `/admin` or the Admin
dashboard link in Settings. To revoke the role, use the same command with
`customer`. The server checks the current database role and session version
on protected requests. There is no public role-changing endpoint.

The dashboard supports inventory counts, prices, listing status, PIN-code
delivery rates, order details and fulfilment, payment reconciliation, commercial
and gifting enquiry statuses, and delivery-job monitoring. Inventory and delivery
edits use the loaded database version to reject stale changes. Stock cannot be
reduced below active reservations. Sensitive delivery payloads, reset tokens and
verification codes are excluded from admin responses. Stock, shipping, order,
enquiry and role changes create audit records.

### SMS delivery configuration

The initial external delivery adapter uses MSG91's SMS Flow API and India
DLT-approved templates. The integration stays disabled until the merchant
account and templates are configured. In-app order notifications and opted-in
daily/weekly care notifications work with SMS disabled.

Set these server-only variables in the deployment environment or backend/.env:

- `NOTIFICATIONS_ENABLED=true`
- `NOTIFICATIONS_PROVIDER=msg91`
- `NOTIFICATIONS_ORIGIN` is the approved HTTPS frontend origin, such as your
  deployed GreeLooker website.
- `NOTIFICATIONS_ENCRYPTION_KEY` is a randomly generated 32-byte hexadecimal
  key. Generate it with `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`
  and store it as a secret. Keep it stable while queued jobs and delivery reports
  remain in flight.
- `MSG91_AUTH_KEY` is the account's server API key.
- `MSG91_WEBHOOK_SECRET` is a separate random secret of at least 32 characters.
- Configure the five MSG91 template IDs using the approved sender and exact
  DLT content. The variable names must match the following contract.

| Environment variable | Template variables |
| --- | --- |
| MSG91_RESET_TEMPLATE | TOKEN |
| MSG91_VERIFY_TEMPLATE | CODE |
| MSG91_ORDER_TEMPLATE | ORDER, STATUS |
| MSG91_WATER_TEMPLATE | COUNT |
| MSG91_WEEKLY_TEMPLATE | TOTAL, DUE |

The reset template must contain the registered, approved frontend
`/reset-password?token=##TOKEN##` URL with the token variable in the URL.
The application supplies a URL-safe, 32-character one-time token. Configure
the same approved origin as NOTIFICATIONS_ORIGIN. The verification template
uses a six-digit code. Order status values are Confirmed, Shipped, Delivered
and Refunded. Watering and weekly templates use numeric plant counts. Register
the actual branded template content and URL with the merchant's DLT setup and
map each approved template into the MSG91 account. These are implementation
contracts, not pre-approved sender templates.

In MSG91's new SMS webhook configuration, set the public HTTPS endpoint to
`/api/notifications/webhook`, configure On Report Received, and use a JSON
payload with requestId, CRQID, telNum and status. Set the custom header
`x-greelooker-notification-secret` to the same MSG91_WEBHOOK_SECRET.
Delivery status is recorded only for matching request/correlation IDs and
the recipient fingerprint. The provider's accepted response and actual
delivery report are separate states.

### Notification behaviour and security

Users can verify their current Indian mobile number or verify a new number
before changing it. A phone change invalidates existing login sessions. Password
resets queue a short-lived, one-time link to the registered password account,
consume it atomically and revoke all prior sessions. Public reset requests retain
a generic response. Explicit local development with SMS disabled retains the
development reset link for testing only.

Users opt into daily due-watering alerts and weekly collection summaries through
Settings. The scheduler runs from 09:00 IST, with the weekly summary on Sunday.
Messages are derived from current watering schedules and deduplicated per user
and day. Order confirmations, shipment, delivery and processed refund events
appear in the in-app inbox for live orders. SMS order updates use the verified
account number and the saved preference. Test-mode orders do not send external
messages. Unsupported fertiliser, seasonal and promotional toggles have been
removed until their underlying features are implemented.

The API process schedules reminders every five minutes and processes delivery
jobs every ten seconds. Jobs are claimed using database row locks, with encrypted
payloads and message expiration. Definite rate-limit responses retry using
bounded backoff. Unknown transport outcomes are recorded as uncertain and await
provider reports or operator investigation. Accepted messages await delivery
reports. Secret payloads are removed after processing and never displayed in
administration. Monitor failed and uncertain jobs in the dashboard and MSG91
delivery logs.

The integration check uses an actual disposable PostgreSQL database and a
simulated messaging transport. It exercises authorization, inventory version
conflicts, phone verification, password resets, delivery webhooks, notification
ownership, daily deduplication, payment and fulfilment notifications, provider
errors and preference persistence.

Test command after migration with NODE_ENV=test and PHASE2_DISPOSABLE_DB=yes:

`node backend/scripts/verify-admin-notifications.js`

Before enabling live SMS, confirm the provider choice, complete the sender and
template approvals, and verify a message and delivery report using your own
authorized test number. No merchant credentials or real SMS delivery are
included in the automated test.

Provider documentation:
- https://docs.msg91.com/sms/send-sms
- https://msg91.com/help/webhook-new/how-to-receive-sms-delivery-reports-via-webhook-new
- https://msg91.com/en/help/dlt-registration-in-india/step-by-step-guide-to-implement-dlt-in-sms

## Phase 9: plant collection and care

Apply migration 009 before deploying the updated application. Each collection entry has its own nickname, notes, location, revision and care history. Adding an identical species and nickname in the same room requires explicit confirmation. A species can have multiple independent collection entries.

Watering uses the verified catalog interval by default; it can be customised or disabled. Fertilising, misting, rotating and repotting can be recorded at any time and each has an optional user-defined interval. The due date is calculated from the most recent matching care action, or the schedule start if there are no entries. Editing or deleting past care recalculates due dates. Schedule status describes timing, and the application does not infer plant health from task completion.

Care history is paginated by timestamp and ID. Plant edits and care-log changes use revision checks. Task completion uses due-date validation and idempotency keys. The reminder worker uses the same schedule view and skips plants marked as deceased; additional care reminders are opt-in in-app notifications.

To exercise the complete care API, migrate a disposable PostgreSQL database and run the following with the test database connection and JWT secret configured:

    NODE_ENV=test PHASE2_DISPOSABLE_DB=yes node backend/scripts/verify-care.js

The frontend browser tests cover individual plant addition, duplicate confirmation, optional schedules and care history editing. Run npm run check for lint, API unit tests, browser tests and the production build.

## Phase 10 engineering and operations

See production-launch.md for Render configuration, managed database recovery,
provider activation, privacy and operational acceptance checks. The application
provides process and database readiness endpoints, structured request logs,
cross-instance PostgreSQL-backed rate limits, optional consent-gated AI
learning, and generated API documentation in openapi.json. Validate the OpenAPI
document with node backend/scripts/generate-openapi.js --check.

Database migrations 010–012 cover query indexes, versioned consent and shared
rate limits. Deploy the migrations before starting the updated backend. The
Render-specific TLS mode is explicitly limited to Render internal database
hosts; other production database connections verify the server certificate.

## Free local full-stack mode

Use Docker Desktop and the existing Node.js installation to run the complete
application on your machine, without provisioning external infrastructure.

From the repository root:

```sh
npm run local
npm run local:verify
```

Open http://localhost:8080. The frontend is built with the same production
assets, while the backend runs in local development mode on a private
container network. PostgreSQL data and learned model artifacts are stored in
named local Docker volumes. The startup command creates separate random local
secrets in ignored deploy/.env.local; keep this file with the database volume.
The existing frontend and backend .env files are never used by this stack.

The API, database, inference service and consent-gated feedback worker have
no external network access. Google login, real payments and SMS delivery are
disabled in this mode. Existing provider integration tests simulate Razorpay
and MSG91 traffic using a uniquely named, separate disposable database.
The verification command also checks the actual local recommendation model,
photo identification, unknown rejection, care and notification preferences.
No cloud service is created and no transaction or SMS is charged.

```sh
npm run local -- status
npm run local -- logs
npm run local -- stop
```

Stopping preserves both named volumes. Start Docker Desktop and run
npm run local again to resume development. Do not remove the database volume
unless you intend to delete the application's local data.

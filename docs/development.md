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

## Environment and database

- Frontend values live in `frontend/.env`; API values live in `backend/.env`.
- A shell/deployment variable overrides a backend `.env` value.
- Tests deliberately skip `.env` loading.
- Never copy the backend environment into the frontend or commit real environment files.
- `npm run db:migrate` targets the configured database and also reapplies seed values. Run it deliberately, not as a generic smoke test.
- Set `NODE_ENV=production` in an actual API deployment. Local configuration has been preserved rather than silently switched to production.

## Migration history and rollback

The migration preserves current working files, including uncommitted chatbot
changes. The main repository retains its original frontend Git history. The
original `greelooker-backend` sibling remains untouched, including its Git history
and uncommitted files. It is a recovery source, not the active backend.

Use the separately delivered migration instructions for backup locations, the
sanitized patch baseline and verified patch commands. Backups include local
environment files and must remain private. The patch excludes these files.
Removing the old root `.env` from tracking does not erase its historical commits.

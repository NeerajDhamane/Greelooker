# GreeLooker

Plant discovery, shopping and care in one repository. React/Vite lives in
`frontend/`, Express/Postgres in `backend/`, and `ai/` reserves the future Python
service. The current recommendation engine and chatbot are rule based.

## Local development

Use Node 24 and npm 11 (`.nvmrc` and `package.json` document the supported versions).
Run commands from this repository root:

```sh
npm ci
```

On a fresh checkout, copy `frontend/.env.example` to `frontend/.env` and
`backend/.env.example` to `backend/.env`, then fill in your local settings.
Existing local environments were preserved during the migration. Environment
files are ignored; never put backend secrets in a `VITE_` variable.

```sh
npm run dev
```

This starts the frontend at `http://localhost:5173` and API at
`http://localhost:5000` by default. Ctrl+C stops both processes. Postgres must
already be running for data-backed requests. AI is not required to start the app.

| Command | Purpose |
| --- | --- |
| `npm run dev:frontend` | Start only Vite |
| `npm run dev:backend` | Start only the API watcher |
| `npm run build` | Produce `frontend/dist` |
| `npm run preview` | Preview the frontend build locally |
| `npm start` | Start the API without a watcher |
| `npm run db:migrate` | Explicitly apply the existing schema/seed to the configured DB |
| `npm run test:install` | Install Chromium once for the browser tests |
| `npm test` | API/path/import checks and desktop/mobile shop browser tests |
| `npm run lint` | Strict lint; requires zero findings |
| `npm run check` | Strict lint, all tests and frontend production build |

Before running tests for the first time (or after updating Playwright), run
`npm run test:install`. On Linux, install browser system dependencies with
`npm exec --workspace @greelooker/frontend -- playwright install --with-deps chromium`.
Browser tests use their own frontend server on port 4175 and do not require the API or Postgres.

`db:migrate` is deliberately separate from installation and startup: the current
schema script also upserts catalog seed rows and can overwrite manual catalog
edits. Check the target database before running it.

## Working on the product

- [Architecture and feature locations](docs/architecture.md)
- [Development, debugging and verification](docs/development.md)
- [Known limitations and next work](docs/backlog.md)
- [AI service boundary](ai/README.md)

Use the root lockfile and `npm ci`; do not maintain workspace lockfiles.
The backend's original Git history is retained in the original sibling repository
and the migration backup. This monorepo continues the frontend Git history, with
the current backend imported as source, without a nested `.git` directory.

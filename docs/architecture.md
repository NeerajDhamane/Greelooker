# Architecture

## Runtime boundaries

```text
Browser (frontend) -> Express API (backend) -> PostgreSQL
                                  |
                                  +-> Future private Python service (ai)
```

Each application owns its configuration. Frontend environment variables are
public browser build inputs. Backend `.env` resolves relative to the backend,
even when the server starts from another directory; deployed environment
variables take precedence. Backend tests use `NODE_ENV=test` and do not load the
developer's environment file.

Node owns authentication, authorization, database access and product APIs.
Future Python inference will be called by Node, not directly by the browser.
Current scoring stays in Node until an explicitly approved AI integration.

## Find a feature

| Feature | Frontend | Backend |
| --- | --- | --- |
| Login, registration, reset, Google sign-in | `src/features/auth` | `src/modules/auth` |
| Dashboard and My Plants | `src/features/care` | `src/modules/plants`, `src/modules/users` |
| Recommendations | `src/features/recommendations` | `src/modules/recommendations` |
| Chatbot | `src/features/chat` | `src/modules/chat` |
| Accessories, gifts and cart | `src/features/shop` | `src/modules/orders`, `src/modules/gifting` |
| Profile/settings | `src/features/account` | `src/modules/users` |
| Commercial enquiries | `src/features/commercial` | `src/modules/commercials` |
| Landing page | `src/features/home` | — |

Paths in this table are relative to their application directory.

## Frontend conventions

- `src/app/App.jsx` owns URLs and route guards; `AppProviders.jsx` owns provider composition.
- `src/features/<feature>/pages` contains routed screens. Feature-specific UI belongs in that feature's `components` directory.
- `src/components` contains shared navigation and identity UI.
- Providers, context objects and hooks are separate files to support React Fast Refresh.
- `src/api/client.js` is the shared Axios client. `src/config/brand.js` owns the brand constant.
- React components use PascalCase; hooks use `useName`; folders and asset names use lowercase kebab-case.

## Backend conventions

- `src/app.js` configures and exports Express without opening a listener.
- `src/server.js` starts the listener. This separation permits isolated HTTP tests.
- `src/modules/<feature>` colocates `<feature>.routes.js`, `<feature>.controller.js`, and `<feature>.validators.js`.
- Recommendation scoring and chat intent/FAQ logic live with their owning feature.
- `src/middleware`, `src/config`, and `src/utils` hold genuinely shared code.
- Keep the current CommonJS boundary separate from frontend ES modules.
- Preserve the `{ success, data }` / `{ success: false, message, errors? }` API envelope.
- Add services/repositories when a real feature needs them; do not add empty layers.

## Database and deployment

`backend/db/schema.sql` remains the original schema and seed file. Its runner is
`backend/scripts/migrate.js`. This migration did not change schema, SQL semantics,
API URLs, browser routes, storage keys or authentication behavior.

Install dependencies from the monorepo root. The static deployment output is
`frontend/dist`; configure the static host to return `index.html` for SPA routes.
Start the API with `npm start` from the root, or `node src/server.js` from
`backend/`. Set production environment values in the deployment system.
CI runs the same quality command on Windows and Linux; actual hosted CI status
is separate from local verification.

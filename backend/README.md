# Backend

Express/Postgres API. Start from the repository root with `npm run dev:backend`;
use `npm start` for the API without a watcher. Configure `backend/.env` from the
example file. Installation uses the root workspace lockfile.

See [architecture](../docs/architecture.md), [development](../docs/development.md)
and [known work](../docs/backlog.md). Run `npm test` in this directory for the
isolated API/path tests. `npm run migrate` explicitly applies the schema and seed
to the configured database; it is not part of normal startup or verification.

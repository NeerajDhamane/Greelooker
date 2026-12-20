# Frontend

React/Vite application. Install from the repository root with `npm ci`, then run
`npm run dev:frontend`. Configure `frontend/.env` from the example file. Builds
are written to `frontend/dist`.

See [architecture](../docs/architecture.md) for feature locations and
[development](../docs/development.md) for debugging and browser test setup.
Keep shared tooling in the root workspace and frontend dependencies in this
workspace's package manifest. Do not create a second package lockfile here.

From the root, run `npm run test:install` once to install Chromium. `npm test`
in this directory runs the desktop/mobile shop regression tests. Test reports
and traces are generated under `test-results/` and are ignored by Git.

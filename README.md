# MySql ORM Framework

MySql ORM Framework is a metadata-driven administrative platform built with React, Ant Design, Tailwind CSS, Express, and MySQL. It combines a reusable UI runtime with a custom backend so teams can manage routine application behavior from the product while keeping security-sensitive decisions behind reviewed server code.

The complete public product documentation is available at `/docs` when the UI is running. It covers the architecture, server, UI, authentication, authorization, metadata-driven forms, tables, operations, extension playbooks, API families, repository structure, and troubleshooting.

Latest release: **0.2.2** (see [CHANGELOG.md](CHANGELOG.md)). After upgrading a project, run `npm run migrate`.

## What it gives you

- **Sign-in and access**: password, one-time code and Google sign-in; roles, permissions and endpoint resources (one resource can allow several HTTP methods), user exceptions, deny-only ABAC policies, and access changes pushed to open browsers.
- **Pages and navigation**: your pages inside `/admin` or other signed-in areas (`areas={{ finance: routes }}` serves `/finance/…`), a sidebar built from each role's pages, public pages, and short page paths (`invoices` means `/admin/invoices`).
- **Data**: generic CRUD routes for every described table, a query builder, metadata-driven forms and tables (sections, steps, lookups, repeating rows, uploads, row selection and bulk delete), and a data-model builder.
- **Grant table access**: give a role read, create, update, delete or custom actions on a table in one step, endpoints included.
- **Appearance**: theme, colours, fonts, layout and brand in Settings › Appearance (tabs), and a sign-in page with three layouts (Centered, Split, Cover) set from the same place.
- **Maps**: `MapView`, `LocationPicker` and `DirectionsMap` on Mapbox, Google or OpenStreetMap (no key), with live markers (kinds, statuses, heading, legend, clusters, popups) kept current by realtime events.
- **Operations**: structured logs, database backups with a schedule, system settings, migrations, and in-app documentation at `/docs` with task guides, a package reference and live demos.

## Architecture at a glance

```text
Browser pages and components
        ↓
React framework runtime
(providers, hooks, stores, route registry, theme)
        ↓
Express trust pipeline
(authentication, authorization, validation, services)
        ↓
Model + QueryBuilder
        ↓
MySQL
```

The database is authoritative for records, ACL mappings, table metadata, browser resources, and UI settings. The server is authoritative for identity, authorization, validation, safe table/column exposure, lookups, backups, and errors. The UI is authoritative for presentation and interaction only.

## Repository

```text
.
├── packages/framework-server/  @msql-antd/framework-server: Express API, MySQL query layer, security, migrations, operations
├── packages/framework-ui/      @msql-antd/framework-ui: providers, hooks, pages, components, design system
├── packages/create/            @msql-antd/create, the starter: npm init @msql-antd <folder>
├── server/                     Example project server (index.js and its .env, logs, backups)
├── ui/                         Example project UI (main.jsx and two sample pages)
├── scripts/dev.js              npm run dev: starts the API and the UI together
├── package.json                npm workspace for the two packages and the two example apps
└── README.md                Repository entry point
```

Important server locations:

- `packages/framework-server/index.js` — everything a project can import from `@msql-antd/framework-server`.
- `packages/framework-server/createServer.js` — middleware order, routes, startup, and graceful shutdown.
- `server/index.js` — the example project: calls `createServer({ paths })`.
- `packages/framework-server/core/middleware` — authentication, authorization, request validation, table validation, logging, and errors.
- `packages/framework-server/core/lib` — auth, generic data services, settings, uploads, backup, and authorization policy.
- `packages/framework-server/core/model` — schema discovery, parameterized query execution, search, filters, sorting, and pagination.
- `packages/framework-server/route` — authentication, generic CRUD, ACL, logs, backup, and UI-settings endpoints.
- `packages/framework-server/resources/migrations` — ordered database changes.
- `packages/framework-server/tests` — authorization, metadata, query, upload, sign-in and settings tests.

Important UI locations:

- `packages/framework-ui/src/index.js` — everything a project can import from `@msql-antd/framework-ui`.
- `packages/framework-ui/src/FrameworkApp.jsx` — provider composition and the framework's public and protected routes.
- `ui/src/main.jsx` — the example project: renders `<FrameworkApp config resources routes>`.
- `packages/framework-ui/src/core/provider` — framework, data, auth, access, bootstrap, and resource contracts.
- `packages/framework-ui/src/core/hooks` — provider-aligned data, auth, and access hooks.
- `packages/framework-ui/src/hooks` — record forms, tables, layout, persistence, uploads, and UI utilities.
- `packages/framework-ui/src/components` — layout, page headers, access-management, tables, and shared UI.
- `packages/framework-ui/src/pages` — authentication, administration, settings, analytics, and public documentation.
- `packages/framework-ui/src/utils/ThemeProvider.jsx` — public/workspace appearance scopes and shared design tokens.

## Requirements

- Node.js 20 or newer.
- MySQL 8 or a compatible MySQL service.
- npm.
- `mysqldump` for database backup operations.
- An SMTP/mail account for email OTP and password recovery.

## Configure the server

Create `server/.env`. Values below are names only; generate secure values for every secret.

```env
NODE_ENV=development
PORT=3000

DATABASE_HOST=localhost
DATABASE_PORT=3306
DATABASE_USER=application_user
DATABASE_PASSWORD=replace_me
DATABASE_NAME=application_database

ACCESS_TOKEN_SECRET=replace_with_a_long_random_value
REFRESH_TOKEN_SECRET=replace_with_a_different_long_random_value
ENCRYPTION_KEY=replace_with_valid_key_material

CLIENT_URL=http://localhost:5173
EMAIL_USER=mail_account
EMAIL_PASS=mail_application_password
```

Optional configuration includes `OTP_CHALLENGE_SECRET`, `OTP_CHALLENGE_TTL`, `GOOGLE_CLIENT_ID`, Cloudinary credentials, log controls, backup controls, and `MYSQLDUMP_PATH`. See `/docs#operations` for the complete operational reference.

Never commit `.env`, database exports, tokens, credentials, private logs, or production backups.

## Configure the UI

Create `ui/.env`:

```env
VITE_API_URL=http://localhost:3000

# Maps (optional): osm needs no key; mapbox and google need theirs.
VITE_MAP_PROVIDER=osm
VITE_MAPBOX_ACCESS_TOKEN=
VITE_GOOGLE_MAPS_API_KEY=
VITE_GOOGLE_MAP_ID=
```

OpenStreetMap uses the public OpenStreetMap servers by default, which are meant for light use; a busy production app points `osmTileUrl`, `osmRoutingUrl` and `osmGeocodingUrl` (FrameworkApp config) at its own or a paid host.

## Start a new project

```bash
npm init @msql-antd acme-invoices
# or, from this checkout with unreleased changes:
node packages/create/index.js ../acme-invoices --framework packages
```

The packages are private on GitHub Packages: set `GITHUB_TOKEN` (a token with `read:packages`) and add `@msql-antd:registry=https://npm.pkg.github.com` and `//npm.pkg.github.com/:_authToken=${GITHUB_TOKEN}` to `~/.npmrc`. See "Create a project" in the in-app docs.

The rest of this README is about working on the framework itself.

## Install and run

From the repository root (one install for both packages and both example apps):

```bash
npm install
npm run migrate
npm run dev
```

`npm run dev` starts the API and the UI together, each line labelled `[api]` or `[ui]`; Ctrl+C stops both. `npm run dev:api` or `npm run dev:ui` starts one. The API restarts when files in `server/` or `packages/framework-server/` change.

Open:

- Application: `http://localhost:5173/login`
- Public documentation: `http://localhost:5173/docs`
- API: `http://localhost:3000`

## Release the packages

All three packages share one version. Raise `version` in `packages/framework-server`, `packages/framework-ui` and `packages/create` (the starter's template dependencies follow its version) and in the two example apps' dependencies, add the release notes to [CHANGELOG.md](CHANGELOG.md), commit, then tag:

```bash
git tag v0.2.2
git push origin v0.2.2
```

The `Release packages` workflow (`.github/workflows/release.yml`) checks the tag matches every version, runs the tests and publishes to GitHub Packages. It runs on a 2-core runner, so run `npm test` locally first; if the run fails, nothing is published and the fixed commit can be released under the same (unpublished) tag. A new framework migration or a changed option means a new minor version (0.x) with release notes. `npm run release` does the same from your machine if your token has `write:packages`.

## Database changes

All shared schema changes must be migrations. Do not rely on a developer’s local database state.

```bash
npm run migrate
```

Migration files are ordered in `packages/framework-server/resources/migrations`. Back up the target database before applying production migrations, and record which release applied each migration.

## Verification

```bash
npm test
npm run lint
npm run build
```

Before release, smoke-test password login, OTP login if enabled, token refresh, first-route resolution, a restricted role, a metadata-driven form lookup, create/edit invalidation, appearance settings, log querying, and backup creation.

## Core operating concepts

### Authentication and authorization

Authentication establishes identity. Authorization separately maps roles to permissions and permissions to API/browser resources. SuperAdmin and `dev` are privileged system roles. All other roles need explicit permission/resource mappings. An endpoint resource is one path with the HTTP methods it allows (one, several such as `GET,PUT,DELETE`, or `ALL`); a `:param` matches any value and a trailing `*` everything below. UI visibility is never a substitute for server authorization.

### Bootstrap

After authentication, the UI posts a profile key (`{ profile: "authenticated_startup" }`) to `/api/v1/bootstrap`. The server reads that profile from the `framework_bootstrap_*` registry: its enabled datasets for the current environment, in load order, each with its registered columns (sensitive ones are refused), fixed filters, sort and row limit. A dataset with a `required_permission` loads only for holders and privileged users. A failing `OPTIONAL` dataset is left out and listed in `unavailable`; a failing `REQUIRED` one fails the request. The browser cannot name tables or columns. To load more at startup, register a dataset and add it to the profile in a migration.

### Metadata-driven forms

`tables_metadata` describes field labels, types, rank, validation, visibility, write policy, and type settings in `config` (static `options`, or a named `lookup`). `metadata_tables` holds per-table settings. A lookup field names a row in `metadata_lookups`; the server builds its options from that definition only (`GET /api/v1/lookups/:key`, with `?parent=` for a dependent lookup) and checks its `required_permission`. Metadata never contains SQL. `GET /api/v1/metadata/:table` returns a table's settings, fields and lookups. `useRecordForm` interprets the metadata for create and edit flows. The server enforces it too: generic writes to a described table (one with an enabled `metadata_tables` row) are checked against its field rules (types, options, `required`, `config.rules`, conditions, lookup existence) and refused with per-field errors; `packages/framework-server/core/lib/metadataSchema.js` exposes `metadataSchema(table)` for hand-written routes.

### Tables and server state

The MySQL data provider normalizes CRUD responses for TanStack React Query. Table hooks translate pagination, search, filters, and sorting into validated query parameters. Mutations must invalidate every affected resource so visible lists refetch the server’s final state.

### Appearance

The active `ui_settings` document (`layout.sider`) controls workspace layout, density, colors, brand, content, and header behavior. ThemeProvider validates and maps it into Ant Design tokens and CSS variables. Public pages use an independent public appearance scope. The sign-in pages follow a second setting, `login_ui` (layout, headline, text, highlights, cover image, help link), which the public `GET /auth/login_options` serves with the brand. Both are edited in Settings › Appearance and checked by the server on save.

## Safe extension rules

1. Add schema through a migration.
2. Add form-managed fields to `tables_metadata`.
3. Register API and browser resources in the ACL tables.
4. Map permissions to roles and resources.
5. Use provider contracts and core hooks from pages.
6. Register only necessary lookup columns in code.
7. Keep sensitive tables outside generic CRUD and bootstrap.
8. Add positive and negative tests for security-boundary changes.
9. Update `/docs` and this README when architecture or operations change.

## Production baseline

- Serve both UI and API over HTTPS.
- Use secure, independent, rotated secrets.
- Set the UI's address in `ALLOWED_ORIGINS` or `createServer({ origins })`; with neither, production refuses cross-origin browsers.
- Run Node under a supervised process manager.
- Use a least-privilege MySQL account.
- Keep logs and backups outside public web roots.
- Forward structured logs or metrics to monitored storage.
- Perform scheduled backups and regular restore drills.
- Remove sample credentials, development shortcuts, and private data from browser bundles.
- Review SuperAdmin and `dev` membership regularly.

## Troubleshooting

Start with the browser Network entry and capture the HTTP status, `errorCode`, and `requestId`. Find the same request ID in server logs, then identify whether the failure belongs to authentication, endpoint authorization, table validation, service behavior, or database execution. The public guide at `/docs#troubleshooting` contains symptom-specific paths.

When escalating, include environment, role, time, route, safe reproduction steps, expected behavior, actual behavior, status, error code, and request ID. Never share passwords or live tokens.

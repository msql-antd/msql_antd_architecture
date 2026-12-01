# Changelog

All three packages (`@msql-antd/framework-server`, `@msql-antd/framework-ui`, `@msql-antd/create`) share one version. After upgrading, run `npm run migrate`.

## 0.2.3 — 2026-12-01

No migrations.

### Changed
- `LocationPicker` (its My Location button, pin, border and address text) and `MapView`'s loading and error overlays use the theme's colours instead of fixed dark ones, in light and dark mode.

### Docs
- `LocationPicker` and `DirectionsMap` each have a full section in UI components: what the person sees, props, the value shape `{ latitude, longitude, address }`, and examples (on its own, in an antd form saving latitude, longitude and address, editing, custom column names, a fixed starting point).
- A heading in the docs now heads the text that follows it: intro paragraphs no longer render above their heading, and blocks without a heading no longer print an empty one.
- The repository and package READMEs describe what the framework gives you, the map providers (OpenStreetMap needs no key), signed-in areas and the release steps.

## 0.2.2 — 2026-11-30

Run `npm run migrate` after upgrading: migrations 031 and 032.

### New
- **Sign-in page from Appearance**: Settings › Appearance › Sign-in page chooses Centered (default), Split or Cover, with a headline, supporting text, up to three highlights, a cover image and a help link (setting `login_ui`). The brand comes from the sidebar's Brand. Forgot password, reset, one-time code and password change use the same layout. The help-desk wording is gone.
- **Appearance as tabs**: Theme, Colours, Text, Shape & spacing, Sidebar & header, Brand, Sign-in page; the open tab is kept in `?tab=`.
- **Signed-in areas beyond /admin**: `<FrameworkApp areas={{ finance: routes }}>` serves `/finance/…` with the same layout, sidebar and route guard. **Short page paths**: a resource path `invoices` means `/admin/invoices`; `toRoutePath` is exported.
- **Several HTTP methods per resource**: an endpoint row can hold `GET,PUT,DELETE`; the Resources form's HTTP Method is a multi-select and ALL stands alone. Metadata multi-selects can mark an option `exclusive`.
- **Live maps**: `MapView` takes `kinds`, `legend`, `cluster`, `popup` and `selectedId`; markers carry `kind`, `status`, `rotation`, `icon`, `label` and `data`, update by id and glide when they move. `useLiveMarkers(event, { initial })` keeps them current from realtime events. `registerMapProvider` and `listMapProviders` are exported.
- **OpenStreetMap without a key**: `provider="osm"` draws OpenStreetMap roads with MapLibre GL, routes with OSRM and addresses with Nominatim (`config.osmTileUrl`, `osmRoutingUrl`, `osmGeocodingUrl`; the public servers are for light use). **Preview provider**: `provider="preview"` draws the real markers on a plain ground, with no network.
- **Profile page redesign**: identity band with photo upload, your details, password with a strength check, what you can do, and appearance.
- **Docs**: a live map demo, task guides (Add a page to the sidebar, Protect your own API route), "How an API request is allowed", the request lifecycle as a round trip, and flow blocks drawn as cards in phase bands (`# Phase` and `[option]` in `:::flow`).

### Changed
- `PUT /api/v1/ui-settings/:id` takes `settingKey` (`layout.sider` by default, or `login_ui`). `/auth/login_options` also returns the sign-in page's look.
- A pinned sidebar page may be in any area, not only `/admin/…`.
- Mapbox and OpenStreetMap share one provider. A plain Mapbox marker (no kind) is now the same small coloured dot as on Google.
- New dependency of the UI package: `maplibre-gl` (loaded only when an OpenStreetMap map is shown).

### Fixed
- The Roles › Capabilities grid can assign actions other than create, read, update and delete ("Other actions").

### Migrations
- `031_login_ui`: the `login_ui` setting, its startup dataset, and the cover image upload permission.
- `032_resource_multiple_methods`: `admin_resources.http_method` becomes a SET with a check that ALL stands alone; an empty method becomes NULL (it still allows nothing); the HTTP Method field becomes a multi-select.

## 0.2.1 — 2026-11-26

### Fixed
- The generic list routes (GET /api/<table>, GET /api/<table>/table, POST /api/<table>/query) did not limit the page size, so ?limit=100000 returned the whole table in one request. Limits are now capped at 100 (or the table config's maxLimit, at most 500); the default is 20.

### Docs
- Reference › Query builder: every Model method and the forms it accepts (chained where, where with an array, orWhere groups, joins and aliases, paging, aggregates, writes, transactions, full-text search), the SQL each produces, the errors it throws, and the list URL syntax.

No migrations.

## 0.2.0 — 2026-11-26

### New
- **Grant table access** (Permissions page): choose registered tables and actions; each permission is created with the API endpoints it needs, in one transaction, with a preview. Needs `manage:permissions` (given to SuperAdmin and dev).
- **System tables**: `metadata_tables.is_system`, set in the data-model builder's table settings. System tables are never offered for grants.
- **Row selection in `MetadataTable`**: `tableSelection`, `onSelectionChange(rows, keys)`, `bulkActions(...)`, and a built-in Delete selected.
- **Bulk delete**: `DELETE /api/<table>` with `{ ids }` (up to 500, all or none). Covered by `delete:<table>`.
- **`DirectionsMap`** works with any record: `destination`, `getPosition`, `title`, `description`, `origin`, `travelMode`, `loading`, `emptyMessage`, `onRoute`.
- **Newly exported hooks**: `useSider`, `useMap`, `useMasonry`, `useDraggable`, `useScrollToTop`, `useTableState`, `useTableQuery`, `useTableColumns`, `useRowSelection`.
- **CORS**: `createServer({ origins })` (URLs or regular expressions), added to `ALLOWED_ORIGINS`.
- **Package reference docs** in `/docs` (hooks, components, utilities, server API, app setup), with tests that fail when something exported is undocumented. A README for each package.

### Changed
- `useFramework` returns the framework's services (it used to throw). `useIdentity` returns `{ user, isLoading, error }` (it used to return a Promise). `useResourceProvider` returns `getResource`, `getBrowserRoutes` and `isReady`.
- `MapView` follows `config.mapProvider`.
- A project's own data or auth provider is checked for missing methods in every build, not only in development.
- The builder's new-table migrations use the same endpoints and names as Grant table access, and cover list, query, bulk create and bulk delete.
- **CORS defaults**: the placeholder production domains are no longer allowed. With no origins set, development allows `localhost:5173` and `:3001`; production allows none. Set `ALLOWED_ORIGINS` or `createServer({ origins })`.

### Removed (they could not run or used the wrong secrets)
- UI: `utils.bootstrap`. Startup data comes from the bootstrap profiles.
- Server `utils`: `generateToken`, `generateAuthTokens`, `generateStudentTokens`, `verifyToken`, `verifyRefreshToken`, `generateOtpSecret`, `generateOtpCode`, `verifyOtp`. Sign-in and one-time codes are handled by the framework's `AuthService` and `otpService`.
- The `node-cache` dependency.

### Fixed
- Required `multiSelect`, `multiLookup` and `checkboxGroup` fields could not be saved in a metadata form.
- `ValidationFactory.validateTelephoneNumber` rejected every real number; `validateSoftListData` failed on validators with arguments.
- `limitRange(offset, count)` and `getSql()` on the query builder had no effect.

### Migrations
- `029_table_access_grants.sql`: `is_system`, `manage:permissions`, the `grantable_tables` lookup and the Grant table access form.
- `030_bulk_delete_endpoints.sql`: the bulk delete endpoint for every existing `delete:<table>` permission.

## 0.1.0 — 2026-11-25

First release: the framework as three packages on GitHub Packages.

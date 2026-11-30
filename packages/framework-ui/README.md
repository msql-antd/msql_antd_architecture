# @msql-antd/framework-ui

The React and Ant Design side of the msql-antd framework. It includes:
- providers and hooks for data, sign-in and access;
- metadata-driven forms and tables;
- the admin and settings pages;
- the in-app documentation.

It pairs with [@msql-antd/framework-server](../framework-server).

## Install

The packages are private on GitHub Packages. Create a GitHub token (classic) with `read:packages`, set it as `GITHUB_TOKEN`, and add this to the `.npmrc` in your home folder or project:

```
@msql-antd:registry=https://npm.pkg.github.com
//npm.pkg.github.com/:_authToken=${GITHUB_TOKEN}
```

To start a new project with everything set up, run `npm init @msql-antd my-project`. To add the package to an existing app:

```bash
npm install @msql-antd/framework-ui react react-dom antd react-router-dom @tanstack/react-query
```

`react`, `react-dom`, `antd`, `react-router-dom` and `@tanstack/react-query` are peer dependencies, so your app has exactly one copy of each.

## Use

```jsx
import { lazy, StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { Route } from 'react-router-dom'
import { FrameworkApp } from '@msql-antd/framework-ui'
import '@msql-antd/framework-ui/styles.css'

const Invoices = lazy(() => import('./pages/Invoices.jsx'))

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <FrameworkApp
      config={{ apiUrl: import.meta.env.VITE_API_URL }}
      routes={<Route path="invoices" element={<Invoices />} />}
    />
  </StrictMode>,
)
```

`routes` render inside `/admin` with the sidebar layout; `areas={{ finance: financeRoutes }}` adds more signed-in areas such as `/finance/…`. `publicRoutes` render outside sign-in. Each signed-in page also needs a BROWSER_ROUTE row (Settings › Resources; a short path such as `invoices` means `/admin/invoices`) and a role that holds it.

```jsx
import { PageHeader, MetadataTable, useList, useCan, utils } from '@msql-antd/framework-ui'

export default function Invoices() {
  return (
    <PageHeader title="Invoices" description="Issued, paid and overdue invoices.">
      <MetadataTable table="invoices" />
    </PageHeader>
  )
}
```

## What it exports

| Group | Exports |
| --- | --- |
| App | `FrameworkApp`, `configureFramework`, `frameworkConfig`, the providers |
| Data hooks | `useList`, `useOne`, `useMany`, `useCreate`, `useUpdate`, `useDeleteOne`, `useCustom`, `useCustomMutation` |
| Sign-in and access | `useLogin`, `useLogout`, `useIdentity`, `usePermissions`, `useCan`, `Can`, `PageLink` and more |
| Metadata | `MetadataForm`, `MetadataTable`, `MetadataFields`, `StepsLayout`, `registerFieldType`, `registerFormLayout` |
| Components | `PageHeader`, `CustomTable`, `RichTextEditor`, `MapView`, `LocationPicker`, `DirectionsMap` and more |
| Maps | `MapView` with `kinds`, `legend`, `cluster`, `popup` and `selectedId`; `useLiveMarkers`, `useMap`, `registerMapProvider`, `listMapProviders` |
| Navigation | `toRoutePath`, `useRouteGuard`, `useBrowserRoutes`, `useNavigationRoutes` |
| UI hooks | `useRecordForm`, `useTableApi`, `useModal`, `useDrawer`, `useNotification`, `useUpload` and more |
| Shared | `apiClient`, `queryClient`, `queryKeys`, `useAuthStore`, `utils` |

Every export has its props and examples in the in-app documentation at `/docs`, under **Reference › Package reference** (UI components › Live maps has a working demo).

## Maps

`config.mapProvider` (or a map's `provider` prop) picks the map:

| Provider | Needs | Notes |
| --- | --- | --- |
| `osm` | nothing | OpenStreetMap roads drawn by MapLibre GL (a dependency of this package, loaded only when used); routes from OSRM and addresses from Nominatim. The public servers are for light use: set `osmTileUrl`, `osmRoutingUrl` and `osmGeocodingUrl` for production |
| `mapbox` | `mapboxAccessToken` | Mapbox tiles, Directions and Geocoding |
| `google` | `googleMapsApiKey` (and `googleMapId`) | Google Maps |
| `preview` | nothing | No tiles or network: the real markers on a plain ground, for tests and offline work |

Markers, popups, the legend, clusters and live updates look and behave the same on all four.

```jsx
const { markers } = useLiveMarkers('fleet.positions', { initial: vans })   // the server: realtime.emitToAll('fleet.positions', { id, position, rotation, status })

<MapView provider="osm" markers={markers} kinds={kinds} legend cluster popup={(marker) => <VanCard van={marker.data} />} />
```

## Develop

This package lives in the [msql_antd_architecture](https://github.com/msql-antd/msql_antd_architecture) workspace. From the repository root, `npm run dev` runs the example app on the package's source, `npm test` runs the tests, and `npm run build` builds `dist/`.

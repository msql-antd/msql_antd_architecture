import { frameworkConfig } from "../../core/config/frameworkConfig";
import { createGlMapProvider } from "./glMapProvider";
// MapLibre finds its worker next to its own script, which bundlers move;
// importing the worker's address lets Vite serve and copy it with the app.
import maplibreWorkerUrl from "maplibre-gl/dist/maplibre-gl-worker.mjs?url";

// OpenStreetMap: road tiles drawn by MapLibre GL, no key needed. Routes come
// from an OSRM server and addresses from Nominatim. The defaults are the
// public OpenStreetMap services, meant for light use; a busy app points
// config.osmTileUrl, osmRoutingUrl and osmGeocodingUrl at its own or a paid host.

export const OSM_DEFAULTS = Object.freeze({
  tileUrl: "https://tile.openstreetmap.org/{z}/{x}/{y}.png",
  routingUrl: "https://router.project-osrm.org",
  geocodingUrl: "https://nominatim.openstreetmap.org",
  attribution: '© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap</a> contributors',
});

const OSRM_PROFILES = { driving: "driving", walking: "foot", bicycling: "bike", transit: "driving" };

const setting = (options, key, configKey) => String(options[key] || frameworkConfig[configKey] || OSM_DEFAULTS[key]).replace(/\/$/, "");

async function readJson(response, failure) {
  const body = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(body.message || failure);
  return body;
}

export const osmProvider = createGlMapProvider("osm", async (options) => {
  // Loaded only when a page uses this map, so other pages do not carry it.
  // MapLibre 5+ has named exports only (Map, Marker, Popup …).
  const maplibregl = await import("maplibre-gl");
  maplibregl.setWorkerUrl(maplibreWorkerUrl);
  const routingUrl = setting(options, "routingUrl", "osmRoutingUrl");
  const geocodingUrl = setting(options, "geocodingUrl", "osmGeocodingUrl");

  return {
    gl: maplibregl,
    style: options.style || {
      version: 8,
      sources: {
        osm: {
          type: "raster",
          tiles: [setting(options, "tileUrl", "osmTileUrl")],
          tileSize: 256,
          maxzoom: 19,
          attribution: options.attribution || OSM_DEFAULTS.attribution,
        },
      },
      layers: [{ id: "osm", type: "raster", source: "osm" }],
    },

    async route(origin, destination, mode) {
      const points = `${origin.lng},${origin.lat};${destination.lng},${destination.lat}`;
      const params = new URLSearchParams({ overview: "full", geometries: "geojson", steps: "true" });
      const response = await fetch(`${routingUrl}/route/v1/${OSRM_PROFILES[mode] ?? "driving"}/${points}?${params}`);
      const body = await readJson(response, "Unable to calculate directions");
      return body.routes?.[0] || null;
    },

    async reverseGeocode(position) {
      const params = new URLSearchParams({ format: "jsonv2", lat: String(position.lat), lon: String(position.lng) });
      const response = await fetch(`${geocodingUrl}/reverse?${params}`, { headers: { Accept: "application/json" } });
      const body = await readJson(response, "Unable to resolve this location");
      return body.display_name || "";
    },
  };
});

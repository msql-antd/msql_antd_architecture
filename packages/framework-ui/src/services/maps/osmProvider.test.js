import { afterEach, describe, expect, it, vi } from 'vitest';
import { configureFramework } from '../../core/config/frameworkConfig';

// A stand-in for MapLibre: jsdom has no WebGL. It records the map options
// and enough of the API for the shared provider.
const gl = vi.hoisted(() => {
  const created = [];
  class Evented {
    constructor() { this.handlers = {}; }
    on(event, handler) { this.handlers[event] = handler; return this; }
    once(event, handler) { return this.on(event, handler); }
    off() { return this; }
  }
  class Map extends Evented {
    constructor(options) { super(); this.options = options; created.push(this); this.sources = {}; }
    loaded() { return true; }
    addControl() {}
    getZoom() { return this.options.zoom; }
    getLayer() { return null; }
    getSource(id) { return this.sources[id]; }
    addSource(id, source) { this.sources[id] = source; }
    addLayer() {}
    fitBounds(bounds) { this.fitted = bounds; }
    remove() {}
  }
  class LngLatBounds {
    constructor(a, b) { this.points = [a, b]; }
    extend(point) { this.points.push(point); return this; }
  }
  // Named exports only, like the real package.
  const setWorkerUrl = vi.fn();
  return { created, setWorkerUrl, module: { Map, NavigationControl: class {}, LngLatBounds, Marker: class {}, Popup: class {}, setWorkerUrl } };
});
vi.mock('maplibre-gl', () => gl.module);

const { osmProvider, OSM_DEFAULTS } = await import('./osmProvider');

const KUMASI = { lat: 6.6885, lng: -1.6244 };
const ROUTE = {
  geometry: { type: 'LineString', coordinates: [[-1.6244, 6.6885], [-1.6100, 6.7000]] },
  distance: 2100,
  duration: 300,
  legs: [{ steps: [
    { maneuver: { type: 'depart', modifier: 'north' }, name: 'Harper Road', distance: 400, duration: 60 },
    { maneuver: { type: 'turn', modifier: 'left' }, name: 'Bantama High Street', distance: 1700, duration: 240 },
    { maneuver: { type: 'arrive' }, name: '', distance: 0, duration: 0 },
  ] }],
};

afterEach(() => {
  vi.unstubAllGlobals();
  configureFramework({ osmTileUrl: '', osmRoutingUrl: '', osmGeocodingUrl: '' });
  gl.created.length = 0;
});

describe('OpenStreetMap provider', () => {
  it('draws OpenStreetMap road tiles with their credit, and takes another tile host from config', async () => {
    await osmProvider.create({ container: document.createElement('div'), center: KUMASI, zoom: 14 });
    const { style } = gl.created[0].options;
    expect(gl.setWorkerUrl).toHaveBeenCalledWith(expect.stringContaining('maplibre-gl-worker.mjs'));
    expect(style.sources.osm).toMatchObject({ type: 'raster', tiles: [OSM_DEFAULTS.tileUrl], attribution: expect.stringContaining('OpenStreetMap') });

    configureFramework({ osmTileUrl: 'https://tiles.example.com/{z}/{x}/{y}.png' });
    await osmProvider.create({ container: document.createElement('div'), center: KUMASI, zoom: 14 });
    expect(gl.created[1].options.style.sources.osm.tiles).toEqual(['https://tiles.example.com/{z}/{x}/{y}.png']);
  });

  it('routes through OSRM and gives each step a readable instruction', async () => {
    const fetch = vi.fn(async () => ({ ok: true, json: async () => ({ routes: [ROUTE] }) }));
    vi.stubGlobal('fetch', fetch);
    const map = await osmProvider.create({ container: document.createElement('div'), center: KUMASI, zoom: 14 });

    const result = await map.setRoute({ origin: KUMASI, destination: { lat: 6.7, lng: -1.61 }, travelMode: 'walking' });

    expect(fetch.mock.calls[0][0]).toBe('https://router.project-osrm.org/route/v1/foot/-1.6244,6.6885;-1.61,6.7?overview=full&geometries=geojson&steps=true');
    expect(result).toMatchObject({ provider: 'osm', distanceMeters: 2100, durationSeconds: 300 });
    expect(result.steps.map((step) => step.instruction)).toEqual(['Head north on Harper Road', 'Turn left onto Bantama High Street', 'Arrive at the destination']);
  });

  it('finds an address through Nominatim', async () => {
    const fetch = vi.fn(async () => ({ ok: true, json: async () => ({ display_name: 'Harper Road, Adum, Kumasi, Ghana' }) }));
    vi.stubGlobal('fetch', fetch);
    const map = await osmProvider.create({ container: document.createElement('div'), center: KUMASI, zoom: 14 });

    expect(await map.reverseGeocode(KUMASI)).toBe('Harper Road, Adum, Kumasi, Ghana');
    expect(fetch.mock.calls[0][0]).toBe('https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=6.6885&lon=-1.6244');
  });
});

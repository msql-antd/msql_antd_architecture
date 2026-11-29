import mapboxgl, {
  mapboxAccessToken,
  getRoute as requestMapboxRoute,
  reverseGeocode as requestMapboxReverseGeocode,
} from "../../utils/mapbox";
import { normalizePosition, normalizeTravelMode } from "./coordinates";
import { glide, popupContent } from "./markers";
import { createMarkerNode, createPopupNode } from "./markerNodes";

const PROVIDER = "mapbox";
const ROUTE_SOURCE = "use-map-route";
const ROUTE_LAYER = "use-map-route";

const waitForLoad = (map) =>
  new Promise((resolve, reject) => {
    if (map.loaded()) {
      resolve();
      return;
    }

    const onLoad = () => {
      map.off("error", onError);
      resolve();
    };
    const onError = (event) => {
      map.off("load", onLoad);
      reject(event?.error || new Error("Mapbox failed to load"));
    };

    map.once("load", onLoad);
    map.once("error", onError);
  });

const normalizeRouteResult = (raw) => ({
  provider: PROVIDER,
  raw,
  geometry: raw.geometry,
  distanceMeters: raw.distance ?? 0,
  durationSeconds: raw.duration ?? 0,
  steps: (raw.legs?.[0]?.steps || []).map((step) => ({
    instruction: step.maneuver?.instruction || "Continue",
    distanceMeters: step.distance ?? 0,
    durationSeconds: step.duration ?? 0,
    type: step.maneuver?.type,
  })),
});

export const mapboxProvider = {
  name: PROVIDER,

  async create({ container, center, zoom, options = {} }) {
    if (!mapboxAccessToken()) {
      throw new Error("config.mapboxAccessToken is required to use Mapbox");
    }

    const map = new mapboxgl.Map({
      container,
      center: [center.lng, center.lat],
      style: options.style || "mapbox://styles/mapbox/dark-v11",
      zoom,
      ...options.mapOptions,
    });

    if (options.navigationControl !== false) {
      map.addControl(new mapboxgl.NavigationControl(), "top-right");
    }

    await waitForLoad(map);

    let behaviors = {};
    let markers = new Map();
    let routeRequestId = 0;

    const onMapClick = (event) => {
      behaviors.onMapClick?.({
        event,
        position: { lat: event.lngLat.lat, lng: event.lngLat.lng },
        provider: PROVIDER,
      });
    };
    map.on("click", onMapClick);

    const onZoomEnd = () => behaviors.onZoomEnd?.({ zoom: map.getZoom(), provider: PROVIDER });
    map.on("zoomend", onZoomEnd);

    // Markers by id: an update moves, restyles or removes only what changed.
    const removeMarker = (entry) => {
      entry.stopGlide?.();
      entry.instance.remove();
      entry.node.destroy();
      entry.popup?.node.destroy();
    };
    const clearMarkers = () => {
      markers.forEach(removeMarker);
      markers = new Map();
    };

    const clearRoute = () => {
      routeRequestId += 1;
      if (map.getLayer(ROUTE_LAYER)) map.removeLayer(ROUTE_LAYER);
      if (map.getSource(ROUTE_SOURCE)) map.removeSource(ROUTE_SOURCE);
    };

    const controller = {
      setBehaviors(nextBehaviors = {}) {
        behaviors = nextBehaviors;
      },

      setCenter(position, movement = {}) {
        const next = normalizePosition(position);
        const method = movement.animate === false ? "jumpTo" : "easeTo";
        map[method]({
          center: [next.lng, next.lat],
          ...(movement.zoom === undefined ? {} : { zoom: movement.zoom }),
        });
      },

      setZoom(nextZoom) {
        map.setZoom(nextZoom);
      },

      setMarkers(definitions = [], kinds = {}) {
        const seen = new Set();
        definitions.forEach((definition, index) => {
          const id = String(definition.id ?? index);
          const position = normalizePosition(definition.position || definition);
          seen.add(id);
          let entry = markers.get(id);

          if (!entry) {
            entry = { definition, position: null };
            entry.node = createMarkerNode(definition, kinds, (event, current) => {
              behaviors.onMarkerClick?.({ event, marker: current, position: entry.position, provider: PROVIDER });
            });
            entry.instance = new mapboxgl.Marker({ element: entry.node.element, anchor: "center" });
            entry.instance.on("dragend", (event) => {
              entry.position = normalizePosition(entry.instance.getLngLat());
              behaviors.onMarkerDragEnd?.({ event, marker: entry.definition, position: entry.position, provider: PROVIDER });
            });
            entry.instance.setLngLat([position.lng, position.lat]).addTo(map);
            entry.position = position;
            markers.set(id, entry);
          } else {
            entry.node.update(definition, kinds);
            entry.stopGlide?.();
            entry.stopGlide = glide(entry.position, position, (step) => entry.instance.setLngLat([step.lng, step.lat]));
            entry.position = position;
          }

          entry.definition = definition;
          entry.instance.setDraggable(Boolean(definition.draggable));
          if (definition.popup && !entry.popup) {
            const node = createPopupNode();
            const popup = new mapboxgl.Popup({ offset: 24, maxWidth: "320px" }).setDOMContent(node.element);
            popup.on("open", () => node.render(popupContent(entry.definition)));
            entry.popup = { node, popup };
            entry.instance.setPopup(popup);
          } else if (!definition.popup && entry.popup) {
            entry.instance.setPopup(null);
            entry.popup.node.destroy();
            entry.popup = null;
          } else if (entry.popup?.popup.isOpen()) {
            entry.popup.node.render(popupContent(definition));
          }
        });

        markers.forEach((entry, id) => {
          if (seen.has(id)) return;
          removeMarker(entry);
          markers.delete(id);
        });
      },

      getZoom() {
        return map.getZoom();
      },

      async setRoute(request) {
        if (!request?.origin || !request?.destination) {
          clearRoute();
          return null;
        }

        const currentRequestId = ++routeRequestId;
        const origin = normalizePosition(request.origin);
        const destination = normalizePosition(request.destination);
        const raw = await requestMapboxRoute(
          origin,
          destination,
          normalizeTravelMode(request.travelMode || request.profile),
        );

        if (currentRequestId !== routeRequestId || !raw) return null;

        const data = { type: "Feature", geometry: raw.geometry, properties: {} };
        if (map.getSource(ROUTE_SOURCE)) {
          map.getSource(ROUTE_SOURCE).setData(data);
        } else {
          map.addSource(ROUTE_SOURCE, { type: "geojson", data });
          map.addLayer({
            id: ROUTE_LAYER,
            type: "line",
            source: ROUTE_SOURCE,
            layout: { "line-cap": "round", "line-join": "round" },
            paint: {
              "line-color": request.color || "#5e6ad2",
              "line-opacity": request.opacity ?? 0.9,
              "line-width": request.width || 4,
            },
          });
        }

        const coordinates = raw.geometry?.coordinates || [];
        if (request.fitBounds !== false && coordinates.length) {
          const bounds = coordinates.reduce(
            (result, coordinate) => result.extend(coordinate),
            new mapboxgl.LngLatBounds(coordinates[0], coordinates[0]),
          );
          map.fitBounds(bounds, { padding: request.padding || 60 });
        }

        const result = normalizeRouteResult(raw);
        behaviors.onRoute?.(result);
        return result;
      },

      clearRoute,

      fitBounds(positions, fitOptions = {}) {
        const normalized = positions.map(normalizePosition);
        if (!normalized.length) return;
        const first = normalized[0];
        const bounds = normalized.reduce(
          (result, position) => result.extend([position.lng, position.lat]),
          new mapboxgl.LngLatBounds([first.lng, first.lat], [first.lng, first.lat]),
        );
        map.fitBounds(bounds, { padding: 60, ...fitOptions });
      },

      async reverseGeocode(position) {
        const normalized = normalizePosition(position);
        return requestMapboxReverseGeocode(normalized.lng, normalized.lat);
      },

      resize() {
        map.resize();
      },

      getInstance() {
        return map;
      },

      destroy() {
        routeRequestId += 1;
        clearMarkers();
        map.off("click", onMapClick);
        map.off("zoomend", onZoomEnd);
        map.remove();
      },
    };

    return controller;
  },
};

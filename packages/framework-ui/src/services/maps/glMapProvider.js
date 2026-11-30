import { normalizePosition, normalizeTravelMode } from "./coordinates";
import { glide, popupContent } from "./markers";
import { createMarkerNode, createPopupNode } from "./markerNodes";

// The map logic shared by Mapbox GL and MapLibre GL (OpenStreetMap), whose
// libraries have the same API. Each provider supplies only what differs:
//   setup(options) → { gl, style, route(origin, destination, mode), reverseGeocode(position) }
// route returns an OSRM-shaped route ({ geometry, distance, duration, legs }).

const ROUTE_SOURCE = "use-map-route";
const ROUTE_LAYER = "use-map-route";

// Waits for the style; a tile that fails to load is not a failed map.
const waitForLoad = (map, name) =>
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
      if (event?.tile || event?.sourceId) return;
      map.off("load", onLoad);
      map.off("error", onError);
      reject(event?.error || new Error(`${name} failed to load`));
    };
    map.once("load", onLoad);
    map.on("error", onError);
  });

// "Turn left onto Harper Road" from an OSRM step when the service gives no sentence.
function describeStep(step) {
  const { type, modifier } = step.maneuver ?? {};
  const road = step.name ? ` onto ${step.name}` : "";
  if (type === "depart") return `Head ${modifier ?? "out"}${step.name ? ` on ${step.name}` : ""}`;
  if (type === "arrive") return "Arrive at the destination";
  if (type === "roundabout" || type === "rotary") return `At the roundabout, take the exit${road}`;
  if (modifier === "straight") return `Continue straight${road}`;
  if (modifier) return `Turn ${modifier}${road}`;
  return `Continue${road}`;
}

const routeResult = (name, raw) => ({
  provider: name,
  raw,
  geometry: raw.geometry,
  distanceMeters: raw.distance ?? 0,
  durationSeconds: raw.duration ?? 0,
  steps: (raw.legs?.[0]?.steps || []).map((step) => ({
    instruction: step.maneuver?.instruction || describeStep(step),
    distanceMeters: step.distance ?? 0,
    durationSeconds: step.duration ?? 0,
    type: step.maneuver?.type,
  })),
});

export function createGlMapProvider(name, setup) {
  return {
    name,

    async create({ container, center, zoom, options = {} }) {
      const { gl, style, route, reverseGeocode } = await setup(options);

      const map = new gl.Map({
        container,
        center: [center.lng, center.lat],
        style,
        zoom,
        ...options.mapOptions,
      });

      if (options.navigationControl !== false) {
        map.addControl(new gl.NavigationControl(), "top-right");
      }

      await waitForLoad(map, name);

      let behaviors = {};
      let markers = new Map();
      let routeRequestId = 0;

      const onMapClick = (event) => {
        behaviors.onMapClick?.({
          event,
          position: { lat: event.lngLat.lat, lng: event.lngLat.lng },
          provider: name,
        });
      };
      map.on("click", onMapClick);

      const onZoomEnd = () => behaviors.onZoomEnd?.({ zoom: map.getZoom(), provider: name });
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

        getZoom() {
          return map.getZoom();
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
                behaviors.onMarkerClick?.({ event, marker: current, position: entry.position, provider: name });
              });
              entry.instance = new gl.Marker({ element: entry.node.element, anchor: "center" });
              entry.instance.on("dragend", (event) => {
                entry.position = normalizePosition(entry.instance.getLngLat());
                behaviors.onMarkerDragEnd?.({ event, marker: entry.definition, position: entry.position, provider: name });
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
              const popup = new gl.Popup({ offset: 24, maxWidth: "320px" }).setDOMContent(node.element);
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

        async setRoute(request) {
          if (!request?.origin || !request?.destination) {
            clearRoute();
            return null;
          }

          const currentRequestId = ++routeRequestId;
          const raw = await route(
            normalizePosition(request.origin),
            normalizePosition(request.destination),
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
              new gl.LngLatBounds(coordinates[0], coordinates[0]),
            );
            map.fitBounds(bounds, { padding: request.padding || 60 });
          }

          const result = routeResult(name, raw);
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
            new gl.LngLatBounds([first.lng, first.lat], [first.lng, first.lat]),
          );
          map.fitBounds(bounds, { padding: 60, ...fitOptions });
        },

        async reverseGeocode(position) {
          return reverseGeocode(normalizePosition(position));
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
}

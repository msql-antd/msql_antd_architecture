import { importLibrary, setOptions } from "@googlemaps/js-api-loader";
import { normalizePosition, normalizeTravelMode } from "./coordinates";
import { glide, popupContent } from "./markers";
import { createMarkerNode, createPopupNode } from "./markerNodes";
import { frameworkConfig } from "../../core/config/frameworkConfig";

const PROVIDER = "google";
let loaderConfiguration;

const configureLoader = (options) => {
  const key = (options.apiKey || frameworkConfig.googleMapsApiKey)?.trim();
  if (!key) {
    throw new Error("config.googleMapsApiKey is required to use Google Maps");
  }

  const configuration = {
    key,
    v: options.version || "weekly",
    ...(options.language ? { language: options.language } : {}),
    ...(options.region ? { region: options.region } : {}),
  };
  const signature = JSON.stringify(configuration);

  if (loaderConfiguration && loaderConfiguration !== signature) {
    throw new Error("Google Maps loader options cannot change after initialization");
  }
  if (!loaderConfiguration) {
    setOptions(configuration);
    loaderConfiguration = signature;
  }
};

const normalizeGoogleRoute = (raw) => ({
  provider: PROVIDER,
  raw,
  geometry: (raw.path || []).map((point) => ({ lat: point.lat(), lng: point.lng() })),
  distanceMeters: raw.distanceMeters ?? 0,
  durationSeconds: (raw.durationMillis ?? 0) / 1_000,
  steps: (raw.legs?.[0]?.steps || []).map((step) => ({
    instruction:
      step.navigationInstruction?.instructions ||
      step.instructions ||
      "Continue",
    distanceMeters: step.distanceMeters ?? 0,
    durationSeconds: (step.durationMillis ?? 0) / 1_000,
  })),
});

export const googleMapsProvider = {
  name: PROVIDER,

  async create({ container, center, zoom, options = {} }) {
    configureLoader(options);
    const [{ Map, InfoWindow, LatLngBounds }, { AdvancedMarkerElement }] =
      await Promise.all([importLibrary("maps"), importLibrary("marker")]);

    const map = new Map(container, {
      center,
      zoom,
      mapId:
        options.mapId || frameworkConfig.googleMapId || "DEMO_MAP_ID",
      ...options.mapOptions,
    });

    let behaviors = {};
    let markers = new Map();
    let openPopup = null;
    let polylines = [];
    let routeRequestId = 0;

    const mapClickListener = map.addListener("click", (event) => {
      if (!event.latLng) return;
      behaviors.onMapClick?.({
        event,
        position: { lat: event.latLng.lat(), lng: event.latLng.lng() },
        provider: PROVIDER,
      });
    });

    const zoomListener = map.addListener("zoom_changed", () => {
      behaviors.onZoomEnd?.({ zoom: map.getZoom(), provider: PROVIDER });
    });

    // One popup at a time, like Mapbox; its content renders when it opens.
    const popupNode = createPopupNode();
    const infoWindow = new InfoWindow({ content: popupNode.element });
    infoWindow.addListener("closeclick", () => {
      openPopup = null;
    });

    // Markers by id: an update moves, restyles or removes only what changed.
    const removeMarker = (entry, id) => {
      entry.stopGlide?.();
      entry.instance.map = null;
      entry.node.destroy();
      if (openPopup === id) {
        infoWindow.close();
        openPopup = null;
      }
    };
    const clearMarkers = () => {
      markers.forEach(removeMarker);
      markers = new Map();
    };

    const clearRoute = () => {
      routeRequestId += 1;
      polylines.forEach((polyline) => polyline.setMap(null));
      polylines = [];
    };

    const controller = {
      setBehaviors(nextBehaviors = {}) {
        behaviors = nextBehaviors;
      },

      setCenter(position, movement = {}) {
        const next = normalizePosition(position);
        map.setCenter(next);
        if (movement.zoom !== undefined) map.setZoom(movement.zoom);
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
            entry = { definition, position };
            entry.node = createMarkerNode(definition, kinds, (event, current) => {
              if (current.popup) {
                popupNode.render(popupContent(current));
                infoWindow.open({ anchor: entry.instance, map });
                openPopup = id;
              }
              behaviors.onMarkerClick?.({ event, marker: current, position: entry.position, provider: PROVIDER });
            });
            entry.instance = new AdvancedMarkerElement({ map, position, content: entry.node.element });
            entry.instance.addListener("dragend", (event) => {
              entry.position = event.latLng
                ? { lat: event.latLng.lat(), lng: event.latLng.lng() }
                : normalizePosition(entry.instance.position);
              behaviors.onMarkerDragEnd?.({ event, marker: entry.definition, position: entry.position, provider: PROVIDER });
            });
            markers.set(id, entry);
          } else {
            entry.node.update(definition, kinds);
            entry.stopGlide?.();
            entry.stopGlide = glide(entry.position, position, (step) => {
              entry.instance.position = step;
            });
            entry.position = position;
            if (openPopup === id) popupNode.render(popupContent(definition));
          }

          entry.definition = definition;
          entry.instance.title = definition.title || "";
          entry.instance.gmpDraggable = Boolean(definition.draggable);
        });

        markers.forEach((entry, id) => {
          if (seen.has(id)) return;
          removeMarker(entry, id);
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
        polylines.forEach((polyline) => polyline.setMap(null));
        polylines = [];

        const { Route } = await importLibrary("routes");
        const travelMode = normalizeTravelMode(
          request.travelMode || request.profile,
        ).toUpperCase();
        const { routes = [] } = await Route.computeRoutes({
          origin: normalizePosition(request.origin),
          destination: normalizePosition(request.destination),
          travelMode,
          fields: ["path", "distanceMeters", "durationMillis", "viewport", "legs"],
        });
        const raw = routes[0];
        if (currentRequestId !== routeRequestId || !raw) return null;

        polylines = await Promise.resolve(
          raw.createPolylines({
            polylineOptions: {
              strokeColor: request.color || "#5e6ad2",
              strokeOpacity: request.opacity ?? 0.9,
              strokeWeight: request.width || 4,
            },
          }),
        );
        polylines.forEach((polyline) => polyline.setMap(map));
        if (request.fitBounds !== false && raw.viewport) {
          map.fitBounds(raw.viewport, request.padding || 60);
        }

        const result = normalizeGoogleRoute(raw);
        behaviors.onRoute?.(result);
        return result;
      },

      clearRoute,

      fitBounds(positions, fitOptions = {}) {
        const bounds = new LatLngBounds();
        positions.map(normalizePosition).forEach((position) => bounds.extend(position));
        if (!bounds.isEmpty()) map.fitBounds(bounds, fitOptions.padding || 60);
      },

      async reverseGeocode(position) {
        const { Geocoder } = await importLibrary("geocoding");
        const geocoder = new Geocoder();
        const { results = [] } = await geocoder.geocode({
          location: normalizePosition(position),
        });
        return results[0]?.formatted_address || "";
      },

      resize() {
        map.moveCamera({ center: map.getCenter(), zoom: map.getZoom() });
      },

      getInstance() {
        return map;
      },

      destroy() {
        routeRequestId += 1;
        clearMarkers();
        clearRoute();
        infoWindow.close();
        popupNode.destroy();
        mapClickListener.remove();
        zoomListener.remove();
      },
    };

    return controller;
  },
};

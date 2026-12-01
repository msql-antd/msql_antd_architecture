import { forwardRef, useEffect, useImperativeHandle, useMemo, useRef, useState } from "react";
import { Spin } from "antd";
import useMap from "../../hooks/useMap";
import { frameworkConfig } from "../../core/config/frameworkConfig";
import { clusterMarkers } from "../../services/maps/markers";
import MapLegend from "./MapLegend";

const NO_MARKERS = [];
const NO_KINDS = {};
const NO_BEHAVIORS = {};

// A map from Mapbox or Google with markers drawn the same on both. `kinds`
// styles markers by their kind and status; `legend` shows or hides each
// kind; `cluster` groups crowded markers; `popup` renders a marker's popup;
// `selectedId` rings the chosen marker.
const MapView = forwardRef(function MapView(
  {
    provider = frameworkConfig.mapProvider || "mapbox",
    center,
    zoom = 6,
    markers = NO_MARKERS,
    kinds = NO_KINDS,
    legend = false,
    cluster = false,
    popup,
    selectedId,
    route,
    behaviors = NO_BEHAVIORS,
    providerOptions,
    className = "",
    style,
    loadingFallback,
    errorFallback,
  },
  ref,
) {
  const [hiddenKinds, setHiddenKinds] = useState(() => new Set());
  const [currentZoom, setCurrentZoom] = useState(zoom);
  const actionsRef = useRef(null);

  const shownMarkers = useMemo(() => {
    const visible = markers
      .filter((marker) => !hiddenKinds.has(marker.kind))
      .map((marker) => ({
        ...marker,
        selected: marker.selected ?? (selectedId !== undefined && String(marker.id) === String(selectedId)),
        popup: marker.popup ?? popup,
      }));
    return cluster ? clusterMarkers(visible, currentZoom, cluster === true ? undefined : cluster) : visible;
  }, [cluster, currentZoom, hiddenKinds, markers, popup, selectedId]);

  // A click on a cluster zooms to its markers; the page sees other clicks.
  const mapBehaviors = useMemo(() => ({
    ...behaviors,
    onZoomEnd: (event) => {
      setCurrentZoom(Math.round(event.zoom));
      behaviors.onZoomEnd?.(event);
    },
    onMarkerClick: (event) => {
      if (event.marker?.cluster) {
        actionsRef.current?.fitBounds(event.marker.children.map((child) => child.position), { padding: 80 });
        return;
      }
      behaviors.onMarkerClick?.({ ...event, marker: markers.find((marker) => String(marker.id) === String(event.marker?.id)) ?? event.marker });
    },
  }), [actionsRef, behaviors, markers]);

  const {
    actions,
    containerRef,
    error,
    provider: activeProvider,
    status,
  } = useMap({
    provider,
    center,
    zoom,
    markers: shownMarkers,
    kinds,
    route,
    behaviors: mapBehaviors,
    providerOptions,
  });
  useEffect(() => {
    actionsRef.current = actions;
  }, [actions]);

  useImperativeHandle(ref, () => actions, [actions]);

  const toggleKind = (kind) => setHiddenKinds((current) => {
    const next = new Set(current);
    if (next.has(kind)) next.delete(kind);
    else next.add(kind);
    return next;
  });

  return (
    <div
      className={`relative overflow-hidden ${className}`}
      style={{ minHeight: 280, ...style }}
      data-map-provider={activeProvider}
    >
      <div ref={containerRef} className="h-full w-full" />
      {legend && status === "ready" && Object.keys(kinds).length > 0 && (
        <MapLegend kinds={kinds} markers={markers} hiddenKinds={hiddenKinds} onToggle={toggleKind} />
      )}
      {status === "loading" && (
        loadingFallback || (
          <div className="absolute inset-0 z-10 flex items-center justify-center bg-[var(--ads-surface-raised,#f2f2ef)]">
            <Spin />
          </div>
        )
      )}
      {status === "error" && (
        errorFallback || (
          <div
            role="alert"
            className="absolute inset-0 z-10 flex items-center justify-center bg-[var(--ads-surface-raised,#f2f2ef)] p-6 text-center text-sm text-[var(--ads-danger,#b42318)]"
          >
            {error?.message || "The map could not be loaded"}
          </div>
        )
      )}
    </div>
  );
});

export default MapView;

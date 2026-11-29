import { useCallback, useEffect, useMemo, useState } from "react";
import { getSocket } from "../services/socketClient";

const NO_MARKERS = [];
const byKey = (markers, key) => new Map(markers.map((marker) => [String(marker[key]), marker]));

// Markers kept current from a realtime event the server sends, for example
// realtime.emitToAll("fleet.positions", { id: "GT-1042-22", position, rotation }).
// Each update is one marker or a list; it is merged into the marker with the
// same id, and { id, removed: true } takes a marker off. `initial` (a
// memoized list, such as useList's data) starts the map and replaces it
// when it changes.
export default function useLiveMarkers(event, { initial = NO_MARKERS, key = "id" } = {}) {
  const [markersById, setMarkersById] = useState(() => byKey(initial, key));
  const [startedFrom, setStartedFrom] = useState({ initial, key });

  // A new initial list (or key) starts the markers again.
  if (startedFrom.initial !== initial || startedFrom.key !== key) {
    setStartedFrom({ initial, key });
    setMarkersById(byKey(initial, key));
  }

  const upsert = useCallback((update) => {
    const items = (Array.isArray(update) ? update : [update]).filter((item) => item && item[key] !== undefined && item[key] !== null);
    if (!items.length) return;
    setMarkersById((current) => {
      const next = new Map(current);
      for (const item of items) {
        const id = String(item[key]);
        if (item.removed) next.delete(id);
        else next.set(id, { ...next.get(id), ...item });
      }
      return next;
    });
  }, [key]);

  const remove = useCallback((id) => upsert({ [key]: id, removed: true }), [key, upsert]);

  useEffect(() => {
    if (!event) return undefined;
    const socket = getSocket();
    socket.on(event, upsert);
    return () => socket.off(event, upsert);
  }, [event, upsert]);

  const markers = useMemo(() => [...markersById.values()], [markersById]);
  return { markers, upsert, remove };
}

// What a marker looks like and where it goes, the same for every map
// provider. A marker is a plain object:
//   { id, position: { lat, lng }, kind, status, rotation, icon, label,
//     title, color, selected, draggable, popup, data }
// `kinds` (MapView's kinds prop) gives each kind its label, shape, size,
// icon and colours by status, so a page's markers only carry their data.

const DEFAULT_COLOR = '#5e6ad2';

const statusOf = (kind, status) => {
  const entry = kind?.statuses?.[status];
  return typeof entry === 'string' ? { color: entry } : entry ?? {};
};

export function markerAppearance(marker, kinds = {}) {
  const kind = kinds[marker.kind];
  const status = statusOf(kind, marker.status);
  const rotation = Number.isFinite(Number(marker.rotation)) && marker.rotation !== null && marker.rotation !== '' ? Number(marker.rotation) : null;
  return {
    shape: marker.shape ?? kind?.shape ?? 'circle',
    size: marker.size ?? kind?.size ?? (kind ? 34 : 22),
    color: marker.color ?? status.color ?? kind?.color ?? DEFAULT_COLOR,
    icon: marker.icon ?? status.icon ?? kind?.icon ?? null,
    rotation,
    label: marker.label ?? null,
    selected: Boolean(marker.selected),
    title: marker.title ?? marker.label ?? kind?.label ?? 'Map marker',
  };
}

// A status's name and colour for the legend: { moving: '#0f766e' } or
// { moving: { color, label } }.
export function legendStatuses(kind) {
  return Object.entries(kind?.statuses ?? {}).map(([key, entry]) => {
    const status = typeof entry === 'string' ? { color: entry } : entry;
    return { key, color: status.color ?? kind.color ?? DEFAULT_COLOR, label: status.label ?? key.charAt(0).toUpperCase() + key.slice(1).replaceAll('_', ' ') };
  });
}

// Web-mercator pixels at a zoom level: the grid map tiles use.
export function worldPixels({ lat, lng }, zoom) {
  const scale = 256 * 2 ** zoom;
  const sin = Math.min(Math.max(Math.sin((lat * Math.PI) / 180), -0.9999), 0.9999);
  return {
    x: ((lng + 180) / 360) * scale,
    y: (0.5 - Math.log((1 + sin) / (1 - sin)) / (4 * Math.PI)) * scale,
  };
}

// Markers closer than `radius` pixels at this zoom become one cluster
// marker { id, cluster: true, count, position, children }. Selected
// markers and zooms at or past maxZoom are never grouped.
export function clusterMarkers(markers, zoom, { radius = 60, maxZoom = 16 } = {}) {
  if (zoom >= maxZoom || markers.length < 2) return markers;
  const cells = new Map();
  const loose = [];
  for (const marker of markers) {
    if (marker.selected || !marker.position) {
      loose.push(marker);
      continue;
    }
    const { x, y } = worldPixels(marker.position, zoom);
    const key = `${Math.floor(x / radius)}:${Math.floor(y / radius)}`;
    if (!cells.has(key)) cells.set(key, []);
    cells.get(key).push(marker);
  }
  const grouped = [...cells.entries()].map(([key, members]) => {
    if (members.length === 1) return members[0];
    const lat = members.reduce((sum, member) => sum + Number(member.position.lat), 0) / members.length;
    const lng = members.reduce((sum, member) => sum + Number(member.position.lng), 0) / members.length;
    return {
      id: `cluster:${zoom}:${key}`,
      cluster: true,
      count: members.length,
      position: { lat, lng },
      children: members,
      title: `${members.length} markers`,
    };
  });
  return [...grouped, ...loose];
}

const prefersReducedMotion = () => typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

// Moves a marker from one position to the next over `duration` ms and
// returns a cancel function; reduced-motion users get the jump.
export function glide(from, to, onStep, duration = 800) {
  if (!from || prefersReducedMotion() || typeof requestAnimationFrame === 'undefined'
    || (from.lat === to.lat && from.lng === to.lng)) {
    onStep(to);
    return () => {};
  }
  const started = performance.now();
  let frame = requestAnimationFrame(function step(now) {
    const progress = Math.min((now - started) / duration, 1);
    const eased = 1 - (1 - progress) ** 3;
    onStep({ lat: from.lat + (to.lat - from.lat) * eased, lng: from.lng + (to.lng - from.lng) * eased });
    if (progress < 1) frame = requestAnimationFrame(step);
  });
  return () => cancelAnimationFrame(frame);
}

// A popup is text, a React node, or a function of the marker.
export const popupContent = (marker) => (typeof marker.popup === 'function' ? marker.popup(marker) : marker.popup);

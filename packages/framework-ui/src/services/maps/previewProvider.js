import { normalizePosition } from "./coordinates";
import { popupContent, worldPixels } from "./markers";
import { createMarkerNode, createPopupNode } from "./markerNodes";

// A map with no tiles and no key: a plain ground on which the real markers,
// clusters, legend and popups are drawn. For the docs, tests and building a
// page before a Mapbox or Google key exists. Drag to move, + and − to zoom.
const PROVIDER = "preview";
const GLIDE_MS = 800;

function fromWorldPixels({ x, y }, zoom) {
  const scale = 256 * 2 ** zoom;
  const lng = (x / scale) * 360 - 180;
  const n = Math.PI - (2 * Math.PI * y) / scale;
  return { lat: (180 / Math.PI) * Math.atan(Math.sinh(n)), lng };
}

const reducedMotion = () => typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

export const previewProvider = {
  name: PROVIDER,

  async create({ container, center, zoom, options = {} }) {
    let view = { center: normalizePosition(center), zoom };
    let behaviors = {};
    const markers = new Map();
    let openPopup = null;

    const ground = document.createElement("div");
    Object.assign(ground.style, {
      position: "absolute",
      inset: "0",
      overflow: "hidden",
      background: options.background || "#ebeee8",
      backgroundImage: "linear-gradient(#ffffff 3px, transparent 3px), linear-gradient(90deg, #ffffff 3px, transparent 3px)",
      cursor: "grab",
      touchAction: "none",
    });
    container.style.position = "relative";
    container.appendChild(ground);

    const layer = document.createElement("div");
    Object.assign(layer.style, { position: "absolute", inset: "0", pointerEvents: "none" });
    ground.appendChild(layer);

    const popupNode = createPopupNode();
    const popup = document.createElement("div");
    Object.assign(popup.style, {
      position: "absolute", zIndex: "3", display: "none", pointerEvents: "auto", minWidth: "200px", maxWidth: "300px",
      padding: "12px 14px", background: "#ffffff", borderRadius: "12px", boxShadow: "0 10px 30px rgba(0,0,0,.18)",
      transform: "translate(-50%, calc(-100% - 28px))", color: "#1c1c1a", font: "13px/1.45 Inter, system-ui, sans-serif",
    });
    const closePopup = document.createElement("button");
    closePopup.type = "button";
    closePopup.setAttribute("aria-label", "Close");
    closePopup.textContent = "×";
    Object.assign(closePopup.style, { position: "absolute", top: "4px", right: "6px", border: "0", background: "transparent", fontSize: "18px", cursor: "pointer", color: "#5f5f5a" });
    popup.append(closePopup, popupNode.element);
    ground.appendChild(popup);

    const controls = document.createElement("div");
    Object.assign(controls.style, { position: "absolute", top: "12px", right: "12px", zIndex: "4", display: "flex", flexDirection: "column", background: "#ffffff", borderRadius: "10px", boxShadow: "0 2px 8px rgba(0,0,0,.12)", overflow: "hidden" });
    const zoomButton = (label, text, step) => {
      const button = document.createElement("button");
      button.type = "button";
      button.setAttribute("aria-label", label);
      button.textContent = text;
      Object.assign(button.style, { width: "36px", height: "36px", border: "0", background: "#ffffff", fontSize: "18px", cursor: "pointer", color: "#1c1c1a" });
      button.addEventListener("click", (event) => {
        event.stopPropagation();
        controller.setZoom(view.zoom + step);
      });
      return button;
    };
    controls.append(zoomButton("Zoom in", "+", 1), zoomButton("Zoom out", "−", -1));
    ground.appendChild(controls);

    const note = document.createElement("span");
    note.textContent = options.note ?? "Preview map · no tiles";
    Object.assign(note.style, { position: "absolute", right: "10px", bottom: "8px", zIndex: "2", font: "11px Inter, system-ui, sans-serif", color: "#5f5f5a" });
    ground.appendChild(note);

    const size = () => ({ width: container.clientWidth || 800, height: container.clientHeight || 400 });
    const toScreen = (position) => {
      const point = worldPixels(position, view.zoom);
      const middle = worldPixels(view.center, view.zoom);
      const { width, height } = size();
      return { x: point.x - middle.x + width / 2, y: point.y - middle.y + height / 2 };
    };
    const toPosition = (x, y) => {
      const middle = worldPixels(view.center, view.zoom);
      const { width, height } = size();
      return fromWorldPixels({ x: middle.x + x - width / 2, y: middle.y + y - height / 2 }, view.zoom);
    };

    const place = (entry, { animate = false } = {}) => {
      const { x, y } = toScreen(entry.position);
      entry.node.element.style.transition = animate && !reducedMotion() ? `transform ${GLIDE_MS}ms cubic-bezier(.2,.7,.3,1)` : "none";
      entry.node.element.style.transform = `translate(${x}px, ${y}px) translate(-50%, -50%)`;
    };
    const placePopup = () => {
      const entry = openPopup && markers.get(openPopup);
      if (!entry) return;
      const { x, y } = toScreen(entry.position);
      popup.style.left = `${x}px`;
      popup.style.top = `${y}px`;
    };
    // The ground's road grid moves with the view, so dragging feels like a map.
    const layout = () => {
      const middle = worldPixels(view.center, view.zoom);
      const cell = 96;
      ground.style.backgroundSize = `${cell}px ${cell}px`;
      ground.style.backgroundPosition = `${-middle.x % cell}px ${-middle.y % cell}px`;
      markers.forEach((entry) => place(entry));
      placePopup();
    };

    const hidePopup = () => {
      popup.style.display = "none";
      openPopup = null;
    };
    closePopup.addEventListener("click", (event) => {
      event.stopPropagation();
      hidePopup();
    });

    const changeView = (next) => {
      const zoomChanged = next.zoom !== undefined && next.zoom !== view.zoom;
      view = { center: next.center ?? view.center, zoom: next.zoom ?? view.zoom };
      layout();
      if (zoomChanged) behaviors.onZoomEnd?.({ zoom: view.zoom, provider: PROVIDER });
    };

    let drag = null;
    const onPointerDown = (event) => {
      if (event.target !== ground && event.target !== layer) return;
      drag = { x: event.clientX, y: event.clientY, center: view.center, moved: false };
      ground.setPointerCapture?.(event.pointerId);
      ground.style.cursor = "grabbing";
    };
    const onPointerMove = (event) => {
      if (!drag) return;
      const dx = event.clientX - drag.x;
      const dy = event.clientY - drag.y;
      if (Math.abs(dx) + Math.abs(dy) > 3) drag.moved = true;
      const start = worldPixels(drag.center, view.zoom);
      view = { ...view, center: fromWorldPixels({ x: start.x - dx, y: start.y - dy }, view.zoom) };
      layout();
    };
    const onPointerUp = (event) => {
      if (!drag) return;
      const wasClick = !drag.moved;
      drag = null;
      ground.style.cursor = "grab";
      if (wasClick) {
        const box = ground.getBoundingClientRect();
        behaviors.onMapClick?.({ event, position: toPosition(event.clientX - box.left, event.clientY - box.top), provider: PROVIDER });
      }
    };
    ground.addEventListener("pointerdown", onPointerDown);
    ground.addEventListener("pointermove", onPointerMove);
    ground.addEventListener("pointerup", onPointerUp);

    const controller = {
      setBehaviors(next = {}) {
        behaviors = next;
      },

      setCenter(position, movement = {}) {
        changeView({ center: normalizePosition(position), zoom: movement.zoom });
      },

      setZoom(nextZoom) {
        changeView({ zoom: Math.max(2, Math.min(19, Math.round(nextZoom))) });
      },

      getZoom() {
        return view.zoom;
      },

      setMarkers(definitions = [], kinds = {}) {
        const seen = new Set();
        definitions.forEach((definition, index) => {
          const id = String(definition.id ?? index);
          const position = normalizePosition(definition.position || definition);
          seen.add(id);
          let entry = markers.get(id);
          if (!entry) {
            entry = { position };
            entry.node = createMarkerNode(definition, kinds, (event, current) => {
              event.stopPropagation?.();
              if (current.popup) {
                popupNode.render(popupContent(current));
                openPopup = id;
                popup.style.display = "block";
                placePopup();
              }
              behaviors.onMarkerClick?.({ event, marker: current, position: entry.position, provider: PROVIDER });
            });
            Object.assign(entry.node.element.style, { position: "absolute", left: "0", top: "0", pointerEvents: "auto" });
            layer.appendChild(entry.node.element);
            markers.set(id, entry);
            place(entry);
          } else {
            entry.node.update(definition, kinds);
            entry.position = position;
            place(entry, { animate: true });
            if (openPopup === id) {
              popupNode.render(popupContent(definition));
              placePopup();
            }
          }
          entry.definition = definition;
        });
        markers.forEach((entry, id) => {
          if (seen.has(id)) return;
          entry.node.element.remove();
          entry.node.destroy();
          markers.delete(id);
          if (openPopup === id) hidePopup();
        });
      },

      async setRoute() {
        return null;
      },

      clearRoute() {},

      fitBounds(positions, fitOptions = {}) {
        const points = positions.map(normalizePosition);
        if (!points.length) return;
        const padding = fitOptions.padding ?? 60;
        const { width, height } = size();
        const lat = points.reduce((sum, point) => sum + point.lat, 0) / points.length;
        const lng = points.reduce((sum, point) => sum + point.lng, 0) / points.length;
        let zoom = 18;
        for (; zoom > 2; zoom -= 1) {
          const projected = points.map((point) => worldPixels(point, zoom));
          const spanX = Math.max(...projected.map((p) => p.x)) - Math.min(...projected.map((p) => p.x));
          const spanY = Math.max(...projected.map((p) => p.y)) - Math.min(...projected.map((p) => p.y));
          if (spanX <= width - padding * 2 && spanY <= height - padding * 2) break;
        }
        changeView({ center: { lat, lng }, zoom });
      },

      async reverseGeocode() {
        return "";
      },

      resize() {
        layout();
      },

      getInstance() {
        return ground;
      },

      destroy() {
        markers.forEach((entry) => entry.node.destroy());
        markers.clear();
        popupNode.destroy();
        ground.removeEventListener("pointerdown", onPointerDown);
        ground.removeEventListener("pointermove", onPointerMove);
        ground.removeEventListener("pointerup", onPointerUp);
        ground.remove();
      },
    };

    layout();
    return controller;
  },
};

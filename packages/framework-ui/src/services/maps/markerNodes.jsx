import { createRoot } from 'react-dom/client';
import { markerAppearance } from './markers';
import MapMarker from '../../components/map/MapMarker';

// The DOM pieces a map provider places on its map: a marker drawn by React
// (so Mapbox and Google show the same thing) and a popup whose content is
// any React node. Each has update and destroy.

// A marker element for a provider. `onActivate` runs on click and on Enter
// or Space, so a keyboard can open markers too.
export function createMarkerNode(marker, kinds, onActivate) {
    const element = document.createElement('div');
    element.tabIndex = 0;
    element.setAttribute('role', 'button');
    element.style.cursor = 'pointer';
    const root = createRoot(element);
    let current = marker;
    const render = () => {
        element.setAttribute('aria-label', current.cluster ? `${current.count} markers` : markerAppearance(current, kinds).title);
        element.setAttribute('aria-pressed', String(Boolean(current.selected)));
        root.render(<MapMarker marker={current} kinds={kinds} />);
    };
    const activate = (event) => onActivate?.(event, current);
    const onKey = (event) => {
        if (event.key === 'Enter' || event.key === ' ') {
            event.preventDefault();
            activate(event);
        }
    };
    element.addEventListener('click', activate);
    element.addEventListener('keydown', onKey);
    render();
    return {
        element,
        update(next, nextKinds = kinds) {
            current = next;
            kinds = nextKinds;
            render();
        },
        destroy() {
            element.removeEventListener('click', activate);
            element.removeEventListener('keydown', onKey);
            // Unmounting during a React render warns; defer it a tick.
            setTimeout(() => root.unmount(), 0);
        },
    };
}

export function createPopupNode() {
    const element = document.createElement('div');
    const root = createRoot(element);
    return {
        element,
        render(content) {
            root.render(typeof content === 'string' ? <span>{content}</span> : content ?? null);
        },
        destroy() {
            setTimeout(() => root.unmount(), 0);
        },
    };
}

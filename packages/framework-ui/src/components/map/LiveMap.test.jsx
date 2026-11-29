import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, renderHook, screen } from '@testing-library/react';
import { clusterMarkers, legendStatuses, markerAppearance } from '../../services/maps/markers';
import MapMarker from './MapMarker';
import MapView from './MapView';

const socket = vi.hoisted(() => {
  const handlers = {};
  return {
    handlers,
    on: vi.fn((event, handler) => { handlers[event] = handler; }),
    off: vi.fn((event) => { delete handlers[event]; }),
  };
});
vi.mock('../../services/socketClient', () => ({ getSocket: () => socket }));
const { default: useLiveMarkers } = await import('../../hooks/useLiveMarkers');

const KINDS = {
  vehicle: { label: 'Vehicles', shape: 'circle', statuses: { moving: '#0f766e', idle: { color: '#b45309', label: 'Idle' }, offline: '#9a9a94' } },
  incident: { label: 'Incidents', shape: 'square', icon: 'WarningOutlined', statuses: { open: '#c2410c', critical: '#b42318' } },
  depot: { label: 'Depots', shape: 'square', icon: 'HomeOutlined', color: '#1c1c1a' },
};
// Kumasi: two vans a few metres apart, one across town, one incident, one depot.
const MARKERS = [
  { id: 'GT-1042-22', kind: 'vehicle', status: 'moving', rotation: 45, position: { lat: 6.6885, lng: -1.6244 } },
  { id: 'GW-2210-23', kind: 'vehicle', status: 'idle', position: { lat: 6.6886, lng: -1.6245 } },
  { id: 'AS-771-21', kind: 'vehicle', status: 'moving', position: { lat: 6.72, lng: -1.58 } },
  { id: 'INC-7', kind: 'incident', status: 'critical', position: { lat: 6.70, lng: -1.61 } },
  { id: 'D-1', kind: 'depot', label: 'Suame depot', position: { lat: 6.71, lng: -1.63 } },
];

afterEach(cleanup);

describe('marker appearance', () => {
  it('comes from the kind and status, with the marker able to override', () => {
    expect(markerAppearance(MARKERS[0], KINDS)).toMatchObject({ shape: 'circle', size: 34, color: '#0f766e', rotation: 45, icon: null });
    expect(markerAppearance(MARKERS[1], KINDS)).toMatchObject({ color: '#b45309', rotation: null });
    expect(markerAppearance(MARKERS[3], KINDS)).toMatchObject({ shape: 'square', color: '#b42318', icon: 'WarningOutlined' });
    expect(markerAppearance({ ...MARKERS[3], color: '#000' }, KINDS).color).toBe('#000');
    // A marker without a kind keeps the old small coloured dot.
    expect(markerAppearance({ id: 1, color: '#123456', title: 'Branch' })).toMatchObject({ size: 22, color: '#123456', title: 'Branch' });
  });

  it('gives the legend each status colour and name', () => {
    expect(legendStatuses(KINDS.vehicle)).toEqual([
      { key: 'moving', color: '#0f766e', label: 'Moving' },
      { key: 'idle', color: '#b45309', label: 'Idle' },
      { key: 'offline', color: '#9a9a94', label: 'Offline' },
    ]);
  });
});

describe('clustering', () => {
  it('groups markers that share a spot when zoomed out, and none past the max zoom', () => {
    const clustered = clusterMarkers(MARKERS, 14);
    const cluster = clustered.find((marker) => marker.cluster);
    expect(cluster).toMatchObject({ count: 2, title: '2 markers' });
    expect(cluster.children.map((marker) => marker.id)).toEqual(['GT-1042-22', 'GW-2210-23']);
    expect(clustered).toHaveLength(4);
    expect(clusterMarkers(MARKERS, 17)).toBe(MARKERS);
  });

  it('never folds a selected marker into a cluster', () => {
    const marked = MARKERS.map((marker) => ({ ...marker, selected: marker.id === 'GT-1042-22' }));
    expect(clusterMarkers(marked, 14).some((marker) => marker.cluster)).toBe(false);
  });
});

describe('a marker on the map', () => {
  it('points its arrow where it is heading, and shows its label', () => {
    const { container } = render(<MapMarker marker={{ ...MARKERS[0], label: 'GT-1042-22' }} kinds={KINDS} />);
    expect(container.querySelector('svg').style.transform).toBe('rotate(45deg)');
    expect(screen.getByText('GT-1042-22')).toBeTruthy();
  });

  it('draws an icon by name, and a cluster as its count', () => {
    const { container } = render(<MapMarker marker={MARKERS[4]} kinds={KINDS} />);
    expect(container.querySelector('.anticon-home')).toBeTruthy();
    cleanup();
    render(<MapMarker marker={{ id: 'c', cluster: true, count: 24, position: { lat: 0, lng: 0 } }} kinds={KINDS} />);
    expect(screen.getByText('24')).toBeTruthy();
  });
});

describe('useLiveMarkers', () => {
  it('merges each update into the marker with the same id, adds new ones and removes on request', () => {
    const initial = MARKERS.slice(0, 2);
    const { result, unmount } = renderHook(() => useLiveMarkers('fleet.positions', { initial }));
    expect(socket.on).toHaveBeenCalledWith('fleet.positions', expect.any(Function));

    act(() => socket.handlers['fleet.positions']({ id: 'GT-1042-22', position: { lat: 6.69, lng: -1.62 }, rotation: 90 }));
    expect(result.current.markers[0]).toMatchObject({ id: 'GT-1042-22', kind: 'vehicle', rotation: 90, position: { lat: 6.69, lng: -1.62 } });

    act(() => socket.handlers['fleet.positions']([{ id: 'NEW-1', kind: 'vehicle', position: { lat: 6.7, lng: -1.6 } }, { id: 'GW-2210-23', removed: true }]));
    expect(result.current.markers.map((marker) => marker.id)).toEqual(['GT-1042-22', 'NEW-1']);

    unmount();
    expect(socket.off).toHaveBeenCalledWith('fleet.positions', expect.any(Function));
  });
});

describe('MapView with kinds, legend and clusters', () => {
  // A provider stand-in that records what the map was asked to show.
  function fakeProvider() {
    const calls = { markers: [], kinds: null, fitBounds: [] };
    let behaviors = {};
    return {
      calls,
      click: (marker) => behaviors.onMarkerClick({ marker, position: marker.position }),
      zoomTo: (zoom) => behaviors.onZoomEnd({ zoom }),
      provider: {
        name: 'fake',
        create: async () => ({
          setBehaviors: (next) => { behaviors = next; },
          setCenter: vi.fn(), setZoom: vi.fn(), setRoute: vi.fn(), resize: vi.fn(), destroy: vi.fn(),
          setMarkers: (markers, kinds) => { calls.markers = markers; calls.kinds = kinds; },
          fitBounds: (positions) => calls.fitBounds.push(positions),
        }),
      },
    };
  }

  it('shows each kind with its count, and hides a kind when its box is cleared', async () => {
    const map = fakeProvider();
    render(<MapView provider={map.provider} markers={MARKERS} kinds={KINDS} legend style={{ height: 400 }} />);
    const vehicles = await screen.findByRole('checkbox', { name: /Vehicles/ });
    await act(async () => {});
    expect(screen.getByText('Idle')).toBeTruthy();
    expect(map.calls.markers).toHaveLength(5);
    expect(map.calls.kinds).toBe(KINDS);

    fireEvent.click(vehicles);
    expect(map.calls.markers.map((marker) => marker.id)).toEqual(['INC-7', 'D-1']);
  });

  it('groups crowded markers, zooms to a cluster when it is clicked, and passes other clicks to the page with the marker given', async () => {
    const map = fakeProvider();
    const onMarkerClick = vi.fn();
    render(<MapView provider={map.provider} markers={MARKERS} kinds={KINDS} cluster zoom={14} behaviors={{ onMarkerClick }} />);
    await screen.findByText((_, element) => element?.getAttribute('data-map-provider') === 'fake');
    await act(async () => {});

    const cluster = map.calls.markers.find((marker) => marker.cluster);
    expect(cluster.count).toBe(2);
    act(() => map.click(cluster));
    expect(map.calls.fitBounds[0]).toEqual([MARKERS[0].position, MARKERS[1].position]);
    expect(onMarkerClick).not.toHaveBeenCalled();

    act(() => map.click(map.calls.markers.find((marker) => marker.id === 'D-1')));
    expect(onMarkerClick).toHaveBeenCalledWith(expect.objectContaining({ marker: MARKERS[4] }));

    act(() => map.zoomTo(17));
    expect(map.calls.markers.some((marker) => marker.cluster)).toBe(false);
  });

  it('rings the selected marker and gives every marker the page’s popup', async () => {
    const map = fakeProvider();
    const popup = (marker) => `Van ${marker.id}`;
    render(<MapView provider={map.provider} markers={MARKERS} kinds={KINDS} selectedId="GT-1042-22" popup={popup} />);
    await act(async () => {});
    const selected = map.calls.markers.find((marker) => marker.id === 'GT-1042-22');
    expect(selected.selected).toBe(true);
    expect(selected.popup).toBe(popup);
    expect(map.calls.markers.find((marker) => marker.id === 'D-1').selected).toBe(false);
  });
});

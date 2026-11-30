import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { previewProvider } from './previewProvider';
import { listMapProviders } from './mapProviderRegistry';
import LiveMapDemo from '../../pages/docs/LiveMapDemo';

const KINDS = { vehicle: { label: 'Vehicles', statuses: { moving: '#0f766e' } } };
const VAN = { id: 'GT-1042-22', kind: 'vehicle', status: 'moving', rotation: 45, position: { lat: 6.6885, lng: -1.6244 }, popup: 'Kofi Asante' };

async function makeMap() {
  const container = document.createElement('div');
  document.body.appendChild(container);
  const behaviors = { onMarkerClick: vi.fn(), onZoomEnd: vi.fn() };
  const map = await previewProvider.create({ container, center: VAN.position, zoom: 14 });
  map.setBehaviors(behaviors);
  return { map, container, behaviors };
}

afterEach(() => {
  cleanup();
  document.body.innerHTML = '';
});

describe('preview provider', () => {
  it('is registered next to Mapbox, Google and OpenStreetMap', () => {
    expect(listMapProviders()).toEqual(expect.arrayContaining(['mapbox', 'google', 'osm', 'preview']));
  });

  it('places markers, keeps the same element when one moves, and removes missing ids', async () => {
    const { map, container } = await makeMap();
    await act(async () => map.setMarkers([VAN], KINDS));
    const element = container.querySelector('[role="button"][aria-label]');
    expect(element.style.transform).toMatch(/^translate\(400px, 200px\)/);

    await act(async () => map.setMarkers([{ ...VAN, position: { lat: 6.69, lng: -1.62 } }], KINDS));
    expect(container.querySelector('[role="button"][aria-label]')).toBe(element);
    expect(element.style.transform).not.toMatch(/^translate\(400px, 200px\)/);

    await act(async () => map.setMarkers([], KINDS));
    expect(container.querySelector('[role="button"][aria-label]')).toBeNull();
    map.destroy();
  });

  it('opens a marker’s popup on click or Enter, and reports the click', async () => {
    const { map, container, behaviors } = await makeMap();
    await act(async () => map.setMarkers([VAN], KINDS));
    const element = container.querySelector('[role="button"][aria-label]');

    await act(async () => fireEvent.keyDown(element, { key: 'Enter' }));
    expect(await screen.findByText('Kofi Asante')).toBeTruthy();
    expect(behaviors.onMarkerClick).toHaveBeenCalledWith(expect.objectContaining({ marker: expect.objectContaining({ id: 'GT-1042-22' }), provider: 'preview' }));
    map.destroy();
  });

  it('zooms with its buttons and fits a set of points, telling the page the new zoom', async () => {
    const { map, behaviors } = await makeMap();
    fireEvent.click(screen.getByRole('button', { name: 'Zoom in' }));
    expect(map.getZoom()).toBe(15);
    expect(behaviors.onZoomEnd).toHaveBeenCalledWith({ zoom: 15, provider: 'preview' });

    map.fitBounds([{ lat: 6.60, lng: -1.70 }, { lat: 6.78, lng: -1.55 }]);
    expect(map.getZoom()).toBeLessThan(15);
    map.destroy();
  });
});

describe('the live map demo in the docs', () => {
  it('opens on OpenStreetMap, runs on the preview map with the legend and its controls, and Mapbox and Google wait for a key', async () => {
    render(<LiveMapDemo headingId="demo" />);
    expect(screen.getByRole('radio', { name: 'OpenStreetMap' }).checked).toBe(true);
    fireEvent.click(screen.getByRole('radio', { name: 'Preview' }));
    expect(await screen.findByRole('checkbox', { name: /Vehicles/ })).toBeTruthy();
    expect(screen.getByText('Preview map · no tiles')).toBeTruthy();
    expect(screen.getByRole('radio', { name: 'Mapbox' }).disabled).toBe(true);

    fireEvent.click(screen.getByRole('button', { name: /Pause updates/ }));
    expect(screen.getByRole('button', { name: /Resume updates/ })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Report incident/ }));
    expect(screen.getByText(/INC-1\d reported/)).toBeTruthy();
  });
});

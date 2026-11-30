import { useEffect, useMemo, useRef, useState } from 'react';
import { Button, Segmented, Switch, Tag } from 'antd';
import { PauseOutlined, PlusOutlined, CaretRightOutlined, ReloadOutlined } from '@ant-design/icons';
import MapView from '../../components/map/MapView';
import useLiveMarkers from '../../hooks/useLiveMarkers';
import { frameworkConfig } from '../../core/config/frameworkConfig';

// "Live maps", working: delivery vans around Kumasi that move, turn, stop
// and come back, incidents that can be reported, depots, the legend,
// clusters and popups. The demo calls upsert on a timer; in an app the same
// updates arrive from the server through useLiveMarkers.

const KINDS = {
  vehicle: { label: 'Vehicles', statuses: { moving: '#0f766e', idle: { color: '#b45309', icon: 'ClockCircleOutlined' }, offline: { color: '#9a9a94', icon: 'CloseOutlined' } } },
  incident: { label: 'Incidents', shape: 'square', icon: 'WarningOutlined', statuses: { open: '#c2410c', critical: '#b42318' } },
  depot: { label: 'Depots', shape: 'square', icon: 'HomeOutlined', color: '#1c1c1a' },
};

const CENTER = { lat: 6.6885, lng: -1.6244 };
const VANS = [
  ['GT-1042-22', 'Kofi Asante', 6.6905, -1.6260, 45, 'moving'],
  ['GW-2210-23', 'Ama Mensah', 6.6840, -1.6180, 160, 'moving'],
  ['AS-771-21', 'Yaw Boateng', 6.7010, -1.6330, 0, 'idle'],
  ['GT-5521-24', 'Efua Owusu', 6.6790, -1.6300, 270, 'moving'],
  ['GN-330-20', 'Kwame Adjei', 6.6950, -1.6120, 0, 'offline'],
  ['GT-9184-25', 'Akosua Darko', 6.6870, -1.6215, 300, 'moving'],
  ['GW-6631-24', 'Nana Yeboah', 6.6875, -1.6222, 120, 'moving'],
];
const START = [
  ...VANS.map(([id, driver, lat, lng, rotation, status]) => ({
    id, kind: 'vehicle', status, rotation: status === 'moving' ? rotation : null, label: id === 'GT-1042-22' ? id : undefined,
    position: { lat, lng }, data: { driver, order: `SO-2026-0${380 + id.length}`, speed: status === 'moving' ? 38 : 0 },
  })),
  { id: 'INC-7', kind: 'incident', status: 'critical', position: { lat: 6.6930, lng: -1.6400 }, data: { note: 'Road closed: burst water main', reported: '09:48' } },
  { id: 'INC-8', kind: 'incident', status: 'open', position: { lat: 6.6800, lng: -1.6150 }, data: { note: 'Customer reports a damaged tin', reported: '10:05' } },
  { id: 'D-1', kind: 'depot', label: 'Suame depot', position: { lat: 6.7035, lng: -1.6285 }, data: { note: '14 vans assigned' } },
  { id: 'D-2', kind: 'depot', label: 'Adum depot', position: { lat: 6.6990, lng: -1.6085 }, data: { note: '9 vans assigned' } },
];

function Popup({ marker }) {
  const { data = {} } = marker;
  if (marker.kind === 'vehicle') {
    return (
      <div className="flex flex-col gap-1.5">
        <strong className="text-[14px]">{marker.id}</strong>
        <span><Tag color={KINDS.vehicle.statuses[marker.status]?.color ?? KINDS.vehicle.statuses[marker.status]}>{marker.status}</Tag>{data.speed ? `${data.speed} km/h` : 'Stopped'}</span>
        <span className="text-[#5f5f5a]">{data.driver} · {data.order}</span>
      </div>
    );
  }
  return (
    <div className="flex flex-col gap-1">
      <strong className="text-[14px]">{marker.label ?? marker.id}</strong>
      <span>{data.note}</span>
      {data.reported && <span className="text-[#5f5f5a]">Reported {data.reported}</span>}
    </div>
  );
}
const popup = (marker) => <Popup marker={marker} />;

// One tick of the made-up feed: moving vans drive on and sometimes turn,
// and now and then a van stops or starts.
function nextUpdates(markers, tick) {
  return markers.filter((marker) => marker.kind === 'vehicle' && marker.status !== 'offline').map((van, index) => {
    if ((tick + index) % 9 === 0) {
      const moving = van.status !== 'moving';
      return { id: van.id, status: moving ? 'moving' : 'idle', rotation: moving ? (van.rotation ?? 90) : null, data: { ...van.data, speed: moving ? 30 : 0 } };
    }
    if (van.status !== 'moving') return { id: van.id };
    let rotation = van.rotation ?? 0;
    const away = { lat: van.position.lat - CENTER.lat, lng: van.position.lng - CENTER.lng };
    if (Math.hypot(away.lat, away.lng) > 0.011) rotation = (Math.atan2(-away.lng, -away.lat) * 180) / Math.PI;
    else if ((tick + index) % 4 === 0) rotation += index % 2 ? 35 : -35;
    const radians = (rotation * Math.PI) / 180;
    const step = 0.0011;
    return {
      id: van.id,
      rotation: (rotation + 360) % 360,
      position: { lat: van.position.lat + Math.cos(radians) * step, lng: van.position.lng + Math.sin(radians) * step },
      data: { ...van.data, speed: 30 + ((tick * 7 + index * 5) % 25) },
    };
  });
}

export default function LiveMapDemo({ headingId, title }) {
  const [initial, setInitial] = useState(START);
  const { markers, upsert } = useLiveMarkers(null, { initial });
  const [playing, setPlaying] = useState(true);
  const [cluster, setCluster] = useState(true);
  const [selected, setSelected] = useState('GT-1042-22');
  const [feed, setFeed] = useState([]);
  const [provider, setProvider] = useState('osm');
  const tick = useRef(0);
  const markersRef = useRef(markers);

  useEffect(() => { markersRef.current = markers; }, [markers]);

  useEffect(() => {
    if (!playing) return undefined;
    const timer = setInterval(() => {
      tick.current += 1;
      const updates = nextUpdates(markersRef.current, tick.current);
      upsert(updates);
      const changed = updates.find((update) => update.status);
      if (changed) setFeed((current) => [`${changed.id} is now ${changed.status}`, ...current].slice(0, 3));
    }, 1500);
    return () => clearInterval(timer);
  }, [playing, upsert]);

  const reportIncident = () => {
    const count = markersRef.current.filter((marker) => marker.kind === 'incident').length + 1;
    const id = `INC-${10 + count}`;
    upsert({ id, kind: 'incident', status: 'critical', position: { lat: CENTER.lat + ((count * 37) % 20 - 10) / 1000, lng: CENTER.lng + ((count * 53) % 20 - 10) / 1000 }, data: { note: 'Reported from the demo', reported: 'now' } });
    setFeed((current) => [`${id} reported`, ...current].slice(0, 3));
  };

  const providers = useMemo(() => [
    { value: 'osm', label: 'OpenStreetMap' },
    { value: 'preview', label: 'Preview' },
    { value: 'mapbox', label: 'Mapbox', disabled: !frameworkConfig.mapboxAccessToken },
    { value: 'google', label: 'Google', disabled: !frameworkConfig.googleMapsApiKey },
  ], []);

  return (
    <section className="docs-block docs-live-map" aria-labelledby={headingId}>
      {title && <h2 id={headingId}>{title}</h2>}
      <div className="docs-live-map__bar">
        <Segmented size="small" aria-label="Map provider" value={provider} onChange={setProvider} options={providers} />
        <label className="docs-live-map__switch"><Switch size="small" checked={cluster} onChange={setCluster} /> Group crowded markers</label>
        <span className="docs-live-map__actions">
          <Button size="small" icon={playing ? <PauseOutlined /> : <CaretRightOutlined />} onClick={() => setPlaying((value) => !value)}>
            {playing ? 'Pause updates' : 'Resume updates'}
          </Button>
          <Button size="small" icon={<PlusOutlined />} onClick={reportIncident}>Report incident</Button>
          <Button size="small" icon={<ReloadOutlined />} aria-label="Start again" onClick={() => { setInitial([...START]); setFeed([]); }} />
        </span>
      </div>
      <MapView
        key={provider}
        provider={provider}
        center={CENTER}
        zoom={14}
        markers={markers}
        kinds={KINDS}
        legend
        cluster={cluster}
        selectedId={selected}
        popup={popup}
        behaviors={{ onMarkerClick: ({ marker }) => setSelected(marker.id) }}
        className="docs-live-map__map"
        style={{ height: 460 }}
      />
      <p className="docs-live-map__feed" aria-live="polite">
        {feed.length ? feed.join(' · ') : 'Vans move every 1.5 s. Click a marker for its popup, untick a kind in the legend, or zoom out to see vans grouped.'}
      </p>
      <p className="docs-live-map__note">
        {provider === 'preview'
          ? 'Preview draws the real markers, legend, clusters and popups on a plain ground, with no network at all.'
          : provider === 'osm'
            ? 'OpenStreetMap needs no key. Mapbox and Google light up when config.mapboxAccessToken or config.googleMapsApiKey is set.'
            : 'The same markers on this provider’s own tiles.'}
      </p>
    </section>
  );
}

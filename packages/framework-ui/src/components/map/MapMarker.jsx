import { isValidElement } from 'react';
import { ICON_MAP } from '../../hooks/useIcons';
import { markerAppearance } from '../../services/maps/markers';

// What one marker looks like on the map, on Mapbox and Google alike: a
// badge in its kind's shape and status colour, an icon or a heading arrow,
// and an optional label; or a cluster bubble with its count.
const isImage = (icon) => typeof icon === 'string' && /^(https?:|data:|\/)/.test(icon);

function MarkerIcon({ icon, rotation, size }) {
    if (isValidElement(icon)) return icon;
    if (isImage(icon)) return <img src={icon} alt="" style={{ width: size * 0.62, height: size * 0.62, objectFit: 'contain' }} />;
    const Icon = typeof icon === 'string' ? ICON_MAP[icon] : null;
    if (Icon) return <Icon style={{ fontSize: size * 0.45 }} />;
    if (rotation !== null) {
        // A heading with no icon: an arrow pointing where the marker is going.
        return (
            <svg aria-hidden="true" width={size * 0.47} height={size * 0.47} viewBox="0 0 24 24" style={{ transform: `rotate(${rotation}deg)`, transition: 'transform 400ms ease-out' }}>
                <path d="M12 2 L19 21 L12 17 L5 21 Z" fill="currentColor" />
            </svg>
        );
    }
    return null;
}

export default function MapMarker({ marker, kinds }) {
    if (marker.cluster) {
        const size = Math.min(34 + Math.log10(marker.count) * 10, 56);
        return (
            <span
                className="grid place-items-center rounded-full border-2 border-[var(--ads-accent,#0f766e)] bg-white font-bold text-[var(--ads-accent,#0f766e)]"
                style={{ width: size, height: size, fontSize: size > 44 ? 15 : 13, boxShadow: '0 0 0 6px color-mix(in srgb, var(--ads-accent, #0f766e) 15%, transparent)' }}
            >
                {marker.count}
            </span>
        );
    }
    const look = markerAppearance(marker, kinds);
    return (
        <span className="flex flex-col items-center gap-1">
            <span
                className="grid place-items-center text-white"
                style={{
                    width: look.size,
                    height: look.size,
                    borderRadius: look.shape === 'square' ? 8 : '50%',
                    background: look.color,
                    border: `${look.size >= 30 ? 3 : 2}px solid #fff`,
                    boxShadow: look.selected
                        ? `0 0 0 5px color-mix(in srgb, ${look.color} 28%, transparent), 0 4px 10px rgba(0,0,0,.22)`
                        : '0 3px 8px rgba(0,0,0,.22)',
                    transition: 'background 300ms, box-shadow 200ms',
                }}
            >
                <MarkerIcon icon={look.icon} rotation={look.rotation} size={look.size} />
            </span>
            {look.label && (
                <span className="whitespace-nowrap rounded-md bg-white px-2 py-0.5 text-[11px] font-semibold text-[#1c1c1a] shadow-[0_1px_3px_rgba(0,0,0,.18)]">{look.label}</span>
            )}
        </span>
    );
}


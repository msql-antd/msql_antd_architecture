import { legendStatuses } from "../../services/maps/markers";

// The "On the map" card: each kind with its count and a checkbox to show or
// hide it, then the status colours of the kinds that have them.
export default function MapLegend({ kinds, markers, hiddenKinds, onToggle }) {
  const counts = markers.reduce((result, marker) => {
    result[marker.kind] = (result[marker.kind] ?? 0) + 1;
    return result;
  }, {});
  const statuses = Object.values(kinds).flatMap(legendStatuses);

  return (
    <fieldset className="absolute bottom-4 left-4 z-[5] m-0 flex w-[232px] flex-col gap-2 rounded-xl border-0 bg-white px-3.5 py-3 text-[#1c1c1a] shadow-[0_4px_16px_rgba(0,0,0,.12)]">
      <legend className="float-left p-0 text-xs font-semibold tracking-[0.04em] text-[#5f5f5a]">ON THE MAP</legend>
      {Object.entries(kinds).map(([key, kind]) => (
        <label key={key} className="flex cursor-pointer items-center gap-2.5 text-[13px]">
          <input
            type="checkbox"
            checked={!hiddenKinds.has(key)}
            onChange={() => onToggle(key)}
            className="size-4 accent-[var(--ads-accent,#0f766e)]"
          />
          <span
            aria-hidden="true"
            className="size-[18px]"
            style={{
              borderRadius: kind.shape === "square" ? 5 : "50%",
              background: kind.color ?? legendStatuses(kind)[0]?.color ?? "#5e6ad2",
            }}
          />
          <span className="flex-1">{kind.label ?? key}</span>
          <span className="text-[#5f5f5a]">{counts[key] ?? 0}</span>
        </label>
      ))}
      {statuses.length > 0 && (
        <div className="flex flex-wrap gap-x-3 gap-y-1 border-t border-[#ecece8] pt-2 text-xs text-[#5f5f5a]">
          {statuses.map((status) => (
            <span key={`${status.key}-${status.color}`} className="flex items-center gap-1.5">
              <i aria-hidden="true" className="size-2 rounded-full" style={{ background: status.color }} />
              {status.label}
            </span>
          ))}
        </div>
      )}
    </fieldset>
  );
}

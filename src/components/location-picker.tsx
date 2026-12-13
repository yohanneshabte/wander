import { LocateFixed } from "lucide-react";
import { ANCHORS } from "@/lib/directory/geo";
import { describeState } from "@/lib/location/geolocation";
import type { AreaKey } from "@/lib/location/rank";
import type { UserLocation } from "@/lib/location/use-user-location";
import { cn } from "@/lib/utils";

/**
 * "Use my location" plus a manual area fallback. Shown wherever results can
 * be ordered by distance. No area is pre-selected.
 */
export function LocationPicker({ loc }: { loc: UserLocation }) {
  const message = describeState(loc.state);
  const busy = loc.state.status === "requesting";
  const usingDevice = loc.state.status === "granted";

  return (
    <div className="mt-3">
      <div className="flex gap-2 overflow-x-auto pb-1">
        <button
          type="button"
          onClick={() => void loc.request()}
          disabled={busy}
          className={cn(
            "flex min-h-10 shrink-0 items-center gap-1.5 rounded-full px-3 text-sm",
            usingDevice ? "bg-sage text-primary-fg" : "bg-surface shadow-[var(--shadow-border)]",
          )}
        >
          <LocateFixed className="size-4" strokeWidth={1.75} />
          {usingDevice ? "Using my location" : "Use my location"}
        </button>
        {(Object.keys(ANCHORS) as AreaKey[]).map((k) => (
          <button
            key={k}
            type="button"
            onClick={() => loc.chooseArea(loc.area === k ? null : k)}
            aria-pressed={loc.area === k}
            className={cn(
              "min-h-10 shrink-0 rounded-full px-3 text-sm",
              loc.area === k
                ? "bg-sage text-primary-fg"
                : "bg-surface shadow-[var(--shadow-border)]",
            )}
          >
            {ANCHORS[k].label}
          </button>
        ))}
      </div>
      <p className="mt-1 min-h-4 text-xs text-muted" role="status" aria-live="polite">
        {message ??
          (loc.origin ? "" : "Choose how to measure distance. Nothing is assumed until you do.")}
      </p>
    </div>
  );
}

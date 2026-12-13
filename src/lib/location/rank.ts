import { ANCHORS, miles } from "../directory/geo.ts";
import type { LatLng, LocationState } from "./geolocation.ts";

export type AreaKey = keyof typeof ANCHORS;

/**
 * Picks the origin to measure from. A real device position wins; otherwise a
 * manually chosen catalog area; otherwise null (no origin, no distances).
 * There is deliberately no built-in fallback origin.
 */
export function resolveOrigin(state: LocationState, area: AreaKey | null): LatLng | null {
  if (state.status === "granted") return state.origin;
  if (area) {
    const a = ANCHORS[area];
    return { lat: a.lat, lng: a.lng };
  }
  return null;
}

/**
 * Adds a distance to each row. With an origin: keep rows within `radius`
 * miles, nearest first. Without one: keep every row in its original order
 * with `dist: null`, so the page is still useful before location is known.
 */
export function rankByDistance<T extends LatLng>(
  rows: readonly T[],
  origin: LatLng | null,
  radius: number,
): (T & { dist: number | null })[] {
  if (!origin) return rows.map((r) => ({ ...r, dist: null }));
  return rows
    .map((r) => ({ ...r, dist: miles(origin, r) }))
    .filter((r) => r.dist <= radius)
    .sort((a, b) => a.dist - b.dist);
}

export function formatDistance(dist: number | null): string | null {
  return dist === null ? null : `${dist.toFixed(1)} mi`;
}

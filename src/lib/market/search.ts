/**
 * Offline Search — filters LISTING_SEED in the browser (100-mile radius
 * around the user's origin; with no origin, every match is listed).
 * No network. Used by /search so the printed QR still works without sign-in.
 */
import { LISTING_SEED, type ListingCard } from "./listings";
import { rankByDistance } from "@/lib/location/rank";
import type { LatLng } from "@/lib/location/geolocation";
import { placeMatchesTag } from "./tags";

export const RADIUS_MI = 100;

export type PlaceHit = ListingCard & { dist: number | null };

export type SearchQuery = {
  q?: string;
  tag?: string;
  maxPrice?: number;
  /** The user's origin. Null or missing means unknown: no distance filter. */
  origin?: LatLng | null;
  radius?: number;
};

export function searchPlaces(opts: SearchQuery = {}): PlaceHit[] {
  const radius = opts.radius ?? RADIUS_MI;
  const q = (opts.q ?? "").trim().toLowerCase();
  let rows: PlaceHit[] = rankByDistance(LISTING_SEED, opts.origin ?? null, radius);

  if (opts.tag) rows = rows.filter((p) => placeMatchesTag(p, opts.tag!));
  if (opts.maxPrice) rows = rows.filter((p) => p.fromPrice <= opts.maxPrice!);
  if (q) {
    rows = rows.filter((p) =>
      `${p.name} ${p.city} ${p.kind} ${p.tags.join(" ")} ${p.pitch}`.toLowerCase().includes(q),
    );
  }
  return rows;
}

export function placeById(id: string) {
  return LISTING_SEED.find((p) => p.id === id) ?? null;
}

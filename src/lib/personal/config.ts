/** Personal 0.3 alpha: the venue list and defaults. Bookkeeping only; no health guidance (docs/HEALTH.md). */

/** Venues are generic labels + optional external links. Their own apps stay the booking layer. */
export type Venue = { id: string; name: string; url: string };

export const VENUES: Venue[] = [
  { id: "sauna-studio", name: "Sauna studio", url: "" },
  { id: "bathhouse", name: "Bathhouse", url: "" },
  { id: "studio", name: "Studio", url: "" },
  { id: "home", name: "Home", url: "" },
];

/** Unlimited membership defaults; the venue name and price are editable in the UI. */
export const MEMBERSHIP_DEFAULT = {
  label: "Sauna studio (unlimited)",
  venueName: "Sauna studio",
  monthlyPrice: 0,
};

/** Credit counter defaults: generic package label and starting count only. */
export const CREDITS_DEFAULT = {
  label: "Session pack",
  total: 4,
};

/** Plain spend categories. Whether a purchase is eligible for any plan is not decided here. */
export const SPEND_CATEGORIES = ["Sessions", "Membership", "Gear", "Other"] as const;

/** Personal 0.3 alpha: one swap point for the second modality and the venue list. */

export type ModalityKey = "contrast" | "cold_plunge" | "steam";

/**
 * Second modality stacked on the water-first layer. Repo evidence did not name
 * one, so contrast (hot/cold alternating) is the default. Swap this one value.
 */
export const SECOND_MODALITY: ModalityKey = "contrast";

/** Venues are generic labels + optional external links. Their own apps stay the booking layer. */
export type Venue = { id: string; name: string; url: string };

export const VENUES: Venue[] = [
  { id: "sauna-studio", name: "Sauna studio", url: "" },
  { id: "bathhouse", name: "Bathhouse", url: "" },
  { id: "recovery-studio", name: "Recovery studio", url: "" },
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

/** HSA yearly target, editable. */
export const HSA_TARGET_DEFAULT = 3000;

export const HSA_CATEGORIES = [
  "Sauna / heat",
  "Soak / water",
  "Credits / sessions",
  "At-home gear",
  "Other",
] as const;

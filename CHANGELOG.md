# Changelog

## Unreleased

Location fix ([#17](https://github.com/yohanneshabte/wander/issues/17)). Search
and the owner directory no longer start from a hardcoded anchor.

- Distance origin is unknown until the user taps "Use my location" or picks an
  area by hand. Denied, timeout, and unavailable states are handled, and the
  list still works without distances.
- Position is rounded to about 1 km and kept in memory only.
- New `src/lib/location/` (pure, unit tested) and `LocationPicker` component.

Health-claims trim. Wander now hosts no health claims and points readers to
the provider and to qualified professionals. Policy: [docs/HEALTH.md](docs/HEALTH.md).

- Added a single health notice (`src/lib/health-notice.ts`) shown on `/guide`,
  `/service/$slug`, `/me`, `/search`, and the booking confirm step.
- Removed graded claims, reimbursement and regulatory notes, outcome tags, the
  AI benefits chat, weekly health rings, and `src/lib/evidence/`.
- `/guide` and `/service/$slug` now show the notice and link to the provider's
  own page.
- `/me`: removed the protocol section, heat ladder, guardrails, nudges, and
  at-home routine. The session log is date and venue; devices are a free-text
  log; the spend tracker has no default target and does not decide eligibility.
- Neutralized catalog, directory, and tag copy; renamed outcome-style goals to
  plain interests.
- Migration `0008_drop_evidence.sql` drops the old evidence tables.

## 0.3.0-alpha

Personal-use alpha. A client-side dashboard at `/me` for the owner only — not
a marketplace feature, not a business, no venue outreach.

- Water-first protocol (hydration check-ins, warm soak / warm pool), with a
  second modality stacked on top. Default: **contrast** (hot/cold
  alternating). Swap `SECOND_MODALITY` in `src/lib/personal/config.ts`.
- Heat guardrails: gentle ladder from 120–130°F, 20-minute cap, cool-down,
  rest days. Soft, non-medical copy.
- Sauna session log (date, venue, room temp, minutes, cool-down done).
- Sauna studio (unlimited) membership: visits per month and cost per visit,
  with an editable venue name and monthly price.
- At-home kit: generic device list, a small-area routine, and a panel test log.
- Calendar month view with plans and a plain `.ics` export (no calendar API).
- Owned-gear list: manual entry or pasted order CSV.
- HSA spend tracker toward an editable yearly target (amounts, dates,
  categories).
- Credits counter: generic session pack with counts and dates.

**Data:** everything is in `localStorage` on the device. No new server
routes, tables, or migrations. No medical or health fields (no diagnoses,
symptoms, vitals, or free-text notes). Details: [docs/ALPHA-0.3.md](docs/ALPHA-0.3.md).

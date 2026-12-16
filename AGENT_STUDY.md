# Agent study log

Code written with an AI assistant, logged so a person can study it. Each entry:
file, what it does, concepts to study, confidence. No personal data or real
locations here, by rule.

Scope: fix for issue #17 (location defaults to a hardcoded anchor).

| File | What it does | Concepts to study | Confidence |
| --- | --- | --- | --- |
| `src/lib/location/geolocation.ts` | Wraps `navigator.geolocation` in a promise that never rejects. Maps error codes to states (`denied`, `timeout`, `unavailable`), validates and rounds coordinates to ~1 km, asks for coarse, cached-ok position. | Geolocation error codes, dependency injection (`GeolocationLike`) for testing, discriminated unions, privacy by rounding | High |
| `src/lib/location/rank.ts` | `resolveOrigin` (device position, else a hand-picked area, else `null`) and `rankByDistance` (radius filter + sort when an origin exists; keep all rows with `dist: null` when it does not). | Making "unknown" a real state instead of a default value, haversine reuse | High |
| `src/lib/location/use-user-location.ts` | React hook holding location state. Requests nothing on mount; the prompt only follows a tap. | Permission prompts need a user gesture, `useCallback`, SSR-safe `navigator` access | Medium |
| `src/lib/location/location.test.ts` | Unit tests with a fake geolocation: allow, deny, timeout, throw, rounding, no default origin, ranking with and without origin. Uses fake grid coordinates. | `node:test`, test doubles, fixtures without real places | High |
| `src/components/location-picker.tsx` | "Use my location" button plus manual area chips and a polite status line. Nothing pre-selected. | `aria-live`, `aria-pressed`, graceful denial UX | Medium |
| `src/lib/market/search.ts` (edit) | `searchPlaces` takes an `origin` instead of an anchor key. No origin means no distance filter. | API shape change, removing a default | High |
| `src/routes/search.tsx`, `src/routes/directory.tsx` (edits) | Use the hook and picker; distances shown only when known. | Lifting state into a hook | Medium |
| `src/lib/directory/geo.ts` (edit) | Comment only: areas are choices, never a default. | Documenting invariants | High |
| `PRIVACY.md`, `CHANGELOG.md`, `package.json` (edits) | Privacy note for location, changelog entry, registers the new test file. | Keeping docs and tests in step with code | High |
| `AGENT_STUDY.md` | This file. | Study logs for AI-authored changes | High |

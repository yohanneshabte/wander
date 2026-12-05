# 0.3 alpha — personal dashboard

Personal-use only. `/me` is a client-side session log kept on the device.
External venue apps stay the booking layer; `VENUES` in
`src/lib/personal/config.ts` uses generic placeholders by default.

| File                           | What                                                                  |
| ------------------------------ | --------------------------------------------------------------------- |
| `src/lib/personal/config.ts`   | generic venues, membership and credit defaults, spend categories      |
| `src/lib/personal/calc.ts`     | pure helpers: visits/month, cost per visit, credits, spend, CSV, `.ics` |
| `src/lib/personal/store.ts`    | device-only `localStorage`, redaction, backup and persistence status  |
| `src/routes/me.tsx`            | the dashboard                                                         |

## Data rules

- Stored: dates, venue names, device names and a short note, gear names and
  prices, spend amounts and categories, credit counts and dates.
- Not stored: diagnoses, symptoms, or vitals. Nothing leaves the browser; no
  server tables or migrations were added.
- Labels are sanitized and common sensitive identifiers are redacted before
  storage. Backups and imports stay on the device.
- No health guidance or claims. `/me` shows the shared health notice; see
  [HEALTH.md](HEALTH.md).

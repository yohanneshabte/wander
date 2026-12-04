# Health notice and claims policy

## For readers

Wander is a booking and personal-log tool. It gives no medical advice and
makes no health claims.

- Health claims made by providers, products, or anyone else may be medically
  unverified or impossible to verify. Treat them with caution.
- Heat, cold, immersion, compression, light, and magnetic-field sessions,
  devices, and clinical services can carry risks for some people.
- Read each provider's own safety and eligibility material and ask them
  before you book. Wander links to it; it does not replace it.
- If you have a medical condition, are pregnant, or take medication, talk to
  a qualified health professional first. Follow their advice and the
  provider's rules over anything shown in this app.
- Stop if you feel unwell. In an emergency, call your local emergency number.

The in-app copy lives in one place: `src/lib/health-notice.ts`, rendered by
`src/components/health-notice.tsx` (`/guide`, `/service/$slug`, `/me`,
`/search`, and the booking confirm step).

## For maintainers: claims policy

Keep claims minimal. Describe what a service **is**, not what it **does**.

Do not add any of the following to code, constants, seed data, migrations,
copy, tests, or docs:

- benefits, outcomes, or "supports / improves / relieves / boosts" wording
- doses, temperatures, durations, frequencies, or "safe limits"
- regulatory status, "clinically proven", "evidence-based", study citations
- HSA / FSA / insurance eligibility or tax treatment
- AI-generated answers that present any of the above as fact

Instead:

- Keep vendor product names as the vendor writes them, and link out to the
  vendor's own material (`Service.source`, `Site.website`).
- Point readers to a qualified professional for personal decisions.
- For personal bookkeeping (`/me`), store dates, counts, venues, names, and
  amounts only. Wander does not decide what is eligible for any plan.
- Any AI feature (for example a Gemini or Grok integration) must not produce
  health, benefit, dosage, or eligibility statements. If one is unavoidable,
  show `HealthNotice` next to it and route the reader to the provider and a
  professional.

`src/lib/health-notice.test.ts` fails if the catalog, prospect list, tags, or
the notice itself reintroduce common claim wording. If it flags a word, reword
the copy; do not widen the allow-list without a reason in the PR.

## History

An earlier build hosted graded "checked claims", reimbursement and regulatory
notes, outcome tags, an AI benefits chat, weekly health rings, and a heat
protocol with temperatures and time caps. These were removed because they were
unverifiable here and out of scope for a booking tool.
`migrations/0008_drop_evidence.sql` drops the old evidence tables; the
original `0005_evidence.sql` is left untouched because applied migrations are
never edited.

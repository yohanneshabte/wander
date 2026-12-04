# Deploy

| Env | Where | Trigger |
| --- | --- | --- |
| local | `npm run dev` (PGLite, demo codes) | you |
| preview | Netlify deploy preview `pr-<n>` | PR to `main` |
| production | Netlify, `wanderbtw.live` | push to `main` |

CI (`.github/workflows/ci.yml`): secret scan, typecheck, unit tests, lint
(non-blocking), and a Playwright browser smoke test (`npm run test:e2e`).

## Secrets: rules

- Never commit `.env*` (only `.env.example`, with empty or demo values).
- Store secrets in **GitHub Environments** (`preview`, `production`), not
  repo-wide. Add required reviewers and limit `production` to `main`.
- Workflows use `permissions: contents: read` and never `pull_request_target`.
  Fork PRs get no secrets; the deploy job skips itself.
- `VITE_*` variables are public (bundled into the browser). No secrets there.
- Desk, owner and store codes (`WANDER_*`) have no fallback in production; if
  unset, nothing matches. Set them as environment secrets.
- If a secret reaches git history or a chat, rotate it. Deleting it is not enough.

## One-time setup

1. Netlify: create a site from this repo. `netlify.toml` sets build, publish
   dir and `NITRO_PRESET=netlify`.
2. GitHub, Settings, Environments: create `preview` and `production`. In each,
   add secrets `NETLIFY_AUTH_TOKEN`, `NETLIFY_SITE_ID`; in `production` add
   `DATABASE_URL` too, plus `BETTER_AUTH_SECRET` and `WANDER_*` codes in
   Netlify's site environment variables.
3. Squarespace domains: Settings, DNS, add the records Netlify shows for
   `wanderbtw.live` (usually an `A` record for the apex and a `CNAME` for
   `www`), or switch nameservers to Netlify. Netlify issues the HTTPS cert.
4. Branch protection on `main`: require the CI checks.

## Known limits

- A built (non-dev) server cannot load PGLite's data file. Preview and
  production need a real Postgres `DATABASE_URL`; `npm run build` then applies
  migrations. E2E therefore runs against the dev server.
- Lint has a pre-existing error in `src/lib/app-data/client.server.ts`.

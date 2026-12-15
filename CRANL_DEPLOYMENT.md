# CranL deployment handoff

> **Founder decision — 15 December 2026 (RLD-INFRA-003):** Cranl is the approved hosting and deployment provider for Reload. Vercel is no longer approved for new Reload work; references to Vercel elsewhere are historical only. This document remains the deployment configuration reference.

This patch changes only the marketing demo email route and deployment
metadata. It does not change merchant workspace code, admin code, Supabase
functions, migrations, or the SaaS integrations.

## Root cause fixed

Railpack selected Bun because `bun.lock` exists, then ran
`bun install --frozen-lockfile`. The lockfile did not contain the `gsap` and
`lenis` dependencies already declared in `package.json`, so the build stopped
before compiling the app. Regenerating `bun.lock` with Bun 1.4.5 makes the
frozen install deterministic.

## CranL settings

- Build type: `Dockerfile` for the most deterministic deployment path.
- Application port: `3000`.
- Runtime command: the Dockerfile uses the injected `${PORT}` and binds to
  `0.0.0.0`.
- Required runtime secrets remain in CranL's encrypted environment store; no
  credentials belong in Git.

For the marketing demo form, set these encrypted variables:

- `ZOHO_SMTP_HOST=smtppro.zoho.com`
- `ZOHO_SMTP_PORT=465`
- `ZOHO_SMTP_SECURE=true`
- `ZOHO_SMTP_USER=info@reload.sa`
- `ZOHO_SMTP_PASS=<Zoho app-specific password>`
- `DEMO_TO_EMAIL=info@reload.sa`
- `DEMO_FROM_EMAIL=Reload Website <info@reload.sa>`

The SMTP password is read only at runtime. It is never returned in an API
response or written to logs. The API returns an error if SMTP is not configured
or delivery fails, while retaining the lead in Supabase.

Railpack is also fixed: if the build type remains Railpack, the regenerated
`bun.lock` allows `bun install --frozen-lockfile` to complete.

## Route safety

The verified build contains the sales homepage, `/ar` and `/en`, commerce at
`/ar/commerce` and `/en/commerce`, `/commerce` redirect, `/auth`, `/app`,
`/admin`, and existing API routes. Keep this application separate from any
SaaS/database/function deployment. Do not change DNS or production traffic
until the CranL preview and all route checks pass.

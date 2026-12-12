# Zoho CRM connection

## Current implementation

Reload now has a separate Zoho CRM connection record, OAuth state, and private encrypted token storage. The connection is scoped to a Reload workspace; only its owner/admin can start, check, or disconnect it. One Zoho organisation can be connected to only one Reload workspace. CRM credentials are kept separate from Salla/Zid commerce credentials and data.

The current UI is under **Integrations → Sales CRM**. It starts Zoho's Saudi OAuth flow, checks the organisation identity, shows connection status, and supports disconnecting in Reload by deleting locally stored credentials. It does not revoke the Zoho grant. The OAuth callback is:

`https://clwczcvxosudfevjznmk.supabase.co/functions/v1/zoho-oauth-callback`

Register that exact URI for the Reload server-based OAuth app. The app homepage should be `https://www.reload.sa`. Runtime variables are `ZOHO_CLIENT_ID`, `ZOHO_CLIENT_SECRET`, and `ZOHO_REDIRECT_URI`; configure them as Supabase Edge Function secrets. Existing `INTEGRATION_ENCRYPTION_KEY` encrypts each workspace's Zoho tokens. Never place the client secret in browser configuration or tracked files.

## Authorized scope in the first connection slice

- Read organisation and user information.
- Read deals, leads, contacts, notes, tasks, calls and events, plus field and related-list metadata.
- Create notes and tasks is requested in OAuth so that a later implementation can write back after user confirmation.

The current code does **not** import CRM records, analyze deals, create notes/tasks, or send customer messages. Those are follow-on slices and must be implemented before the UI claims those capabilities. Customer messaging requires a separately chosen channel and permissions.

## Setup and release status

- The Zoho account is confirmed in the Saudi data centre.
- The database migration has been applied to the production Supabase project.
- OAuth integration code is present locally, but the three Edge Functions are not deployed yet.
- OAuth credentials are not stored in repository files. The production Supabase project does not currently have the `ZOHO_CLIENT_ID`, `ZOHO_CLIENT_SECRET`, or `ZOHO_REDIRECT_URI` secrets. Configure them in Supabase before deploying the functions.
- No live Zoho organisation has been authorized through Reload yet.
- Do not use the older Replit/Framer callback. The exact callback above is for Reload's existing Supabase project.

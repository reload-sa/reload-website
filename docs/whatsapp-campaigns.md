# WhatsApp campaigns and offline support

The dashboard is at `/app/campaigns` for workspace owners and admins. The local rollout adds CSV/Excel import with consent evidence, opt-out enforcement, Meta template sync and creation, campaign drafts, Riyadh scheduling, results and pause/resume/cancel. Status callbacks update individual recipients. Read counts reflect available receipts. Reply links open the relevant Inbox conversation in the selected workspace.

## Internal follow-up

Use a dedicated Reload workspace for Reload's own leads. Confirm the approved template variant and each recipient's actual permission before importing the send audience. Preview the import and campaign review with live sending disabled. Once approved, test using an approved team number before sending to the approved lead list. Template buttons are optional. Quick reply payloads and text opt-outs are processed when present.

Capture prefers the original campaign message reference. Unquoted replies from known recipients are matched against recent sends on the same WhatsApp number. A separately routed workspace is respected. Replies are stored once in the Inbox. The first eligible reply receives a single text acknowledgement. The worker alerts the configured team number when a service window or approved alert template is available and falls back to Resend. Keep lead names and message bodies inside the authenticated Inbox rather than copying them into alerts. Staff can reply from the campaign's own number within the service window.

## Local verification

- `npm run typecheck` and `npm run build -- --webpack`.
- `deno test --allow-env --deny-net supabase/functions/tests`.
- Run `psql -X -d <disposable-local-db> -f supabase/tests/campaigns.sql` on a disposable PostgreSQL database. It executes the migration, checks tenant isolation and campaign behavior, then rolls back. It does not connect to Meta.
- Demo review can use mocked contacts, an approved fixture template and the real campaign components. The live flag must remain false.

## Approval and provider setup

After the owner approves, dry-run the Supabase migration and apply it before deploying `whatsapp-campaigns`, `whatsapp-campaign-worker`, `whatsapp-inbox`, `whatsapp-webhook`, `customer-service` and `whatsapp-connection`. Review the Meta application configuration and confirm Marketing Messages API eligibility. Subscribe to messages, template status and relevant quality webhooks. Existing webhook signatures continue to be verified.

A server operator provisions the internal row in `private.campaign_senders` using the verified phone, account and portfolio IDs. Bind it to `WHATSAPP_INTERNAL_CAMPAIGN_STORE_ID`. Keep sender `enabled` false until reviewed. Configure Resend access and `CAMPAIGN_ALERT_EMAIL`, `WHATSAPP_ALERT_RECIPIENT`, and if using a closed-window WhatsApp alert, an approved zero-parameter utility template and its locale. Use the existing application encryption key to encrypt a merchant token when provisioning a verified merchant sender. Keep all credentials server-side.

After those checks and owner approval, the operator can schedule `private.dispatch_campaign_worker('<verified-supabase-project-ref>')` through Supabase cron every minute. It issues one short-lived ticket to the worker. The migration itself does not install the scheduler or send anything. Use `WHATSAPP_CAMPAIGNS_INBOUND` for reply/status processing and `WHATSAPP_CAMPAIGNS_LIVE` for provider writes and sends. The shared Reload number is restricted to the configured internal workspace.

Confirm with Yazeed that Reload's commercial registration is ready for Meta business verification. After Tech Provider approval, configure the Embedded Signup app and enable `WHATSAPP_EMBEDDED_SIGNUP_ENABLED` to expose the owner-only connection flow. The submission stores an encrypted token and the verified phone and WABA in a pending request. An operator verifies the request, including the portfolio, marketing eligibility, webhook subscription, and Coexistence or registration status in Meta. Use `campaign_signup_review` with those verified IDs and a verified rate to provision a disabled merchant sender. Enable merchant sending only after end-to-end acceptance and owner approval.

For an approved campaign, the queue requires a fresh portfolio limit and a verified Saudi marketing rate. The review uses local sending history to estimate remaining capacity, since external sends may consume the same portfolio quota. The worker reserves marketing funds independently of subscription allowances. An authorized operator records verified credits using `campaign_record_credit` and settles confirmed amounts using `campaign_record_charge`. Actual cost stays unavailable until verified settlement. Online marketing top-ups and automatic Meta invoice reconciliation are pending. A definite failure releases the reservation. Recipient cap code 131049 is terminal. Uncertain sends are held for signed status reconciliation rather than sent again.

Templates support positional body variables, text headers, static URLs and quick replies. Image/media templates, automated follow-ups and order/revenue attribution stay outside this local release.

## Restaurant and supermarket pilot

Yazeed owns the Google intake form and sheet. The team turns their submissions into reviewed knowledge in each Reload workspace. The workspace owner publishes at least one answer, then selects **Activate WhatsApp for support** in Integrations. Enable this feature separately with `WHATSAPP_SUPPORT_ONLY_ENABLED` after approval. Each business receives its existing workspace routing code as a `support RL-…` QR entry, while orders and returns remain unavailable in support-only chat. The same Inbox and team takeover are available subject to the existing plan entitlement. Live QR, message delivery and staff acceptance still need the approved pilot workspaces.

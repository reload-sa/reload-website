-- Send a shared internal secret header (x-reload-internal) from pg_net
-- database triggers to internal Edge Functions (financing-alert and
-- whatsapp-photo-analysis), reading the secret from Supabase Vault.
--
-- Rollout order:
--   1. Set INTERNAL_FUNCTION_SECRET in Edge Function secrets AND store the same
--      value in Vault under name 'internal_function_secret'.
--   2. Deploy Edge Functions with INTERNAL_FUNCTION_AUTH_PHASE=1 (logs calls
--      missing the secret while accepting them).
--   3. Apply this migration so triggers attach x-reload-internal from Vault.
--   4. Confirm Edge Function logs show internal_auth_verified (no missing-secret
--      warnings from triggers).
--   5. Set INTERNAL_FUNCTION_AUTH_PHASE=2 on financing-alert and
--      whatsapp-photo-analysis to reject unauthenticated calls with HTTP 401.

create or replace function private.internal_function_headers()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_secret text;
begin
  select ds.decrypted_secret
    into v_secret
    from vault.decrypted_secrets ds
   where ds.name = 'internal_function_secret'
   order by ds.updated_at desc nulls last, ds.created_at desc nulls last
   limit 1;

  if v_secret is not null and pg_catalog.length(pg_catalog.btrim(v_secret)) > 0 then
    return pg_catalog.jsonb_build_object(
      'Content-Type', 'application/json',
      'x-reload-internal', pg_catalog.btrim(v_secret)
    );
  end if;

  raise warning 'Vault secret internal_function_secret is not configured; queuing internal function call without x-reload-internal header';
  return pg_catalog.jsonb_build_object('Content-Type', 'application/json');
end;
$$;

revoke all on function private.internal_function_headers() from public, anon, authenticated;

create or replace function private.internal_function_url(p_function_name text)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_base_url text;
begin
  if p_function_name is null or p_function_name !~ '^[a-z0-9-]+$' then
    raise exception 'invalid_internal_function_name';
  end if;

  -- Optional override for local/staging Supabase stacks via Vault secret
  -- 'internal_functions_base_url'. Production defaults to Reload-Workspace.
  select ds.decrypted_secret
    into v_base_url
    from vault.decrypted_secrets ds
   where ds.name = 'internal_functions_base_url'
   order by ds.updated_at desc nulls last, ds.created_at desc nulls last
   limit 1;

  if v_base_url is null or pg_catalog.length(pg_catalog.btrim(v_base_url)) = 0 then
    v_base_url := 'https://clwczcvxosudfevjznmk.supabase.co/functions/v1';
  else
    v_base_url := pg_catalog.rtrim(pg_catalog.btrim(v_base_url), '/');
  end if;

  return v_base_url || '/' || p_function_name;
end;
$$;

revoke all on function private.internal_function_url(text) from public, anon, authenticated;

create or replace function private.queue_financing_whatsapp_alert()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform net.http_post(
    url := private.internal_function_url('financing-alert'),
    headers := private.internal_function_headers(),
    body := pg_catalog.jsonb_build_object('requestId', new.id),
    timeout_milliseconds := 10000
  );
  return new;
exception when others then
  raise warning 'Unable to queue financing WhatsApp alert for %: %', new.id, sqlerrm;
  return new;
end;
$$;

revoke all on function private.queue_financing_whatsapp_alert() from public, anon, authenticated;

create or replace function private.queue_whatsapp_photo_analysis()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform net.http_post(
    url := private.internal_function_url('whatsapp-photo-analysis'),
    headers := private.internal_function_headers(),
    body := pg_catalog.jsonb_build_object('evidenceId', new.id),
    timeout_milliseconds := 10000
  );
  return new;
exception when others then
  raise warning 'Unable to queue return photo analysis for %: %', new.id, sqlerrm;
  return new;
end;
$$;

revoke all on function private.queue_whatsapp_photo_analysis() from public, anon, authenticated;

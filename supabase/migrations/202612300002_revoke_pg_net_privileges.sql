-- Restrict pg_net (schema net) privileges away from PUBLIC, anon, and
-- authenticated while keeping postgres, service_role, and
-- supabase_functions_admin working.
--
-- Verified caller inventory (all SECURITY DEFINER):
--   Triggers (owned by postgres):
--     - public.financing_requests -> financing_request_whatsapp_alert -> private.queue_financing_whatsapp_alert()
--     - public.return_cases       -> return_case_whatsapp_update      -> private.queue_whatsapp_case_update()
--     - public.return_evidence    -> return_photo_analysis            -> private.queue_whatsapp_photo_analysis()
--   Scheduled/RPC dispatchers (owned by postgres):
--     - cron 'reload-whatsapp-inbox'         -> private.dispatch_whatsapp_inbox()
--     - cron 'reload-salla-token-renewal'    -> private.dispatch_salla_maintenance()
--     - cron 'reload-billing-reconciliation' -> private.dispatch_billing_reconciliation()
--     - operator cron (when installed)       -> private.dispatch_campaign_worker(text)
--   Supabase Database Webhooks (owned by supabase_functions_admin):
--     - supabase_functions.http_request()
--
-- Why revoking from PUBLIC, anon, and authenticated does not break callers:
--   Every trigger and dispatcher executes under SECURITY DEFINER as its owner
--   (postgres or supabase_functions_admin), never as anon or authenticated.
--   Because net.http_post/get/delete are SECURITY INVOKER in pg_net >= 0.12,
--   trusted roles (postgres, service_role, supabase_functions_admin) are
--   explicitly granted schema, table, sequence, and function privileges before
--   PUBLIC grants are revoked.

do $$
declare
  v_is_super boolean := false;
  v_role text;
  v_fn regprocedure;
  v_anon_still_has_net boolean := false;
begin
  if to_regnamespace('net') is null then
    raise notice 'Schema net is not installed; skipping pg_net privilege hardening.';
    return;
  end if;

  select rolsuper into v_is_super from pg_roles where rolname = current_user;

  if v_is_super then
    -- 1. Grant explicit privileges to trusted roles BEFORE revoking PUBLIC so
    --    SECURITY INVOKER net.http_* functions keep working for them.
    foreach v_role in array array['postgres', 'service_role', 'supabase_functions_admin'] loop
      if exists (select 1 from pg_roles where rolname = v_role) then
        execute format('grant usage on schema net to %I', v_role);
        execute format('grant select, insert, update, delete on all tables in schema net to %I', v_role);
        execute format('grant usage, select, update on all sequences in schema net to %I', v_role);
        execute format('grant execute on all functions in schema net to %I', v_role);
      end if;
    end loop;

    -- 2. Revoke owner/superuser-level grants (including PUBLIC) from untrusted roles.
    revoke all on schema net from public, anon, authenticated;
    revoke all on all tables in schema net from public, anon, authenticated;
    revoke all on all sequences in schema net from public, anon, authenticated;
    revoke all on all functions in schema net from public, anon, authenticated;

    -- 3. Also revoke direct grants previously issued by postgres (via Supabase's
    --    apply_pg_net_grants() helper) to anon and authenticated.
    if exists (select 1 from pg_roles where rolname = 'postgres') then
      set local role postgres;
      revoke usage on schema net from anon, authenticated;
      for v_fn in
        select p.oid::regprocedure
        from pg_proc p
        join pg_namespace n on n.oid = p.pronamespace
        where n.nspname = 'net'
          and p.proname in ('http_get', 'http_post', 'http_delete')
      loop
        execute format('revoke execute on function %s from anon, authenticated', v_fn);
      end loop;
      reset role;
    end if;
  else
    -- Running as non-superuser (e.g. postgres via Supabase CLI / SQL Editor).
    -- Ensure service_role keeps USAGE and EXECUTE (postgres has GRANT OPTION).
    if exists (select 1 from pg_roles where rolname = 'service_role') then
      begin
        grant usage on schema net to service_role;
      exception when insufficient_privilege then
        null;
      end;
    end if;

    -- Revoke direct grants that postgres can revoke from anon and authenticated.
    begin
      revoke usage on schema net from public, anon, authenticated;
    exception when insufficient_privilege then
      null;
    end;

    for v_fn in
      select p.oid::regprocedure
      from pg_proc p
      join pg_namespace n on n.oid = p.pronamespace
      where n.nspname = 'net'
        and p.proname in ('http_get', 'http_post', 'http_delete')
    loop
      begin
        execute format('revoke execute on function %s from public, anon, authenticated', v_fn);
      exception when insufficient_privilege then
        null;
      end;
    end loop;

    -- Attempt table/sequence revokes (succeeds if current_user owns net objects;
    -- on hosted Supabase where supabase_admin owns pg_net, PUBLIC table grants
    -- cannot be revoked by non-superuser postgres and are flagged below).
    begin
      revoke all on all tables in schema net from public, anon, authenticated;
      revoke all on all sequences in schema net from public, anon, authenticated;
    exception when insufficient_privilege then
      null;
    end;
  end if;

  -- Verification check: warn explicitly if supabase_admin-owned PUBLIC grants
  -- still expose schema net or its queue/response tables to anon/authenticated.
  v_anon_still_has_net :=
    has_schema_privilege('anon', 'net', 'USAGE')
    or has_schema_privilege('authenticated', 'net', 'USAGE')
    or (to_regclass('net.http_request_queue') is not null and (
      has_table_privilege('anon', 'net.http_request_queue', 'SELECT')
      or has_table_privilege('authenticated', 'net.http_request_queue', 'SELECT')
    ))
    or (to_regclass('net._http_response') is not null and (
      has_table_privilege('anon', 'net._http_response', 'SELECT')
      or has_table_privilege('authenticated', 'net._http_response', 'SELECT')
    ));

  if v_anon_still_has_net then
    raise warning 'pg_net PUBLIC grants owned by supabase_admin could not be fully revoked by role "%". Run this migration block as supabase_admin (or request Supabase Support to revoke PUBLIC grants on schema net while preserving postgres, service_role, and supabase_functions_admin).', current_user;
  end if;
end $$;

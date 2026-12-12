-- Zoho CRM OAuth credentials and connection metadata are separate from
-- commerce_connections: sales CRM data has a different purpose and lifecycle.

create table public.crm_connections (
  id uuid primary key default gen_random_uuid(),
  store_id uuid not null references public.stores(id) on delete cascade,
  provider text not null default 'zoho' check (provider = 'zoho'),
  external_org_id text not null,
  external_org_name text,
  status text not null default 'CONNECTED' check (status in ('CONNECTED','EXPIRED','REVOKED','ERROR')),
  scopes text[] not null default '{}',
  token_expires_at timestamptz,
  last_synced_at timestamptz,
  last_error_code text,
  connected_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (store_id, provider),
  unique (provider, external_org_id)
);

create index crm_connections_store_idx on public.crm_connections(store_id);
alter table public.crm_connections enable row level security;
revoke all on public.crm_connections from anon, authenticated;
grant select on public.crm_connections to authenticated;
create policy "members read crm connections" on public.crm_connections
  for select to authenticated using (private.is_store_member(store_id));

create table private.crm_credentials (
  connection_id uuid primary key references public.crm_connections(id) on delete cascade,
  access_token_ciphertext text not null,
  refresh_token_ciphertext text not null,
  accounts_server text not null,
  api_domain text not null,
  encryption_key_version integer not null default 1,
  updated_at timestamptz not null default now()
);
alter table private.crm_credentials enable row level security;
revoke all on private.crm_credentials from public, anon, authenticated;

create table private.crm_oauth_states (
  state_hash text primary key,
  store_id uuid not null references public.stores(id) on delete cascade,
  redirect_path text not null default '/app/integrations',
  expires_at timestamptz not null,
  used_at timestamptz,
  created_at timestamptz not null default now()
);
alter table private.crm_oauth_states enable row level security;
revoke all on private.crm_oauth_states from public, anon, authenticated;
create index crm_oauth_states_expiry_idx on private.crm_oauth_states(expires_at);

create or replace function public.create_zoho_oauth_state(
  p_state_hash text, p_store_id uuid, p_redirect_path text, p_expires_at timestamptz
) returns void language plpgsql security definer set search_path = '' as $$
begin
  delete from private.crm_oauth_states where expires_at < now() or used_at is not null;
  insert into private.crm_oauth_states(state_hash,store_id,redirect_path,expires_at)
  values(p_state_hash,p_store_id,p_redirect_path,p_expires_at);
end;
$$;

create or replace function public.consume_zoho_oauth_state(p_state_hash text)
returns table(store_id uuid, redirect_path text)
language plpgsql security definer set search_path = '' as $$
begin
  return query update private.crm_oauth_states s set used_at=now()
  where s.state_hash=p_state_hash and s.used_at is null and s.expires_at>now()
  returning s.store_id,s.redirect_path;
end;
$$;

create or replace function public.finalize_zoho_connection(
  p_store_id uuid, p_external_org_id text, p_external_org_name text,
  p_scopes text[], p_token_expires_at timestamptz,
  p_access_token_ciphertext text, p_refresh_token_ciphertext text,
  p_accounts_server text, p_api_domain text
) returns uuid language plpgsql security definer set search_path = '' as $$
declare v_connection_id uuid;
begin
  if exists(select 1 from public.crm_connections c where c.provider='zoho'
      and c.external_org_id=p_external_org_id and c.store_id<>p_store_id and c.status='CONNECTED') then
    raise exception 'zoho_org_already_connected';
  end if;
  insert into public.crm_connections(store_id,provider,external_org_id,external_org_name,status,scopes,token_expires_at,last_error_code,connected_at,updated_at)
  values(p_store_id,'zoho',p_external_org_id,p_external_org_name,'CONNECTED',coalesce(p_scopes,'{}'),p_token_expires_at,null,now(),now())
  on conflict (store_id,provider) do update set
    external_org_id=excluded.external_org_id,
    external_org_name=excluded.external_org_name,
    status='CONNECTED', scopes=excluded.scopes,
    token_expires_at=excluded.token_expires_at,
    last_error_code=null, connected_at=now(), updated_at=now()
  returning id into v_connection_id;

  insert into private.crm_credentials(connection_id,access_token_ciphertext,refresh_token_ciphertext,accounts_server,api_domain,encryption_key_version,updated_at)
  values(v_connection_id,p_access_token_ciphertext,p_refresh_token_ciphertext,p_accounts_server,p_api_domain,1,now())
  on conflict(connection_id) do update set
    access_token_ciphertext=excluded.access_token_ciphertext,
    refresh_token_ciphertext=excluded.refresh_token_ciphertext,
    accounts_server=excluded.accounts_server, api_domain=excluded.api_domain,
    encryption_key_version=excluded.encryption_key_version,updated_at=now();

  return v_connection_id;
end;
$$;

create or replace function public.get_zoho_credential(p_store_id uuid)
returns table(connection_id uuid, external_org_id text, access_token_ciphertext text,
  refresh_token_ciphertext text, token_expires_at timestamptz, accounts_server text, api_domain text)
language sql security definer set search_path = '' as $$
  select c.id,c.external_org_id,cr.access_token_ciphertext,cr.refresh_token_ciphertext,
    c.token_expires_at,cr.accounts_server,cr.api_domain
  from public.crm_connections c join private.crm_credentials cr on cr.connection_id=c.id
  where c.store_id=p_store_id and c.provider='zoho' and c.status='CONNECTED' limit 1;
$$;

create or replace function public.rotate_zoho_access_token(
  p_connection_id uuid,p_access_token_ciphertext text,p_token_expires_at timestamptz
) returns void language plpgsql security definer set search_path = '' as $$
begin
  update private.crm_credentials set access_token_ciphertext=p_access_token_ciphertext,updated_at=now()
  where connection_id=p_connection_id;
  if not found then raise exception 'zoho_credential_not_found'; end if;
  update public.crm_connections set token_expires_at=p_token_expires_at,last_error_code=null,updated_at=now()
  where id=p_connection_id and provider='zoho';
end;
$$;

create or replace function public.disconnect_zoho_connection(p_store_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare v_connection_id uuid;
begin
  select id into v_connection_id from public.crm_connections where store_id=p_store_id and provider='zoho';
  if v_connection_id is not null then
    delete from private.crm_credentials where connection_id=v_connection_id;
    update public.crm_connections set status='REVOKED',last_error_code=null,updated_at=now() where id=v_connection_id;
  end if;
end;
$$;

revoke all on function public.create_zoho_oauth_state(text,uuid,text,timestamptz) from public,anon,authenticated;
revoke all on function public.consume_zoho_oauth_state(text) from public,anon,authenticated;
revoke all on function public.finalize_zoho_connection(uuid,text,text,text[],timestamptz,text,text,text,text) from public,anon,authenticated;
revoke all on function public.get_zoho_credential(uuid) from public,anon,authenticated;
revoke all on function public.rotate_zoho_access_token(uuid,text,timestamptz) from public,anon,authenticated;
revoke all on function public.disconnect_zoho_connection(uuid) from public,anon,authenticated;
grant execute on function public.create_zoho_oauth_state(text,uuid,text,timestamptz) to service_role;
grant execute on function public.consume_zoho_oauth_state(text) to service_role;
grant execute on function public.finalize_zoho_connection(uuid,text,text,text[],timestamptz,text,text,text,text) to service_role;
grant execute on function public.get_zoho_credential(uuid) to service_role;
grant execute on function public.rotate_zoho_access_token(uuid,text,timestamptz) to service_role;
grant execute on function public.disconnect_zoho_connection(uuid) to service_role;

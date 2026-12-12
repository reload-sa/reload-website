-- Marketing balances are separate from subscription message allowances.
create table private.campaign_senders (
  store_id uuid primary key references public.stores(id) on delete cascade,
  kind text not null check (kind in ('internal','merchant')),
  phone_id text not null unique check (phone_id ~ '^[0-9]+$'),
  display_number text not null,
  waba_id text not null check (waba_id ~ '^[0-9]+$'),
  portfolio_id text not null check (portfolio_id ~ '^[0-9]+$'),
  token_ciphertext text,
  enabled boolean not null default false,
  quality_hold boolean not null default false,
  quality_checked_at timestamptz,
  capacity integer check (capacity > 0),
  capacity_checked_at timestamptz,
  rate_minor integer check (rate_minor > 0),
  balance_minor bigint not null default 0 check (balance_minor >= 0),
  reserved_minor bigint not null default 0 check (reserved_minor >= 0)
);

create table public.campaign_contacts (
  store_id uuid not null references public.stores(id) on delete cascade,
  phone text not null check (phone ~ '^9665[0-9]{8}$'),
  name text not null check (length(name) <= 120),
  tags text[] not null default '{}',
  updated_at timestamptz not null default now(),
  primary key (store_id,phone)
);
create table public.campaign_consent (
  id uuid primary key default gen_random_uuid(),
  store_id uuid not null,
  phone text not null,
  consented_at timestamptz not null,
  source text not null check (length(source) between 1 and 240),
  recorded_by uuid not null,
  recorded_at timestamptz not null default now(),
  foreign key (store_id,phone) references public.campaign_contacts(store_id,phone) on delete cascade
);
create index campaign_consent_contact on public.campaign_consent(store_id,phone);
create table public.campaign_opt_outs (
  store_id uuid not null references public.stores(id) on delete cascade,
  phone text not null,
  source text not null,
  created_at timestamptz not null default now(),
  primary key (store_id,phone)
);
create table public.campaign_templates (
  store_id uuid not null references public.stores(id) on delete cascade,
  waba_id text not null,
  meta_id text not null,
  name text not null,
  display_name text,
  quality text,
  language text not null,
  category text not null,
  status text not null,
  components jsonb not null,
  reason text,
  status_at timestamptz not null default now(),
  primary key (store_id,meta_id)
);
create table public.campaigns (
  id uuid primary key default gen_random_uuid(),
  store_id uuid not null references public.stores(id) on delete cascade,
  name text not null check (length(name) between 1 and 120),
  status text not null default 'DRAFT' check (status in ('DRAFT','SCHEDULED','SENDING','PAUSED','COMPLETED','PARTIAL','FAILED','CANCELLED')),
  template_id text,
  template_snapshot jsonb,
  variables jsonb not null default '[]',
  audience text[],
  phone_id text,
  scheduled_at timestamptz,
  pause_reason text,
  rate_minor integer,
  reply_language text not null default 'ar' check (reply_language in ('ar','en')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (store_id,id)
);
create index campaign_schedule on public.campaigns(status,scheduled_at);
create table public.campaign_recipients (
  id uuid primary key default gen_random_uuid(),
  store_id uuid not null,
  campaign_id uuid not null,
  phone text not null,
  name text not null,
  phone_id text not null,
  portfolio_id text not null,
  state text not null default 'QUEUED' check (state in ('QUEUED','SENDING','HELD','SENT','DELIVERED','READ','FAILED','SKIPPED','CANCELLED')),
  error_code text,
  external_id text unique,
  attempt_at timestamptz,
  sent_at timestamptz,
  delivered_at timestamptz,
  read_at timestamptz,
  replied_at timestamptz,
  reserved_minor integer not null default 0 check (reserved_minor >= 0),
  actual_minor integer check (actual_minor >= 0),
  unique (campaign_id,phone),
  foreign key (store_id,campaign_id) references public.campaigns(store_id,id) on delete cascade
);
create index campaign_recipient_work on public.campaign_recipients(state,campaign_id);
create index campaign_recipient_portfolio on public.campaign_recipients(portfolio_id,attempt_at,phone);
create index campaign_recipient_reply on public.campaign_recipients(phone_id,phone,attempt_at desc);
create table private.campaign_replies (
  message_id text primary key,
  recipient_id uuid not null references public.campaign_recipients(id) on delete cascade,
  store_id uuid not null,
  conversation_id uuid not null,
  alert_state text not null default 'QUEUED',
  alert_at timestamptz,
  created_at timestamptz not null default now()
);
create table private.campaign_acknowledgements (
  store_id uuid not null,
  phone text not null,
  message_id text not null unique,
  primary key (store_id,phone)
);

do $$
declare tbl text;
begin
  foreach tbl in array array['campaign_contacts','campaign_consent','campaign_opt_outs','campaign_templates','campaigns','campaign_recipients'] loop
    execute format('alter table public.%I enable row level security',tbl);
    execute format('revoke all on public.%I from public, anon, authenticated',tbl);
    execute format('grant select on public.%I to authenticated',tbl);
    execute format('grant select,insert,update,delete on public.%I to service_role',tbl);
    execute format('create policy campaign_owner_read on public.%I for select to authenticated using (private.has_store_role(store_id,array[''owner'',''admin'']))',tbl);
  end loop;
end $$;
revoke all on private.campaign_senders,private.campaign_replies,private.campaign_acknowledgements from public,anon,authenticated;

create function public.campaign_sender(p_store uuid) returns jsonb
language sql stable security definer set search_path='' as $$
  select to_jsonb(s) || jsonb_build_object('used',(
    select count(distinct r.phone) from public.campaign_recipients r
    where r.portfolio_id=s.portfolio_id and r.attempt_at>now()-interval '24 hours'
    and r.state in ('SENDING','HELD','SENT','DELIVERED','READ')
  ))
  from private.campaign_senders s where s.store_id=p_store
$$;

create function public.campaign_refresh_capacity(p_store uuid,p_limit integer,p_quality text) returns void
language plpgsql security definer set search_path='' as $$
begin
  update private.campaign_senders
    set capacity=p_limit,capacity_checked_at=now(),
      quality_hold=case when p_quality in ('RED','YELLOW','FLAGGED','RESTRICTED') then true
        when p_quality='GREEN' then false else quality_hold end,
      quality_checked_at=case when p_quality in ('RED','YELLOW','GREEN','FLAGGED','RESTRICTED') then now() else quality_checked_at end
    where store_id=p_store;
  if p_quality in ('RED','YELLOW','FLAGGED','RESTRICTED') then
    update public.campaigns set status='PAUSED',pause_reason='sender_quality',updated_at=now()
    where store_id=p_store and status in ('SCHEDULED','SENDING');
  end if;
end $$;

create function public.campaign_import_contacts(p_store uuid,p_actor uuid,p_rows jsonb,p_source text,p_consented_at timestamptz)
returns integer language plpgsql security definer set search_path='' as $$
declare n integer;
begin
  if length(trim(coalesce(p_source,''))) not between 1 and 240 or p_consented_at is null or p_consented_at>now()
    or jsonb_typeof(p_rows)<>'array' or jsonb_array_length(p_rows) not between 1 and 5000 then raise exception 'invalid_consent'; end if;
  with entries as (
    select distinct on (phone) phone,left(coalesce(name,''),120) as name
    from jsonb_to_recordset(p_rows) as row(phone text,name text)
    where phone ~ '^9665[0-9]{8}$' order by phone
  ), saved as (
    insert into public.campaign_contacts(store_id,phone,name)
    select p_store,e.phone,e.name from entries e where not exists (
      select 1 from public.campaign_opt_outs o where o.store_id=p_store and o.phone=e.phone
    ) on conflict(store_id,phone) do update set name=excluded.name,updated_at=now()
    returning phone
  )
  insert into public.campaign_consent(store_id,phone,consented_at,source,recorded_by)
  select p_store,phone,p_consented_at,trim(p_source),p_actor from saved;
  get diagnostics n=row_count;
  return n;
end $$;

create function public.campaign_opt_out(p_store uuid,p_phone text,p_source text) returns void
language plpgsql security definer set search_path='' as $$
begin
  insert into public.campaign_opt_outs(store_id,phone,source) values(p_store,p_phone,p_source)
    on conflict (store_id,phone) do nothing;
  update public.campaign_recipients set state='SKIPPED',error_code='opted_out'
    where store_id=p_store and phone=p_phone and state='QUEUED';
end $$;

create function public.campaign_audience(p_store uuid,p_audience text[]) returns table(phone text,name text)
language sql stable security definer set search_path='' as $$
  select c.phone,c.name from public.campaign_contacts c
  where c.store_id=p_store and (p_audience is null or c.phone=any(p_audience))
    and exists(select 1 from public.campaign_consent a where a.store_id=c.store_id and a.phone=c.phone)
    and not exists(select 1 from public.campaign_opt_outs o where o.store_id=c.store_id and o.phone=c.phone)
  order by c.phone limit 5001
$$;

create function public.campaign_schedule(p_store uuid,p_id uuid,p_time timestamptz,p_revision timestamptz,p_count integer,p_rate integer,p_fingerprint text) returns integer
language plpgsql security definer set search_path='' as $$
declare c public.campaigns; s private.campaign_senders; t public.campaign_templates; n integer;
begin
  select * into s from private.campaign_senders where store_id=p_store for update;
  select * into c from public.campaigns where store_id=p_store and id=p_id for update;
  if not found or c.status<>'DRAFT' then raise exception 'campaign_not_draft'; end if;
  if s.store_id is null or not s.enabled or s.quality_hold then raise exception 'sender_unavailable'; end if;
  if s.rate_minor is null or s.capacity is null or s.capacity_checked_at is null or s.capacity_checked_at<now()-interval '15 minutes'
    then raise exception 'campaign_quote_unavailable'; end if;
  select * into t from public.campaign_templates where store_id=p_store and meta_id=c.template_id
    and waba_id=s.waba_id and status='APPROVED' and category='MARKETING' and coalesce(quality,'') not in ('RED','YELLOW');
  if not found then raise exception 'template_not_approved'; end if;
  if c.updated_at is distinct from p_revision or s.rate_minor is distinct from p_rate then raise exception 'review_changed'; end if;
  if p_time is null or p_time<now()-interval '1 minute' or p_time>now()+interval '90 days' then raise exception 'invalid_send_time'; end if;
  insert into public.campaign_recipients(store_id,campaign_id,phone,name,phone_id,portfolio_id)
    select p_store,p_id,a.phone,a.name,s.phone_id,s.portfolio_id from public.campaign_audience(p_store,c.audience) a;
  get diagnostics n=row_count;
  if n not between 1 and 5000 then raise exception 'invalid_audience_size'; end if;
  if n is distinct from p_count or p_fingerprint is distinct from (
    select md5(jsonb_build_array(t.meta_id,t.components,jsonb_agg(jsonb_build_array(phone,name) order by phone))::text)
    from public.campaign_recipients where campaign_id=p_id
  ) then raise exception 'review_changed'; end if;
  if s.balance_minor-s.reserved_minor < n::bigint*s.rate_minor then raise exception 'marketing_balance_required'; end if;
  update public.campaigns set status='SCHEDULED',scheduled_at=greatest(now(),p_time),phone_id=s.phone_id,
    rate_minor=s.rate_minor,template_snapshot=to_jsonb(t),updated_at=now() where id=p_id;
  return n;
end $$;

create function public.campaign_control(p_store uuid,p_id uuid,p_action text) returns boolean
language plpgsql security definer set search_path='' as $$
declare c public.campaigns;
begin
  select * into c from public.campaigns where id=p_id and store_id=p_store for update;
  if not found then return false; end if;
  if p_action='pause' and c.status in ('SCHEDULED','SENDING') then
    update public.campaigns set status='PAUSED',pause_reason='operator',updated_at=now() where id=p_id;
  elsif p_action='resume' and c.status='PAUSED' then
    update public.campaigns set status='SCHEDULED',pause_reason=null,updated_at=now() where id=p_id;
  elsif p_action='cancel' and c.status in ('DRAFT','SCHEDULED','SENDING','PAUSED') then
    update public.campaigns set status='CANCELLED',updated_at=now() where id=p_id;
    update public.campaign_recipients set state='CANCELLED',error_code='operator_cancelled' where campaign_id=p_id and state='QUEUED';
  else return false;
  end if;
  return true;
end $$;

create function public.campaign_due_senders() returns setof uuid
language sql stable security definer set search_path='' as $$
  select s.store_id from private.campaign_senders s where s.enabled and not s.quality_hold
  and exists(select 1 from public.campaigns c where c.store_id=s.store_id and c.status in ('SCHEDULED','SENDING') and c.scheduled_at<=now())
  order by s.store_id limit 20
$$;

create function public.campaign_advance() returns void
language plpgsql security definer set search_path='' as $$
begin
  update public.campaign_recipients set state='HELD',error_code='send_receipt_unknown'
    where state='SENDING' and attempt_at<now()-interval '2 minutes';
  update public.campaigns c set status=case
    when exists(select 1 from public.campaign_recipients r where r.campaign_id=c.id and r.state='HELD') then 'PAUSED'
    when not exists(select 1 from public.campaign_recipients r where r.campaign_id=c.id and r.state in ('SENT','DELIVERED','READ')) then 'FAILED'
    when exists(select 1 from public.campaign_recipients r where r.campaign_id=c.id and r.state in ('FAILED','SKIPPED')) then 'PARTIAL'
    else 'COMPLETED' end,
    pause_reason=case when exists(select 1 from public.campaign_recipients r where r.campaign_id=c.id and r.state='HELD') then 'send_receipt_unknown' else null end,
    updated_at=now()
    where c.status in ('SCHEDULED','SENDING','COMPLETED','PARTIAL','FAILED') and c.scheduled_at<=now()
      and not exists(select 1 from public.campaign_recipients r where r.campaign_id=c.id and r.state in ('QUEUED','SENDING'))
      and (c.status in ('SCHEDULED','SENDING') or c.status is distinct from case
        when not exists(select 1 from public.campaign_recipients r where r.campaign_id=c.id and r.state in ('SENT','DELIVERED','READ')) then 'FAILED'
        when exists(select 1 from public.campaign_recipients r where r.campaign_id=c.id and r.state in ('FAILED','SKIPPED')) then 'PARTIAL'
        else 'COMPLETED' end);
end $$;

create function public.campaign_claim(p_store uuid,p_phone_id text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare s private.campaign_senders; c public.campaigns; r public.campaign_recipients; used integer;
begin
  select * into s from private.campaign_senders where store_id=p_store and phone_id=p_phone_id for update;
  if not found or not s.enabled or s.quality_hold or s.capacity is null or s.rate_minor is null
      or s.capacity_checked_at is null or s.capacity_checked_at<now()-interval '15 minutes'
      or s.quality_checked_at is null or s.quality_checked_at<now()-interval '15 minutes' then return null; end if;
  perform pg_advisory_xact_lock(hashtextextended('campaign:'||s.portfolio_id,0));
  select * into c from public.campaigns where store_id=p_store and phone_id=s.phone_id
    and status in ('SCHEDULED','SENDING') and scheduled_at<=now()
    and exists(select 1 from public.campaign_recipients where campaign_id=campaigns.id and state='QUEUED')
    order by scheduled_at,id limit 1 for update;
  if not found then return null; end if;
  if c.rate_minor<>s.rate_minor or s.balance_minor-s.reserved_minor<s.rate_minor
    or not exists(select 1 from public.campaign_templates t where t.store_id=p_store and t.meta_id=c.template_id
      and t.waba_id=s.waba_id and t.status='APPROVED' and t.category='MARKETING' and coalesce(t.quality,'') not in ('RED','YELLOW') and t.components=c.template_snapshot->'components') then
    update public.campaigns set status='PAUSED',pause_reason='review_required',updated_at=now() where id=c.id;
    return null;
  end if;
  -- A failed/held earlier attempt must not be sent again by this queue.
  if exists(select 1 from public.campaign_recipients q where q.campaign_id=c.id and q.state='HELD') then
    update public.campaigns set status='PAUSED',pause_reason='send_receipt_unknown',updated_at=now() where id=c.id;
    return null;
  end if;
  select * into r from public.campaign_recipients where campaign_id=c.id and state='QUEUED' order by id limit 1 for update;
  if not found then return null; end if;
  if exists(select 1 from public.campaign_opt_outs o where o.store_id=p_store and o.phone=r.phone)
    or not exists(select 1 from public.campaign_consent a where a.store_id=p_store and a.phone=r.phone) then
    update public.campaign_recipients set state='SKIPPED',error_code='no_consent' where id=r.id;
    return null;
  end if;
  select count(distinct a.phone) into used from public.campaign_recipients a
    where a.portfolio_id=s.portfolio_id and a.attempt_at>now()-interval '24 hours' and a.state in ('SENDING','HELD','SENT','DELIVERED','READ');
  if used>=s.capacity then return null; end if;
  update private.campaign_senders set reserved_minor=reserved_minor+s.rate_minor where store_id=p_store;
  update public.campaign_recipients set state='SENDING',attempt_at=now(),reserved_minor=s.rate_minor where id=r.id;
  update public.campaigns set status='SENDING',updated_at=now() where id=c.id and status='SCHEDULED';
  return jsonb_build_object('id',r.id,'store_id',p_store,'phone',r.phone,'name',r.name,'template',c.template_snapshot,'variables',c.variables);
end $$;

create function public.campaign_receipt(p_phone text,p_id uuid,p_external text,p_state text,p_error text,p_at timestamptz default now()) returns boolean
language plpgsql security definer set search_path='' as $$
declare s private.campaign_senders; r public.campaign_recipients;
begin
  if p_state not in ('HELD','SENT','DELIVERED','READ','FAILED') then return false; end if;
  select * into s from private.campaign_senders where phone_id=p_phone for update;
  if not found then return false; end if;
  select * into r from public.campaign_recipients where phone_id=p_phone and store_id=s.store_id
    and (id=p_id or (p_id is null and external_id=p_external)) for update;
  if not found or r.attempt_at is null or (r.external_id is not null and p_external is not null and r.external_id<>p_external) then return false; end if;
  if r.state='READ' and p_state<>'READ' or r.state='DELIVERED' and p_state not in ('DELIVERED','READ')
    or r.state='FAILED' and p_state not in ('DELIVERED','READ') or r.state='SENT' and p_state='HELD' then return true; end if;
  if p_state='FAILED' and r.reserved_minor>0 then
    update private.campaign_senders set reserved_minor=reserved_minor-r.reserved_minor where store_id=s.store_id;
  end if;
  update public.campaign_recipients set state=p_state,error_code=left(p_error,80),external_id=coalesce(r.external_id,p_external),
    reserved_minor=case when p_state='FAILED' then 0 else r.reserved_minor end,
    sent_at=case when p_state in ('SENT','DELIVERED','READ') then coalesce(r.sent_at,p_at) else r.sent_at end,
    delivered_at=case when p_state in ('DELIVERED','READ') then coalesce(r.delivered_at,p_at) else r.delivered_at end,
    read_at=case when p_state='READ' then coalesce(r.read_at,p_at) else r.read_at end
    where id=r.id;
  if p_state='HELD' then
    update public.campaigns set status='PAUSED',pause_reason='send_receipt_unknown',updated_at=now()
      where id=r.campaign_id and status in ('SENDING','SCHEDULED');
  end if;
  if p_error='131050' then perform public.campaign_opt_out(r.store_id,r.phone,'meta_opt_out'); end if;
  return true;
end $$;

-- Service-only reconciliation records an actual provider charge once.
create function public.campaign_record_charge(p_id uuid,p_minor integer) returns boolean
language plpgsql security definer set search_path='' as $$
declare r public.campaign_recipients; s private.campaign_senders;
begin
  if p_minor is null or p_minor<0 then return false; end if;
  select a.* into s from private.campaign_senders a join public.campaign_recipients x on x.store_id=a.store_id where x.id=p_id for update of a;
  if not found then return false; end if;
  select * into r from public.campaign_recipients where id=p_id for update;
  if not found or r.state not in ('DELIVERED','READ') then return false; end if;
  if r.actual_minor is not null then return r.actual_minor=p_minor; end if;
  if s.balance_minor<p_minor then return false; end if;
  update private.campaign_senders set balance_minor=balance_minor-p_minor,reserved_minor=reserved_minor-r.reserved_minor where store_id=s.store_id;
  update public.campaign_recipients set actual_minor=p_minor,reserved_minor=0 where id=p_id;
  return true;
end $$;

create function public.campaign_account_event(p_waba text,p_phone text,p_template text,p_status text,p_reason text,p_at timestamptz) returns void
language plpgsql security definer set search_path='' as $$
declare s private.campaign_senders;
begin
  if p_template is not null and p_status in ('RED','YELLOW','GREEN') then
    update public.campaign_templates set quality=p_status
      where waba_id=p_waba and meta_id=p_template;
    if p_status in ('RED','YELLOW') then
      update public.campaigns c set status='PAUSED',pause_reason='template_quality',updated_at=now()
        where template_id=p_template and status in ('SCHEDULED','SENDING')
          and exists(select 1 from public.campaign_templates t where t.store_id=c.store_id and t.meta_id=p_template and t.waba_id=p_waba);
    end if;
  elsif p_template is not null then
    update public.campaign_templates set status=p_status,reason=left(p_reason,240),status_at=p_at
      where waba_id=p_waba and meta_id=p_template and status_at<=p_at;
    if p_status<>'APPROVED' then
      update public.campaigns c set status='PAUSED',pause_reason='template_unavailable',updated_at=now()
      where status in ('SCHEDULED','SENDING') and template_id=p_template
        and exists(select 1 from public.campaign_templates t where t.store_id=c.store_id and t.meta_id=p_template and t.waba_id=p_waba and t.status<>'APPROVED');
    end if;
  elsif p_status in ('RED','YELLOW','FLAGGED','RESTRICTED') then
    for s in select * from private.campaign_senders where waba_id=p_waba and (p_phone is null or phone_id=p_phone) loop
      update private.campaign_senders set quality_hold=true,quality_checked_at=p_at
        where store_id=s.store_id and (quality_checked_at is null or quality_checked_at<=p_at);
      if found then update public.campaigns set status='PAUSED',pause_reason='sender_quality',updated_at=now()
        where store_id=s.store_id and status in ('SCHEDULED','SENDING'); end if;
    end loop;
  end if;
end $$;

create function public.campaign_capture_reply(
  p_phone_id text,p_phone text,p_message text,p_context text,p_routed_store uuid,
  p_body text,p_kind text,p_at timestamptz,p_opt_out boolean
) returns jsonb language plpgsql security definer set search_path='' as $$
declare r public.campaign_recipients; old private.campaign_replies; contact uuid; conversation uuid; lang text; acknowledge boolean;
begin
  select * into old from private.campaign_replies where message_id=p_message;
  if found then
    select * into r from public.campaign_recipients where id=old.recipient_id;
    select reply_language into lang from public.campaigns where id=r.campaign_id;
    return jsonb_build_object('store_id',r.store_id,'conversation_id',old.conversation_id,'language',lang,
      'acknowledge',exists(select 1 from private.campaign_acknowledgements where message_id=p_message));
  end if;
  select * into r from public.campaign_recipients x
    where x.phone_id=p_phone_id and x.phone=p_phone and x.state in ('SENT','DELIVERED','READ')
      and date_trunc('second',x.sent_at)<=p_at and x.sent_at>=p_at-interval '30 days'
      and (p_context is not null and (x.external_id=p_context or exists (
          select 1 from public.whatsapp_messages m join private.campaign_replies previous
            on previous.conversation_id=m.conversation_id and previous.store_id=m.store_id
          where m.store_id=x.store_id and m.external_message_id=p_context and previous.recipient_id=x.id
        )) or p_context is null and (p_routed_store is null or x.store_id=p_routed_store))
    order by x.sent_at desc,x.id limit 1 for update;
  if not found then
    if p_opt_out and p_routed_store is not null then perform public.campaign_opt_out(p_routed_store,p_phone,'inbound_keyword'); end if;
    return null;
  end if;
  select reply_language into lang from public.campaigns where id=r.campaign_id;
  insert into public.whatsapp_contacts(store_id,wa_id,display_name,locale) values(r.store_id,p_phone,nullif(r.name,''),lang)
    on conflict(store_id,wa_id) do update set updated_at=now() returning id into contact;
  select id into conversation from public.whatsapp_conversations where store_id=r.store_id and contact_id=contact and state<>'CLOSED'
    order by last_message_at desc limit 1;
  if conversation is null then
    insert into public.whatsapp_conversations(store_id,contact_id,state,language,service_window_expires_at,last_message_at)
      values(r.store_id,contact,'HANDED_TO_HUMAN',lang,p_at+interval '24 hours',p_at) returning id into conversation;
  else
    update public.whatsapp_conversations set state='HANDED_TO_HUMAN',service_window_expires_at=greatest(service_window_expires_at,p_at+interval '24 hours'),
      last_message_at=greatest(last_message_at,p_at),updated_at=now() where id=conversation;
  end if;
  insert into public.whatsapp_messages(store_id,conversation_id,external_message_id,direction,message_type,body,status,occurred_at)
    values(r.store_id,conversation,p_message,'INBOUND',p_kind,left(p_body,4096),'RECEIVED',p_at)
    on conflict(external_message_id) do nothing;
  insert into private.campaign_replies(message_id,recipient_id,store_id,conversation_id) values(p_message,r.id,r.store_id,conversation);
  update public.campaign_recipients set replied_at=coalesce(replied_at,p_at) where id=r.id;
  if p_opt_out then perform public.campaign_opt_out(r.store_id,p_phone,'campaign_reply'); end if;
  acknowledge := false;
  if not p_opt_out and p_at>now()-interval '24 hours'
    and not exists(select 1 from public.campaign_opt_outs where store_id=r.store_id and phone=p_phone) and exists(select 1 from private.campaign_senders s where s.store_id=r.store_id and s.kind='internal') then
    insert into private.campaign_acknowledgements(store_id,phone,message_id) values(r.store_id,p_phone,p_message) on conflict do nothing;
    acknowledge := found;
  end if;
  return jsonb_build_object('store_id',r.store_id,'conversation_id',conversation,'language',lang,'acknowledge',acknowledge);
end $$;

create function public.campaign_claim_alert() returns jsonb
language plpgsql security definer set search_path='' as $$
declare r private.campaign_replies;
begin
  update private.campaign_replies set alert_state='UNCERTAIN' where alert_state='PROCESSING' and alert_at<now()-interval '2 minutes';
  select a.* into r from private.campaign_replies a join private.campaign_senders s on s.store_id=a.store_id and s.kind='internal'
    where a.alert_state='QUEUED' order by a.created_at limit 1 for update of a skip locked;
  if not found then return null; end if;
  update private.campaign_replies set alert_state='PROCESSING',alert_at=now() where message_id=r.message_id;
  return jsonb_build_object('message_id',r.message_id,'conversation_id',r.conversation_id,'store_id',r.store_id);
end $$;

create function public.campaign_alert_window(p_store uuid,p_phone text) returns boolean
language sql stable security definer set search_path='' as $$
  select exists(select 1 from public.whatsapp_conversations v join public.whatsapp_contacts p on p.id=v.contact_id and p.store_id=v.store_id
    where v.store_id=p_store and p.wa_id=p_phone and v.service_window_expires_at>now())
    or exists(select 1 from private.whatsapp_inbox i join private.campaign_senders s on s.store_id=p_store and s.kind='internal' and s.phone_id=i.phone_id
      where i.sender=p_phone and i.created_at>now()-interval '24 hours' and i.message->>'type'<>'staff_reply'
        and i.message->>'timestamp' ~ '^[0-9]{9,12}$'
        and to_timestamp((i.message->>'timestamp')::bigint)>now()-interval '24 hours')
$$;

create function public.campaign_finish_alert(p_message text,p_status text) returns void
language sql security definer set search_path='' as $$
  update private.campaign_replies set alert_state=p_status
    where message_id=p_message and alert_state='PROCESSING' and p_status in ('WHATSAPP','EMAIL','FAILED','UNCERTAIN')
$$;

create table private.campaign_worker_tickets(id uuid primary key,expires_at timestamptz not null);
revoke all on private.campaign_worker_tickets from public,anon,authenticated;
create function public.campaign_consume_ticket(p_ticket uuid) returns boolean
language plpgsql security definer set search_path='' as $$
begin
  delete from private.campaign_worker_tickets where id=p_ticket and expires_at>now();
  return found;
end $$;
-- The operator installs the cron entry separately after reviewing the provider settings.
create function private.dispatch_campaign_worker(p_project text) returns void
language plpgsql security definer set search_path='' as $$
declare ticket uuid:=gen_random_uuid();
begin
  if p_project !~ '^[a-z0-9]{20}$' then raise exception 'invalid_project'; end if;
  delete from private.campaign_worker_tickets where expires_at<now();
  insert into private.campaign_worker_tickets values(ticket,now()+interval '2 minutes');
  perform net.http_post(url:='https://'||p_project||'.supabase.co/functions/v1/whatsapp-campaign-worker',
    headers:='{"Content-Type":"application/json"}'::jsonb,body:=jsonb_build_object('ticket',ticket),timeout_milliseconds:=60000);
end $$;
revoke all on function private.dispatch_campaign_worker(text) from public,anon,authenticated;

do $$
declare fn regprocedure;
begin
  for fn in select p.oid::regprocedure from pg_proc p join pg_namespace n on n.oid=p.pronamespace
    where n.nspname='public' and p.proname like 'campaign\_%' escape '\' loop
    execute format('revoke all on function %s from public, anon, authenticated',fn);
    execute format('grant execute on function %s to service_role',fn);
  end loop;
end $$;

create function public.campaign_save_template(p_store uuid,p_waba text,p_id text,p_template jsonb,p_at timestamptz) returns void
language sql security definer set search_path='' as $$
  insert into public.campaign_templates(store_id,waba_id,meta_id,name,display_name,quality,language,category,status,components,reason,status_at)
    values(p_store,p_waba,p_id,p_template->>'name',left(p_template->>'display_name',120),p_template#>>'{quality_score,score}',p_template->>'language',p_template->>'category',
      p_template->>'status',p_template->'components',left(p_template->>'reason',240),p_at)
    on conflict(store_id,meta_id) do update set name=excluded.name,language=excluded.language,category=excluded.category,
      components=excluded.components,status=excluded.status,reason=case when excluded.status='APPROVED' then null else coalesce(excluded.reason,campaign_templates.reason) end,
      display_name=coalesce(excluded.display_name,campaign_templates.display_name),quality=coalesce(excluded.quality,campaign_templates.quality),status_at=excluded.status_at
    where campaign_templates.status_at<=excluded.status_at and campaign_templates.waba_id=p_waba
$$;
create function public.campaign_quote_audience(p_store uuid,p_draft uuid) returns jsonb
language sql stable security definer set search_path='' as $$
  select jsonb_build_object('count',count(a.phone),'revision',d.updated_at,
    'fingerprint',md5(jsonb_build_array(t.meta_id,t.components,jsonb_agg(jsonb_build_array(a.phone,a.name) order by a.phone))::text))
  from public.campaigns d
  left join public.campaign_templates t on t.store_id=d.store_id and t.meta_id=d.template_id and t.status='APPROVED'
  left join lateral public.campaign_audience(d.store_id,d.audience) a on true
  where d.store_id=p_store and d.id=p_draft and d.status='DRAFT'
  group by d.id,t.meta_id,t.components
$$;
revoke all on function public.campaign_save_template(uuid,text,text,jsonb,timestamptz),public.campaign_quote_audience(uuid,uuid) from public,anon,authenticated;
grant execute on function public.campaign_save_template(uuid,text,text,jsonb,timestamptz),public.campaign_quote_audience(uuid,uuid) to service_role;

alter table public.whatsapp_connections add column support_only boolean not null default false;

create function public.campaign_phone_store(p_phone text,p_waba text default null) returns uuid
language sql stable security definer set search_path='' as $$
  select store_id from private.campaign_senders
  where phone_id=p_phone and enabled and (p_waba is null or waba_id=p_waba)
$$;

create function public.campaign_queue_staff_reply(p_store uuid,p_conversation uuid,p_id uuid,p_actor uuid,p_body text)
returns text language plpgsql security definer set search_path='' as $$
declare s private.campaign_senders; v public.whatsapp_conversations; recipient text; msg text:='staff:'||p_id::text;
begin
  if not exists(select 1 from public.memberships where store_id=p_store and user_id=p_actor and role in ('owner','admin')) then raise exception 'insufficient_permission'; end if;
  select cs.* into s from private.campaign_senders cs
    where cs.store_id=p_store and exists(select 1 from private.campaign_replies cr where cr.store_id=p_store and cr.conversation_id=p_conversation);
  if not found then return null; end if;
  if not s.enabled then raise exception 'channel_disconnected'; end if;
  if length(trim(p_body)) not between 1 and 4096 then raise exception 'invalid_reply'; end if;
  select * into v from public.whatsapp_conversations where id=p_conversation and store_id=p_store for update;
  if not found or v.service_window_expires_at is null or v.service_window_expires_at<=now() then raise exception 'service_window_closed'; end if;
  select wa_id into recipient from public.whatsapp_contacts where id=v.contact_id and store_id=p_store;
  if recipient is null then raise exception 'conversation_not_found'; end if;
  if exists(select 1 from private.whatsapp_inbox where id=msg) then return msg; end if;
  insert into private.whatsapp_inbox(id,phone_id,sender,message,reply)
    values(msg,s.phone_id,recipient,jsonb_build_object('id',msg,'from',recipient,'type','staff_reply'),
      jsonb_build_object('plan',jsonb_build_object('kind','text','to',recipient,'body',trim(p_body)),
        'storeId',p_store,'conversationId',p_conversation,'internalCampaign',s.kind='internal','campaignPhone',s.phone_id));
  update public.whatsapp_conversations set state='HANDED_TO_HUMAN',updated_at=now() where id=p_conversation;
  insert into public.integration_events(store_id,provider,external_event_id,event_type,payload_digest,status)
    values(p_store,'whatsapp',msg,'STAFF_REPLY:'||p_conversation::text,'stored_privately','RECEIVED');
  insert into public.audit_events(store_id,actor_user_id,event_type,entity_type,entity_id)
    values(p_store,p_actor,'support.reply.queued','whatsapp_conversation',p_conversation);
  perform private.dispatch_whatsapp_inbox();
  return msg;
end $$;

revoke all on function public.campaign_phone_store(text,text),public.campaign_queue_staff_reply(uuid,uuid,uuid,uuid,text)
  from public,anon,authenticated;
grant execute on function public.campaign_phone_store(text,text),public.campaign_queue_staff_reply(uuid,uuid,uuid,uuid,text) to service_role;

create table private.campaign_credits (
  store_id uuid not null references private.campaign_senders(store_id) on delete restrict,
  payment_reference text not null,
  amount_minor bigint not null check (amount_minor>0),
  created_at timestamptz not null default now(),
  primary key (store_id,payment_reference),
  unique (payment_reference)
);
revoke all on private.campaign_credits from public,anon,authenticated;

-- This is called only after an operator verifies a real marketing payment.
create function public.campaign_record_credit(p_store uuid,p_reference text,p_minor bigint) returns boolean
language plpgsql security definer set search_path='' as $$
begin
  if p_minor is null or p_minor not between 1 and 100000000
      or p_reference is null or length(trim(p_reference)) not between 4 and 150 then return false; end if;
  perform 1 from private.campaign_senders where store_id=p_store for update;
  if not found then return false; end if;
  insert into private.campaign_credits(store_id,payment_reference,amount_minor)
    values(p_store,trim(p_reference),p_minor) on conflict (payment_reference) do nothing;
  if found then
    update private.campaign_senders set balance_minor=balance_minor+p_minor where store_id=p_store;
    return true;
  end if;
  return exists(select 1 from private.campaign_credits where store_id=p_store and payment_reference=trim(p_reference) and amount_minor=p_minor);
end $$;

create function public.campaign_result_replies(p_store uuid,p_campaign uuid) returns jsonb
language sql stable security definer set search_path='' as $$
  select coalesce(jsonb_object_agg(x.recipient_id,x.info),'{}'::jsonb)
  from (
    select distinct on (a.recipient_id) a.recipient_id,jsonb_build_object('conversation',a.conversation_id,'alert',a.alert_state) info
    from private.campaign_replies a join public.campaign_recipients r on r.id=a.recipient_id and r.store_id=a.store_id
    where a.store_id=p_store and r.campaign_id=p_campaign order by a.recipient_id,a.created_at desc
  ) x
$$;
revoke all on function public.campaign_record_credit(uuid,text,bigint),public.campaign_result_replies(uuid,uuid) from public,anon,authenticated;
grant execute on function public.campaign_record_credit(uuid,text,bigint),public.campaign_result_replies(uuid,uuid) to service_role;

create table private.campaign_signup_attempts (
  id uuid primary key default gen_random_uuid(),
  store_id uuid not null references public.stores(id) on delete cascade,
  actor uuid not null,
  expires_at timestamptz not null default now()+interval '10 minutes'
);
create table private.campaign_sender_requests (
  store_id uuid primary key references public.stores(id) on delete cascade,
  actor uuid not null,
  phone_id text not null unique,
  display_number text not null,
  waba_id text not null,
  suggested_portfolio text,
  coexistence_requested boolean not null,
  token_ciphertext text not null,
  created_at timestamptz not null default now()
);
revoke all on private.campaign_signup_attempts,private.campaign_sender_requests from public,anon,authenticated;

create function public.campaign_signup_start(p_store uuid,p_actor uuid) returns uuid
language plpgsql security definer set search_path='' as $$
declare signup uuid;
begin
  delete from private.campaign_signup_attempts where expires_at<now();
  if not exists(select 1 from public.memberships where store_id=p_store and user_id=p_actor and role='owner') then raise exception 'store_admin_required'; end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('campaign_signup:'||p_store::text,0));
  if (select count(*) from private.campaign_signup_attempts where store_id=p_store and actor=p_actor)>=5 then raise exception 'signup_rate_limited'; end if;
  insert into private.campaign_signup_attempts(store_id,actor) values(p_store,p_actor) returning id into signup;
  return signup;
end $$;
create function public.campaign_signup_consume(p_store uuid,p_actor uuid,p_id uuid) returns boolean
language plpgsql security definer set search_path='' as $$
begin
  delete from private.campaign_signup_attempts where store_id=p_store and actor=p_actor and id=p_id and expires_at>now()
    and exists(select 1 from public.memberships where store_id=p_store and user_id=p_actor and role='owner');
  return found;
end $$;
create function public.campaign_signup_save(p_store uuid,p_actor uuid,p_phone text,p_display text,p_waba text,p_portfolio text,p_mode boolean,p_token text)
returns void language plpgsql security definer set search_path='' as $$
begin
  if not exists(select 1 from public.memberships where store_id=p_store and user_id=p_actor and role='owner') then raise exception 'store_admin_required'; end if;
  if exists(select 1 from private.campaign_senders where phone_id=p_phone and store_id<>p_store) then raise exception 'sender_unavailable'; end if;
  insert into private.campaign_sender_requests(store_id,actor,phone_id,display_number,waba_id,suggested_portfolio,coexistence_requested,token_ciphertext)
    values(p_store,p_actor,p_phone,p_display,p_waba,p_portfolio,p_mode,p_token)
    on conflict(store_id) do update set actor=excluded.actor,phone_id=excluded.phone_id,display_number=excluded.display_number,
      waba_id=excluded.waba_id,suggested_portfolio=excluded.suggested_portfolio,coexistence_requested=excluded.coexistence_requested,
      token_ciphertext=excluded.token_ciphertext,created_at=now();
end $$;
create function public.campaign_signup_pending(p_store uuid) returns boolean
language sql stable security definer set search_path='' as $$
  select exists(select 1 from private.campaign_sender_requests where store_id=p_store)
$$;

-- Promote only the reviewed request. Keep sending disabled while the operator
-- verifies configuration, webhooks, limits and funding.
create function public.campaign_signup_review(p_store uuid,p_phone text,p_waba text,p_portfolio text,p_rate integer)
returns boolean language plpgsql security definer set search_path='' as $$
declare candidate private.campaign_sender_requests;
begin
  select * into candidate from private.campaign_sender_requests
    where store_id=p_store and phone_id=p_phone and waba_id=p_waba for update;
  if not found then return false; end if;
  if exists(select 1 from private.campaign_senders where kind='internal' and waba_id=p_waba) then
    raise exception 'sender_unavailable';
  end if;
  if p_rate is null or p_rate<=0 then raise exception 'invalid_marketing_rate'; end if;
  insert into private.campaign_senders(store_id,kind,phone_id,display_number,waba_id,portfolio_id,rate_minor,token_ciphertext)
    values(p_store,'merchant',candidate.phone_id,candidate.display_number,candidate.waba_id,p_portfolio,p_rate,candidate.token_ciphertext);
  delete from private.campaign_sender_requests where store_id=p_store;
  return true;
end $$;

revoke all on function public.campaign_signup_start(uuid,uuid),public.campaign_signup_consume(uuid,uuid,uuid),
  public.campaign_signup_save(uuid,uuid,text,text,text,text,boolean,text),public.campaign_signup_pending(uuid),
  public.campaign_signup_review(uuid,text,text,text,integer) from public,anon,authenticated;
grant execute on function public.campaign_signup_start(uuid,uuid),public.campaign_signup_consume(uuid,uuid,uuid),
  public.campaign_signup_save(uuid,uuid,text,text,text,text,boolean,text),public.campaign_signup_pending(uuid),
  public.campaign_signup_review(uuid,text,text,text,integer) to service_role;

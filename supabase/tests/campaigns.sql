\set ON_ERROR_STOP on
begin;
do $$ begin
 if not exists(select 1 from pg_roles where rolname='anon') then create role anon; end if;
 if not exists(select 1 from pg_roles where rolname='authenticated') then create role authenticated; end if;
 if not exists(select 1 from pg_roles where rolname='service_role') then create role service_role; end if;
end $$;
create schema auth;
create table auth.users(id uuid primary key,email text,raw_user_meta_data jsonb);
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
grant usage on schema auth to authenticated;
\ir ../migrations/202609180001_initial_mvp.sql
\ir ../migrations/202609180002_channels_and_integrations.sql
create table private.whatsapp_inbox(phone_id text,sender text,created_at timestamptz,message jsonb);
\ir ../migrations/202611200001_whatsapp_campaigns.sql

insert into auth.users values ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','internal@example.invalid','{"store_name":"Internal campaign test"}'),
 ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb','other@example.invalid','{"store_name":"Other test"}');
do $$
declare a uuid; b uuid; c uuid; lead uuid; q jsonb; job jsonb; ack jsonb; attempt uuid;
begin
 select store_id into a from public.memberships where user_id='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
 select store_id into b from public.memberships where user_id='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
 insert into private.campaign_senders(store_id,kind,phone_id,display_number,waba_id,portfolio_id,enabled,rate_minor,balance_minor)
 values(a,'internal','100','Fixture','200','300',true,20,100);
 perform public.campaign_refresh_capacity(a,250,'GREEN');
 assert public.campaign_import_contacts(a,'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','[{"phone":"966500000001","name":"Omar"},{"phone":"966500000002","name":"Noura"},{"phone":"966500000003","name":"Ali"}]','Fixture written consent',now())=3;
 assert public.campaign_import_contacts(b,'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb','[{"phone":"966500000001","name":"Other store"}]','Separate fixture consent',now())=1;
 perform public.campaign_opt_out(a,'966500000003','operator');
 assert public.campaign_import_contacts(a,'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','[{"phone":"966500000003","name":"Forced reimport"}]','Fixture',now())=0,'import cannot undo opt-out';
 perform public.campaign_save_template(a,'200','999','{"name":"weekend","language":"ar","category":"MARKETING","status":"APPROVED","components":[{"type":"BODY","text":"Sample offer"}]}',now());
 insert into public.campaigns(store_id,name,template_id) values(a,'Fixture','999') returning id into c;
 q:=public.campaign_quote_audience(a,c);
 assert q->>'count'='2';
 begin
   perform public.campaign_schedule(a,c,now(),(q->>'revision')::timestamptz,2,19,q->>'fingerprint');
   raise exception 'wrong rate accepted';
 exception when raise_exception then assert sqlerrm='review_changed'; end;
 assert public.campaign_schedule(a,c,now(),(q->>'revision')::timestamptz,2,20,q->>'fingerprint')=2;
 assert public.campaign_claim(b,'100') is null,'store boundary';
 job:=public.campaign_claim(a,'100');
 assert job is not null;
 lead:=(job->>'id')::uuid;
 perform public.campaign_receipt('100',lead,'fixture-meta-1','SENT',null,now()-interval '1 second');
 assert public.campaign_receipt('999',lead,'fixture-meta-1','READ',null)=false,'wrong sender cannot update receipt';
 assert public.campaign_receipt('100',lead,'fixture-meta-1','READ',null);
 assert public.campaign_receipt('100',lead,'fixture-meta-1','SENT',null);
 assert (select state='READ' from public.campaign_recipients where id=lead),'late sent cannot regress read';
 assert public.campaign_record_charge(lead,17);
 assert public.campaign_record_charge(lead,17);
 assert (public.campaign_sender(a)->>'balance_minor')::int=83,'confirmed charge settled once';
 ack:=public.campaign_capture_reply('100',job->>'phone','fixture-in-1','fixture-meta-1',null,'Interested','TEXT',now(),false);
 assert (ack->>'acknowledge')::boolean;
 assert (public.campaign_capture_reply('100',job->>'phone','fixture-in-1','fixture-meta-1',null,'Interested','TEXT',now(),false)->>'acknowledge')::boolean,'crash recovery returns same acknowledgement plan';
 assert not (public.campaign_capture_reply('100',job->>'phone','fixture-in-2',null,null,'Still interested','TEXT',now(),false)->>'acknowledge')::boolean;
 assert (select count(*)=2 from public.whatsapp_messages where conversation_id=(ack->>'conversation_id')::uuid),'each reply appears once';
 assert (select state='HANDED_TO_HUMAN' from public.whatsapp_conversations where id=(ack->>'conversation_id')::uuid);
 perform public.campaign_capture_reply('100',job->>'phone','fixture-in-3',null,null,'stop','TEXT',now(),true);
 assert exists(select 1 from public.campaign_opt_outs where store_id=a and phone=job->>'phone');
 assert not exists(select 1 from public.campaign_opt_outs where store_id=b and phone=job->>'phone');
 assert public.campaign_claim_alert() is not null;
 perform public.campaign_refresh_capacity(a,1,'GREEN');
 assert public.campaign_claim(a,'100') is null,'rolling limit blocks an additional recipient';
 perform public.campaign_account_event('200','100',null,'YELLOW',null,now());
 assert (select status='PAUSED' from public.campaigns where id=c);
 assert public.campaign_claim(a,'100') is null;
 perform public.campaign_refresh_capacity(a,250,'GREEN');
 assert public.campaign_control(a,c,'resume');
 job:=public.campaign_claim(a,'100'); lead:=(job->>'id')::uuid;
 assert lead is not null;
 perform public.campaign_receipt('100',lead,null,'HELD','send_receipt_unknown');
 assert public.campaign_control(a,c,'resume');
 assert public.campaign_claim(a,'100') is null,'held send cannot be automatically retried';
 perform public.campaign_advance();
 assert (select state='HELD' from public.campaign_recipients where id=lead);
 assert public.campaign_receipt('100',lead,'fixture-meta-2','FAILED','131049');
 assert (public.campaign_sender(a)->>'reserved_minor')::int=0,'definite failure releases marketing reserve';
 assert public.campaign_claim(a,'100') is null,'recipient cap rejection is not retried';
 assert not has_function_privilege('authenticated','public.campaign_claim(uuid,text)','execute');
 assert not has_function_privilege('anon','public.campaign_sender(uuid)','execute');
 attempt:=public.campaign_signup_start(b,'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb');
 assert not public.campaign_signup_consume(a,'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',attempt);
 assert public.campaign_signup_consume(b,'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',attempt);
 assert not public.campaign_signup_consume(b,'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',attempt);
 perform public.campaign_signup_save(b,'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb','98765','Fixture 2','87654','76543',true,'fixture-ciphertext');
 assert public.campaign_signup_pending(b);
 assert public.campaign_sender(b) is null,'pending number cannot send';
 assert not public.campaign_signup_review(b,'98765','200','76543',20),'approval must match reviewed WABA';
 assert public.campaign_signup_review(b,'98765','87654','76543',20);
 assert not public.campaign_signup_pending(b);
 assert public.campaign_sender(b)->>'enabled'='false','review alone cannot enable sending';
 assert not has_function_privilege('authenticated','public.campaign_signup_review(uuid,text,text,text,integer)','execute');
end $$;
set local role authenticated;
select set_config('request.jwt.claim.sub','bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',true);
do $$ begin
 assert (select count(*)=1 from public.campaign_contacts),'contact access is workspace scoped';
 assert (select count(*)=0 from public.campaigns),'campaign access is workspace scoped';
 assert (select count(*)=0 from public.campaign_recipients),'recipient access is workspace scoped';
 assert (select count(*)=0 from public.campaign_opt_outs),'opt-out access is workspace scoped';
end $$;
reset role;
rollback;

-- Revoke TRUNCATE privilege from PUBLIC, anon, and authenticated on
-- public.identity_reviews, public.product_reports, and public.financing_requests.
--
-- PostgreSQL Row-Level Security (RLS) does not apply to TRUNCATE. Because
-- Supabase default privileges grant ALL on new tables in schema public to
-- anon and authenticated, tables created without an explicit REVOKE ALL
-- inherited TRUNCATE. No application or Edge Function code relies on TRUNCATE
-- for these tables; existing SELECT/INSERT/UPDATE grants and RLS policies are
-- preserved untouched.

revoke truncate on table
  public.identity_reviews,
  public.product_reports,
  public.financing_requests
from public, anon, authenticated;

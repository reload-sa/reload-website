-- ROLLBACK for supabase/drafts/202612300001_require_admin_mfa.sql
--
-- Restores the relaxed 202610040003_admin_mfa_optional.sql definition so
-- authenticated platform_admins can sign in without AAL2 in an emergency
-- lockout. Pair with ADMIN_REQUIRE_MFA = false in src/lib/admin-access.ts.
create or replace function private.platform_mfa_verified()
returns boolean language sql stable security invoker set search_path = '' as $$
  select (select auth.uid()) is not null;
$$;
revoke all on function private.platform_mfa_verified() from public;
grant execute on function private.platform_mfa_verified() to authenticated;

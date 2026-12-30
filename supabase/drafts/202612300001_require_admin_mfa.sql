-- DRAFT — DO NOT APPLY UNTIL EVERY ACTIVE STAFF ADMIN HAS A VERIFIED TOTP FACTOR.
--
-- Kept under supabase/drafts/ so `supabase db push` does not enforce AAL2 early
-- and lock out staff accounts.
--
-- Pre-flight check (run against both Reload-Dev and Reload-Workspace first):
--   select a.user_id, u.email, a.role,
--          count(f.id) filter (where f.status = 'verified') as verified_factors
--   from public.platform_admins a
--   join auth.users u on u.id = a.user_id
--   left join auth.mfa_factors f on f.user_id = a.user_id
--   group by a.user_id, u.email, a.role;
--
-- Rollout steps:
--   1. Deploy the /admin/mfa enrollment page with ADMIN_REQUIRE_MFA = false.
--   2. Have every staff member enroll and verify TOTP at /admin/mfa.
--   3. Confirm verified_factors >= 1 for every active row in public.platform_admins.
--   4. Move this file to supabase/migrations/ and apply to both Supabase projects.
--   5. Set ADMIN_REQUIRE_MFA = true in src/lib/admin-access.ts and redeploy.
--
-- Rollback: run supabase/drafts/202612300001_require_admin_mfa.rollback.sql and
-- set ADMIN_REQUIRE_MFA = false.
--
-- Preserves exact signature, language, volatility, SECURITY INVOKER,
-- search_path = '', and execute grants from 202610040001_platform_admin.sql
-- while verifying both platform admin identity and AAL2 assurance level.
create or replace function private.platform_mfa_verified()
returns boolean language sql stable security invoker set search_path = '' as $$
  select (select auth.uid()) is not null
    and private.is_platform_admin()
    and coalesce((select auth.jwt() ->> 'aal'), '') = 'aal2';
$$;
revoke all on function private.platform_mfa_verified() from public;
grant execute on function private.platform_mfa_verified() to authenticated;

-- =============================================================================
-- AMAN TOOL - Enable Strict Row Level Security (RLS) on All 11 Tables
-- =============================================================================
-- IMPORTANT:
-- 1. First add SUPABASE_SERVICE_ROLE_KEY in Settings > Secrets on the server.
-- 2. Confirm "وضع الحماية عبر الخادم نشط" and test Push/Pull inside Admin > Supabase.
-- 3. ONLY THEN run this script in Supabase SQL Editor.
--
-- This revokes direct public/anon browser access to every table (no fake
-- `using (true)` policies). The app's backend server accesses Supabase securely
-- via SUPABASE_SERVICE_ROLE_KEY (which bypasses RLS on the server only).
-- =============================================================================

alter table public.issues enable row level security;
alter table public.app_users enable row level security;
alter table public.cab_activities enable row level security;
alter table public.crisis_incidents enable row level security;
alter table public.personal_tasks enable row level security;
alter table public.system_cloud_store enable row level security;
alter table public.system_store enable row level security;
alter table public.audit_logs enable row level security;
alter table public.epayment_jira_tickets enable row level security;
alter table public.managed_issues enable row level security;
alter table public.saved_presentations enable row level security;

-- Remove direct access from public anon & authenticated roles
revoke all on table public.issues from anon, authenticated;
revoke all on table public.app_users from anon, authenticated;
revoke all on table public.cab_activities from anon, authenticated;
revoke all on table public.crisis_incidents from anon, authenticated;
revoke all on table public.personal_tasks from anon, authenticated;
revoke all on table public.system_cloud_store from anon, authenticated;
revoke all on table public.system_store from anon, authenticated;
revoke all on table public.audit_logs from anon, authenticated;
revoke all on table public.epayment_jira_tickets from anon, authenticated;
revoke all on table public.managed_issues from anon, authenticated;
revoke all on table public.saved_presentations from anon, authenticated;

-- Ensure server-side service_role retains full access
grant usage on schema public to service_role;
grant all on all tables in schema public to service_role;
grant all on all sequences in schema public to service_role;

-- Reload PostgREST schema cache immediately
notify pgrst, 'reload schema';

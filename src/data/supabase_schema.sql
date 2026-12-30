-- =============================================================================
-- AMAN TOOL - Complete Idempotent Supabase PostgreSQL Schema
-- Safe to run multiple times on new or existing databases.
-- Includes all 11 tables, missing columns, permissions, RLS off, and cache reload.
-- =============================================================================

-- 1. public.issues
create table if not exists public.issues (
  id text primary key,
  client text default '',
  client_email text,
  client_phone text,
  tag text default '',
  type text default '',
  desc_text text default '',
  assigned text default '',
  owner text default '',
  priority text default 'Medium',
  status text default 'Open',
  worktime integer default 0,
  is_working_now boolean default false,
  active_worker text,
  timer_started_at text,
  csat integer default 5,
  created_at timestamptz default now(),
  due_date timestamptz,
  resolved_at text,
  timeline jsonb default '[]'::jsonb,
  comments jsonb default '[]'::jsonb,
  attachment jsonb,
  is_external_owner boolean default false,
  external_owner_details jsonb,
  merged_into_ticket_id text,
  merged_ticket_ids jsonb default '[]'::jsonb,
  client_notes text,
  sla_paused boolean default false,
  sla_paused_reason text,
  sla_paused_at text,
  sla_extended_hours numeric default 0,
  sla_extension_reason text,
  submitted_by_client boolean default false
);

alter table public.issues add column if not exists client text default '';
alter table public.issues add column if not exists client_email text;
alter table public.issues add column if not exists client_phone text;
alter table public.issues add column if not exists tag text default '';
alter table public.issues add column if not exists type text default '';
alter table public.issues add column if not exists desc_text text default '';
alter table public.issues add column if not exists assigned text default '';
alter table public.issues add column if not exists owner text default '';
alter table public.issues add column if not exists priority text default 'Medium';
alter table public.issues add column if not exists status text default 'Open';
alter table public.issues add column if not exists worktime integer default 0;
alter table public.issues add column if not exists is_working_now boolean default false;
alter table public.issues add column if not exists active_worker text;
alter table public.issues add column if not exists timer_started_at text;
alter table public.issues add column if not exists csat integer default 5;
alter table public.issues add column if not exists created_at timestamptz default now();
alter table public.issues add column if not exists due_date timestamptz;
alter table public.issues add column if not exists resolved_at text;
alter table public.issues add column if not exists timeline jsonb default '[]'::jsonb;
alter table public.issues add column if not exists comments jsonb default '[]'::jsonb;
alter table public.issues add column if not exists attachment jsonb;
alter table public.issues add column if not exists is_external_owner boolean default false;
alter table public.issues add column if not exists external_owner_details jsonb;
alter table public.issues add column if not exists merged_into_ticket_id text;
alter table public.issues add column if not exists merged_ticket_ids jsonb default '[]'::jsonb;
alter table public.issues add column if not exists client_notes text;
alter table public.issues add column if not exists sla_paused boolean default false;
alter table public.issues add column if not exists sla_paused_reason text;
alter table public.issues add column if not exists sla_paused_at text;
alter table public.issues add column if not exists sla_extended_hours numeric default 0;
alter table public.issues add column if not exists sla_extension_reason text;
alter table public.issues add column if not exists submitted_by_client boolean default false;

-- 2. public.app_users
create table if not exists public.app_users (
  id text primary key,
  name text default '',
  username text unique,
  email text default '',
  role text default 'Agent',
  department text default '',
  avatar text default '',
  permissions jsonb default '[]'::jsonb,
  password text
);

alter table public.app_users add column if not exists name text default '';
alter table public.app_users add column if not exists username text;
alter table public.app_users add column if not exists email text default '';
alter table public.app_users add column if not exists role text default 'Agent';
alter table public.app_users add column if not exists department text default '';
alter table public.app_users add column if not exists avatar text default '';
alter table public.app_users add column if not exists permissions jsonb default '[]'::jsonb;
alter table public.app_users add column if not exists password text;

-- 3. public.cab_activities
create table if not exists public.cab_activities (
  id text primary key,
  activity_name text,
  scope text,
  impacted_services text,
  service_impact text,
  stop_service_target_system text,
  stopped_system_name text,
  downtime_required text,
  date text,
  start_time text,
  end_time text,
  maintenance_window text,
  requestor text,
  tpm text,
  change_management text,
  status text,
  risk_level text,
  rollback_plan text,
  rollback_reason text,
  comments jsonb default '[]'::jsonb,
  audit_trail jsonb default '[]'::jsonb,
  created_at timestamptz default now()
);

alter table public.cab_activities add column if not exists activity_name text;
alter table public.cab_activities add column if not exists scope text;
alter table public.cab_activities add column if not exists impacted_services text;
alter table public.cab_activities add column if not exists service_impact text;
alter table public.cab_activities add column if not exists stop_service_target_system text;
alter table public.cab_activities add column if not exists stopped_system_name text;
alter table public.cab_activities add column if not exists downtime_required text;
alter table public.cab_activities add column if not exists date text;
alter table public.cab_activities add column if not exists start_time text;
alter table public.cab_activities add column if not exists end_time text;
alter table public.cab_activities add column if not exists maintenance_window text;
alter table public.cab_activities add column if not exists requestor text;
alter table public.cab_activities add column if not exists tpm text;
alter table public.cab_activities add column if not exists change_management text;
alter table public.cab_activities add column if not exists status text;
alter table public.cab_activities add column if not exists risk_level text;
alter table public.cab_activities add column if not exists rollback_plan text;
alter table public.cab_activities add column if not exists rollback_reason text;
alter table public.cab_activities add column if not exists comments jsonb default '[]'::jsonb;
alter table public.cab_activities add column if not exists audit_trail jsonb default '[]'::jsonb;
alter table public.cab_activities add column if not exists created_at timestamptz default now();

-- 4. public.crisis_incidents
create table if not exists public.crisis_incidents (
  id text primary key,
  sender text default 'Tech-IM',
  system_affected text default 'Unknown',
  start_time text default '',
  closure_time text default '',
  impact text default '',
  description text default '',
  root_cause text default '',
  owner text default '',
  status text default 'Open',
  severity text,
  notes text,
  created_by text,
  closed_by text,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

alter table public.crisis_incidents add column if not exists sender text default 'Tech-IM';
alter table public.crisis_incidents add column if not exists system_affected text default 'Unknown';
alter table public.crisis_incidents add column if not exists start_time text default '';
alter table public.crisis_incidents add column if not exists closure_time text default '';
alter table public.crisis_incidents add column if not exists impact text default '';
alter table public.crisis_incidents add column if not exists description text default '';
alter table public.crisis_incidents add column if not exists root_cause text default '';
alter table public.crisis_incidents add column if not exists owner text default '';
alter table public.crisis_incidents add column if not exists status text default 'Open';
alter table public.crisis_incidents add column if not exists severity text;
alter table public.crisis_incidents add column if not exists notes text;
alter table public.crisis_incidents add column if not exists created_by text;
alter table public.crisis_incidents add column if not exists closed_by text;
alter table public.crisis_incidents add column if not exists created_at timestamptz default now();
alter table public.crisis_incidents add column if not exists updated_at timestamptz default now();

-- 5. public.personal_tasks
create table if not exists public.personal_tasks (
  id text primary key,
  user_id text default '',
  user_name text,
  date_key text default '',
  bucket text default 'new',
  title text default '',
  notes text,
  priority text default 'Normal',
  waiting_on text,
  follow_up_at text,
  follow_up_date_time text,
  reminder_triggered_at text,
  reminder_dismissed boolean default false,
  linked_ticket_id text,
  completed_at text,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

alter table public.personal_tasks add column if not exists user_id text default '';
alter table public.personal_tasks add column if not exists user_name text;
alter table public.personal_tasks add column if not exists date_key text default '';
alter table public.personal_tasks add column if not exists bucket text default 'new';
alter table public.personal_tasks add column if not exists title text default '';
alter table public.personal_tasks add column if not exists notes text;
alter table public.personal_tasks add column if not exists priority text default 'Normal';
alter table public.personal_tasks add column if not exists waiting_on text;
alter table public.personal_tasks add column if not exists follow_up_at text;
alter table public.personal_tasks add column if not exists follow_up_date_time text;
alter table public.personal_tasks add column if not exists reminder_triggered_at text;
alter table public.personal_tasks add column if not exists reminder_dismissed boolean default false;
alter table public.personal_tasks add column if not exists linked_ticket_id text;
alter table public.personal_tasks add column if not exists completed_at text;
alter table public.personal_tasks add column if not exists created_at timestamptz default now();
alter table public.personal_tasks add column if not exists updated_at timestamptz default now();

-- 6. public.system_cloud_store
create table if not exists public.system_cloud_store (
  key text primary key,
  data jsonb,
  updated_at timestamptz default now()
);

alter table public.system_cloud_store add column if not exists data jsonb;
alter table public.system_cloud_store add column if not exists updated_at timestamptz default now();

-- 7. public.system_store
create table if not exists public.system_store (
  key text primary key,
  value jsonb,
  updated_at timestamptz default now()
);

alter table public.system_store add column if not exists value jsonb;
alter table public.system_store add column if not exists updated_at timestamptz default now();

-- 8. public.audit_logs
create table if not exists public.audit_logs (
  id text primary key,
  timestamp timestamptz default now(),
  user_name text,
  action text,
  details text
);

alter table public.audit_logs add column if not exists timestamp timestamptz default now();
alter table public.audit_logs add column if not exists user_name text;
alter table public.audit_logs add column if not exists action text;
alter table public.audit_logs add column if not exists details text;

-- 9. public.epayment_jira_tickets
create table if not exists public.epayment_jira_tickets (
  id text primary key,
  ticket_key text,
  stream text,
  summary text default '',
  status text default 'Open',
  priority text default 'Medium',
  assignee text,
  reporter text,
  created_date text,
  updated_date text,
  due_date text,
  payload jsonb,
  updated_at timestamptz default now()
);

alter table public.epayment_jira_tickets add column if not exists ticket_key text;
alter table public.epayment_jira_tickets add column if not exists stream text;
alter table public.epayment_jira_tickets add column if not exists summary text default '';
alter table public.epayment_jira_tickets add column if not exists status text default 'Open';
alter table public.epayment_jira_tickets add column if not exists priority text default 'Medium';
alter table public.epayment_jira_tickets add column if not exists assignee text;
alter table public.epayment_jira_tickets add column if not exists reporter text;
alter table public.epayment_jira_tickets add column if not exists created_date text;
alter table public.epayment_jira_tickets add column if not exists updated_date text;
alter table public.epayment_jira_tickets add column if not exists due_date text;
alter table public.epayment_jira_tickets add column if not exists payload jsonb;
alter table public.epayment_jira_tickets add column if not exists updated_at timestamptz default now();

-- 10. public.managed_issues
create table if not exists public.managed_issues (
  id text primary key,
  title text default '',
  status text default 'Open',
  priority text default 'Medium',
  owner text,
  payload jsonb,
  updated_at timestamptz default now()
);

alter table public.managed_issues add column if not exists title text default '';
alter table public.managed_issues add column if not exists status text default 'Open';
alter table public.managed_issues add column if not exists priority text default 'Medium';
alter table public.managed_issues add column if not exists owner text;
alter table public.managed_issues add column if not exists payload jsonb;
alter table public.managed_issues add column if not exists updated_at timestamptz default now();

-- 11. public.saved_presentations
create table if not exists public.saved_presentations (
  id text primary key,
  title text default '',
  created_by text,
  payload jsonb,
  updated_at timestamptz default now()
);

alter table public.saved_presentations add column if not exists title text default '';
alter table public.saved_presentations add column if not exists created_by text;
alter table public.saved_presentations add column if not exists payload jsonb;
alter table public.saved_presentations add column if not exists updated_at timestamptz default now();

-- Disable Row Level Security (RLS) so the app's anon key can read/write without RLS errors
alter table public.issues disable row level security;
alter table public.app_users disable row level security;
alter table public.cab_activities disable row level security;
alter table public.crisis_incidents disable row level security;
alter table public.personal_tasks disable row level security;
alter table public.system_cloud_store disable row level security;
alter table public.system_store disable row level security;
alter table public.audit_logs disable row level security;
alter table public.epayment_jira_tickets disable row level security;
alter table public.managed_issues disable row level security;
alter table public.saved_presentations disable row level security;

-- Grant access permissions to anon & authenticated roles
grant usage on schema public to anon, authenticated;
grant all on all tables in schema public to anon, authenticated;
grant all on all sequences in schema public to anon, authenticated;

-- Reload PostgREST schema cache immediately
notify pgrst, 'reload schema';

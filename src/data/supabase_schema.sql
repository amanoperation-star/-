-- =============================================================================
-- Supabase PostgreSQL Schema (Restored to match live app & server queries)
-- =============================================================================

create table if not exists public.issues (
  id text primary key,
  client text,
  client_email text,
  client_phone text,
  tag text,
  type text,
  desc_text text,
  assigned text,
  owner text,
  priority text default 'Medium',
  status text default 'Open',
  worktime integer default 0,
  csat integer default 5,
  created_at timestamptz default now(),
  due_date timestamptz,
  timeline jsonb default '[]'::jsonb,
  comments jsonb default '[]'::jsonb,
  attachment jsonb
);

create table if not exists public.app_users (
  id text primary key,
  name text,
  username text unique,
  email text,
  role text default 'Agent',
  department text,
  avatar text default '',
  permissions jsonb default '[]'::jsonb,
  password text
);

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

create table if not exists public.system_cloud_store (
  key text primary key,
  data jsonb,
  updated_at timestamptz default now()
);

create table if not exists public.audit_logs (
  id text primary key,
  timestamp timestamptz default now(),
  user_name text,
  action text,
  details text
);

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

create table if not exists public.managed_issues (
  id text primary key,
  title text default '',
  status text default 'Open',
  priority text default 'Medium',
  owner text,
  payload jsonb,
  updated_at timestamptz default now()
);

create table if not exists public.saved_presentations (
  id text primary key,
  title text default '',
  created_by text,
  payload jsonb,
  updated_at timestamptz default now()
);

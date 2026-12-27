-- =========================================================================
-- كود إنشاء وتحديث جداول المنظومة في Supabase Table Editor / SQL Editor
-- (Enterprise Issue Tracker, CAB, Crisis & Personal Daily Tasks Schema v12.0)
-- آمن للتنفيذ سواء على قاعدة بيانات جديدة أو لتحديث قاعدة بيانات قائمة
-- =========================================================================

-- 1. جدول التذاكر والبلاغات (issues)
CREATE TABLE IF NOT EXISTS public.issues (
  id TEXT PRIMARY KEY,
  client TEXT NOT NULL DEFAULT 'عميل',
  client_email TEXT,
  client_phone TEXT,
  tag TEXT DEFAULT 'General',
  type TEXT DEFAULT 'تقني / Technical',
  desc_text TEXT DEFAULT '',
  assigned TEXT DEFAULT 'فريق الدعم',
  owner TEXT DEFAULT 'النظام',
  priority TEXT DEFAULT 'Medium',
  status TEXT DEFAULT 'Open',
  worktime INTEGER DEFAULT 0,
  csat INTEGER DEFAULT 5,
  created_at TEXT DEFAULT NOW()::TEXT,
  due_date TEXT DEFAULT (NOW() + INTERVAL '2 days')::TEXT,
  attachment TEXT,
  comments JSONB DEFAULT '[]'::jsonb,
  timeline JSONB DEFAULT '[]'::jsonb,
  is_external_owner BOOLEAN DEFAULT FALSE,
  external_owner_details JSONB,
  merged_into_ticket_id TEXT,
  merged_ticket_ids JSONB DEFAULT '[]'::jsonb,
  client_notes TEXT,
  sla_paused BOOLEAN DEFAULT FALSE,
  sla_paused_reason TEXT,
  sla_paused_at TEXT,
  sla_extended_hours INTEGER DEFAULT 0,
  sla_extension_reason TEXT,
  submitted_by_client BOOLEAN DEFAULT FALSE
);

-- ترقية جدول issues بالأعمدة الإضافية في حال كان منشأً مسبقاً
ALTER TABLE public.issues
  ADD COLUMN IF NOT EXISTS attachment TEXT,
  ADD COLUMN IF NOT EXISTS is_external_owner BOOLEAN DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS external_owner_details JSONB,
  ADD COLUMN IF NOT EXISTS merged_into_ticket_id TEXT,
  ADD COLUMN IF NOT EXISTS merged_ticket_ids JSONB DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS client_notes TEXT,
  ADD COLUMN IF NOT EXISTS sla_paused BOOLEAN DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS sla_paused_reason TEXT,
  ADD COLUMN IF NOT EXISTS sla_paused_at TEXT,
  ADD COLUMN IF NOT EXISTS sla_extended_hours INTEGER DEFAULT 0,
  ADD COLUMN IF NOT EXISTS sla_extension_reason TEXT,
  ADD COLUMN IF NOT EXISTS submitted_by_client BOOLEAN DEFAULT FALSE;

-- 2. جدول المستخدمين والحسابات والصلاحيات (app_users)
CREATE TABLE IF NOT EXISTS public.app_users (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  username TEXT UNIQUE NOT NULL,
  email TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'Agent',
  department TEXT DEFAULT 'الدعم الفني والعمليات',
  avatar TEXT,
  password TEXT DEFAULT '123', -- يُفضّل تخزينها مشفرة بصيغة sha256$<salt>$<hash>
  permissions JSONB DEFAULT '[]'::jsonb
);

-- 3. جدول أنشطة اعتماد التغيير ونوافذ الصيانة (cab_activities)
CREATE TABLE IF NOT EXISTS public.cab_activities (
  id TEXT PRIMARY KEY,
  activity_name TEXT NOT NULL,
  scope TEXT,
  impacted_services TEXT,
  service_impact TEXT,
  stop_service_target_system TEXT,
  stopped_system_name TEXT,
  downtime_required TEXT DEFAULT 'No',
  date TEXT,
  start_time TEXT,
  end_time TEXT,
  maintenance_window TEXT,
  requestor TEXT,
  tpm TEXT,
  change_management TEXT DEFAULT 'IT Change Management',
  status TEXT DEFAULT 'Pending Approval',
  risk_level TEXT DEFAULT 'Low',
  rollback_plan TEXT,
  rollback_reason TEXT,
  comments JSONB DEFAULT '[]'::jsonb,
  audit_trail JSONB DEFAULT '[]'::jsonb,
  created_at TEXT DEFAULT NOW()::TEXT
);

-- 4. جدول مركز إدارة الأزمات والأعطال الكبرى (crisis_incidents)
CREATE TABLE IF NOT EXISTS public.crisis_incidents (
  id TEXT PRIMARY KEY,
  sender TEXT,
  system_affected TEXT NOT NULL,
  start_time TEXT,
  closure_time TEXT,
  impact TEXT,
  description TEXT,
  root_cause TEXT,
  owner TEXT,
  status TEXT DEFAULT 'Open',
  severity TEXT,
  notes TEXT,
  created_by TEXT,
  closed_by TEXT,
  created_at TEXT DEFAULT NOW()::TEXT,
  updated_at TEXT DEFAULT NOW()::TEXT
);

-- ترقية جدول الأزمات بعمود closed_by (اسم القائم بالإغلاق) وبقية الحقول المحدثة
ALTER TABLE public.crisis_incidents
  ADD COLUMN IF NOT EXISTS severity TEXT,
  ADD COLUMN IF NOT EXISTS notes TEXT,
  ADD COLUMN IF NOT EXISTS created_by TEXT,
  ADD COLUMN IF NOT EXISTS closed_by TEXT,
  ADD COLUMN IF NOT EXISTS created_at TEXT DEFAULT NOW()::TEXT,
  ADD COLUMN IF NOT EXISTS updated_at TEXT DEFAULT NOW()::TEXT;

-- 5. جدول متجر النظام السحابي الشامل (system_cloud_store: الأقسام، الإعدادات، الوسوم)
CREATE TABLE IF NOT EXISTS public.system_cloud_store (
  key TEXT PRIMARY KEY,
  data JSONB NOT NULL DEFAULT '{}'::jsonb,
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- 6. جدول سجلات التدقيق والمراجعة (audit_logs)
CREATE TABLE IF NOT EXISTS public.audit_logs (
  id TEXT PRIMARY KEY,
  timestamp TEXT DEFAULT NOW()::TEXT,
  user_name TEXT,
  action TEXT,
  details TEXT,
  category TEXT DEFAULT 'System'
);

-- 7. جدول المهام اليومية الشخصية والتنبيهات للموظفين (personal_tasks)
CREATE TABLE IF NOT EXISTS public.personal_tasks (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  user_name TEXT,
  date_key TEXT NOT NULL,
  bucket TEXT NOT NULL DEFAULT 'new' CHECK (bucket IN ('new', 'done_today', 'remaining', 'blocked', 'followup_tomorrow')),
  title TEXT NOT NULL,
  notes TEXT,
  priority TEXT NOT NULL DEFAULT 'Normal' CHECK (priority IN ('Low', 'Normal', 'High')),
  waiting_on TEXT,
  follow_up_at TEXT,
  follow_up_date_time TEXT,
  reminder_triggered_at TEXT,
  reminder_dismissed BOOLEAN DEFAULT FALSE,
  linked_ticket_id TEXT,
  completed_at TEXT,
  created_at TEXT DEFAULT NOW()::TEXT,
  updated_at TEXT DEFAULT NOW()::TEXT
);

-- ترقية جدول المهام اليومية بالأعمدة المحدثة في حال كان منشأً مسبقاً
ALTER TABLE public.personal_tasks
  ADD COLUMN IF NOT EXISTS user_name TEXT,
  ADD COLUMN IF NOT EXISTS notes TEXT,
  ADD COLUMN IF NOT EXISTS priority TEXT DEFAULT 'Normal',
  ADD COLUMN IF NOT EXISTS waiting_on TEXT,
  ADD COLUMN IF NOT EXISTS follow_up_at TEXT,
  ADD COLUMN IF NOT EXISTS follow_up_date_time TEXT,
  ADD COLUMN IF NOT EXISTS reminder_triggered_at TEXT,
  ADD COLUMN IF NOT EXISTS reminder_dismissed BOOLEAN DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS linked_ticket_id TEXT,
  ADD COLUMN IF NOT EXISTS completed_at TEXT,
  ADD COLUMN IF NOT EXISTS created_at TEXT DEFAULT NOW()::TEXT,
  ADD COLUMN IF NOT EXISTS updated_at TEXT DEFAULT NOW()::TEXT;

-- =========================================================================
-- إعدادات الأمان وسياسات RLS (Row Level Security) لضمان القراءة والكتابة
-- =========================================================================

ALTER TABLE public.issues ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.app_users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cab_activities ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.crisis_incidents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.system_cloud_store ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.personal_tasks ENABLE ROW LEVEL SECURITY;

-- إلغاء السياسات القديمة إن وجدت لمنع التضارب
DROP POLICY IF EXISTS "Allow public full access on issues" ON public.issues;
DROP POLICY IF EXISTS "Allow public full access on app_users" ON public.app_users;
DROP POLICY IF EXISTS "Allow public full access on cab_activities" ON public.cab_activities;
DROP POLICY IF EXISTS "Allow public full access on crisis_incidents" ON public.crisis_incidents;
DROP POLICY IF EXISTS "Allow public full access on system_cloud_store" ON public.system_cloud_store;
DROP POLICY IF EXISTS "Allow public full access on audit_logs" ON public.audit_logs;
DROP POLICY IF EXISTS "Allow public full access on personal_tasks" ON public.personal_tasks;

-- إنشاء سياسات الوصول الشامل (Full Access)
CREATE POLICY "Allow public full access on issues" ON public.issues FOR ALL USING (true) WITH CHECK (true);
CREATE POLICY "Allow public full access on app_users" ON public.app_users FOR ALL USING (true) WITH CHECK (true);
CREATE POLICY "Allow public full access on cab_activities" ON public.cab_activities FOR ALL USING (true) WITH CHECK (true);
CREATE POLICY "Allow public full access on crisis_incidents" ON public.crisis_incidents FOR ALL USING (true) WITH CHECK (true);
CREATE POLICY "Allow public full access on system_cloud_store" ON public.system_cloud_store FOR ALL USING (true) WITH CHECK (true);
CREATE POLICY "Allow public full access on audit_logs" ON public.audit_logs FOR ALL USING (true) WITH CHECK (true);
CREATE POLICY "Allow public full access on personal_tasks" ON public.personal_tasks FOR ALL USING (true) WITH CHECK (true);

-- =========================================================================
-- الفهارس القواعدية لتسريع البحث والاستعلامات (Indexes)
-- =========================================================================

CREATE INDEX IF NOT EXISTS idx_issues_status ON public.issues(status);
CREATE INDEX IF NOT EXISTS idx_issues_assigned ON public.issues(assigned);
CREATE INDEX IF NOT EXISTS idx_issues_priority ON public.issues(priority);
CREATE INDEX IF NOT EXISTS idx_app_users_role ON public.app_users(role);
CREATE INDEX IF NOT EXISTS idx_cab_status ON public.cab_activities(status);
CREATE INDEX IF NOT EXISTS idx_crisis_status ON public.crisis_incidents(status);
CREATE INDEX IF NOT EXISTS idx_crisis_system ON public.crisis_incidents(system_affected);
CREATE INDEX IF NOT EXISTS idx_crisis_closed_by ON public.crisis_incidents(closed_by);
CREATE INDEX IF NOT EXISTS idx_personal_tasks_user ON public.personal_tasks(user_id);
CREATE INDEX IF NOT EXISTS idx_personal_tasks_date ON public.personal_tasks(date_key);
CREATE INDEX IF NOT EXISTS idx_personal_tasks_bucket ON public.personal_tasks(bucket);
CREATE INDEX IF NOT EXISTS idx_personal_tasks_followup ON public.personal_tasks(follow_up_date_time);

-- =========================================================================
-- تفعيل المزامنة اللحظية (Supabase Realtime) لجدول المهام اليومية وبقية الجداول
-- =========================================================================
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'personal_tasks'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.personal_tasks;
  END IF;
EXCEPTION WHEN OTHERS THEN
  NULL;
END $$;

-- 8. جدول تذاكر الدفع الإلكتروني والقبول (epayment_jira_tickets)
CREATE TABLE IF NOT EXISTS public.epayment_jira_tickets (
  id TEXT PRIMARY KEY,
  ticket_key TEXT,
  stream TEXT,
  summary TEXT NOT NULL DEFAULT '',
  status TEXT DEFAULT 'Open',
  priority TEXT DEFAULT 'Medium',
  assignee TEXT,
  reporter TEXT,
  created_date TEXT,
  updated_date TEXT,
  due_date TEXT,
  payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- 9. جدول المشاكل المُدارة (managed_issues)
CREATE TABLE IF NOT EXISTS public.managed_issues (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL DEFAULT '',
  status TEXT DEFAULT 'Open',
  priority TEXT DEFAULT 'Medium',
  owner TEXT,
  payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- 10. جدول العروض التقديمية المحفوظة (saved_presentations)
CREATE TABLE IF NOT EXISTS public.saved_presentations (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL DEFAULT '',
  created_by TEXT,
  payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- تفعيل RLS على الجداول الجديدة
ALTER TABLE public.epayment_jira_tickets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.managed_issues ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.saved_presentations ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Allow public full access on epayment_jira_tickets" ON public.epayment_jira_tickets;
DROP POLICY IF EXISTS "Allow public full access on managed_issues" ON public.managed_issues;
DROP POLICY IF EXISTS "Allow public full access on saved_presentations" ON public.saved_presentations;

CREATE POLICY "Allow public full access on epayment_jira_tickets" ON public.epayment_jira_tickets FOR ALL USING (true) WITH CHECK (true);
CREATE POLICY "Allow public full access on managed_issues" ON public.managed_issues FOR ALL USING (true) WITH CHECK (true);
CREATE POLICY "Allow public full access on saved_presentations" ON public.saved_presentations FOR ALL USING (true) WITH CHECK (true);

-- فهارس الأداء للجداول الجديدة
CREATE INDEX IF NOT EXISTS idx_epayment_jira_key ON public.epayment_jira_tickets(ticket_key);
CREATE INDEX IF NOT EXISTS idx_epayment_jira_status ON public.epayment_jira_tickets(status);
CREATE INDEX IF NOT EXISTS idx_epayment_jira_stream ON public.epayment_jira_tickets(stream);
CREATE INDEX IF NOT EXISTS idx_managed_issues_status ON public.managed_issues(status);
CREATE INDEX IF NOT EXISTS idx_saved_presentations_updated ON public.saved_presentations(updated_at);

-- تفعيل Realtime للجداول الجديدة
DO $$
DECLARE tbl TEXT;
BEGIN
  FOREACH tbl IN ARRAY ARRAY['epayment_jira_tickets', 'managed_issues', 'saved_presentations'] LOOP
    IF NOT EXISTS (
      SELECT 1 FROM pg_publication_tables
      WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = tbl
    ) THEN
      EXECUTE format('ALTER PUBLICATION supabase_realtime ADD TABLE public.%I', tbl);
    END IF;
  END LOOP;
EXCEPTION WHEN OTHERS THEN
  NULL;
END $$;

-- =========================================================================
-- تخزين المرفقات السحابي (Supabase Storage Bucket: issue-attachments)
-- =========================================================================
INSERT INTO storage.buckets (id, name, public)
VALUES ('issue-attachments', 'issue-attachments', true)
ON CONFLICT (id) DO NOTHING;

DROP POLICY IF EXISTS "Public read issue-attachments" ON storage.objects;
DROP POLICY IF EXISTS "Allow upload issue-attachments" ON storage.objects;
CREATE POLICY "Public read issue-attachments"
  ON storage.objects FOR SELECT USING (bucket_id = 'issue-attachments');
CREATE POLICY "Allow upload issue-attachments"
  ON storage.objects FOR INSERT WITH CHECK (bucket_id = 'issue-attachments');

-- =========================================================================
-- (موصى به للإنتاج بعد تفعيل Supabase Auth)
-- تقييد صلاحيات جدول المهام الشخصية بحيث يرى كل موظف مهامه فقط:
--   DROP POLICY IF EXISTS "Allow public full access on personal_tasks" ON public.personal_tasks;
--   CREATE POLICY "Users manage own personal tasks" ON public.personal_tasks
--     FOR ALL USING (auth.uid()::text = user_id) WITH CHECK (auth.uid()::text = user_id);
-- ويفضّل استبدال سياسات USING (true) بسياسات تعتمد على auth.role() = 'authenticated'
-- وتقييد التعديل الإداري على حسابات Admin فقط.
-- =========================================================================


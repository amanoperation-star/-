export type Language = 'ar' | 'en';

export interface Translations {
  [key: string]: {
    ar: string;
    en: string;
  };
}

export const translations: Translations = {
  // Navigation & Tabs
  nav_home: { ar: 'الرئيسية', en: 'Home' },
  nav_dashboard: { ar: 'لوحة التحكم', en: 'Dashboard' },
  nav_issues: { ar: 'سجل التذاكر', en: 'Tickets' },
  nav_sla: { ar: 'إدارة الـ SLA', en: 'SLA Management' },
  nav_customer: { ar: 'بوابة العملاء', en: 'Customer Portal' },
  nav_cab: { ar: 'أنشطة الـ CAB', en: 'CAB Activities' },
  nav_analytics: { ar: 'تحليلات الإدارة', en: 'Executive Analytics' },
  nav_admin: { ar: 'الإعدادات العامة', en: 'General Settings' },

  // Top Bar & Controls
  search_placeholder: { ar: 'ابحث عن تذكرة، عميل، أو أمر سريع...', en: 'Search tickets, customers, or quick commands...' },
  new_ticket: { ar: 'تذكرة جديدة', en: 'New Ticket' },
  skin_style: { ar: 'مظهر المنظومة', en: 'System Theme' },
  skin_classic: { ar: 'الكلاسيكي', en: 'Classic' },
  skin_amethyst: { ar: 'الياقوت النيون', en: 'Neon Amethyst' },
  skin_cyberpunk: { ar: 'السايبربانك', en: 'Cyberpunk' },
  skin_ocean: { ar: 'المحيط الهادئ', en: 'Pacific Ocean' },
  mode_light: { ar: 'النهاري', en: 'Light Mode' },
  mode_dark: { ar: 'الليلي', en: 'Dark Mode' },
  to_light_mode: { ar: 'التحويل إلى الوضع النهاري', en: 'Switch to Light Mode' },
  to_dark_mode: { ar: 'التحويل إلى الوضع الليلي', en: 'Switch to Dark Mode' },
  cloud_connected: { ar: 'السحابة متصلة', en: 'Cloud Connected' },
  cloud_offline: { ar: 'غير متصل بالسحابة', en: 'Cloud Offline' },
  sound_on: { ar: 'الصوت مفعل', en: 'Sound On' },
  sound_off: { ar: 'الصوت مكتوم', en: 'Sound Muted' },
  notifications: { ar: 'الإشعارات', en: 'Notifications' },
  no_notifications: { ar: 'لا توجد إشعارات جديدة', en: 'No new notifications' },
  clear_all: { ar: 'مسح الكل', en: 'Clear All' },
  logout: { ar: 'تسجيل الخروج', en: 'Log Out' },
  switch_user: { ar: 'تبديل المستخدم', en: 'Switch User' },
  current_user: { ar: 'المستخدم الحالي', en: 'Current User' },
  online: { ar: 'متصل الآن', en: 'Online' },
  offline: { ar: 'غير متصل', en: 'Offline' },

  // Language Switcher
  lang_arabic: { ar: 'العربية', en: 'Arabic' },
  lang_english: { ar: 'English', en: 'English' },
  lang_switch_tooltip: { ar: 'تبديل لغة الواجهة', en: 'Switch Interface Language' },

  // Ticket Statuses
  status_open: { ar: 'مفتوحة', en: 'Open' },
  status_in_progress: { ar: 'قيد المعالجة', en: 'In Progress' },
  status_waiting_vendor: { ar: 'في انتظار المورد', en: 'Pending Vendor' },
  status_resolved: { ar: 'تم الحل', en: 'Resolved' },
  status_closed: { ar: 'مغلقة', en: 'Closed' },
  status_escalated: { ar: 'مصعّدة', en: 'Escalated' },

  // Priorities
  priority_low: { ar: 'منخفضة', en: 'Low' },
  priority_medium: { ar: 'متوسطة', en: 'Medium' },
  priority_high: { ar: 'مرتفعة', en: 'High' },
  priority_critical: { ar: 'حرجة للغاية', en: 'Critical' },

  // Common Actions
  save: { ar: 'حفظ التغييرات', en: 'Save Changes' },
  cancel: { ar: 'إلغاء', en: 'Cancel' },
  delete: { ar: 'حذف', en: 'Delete' },
  edit: { ar: 'تعديل', en: 'Edit' },
  close: { ar: 'إغلاق', en: 'Close' },
  confirm: { ar: 'تأكيد', en: 'Confirm' },
  filter: { ar: 'تصفية', en: 'Filter' },
  export: { ar: 'تصدير', en: 'Export' },
  import: { ar: 'استيراد', en: 'Import' },
  refresh: { ar: 'تحديث', en: 'Refresh' },
  view_all: { ar: 'عرض الكل', en: 'View All' },
  all: { ar: 'الكل', en: 'All' },
  details: { ar: 'التفاصيل', en: 'Details' },
  actions: { ar: 'الإجراءات', en: 'Actions' },
  status: { ar: 'الحالة', en: 'Status' },
  priority: { ar: 'الأولوية', en: 'Priority' },
  assignee: { ar: 'المسؤول', en: 'Assignee' },
  created_at: { ar: 'تاريخ الإنشاء', en: 'Created Date' },
  due_date: { ar: 'تاريخ الاستحقاق', en: 'Due Date' },
  customer: { ar: 'العميل', en: 'Customer' },
  title: { ar: 'العنوان', en: 'Title' },
  description: { ar: 'الوصف', en: 'Description' },
  category: { ar: 'التصنيف', en: 'Category' },

  // KPIs & Stats
  total_tickets: { ar: 'إجمالي التذاكر', en: 'Total Tickets' },
  open_tickets: { ar: 'تذاكر قيد العمل', en: 'Open Tickets' },
  resolved_tickets: { ar: 'تذاكر تم حلها', en: 'Resolved Tickets' },
  breached_tickets: { ar: 'تذاكر مخرومة SLA', en: 'SLA Breached' },
  active_agents: { ar: 'فريق العمل النشط', en: 'Active Agents' },
  sla_compliance: { ar: 'نسبة الالتزام بالـ SLA', en: 'SLA Compliance Rate' },

  // Sections Hub
  sections_hub: { ar: 'دليل الأقسام والخدمات', en: 'Services & Modules Directory' },
  sections_hub_desc: { ar: 'استكشف كافة أقسام منظومة خدمة العملاء والدعم الفني المتاحة لك', en: 'Explore all available customer service and technical support modules' },
  access_section: { ar: 'الدخول للقسم', en: 'Access Module' },
  quick_jump: { ar: 'انتقال سريع', en: 'Quick Jump' },

  // Login & Roles
  role_admin: { ar: 'مدير النظام', en: 'System Admin' },
  role_manager: { ar: 'مشرف الفريق', en: 'Team Supervisor' },
  role_agent: { ar: 'أخصائي دعم', en: 'Support Specialist' },
  login_history: { ar: 'سجل تسجيل الدخول', en: 'Login History' },
  login_time: { ar: 'وقت الدخول', en: 'Login Time' },
  logout_time: { ar: 'وقت الخروج', en: 'Logout Time' },
  session_duration: { ar: 'مدة الجلسة', en: 'Session Duration' },
  system_brand: { ar: 'منظومة خدمة العملاء والدعم الفني الموحدة', en: 'Unified Helpdesk & Customer Support System' },
  system_subtitle: { ar: 'إدارة التذاكر، اتفاقيات مستوى الخدمة SLA، والرقابة الفورية', en: 'Ticketing, SLA Management, and Real-time Supervision' },
};

export const getTranslation = (key: string, lang: Language): string => {
  if (translations[key] && translations[key][lang]) {
    return translations[key][lang];
  }
  return key;
};

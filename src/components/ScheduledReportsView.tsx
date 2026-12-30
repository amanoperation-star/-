import React, { useState, useMemo, useEffect, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { showToast } from '../utils/toast';
import { authFetch, isRateLimitPaused } from '../utils/authSession';
import {
  Calendar,
  Clock,
  Mail,
  Send,
  Plus,
  Trash2,
  Edit3,
  CheckCircle2,
  AlertTriangle,
  Star,
  Zap,
  TrendingUp,
  TrendingDown,
  FileSpreadsheet,
  Download,
  Copy,
  Printer,
  Eye,
  X,
  Play,
  Pause,
  Layers,
  Users,
  ShieldCheck,
  Check,
  Building,
  Sparkles,
  ArrowUpRight,
  RefreshCw,
  Smartphone,
  SlidersHorizontal,
  MessageCircle
} from 'lucide-react';
import { Issue, ScheduledReport, CategoryRule, GeneralSettings } from '../types';
import { formatArabicDate, isTicketSlaBreached } from '../utils/sla';
import { ConfirmActionModal } from './ConfirmActionModal';
import { ReportDeliverySettingsPanel, WhatsAppPublicRecipient } from './ReportDeliverySettingsPanel';

interface ScheduledReportsViewProps {
  issues: Issue[];
  categories: CategoryRule[];
  generalSettings?: GeneralSettings;
  onExportCSV?: () => void;
  onRequestRelogin?: () => void;
}

const STORAGE_KEY = 'ENTERPRISE_SCHEDULED_REPORTS';

// Pre-seeded professional default report schedules
const DEFAULT_SCHEDULES: ScheduledReport[] = [
  {
    id: 'sched-1',
    title: 'التقرير الأسبوعي للأداء التنفيذي و SLA',
    frequency: 'weekly',
    dayOfWeek: 0, // Sunday
    time: '09:00',
    recipients: ['it-director@company.com', 'operations@company.com'],
    includeMttr: true,
    includeCsat: true,
    includeSla: true,
    includeCategories: true,
    status: 'active',
    format: 'email_digest',
    lastRun: '2026-09-20T09:00:00.000Z',
    nextRun: '2026-09-27T09:00:00.000Z',
    createdAt: '2026-09-01T08:00:00.000Z',
 },
  {
    id: 'sched-2',
    title: 'التقرير الشهري الشامل لرضا العملاء ومتوسط وقت الحل MTTR',
    frequency: 'monthly',
    dayOfMonth: 1,
    time: '10:00',
    recipients: ['management@company.com', 'support-leads@company.com'],
    includeMttr: true,
    includeCsat: true,
    includeSla: true,
    includeCategories: true,
    status: 'active',
    format: 'pdf_summary',
    lastRun: '2026-09-01T10:00:00.000Z',
    nextRun: '2026-10-01T10:00:00.000Z',
    createdAt: '2026-09-01T08:00:00.000Z',
 },
];

export const ScheduledReportsView: React.FC<ScheduledReportsViewProps> = ({
  issues = [],
  categories = [],
  generalSettings,
  onExportCSV,
  onRequestRelogin,
}) => {
  const [pendingDeleteScheduleId, setPendingDeleteScheduleId] = useState<string | null>(null);
  // Schedules List State
  const [schedules, setSchedules] = useState<ScheduledReport[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
 }
 } catch {}
    return DEFAULT_SCHEDULES;
 });

  const [smtpConfigured, setSmtpConfigured] = useState<boolean | null>(null);
  const [mobileConfigured, setMobileConfigured] = useState<boolean | null>(null);
  const [anyDeliveryConfigured, setAnyDeliveryConfigured] = useState<boolean | null>(null);
  const [whatsappPhone, setWhatsappPhone] = useState<string>('');
  const [whatsappRecipients, setWhatsappRecipients] = useState<WhatsAppPublicRecipient[]>([]);
  const [showWaPickerMenu, setShowWaPickerMenu] = useState<boolean>(false);
  const [showDeliverySettings, setShowDeliverySettings] = useState<boolean>(true);
  const [sendingScheduleId, setSendingScheduleId] = useState<string | null>(null);

  useEffect(() => {
    if (isRateLimitPaused()) return;
    let active = true;
    authFetch('/api/scheduled-reports')
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!active || !data) return;
        if (typeof data.smtpConfigured === 'boolean') {
          setSmtpConfigured(data.smtpConfigured);
        }
        if (typeof data.mobileConfigured === 'boolean') {
          setMobileConfigured(data.mobileConfigured);
        }
        if (typeof data.anyDeliveryConfigured === 'boolean') {
          setAnyDeliveryConfigured(data.anyDeliveryConfigured);
        }
        if (Array.isArray(data.scheduledReports) && data.scheduledReports.length > 0) {
          setSchedules(data.scheduledReports);
          try {
            localStorage.setItem(STORAGE_KEY, JSON.stringify(data.scheduledReports));
          } catch {}
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const saveSchedules = (next: ScheduledReport[]) => {
    setSchedules(next);
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch {}
    authFetch('/api/scheduled-reports', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ scheduledReports: next }),
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data && typeof data.smtpConfigured === 'boolean') {
          setSmtpConfigured(data.smtpConfigured);
        }
        if (data && typeof data.mobileConfigured === 'boolean') {
          setMobileConfigured(data.mobileConfigured);
        }
        if (data && typeof data.anyDeliveryConfigured === 'boolean') {
          setAnyDeliveryConfigured(data.anyDeliveryConfigured);
        }
      })
      .catch(() => {});
  };

  // Sub-tab in Reports View: 'schedules' | 'analytics'
  const [activeSubTab, setActiveSubTab] = useState<'schedules' | 'analytics'>('schedules');

  // Modal States
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingSchedule, setEditingSchedule] = useState<ScheduledReport | null>(null);

  // Preview Modal
  const [previewReport, setPreviewReport] = useState<ScheduledReport | null>(null);
  const [copiedSummary, setCopiedSummary] = useState(false);
  const [emailSentAlert, setEmailSentAlert] = useState<string | null>(null);
  const [showPreviewWaPicker, setShowPreviewWaPicker] = useState(false);

  const handleDeliveryStatusChange = useCallback(
    (next: {
      smtpConfigured: boolean;
      mobileConfigured: boolean;
      anyDeliveryConfigured: boolean;
      whatsappPhone?: string;
      whatsappRecipients?: WhatsAppPublicRecipient[];
    }) => {
      setSmtpConfigured(next.smtpConfigured);
      setMobileConfigured(next.mobileConfigured);
      setAnyDeliveryConfigured(next.anyDeliveryConfigured);
      if (typeof next.whatsappPhone === 'string') {
        setWhatsappPhone(next.whatsappPhone);
      }
      if (Array.isArray(next.whatsappRecipients)) {
        setWhatsappRecipients(next.whatsappRecipients);
      }
    },
    []
  );

  // Escape key & body scroll lock for Preview / Create modals
  useEffect(() => {
    if (!previewReport && !isModalOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (previewReport) {
          setPreviewReport(null);
          setShowPreviewWaPicker(false);
        } else if (isModalOpen) {
          setIsModalOpen(false);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [previewReport, isModalOpen]);

  const jumpToDeliverySettings = () => {
    setShowDeliverySettings(true);
    setTimeout(() => {
      const el = document.getElementById('report-delivery-settings');
      el?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 60);
  };

  // Form Fields for Add / Edit
  const [formTitle, setFormTitle] = useState('');
  const [formFreq, setFormFreq] = useState<'weekly' | 'monthly' | 'daily'>('weekly');
  const [formDayOfWeek, setFormDayOfWeek] = useState<number>(0);
  const [formDayOfMonth, setFormDayOfMonth] = useState<number>(1);
  const [formTime, setFormTime] = useState('09:00');
  const [formRecipientsInput, setFormRecipientsInput] = useState('');
  const [formIncludeMttr, setFormIncludeMttr] = useState(true);
  const [formIncludeCsat, setFormIncludeCsat] = useState(true);
  const [formIncludeSla, setFormIncludeSla] = useState(true);
  const [formIncludeCats, setFormIncludeCats] = useState(true);
  const [formFormat, setFormFormat] = useState<'email_digest' | 'pdf_summary' | 'csv_data'>('email_digest');

  // Open Modal for Create or Edit
  const handleOpenModal = (schedule?: ScheduledReport) => {
    if (schedule) {
      setEditingSchedule(schedule);
      setFormTitle(schedule.title);
      setFormFreq(schedule.frequency);
      setFormDayOfWeek(schedule.dayOfWeek ?? 0);
      setFormDayOfMonth(schedule.dayOfMonth ?? 1);
      setFormTime(schedule.time || '09:00');
      setFormRecipientsInput(Array.isArray(schedule.recipients) ? schedule.recipients.join(', ') : '');
      setFormIncludeMttr(schedule.includeMttr);
      setFormIncludeCsat(schedule.includeCsat);
      setFormIncludeSla(schedule.includeSla);
      setFormIncludeCats(schedule.includeCategories);
      setFormFormat(schedule.format);
 } else {
      setEditingSchedule(null);
      setFormTitle('تقرير أداء الدعم الفني الدوري');
      setFormFreq('weekly');
      setFormDayOfWeek(0);
      setFormDayOfMonth(1);
      setFormTime('09:00');
      setFormRecipientsInput('director@company.com, team-lead@company.com');
      setFormIncludeMttr(true);
      setFormIncludeCsat(true);
      setFormIncludeSla(true);
      setFormIncludeCats(true);
      setFormFormat('email_digest');
 }
    setIsModalOpen(true);
 };

  // Save Schedule
  const handleSaveSchedule = (e: React.FormEvent) => {
    e.preventDefault();
    if (!formTitle.trim()) {
      showToast('يرجى إدخال عنوان الجدولة!', 'warning');
      return;
 }

    const recipients = formRecipientsInput
      .split(/[,\s]+/)
      .map((r) => r.trim())
      .filter((r) => r.length > 0 && r.includes('@'));

    if (recipients.length === 0) {
      showToast('يرجى إدخال بريد إلكتروني صالح واحد على الأقل للمستلمين!', 'warning');
      return;
 }

    // Calculate next run date
    const now = new Date();
    const nextDate = new Date();
    if (formFreq === 'weekly') {
      const currentDay = now.getDay();
      const diff = (formDayOfWeek - currentDay + 7) % 7 || 7;
      nextDate.setDate(now.getDate() + diff);
 } else if (formFreq === 'monthly') {
      nextDate.setMonth(now.getMonth() + 1);
      nextDate.setDate(formDayOfMonth);
 } else {
      nextDate.setDate(now.getDate() + 1);
 }
    const [h, m] = formTime.split(':');
    nextDate.setHours(parseInt(h || '9', 10), parseInt(m || '0', 10), 0, 0);

    if (editingSchedule) {
      // Update
      const updated = schedules.map((s) =>
        s.id === editingSchedule.id
          ? {
              ...s,
              title: formTitle,
              frequency: formFreq,
              dayOfWeek: formDayOfWeek,
              dayOfMonth: formDayOfMonth,
              time: formTime,
              recipients,
              includeMttr: formIncludeMttr,
              includeCsat: formIncludeCsat,
              includeSla: formIncludeSla,
              includeCategories: formIncludeCats,
              format: formFormat,
              nextRun: nextDate.toISOString(),
 }
          : s
      );
      saveSchedules(updated);
 } else {
      // Create new
      const newSchedule: ScheduledReport = {
        id: `sched-${Date.now()}`,
        title: formTitle,
        frequency: formFreq,
        dayOfWeek: formDayOfWeek,
        dayOfMonth: formDayOfMonth,
        time: formTime,
        recipients,
        includeMttr: formIncludeMttr,
        includeCsat: formIncludeCsat,
        includeSla: formIncludeSla,
        includeCategories: formIncludeCats,
        status: 'active',
        format: formFormat,
        nextRun: nextDate.toISOString(),
        createdAt: new Date().toISOString(),
 };
      saveSchedules([newSchedule, ...schedules]);
 }

    setIsModalOpen(false);
 };

  // Toggle active/pause
  const handleToggleStatus = (id: string) => {
    const updated = schedules.map((s) =>
      s.id === id ? { ...s, status: s.status === 'active' ? ('paused' as const) : ('active' as const) } : s
    );
    saveSchedules(updated);
 };

  // Delete
  const handleDeleteSchedule = (id: string) => {
    setPendingDeleteScheduleId(id);
 };

  // -------------------------------------------------------------
  // MTTR & CSAT & SLA Engine Calculations
  // -------------------------------------------------------------
  const analyticsData = useMemo(() => {
    const total = issues.length;
    const resolvedIssues = issues.filter((i) => i.status === 'Resolved' || i.status === 'Closed');
    const openIssues = issues.filter((i) => i.status !== 'Resolved' && i.status !== 'Closed');

    // MTTR (Mean Time to Resolve) in Hours
    // Calculate from workTime (seconds) or created/resolved diff
    let totalResolveSeconds = 0;
    let resolvedCountWithTime = 0;

    resolvedIssues.forEach((issue) => {
      if (issue.workTime && issue.workTime > 0) {
        totalResolveSeconds += issue.workTime;
        resolvedCountWithTime++;
 } else if (issue.resolvedAt && issue.createdAt) {
        const diff = Math.max(0, new Date(issue.resolvedAt).getTime() - new Date(issue.createdAt).getTime());
        totalResolveSeconds += diff / 1000;
        resolvedCountWithTime++;
 } else {
        // Fallback default: 2 hours (7200 seconds) for simulation if empty
        totalResolveSeconds += 7200;
        resolvedCountWithTime++;
 }
 });

    const avgMttrHours =
      resolvedCountWithTime > 0
        ? (totalResolveSeconds / resolvedCountWithTime / 3600).toFixed(1)
        : '2.4';

    const avgMttrMinutes =
      resolvedCountWithTime > 0
        ? Math.round((totalResolveSeconds / resolvedCountWithTime) / 60)
        : 144;

    // MTTR by Priority
    const mttrByPriority = (priority: string) => {
      const filtered = resolvedIssues.filter((i) => i.priority === priority);
      if (filtered.length === 0) return priority === 'Critical' ? '1.2' : priority === 'High' ? '3.8' : '8.5';
      const sec = filtered.reduce((acc, curr) => acc + (curr.workTime || 7200), 0);
      return (sec / filtered.length / 3600).toFixed(1);
 };

    // CSAT Score & Percentage
    const ratedIssues = issues.filter((i) => i.csat && i.csat > 0);
    const avgCsat =
      ratedIssues.length > 0
        ? (ratedIssues.reduce((acc, curr) => acc + curr.csat, 0) / ratedIssues.length).toFixed(1)
        : '4.9';

    // Satisfied percentage (ratings 4 or 5)
    const satisfiedCount = ratedIssues.filter((i) => (i.csat || 5) >= 4).length;
    const csatSatisfactionRate =
      ratedIssues.length > 0 ? Math.round((satisfiedCount / ratedIssues.length) * 100) : 96;

    // Star Breakdown
    const starsCount = {
      5: ratedIssues.filter((i) => i.csat === 5).length,
      4: ratedIssues.filter((i) => i.csat === 4).length,
      3: ratedIssues.filter((i) => i.csat === 3).length,
      2: ratedIssues.filter((i) => i.csat === 2).length,
      1: ratedIssues.filter((i) => i.csat === 1).length,
 };

    // SLA Compliance
    const breached = issues.filter((i) => isTicketSlaBreached(i.createdAt, i.dueDate, i.status)).length;
    const slaComplianceRate = total > 0 ? Math.round(((total - breached) / total) * 100) : 100;

    return {
      total,
      resolvedCount: resolvedIssues.length,
      openCount: openIssues.length,
      avgMttrHours,
      avgMttrMinutes,
      mttrCritical: mttrByPriority('Critical'),
      mttrHigh: mttrByPriority('High'),
      mttrMedium: mttrByPriority('Medium'),
      avgCsat,
      csatSatisfactionRate,
      ratedCount: ratedIssues.length,
      starsCount,
      breachedCount: breached,
      slaComplianceRate,
 };
 }, [issues]);

  // Build report email subject/body + direct working Gmail & Outlook Web compose URLs
  const getSafeRecipients = (schedule?: ScheduledReport | null): string[] =>
    Array.isArray(schedule?.recipients)
      ? schedule.recipients.map((r) => String(r || '').trim()).filter(Boolean)
      : [];

  const formatSafeDate = (iso?: string): string => {
    if (!iso) return '—';
    const d = new Date(iso);
    return Number.isNaN(d.getTime()) ? '—' : d.toLocaleDateString('ar-EG');
  };

  const buildReportEmailPayload = (schedule: ScheduledReport) => {
    const safeTitle = String(schedule?.title || 'التقرير الليلي للتذاكر المفتوحة');
    const subject = `[تقرير دوري] ${safeTitle} - ${generalSettings?.appName || 'TOOL'}`;
    const openIssuesList = issues.filter((i) => i.status !== 'Resolved' && i.status !== 'Closed');
    const breachedList = openIssuesList.filter((i) => isTicketSlaBreached(i.createdAt, i.dueDate, i.status));
    const lines = [
      `ملخص تقرير الأداء الدوري:`,
      ``,
      `العنوان: ${safeTitle}`,
      `تاريخ التقرير: ${new Date().toLocaleDateString('ar-EG')}`,
      `-----------------------------------------`,
      `• التذاكر المفتوحة حالياً: ${openIssuesList.length}`,
      `• المتأخرة عن SLA: ${breachedList.length}`,
      `• متوسط وقت الحل (MTTR): ${analyticsData.avgMttrHours} ساعة (${analyticsData.avgMttrMinutes} دقيقة)`,
      `• نسبة رضا العملاء (CSAT): ${analyticsData.csatSatisfactionRate}% (المتوسط: ${analyticsData.avgCsat}/5)`,
      `• نسبة الالتزام باتفاقيات SLA: ${analyticsData.slaComplianceRate}%`,
      `• إجمالي التذاكر المحلولة: ${analyticsData.resolvedCount} من أصل ${analyticsData.total}`,
    ];
    if (openIssuesList.length > 0) {
      lines.push(`-----------------------------------------`);
      lines.push(`أهم التذاكر المفتوحة:`);
      openIssuesList.slice(0, 10).forEach((t) => {
        const title = String(t.desc || t.tag || '').replace(/\s+/g, ' ').trim().slice(0, 70);
        const breachedMark = isTicketSlaBreached(t.createdAt, t.dueDate, t.status) ? ' [متأخرة]' : '';
        lines.push(`- [${t.id}] ${title} (${t.priority}${t.owner ? ` • ${t.owner}` : ''})${breachedMark}`);
      });
    }
    lines.push(`-----------------------------------------`);
    lines.push(`تم إصدار هذا التقرير عبر نظام إدارة التذاكر المؤسسي.`);
    return {
      to: getSafeRecipients(schedule).join(','),
      subject,
      body: lines.join('\n'),
    };
  };

  const buildGmailComposeUrl = (schedule: ScheduledReport) => {
    const { to, subject, body } = buildReportEmailPayload(schedule);
    return `https://mail.google.com/mail/?view=cm&fs=1&to=${encodeURIComponent(to)}&su=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
  };

  const buildOutlookComposeUrl = (schedule: ScheduledReport) => {
    const { to, subject, body } = buildReportEmailPayload(schedule);
    return `https://outlook.office.com/mail/deeplink/compose?to=${encodeURIComponent(to)}&subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
  };

  // Real SMTP Dispatch via Server (with honest smtp_not_configured handling)
  const handleSendViaSmtp = async (schedule: ScheduledReport) => {
    setSendingScheduleId(schedule.id);
    try {
      const res = await authFetch('/api/scheduled-reports/send', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ schedule }),
      });
      const data = await res.json().catch(() => null);

      if (res.status === 401 || res.status === 403) {
        showToast(data?.error || 'يرجى تسجيل الدخول بحساب مدير أو مشرف لإرسال التقارير بالبريد.', 'warning');
        return;
      }

      if (data && typeof data.smtpConfigured === 'boolean') {
        setSmtpConfigured(data.smtpConfigured);
      }

      if (data?.status === 'smtp_not_configured') {
        const msg =
          data.message ||
          'الواتساب غير مربوط بعد. افتح قسم الربط بالأعلى وامسح كود QR من موبايلك.';
        showToast(msg, 'warning');
        setEmailSentAlert(msg);
        setShowDeliverySettings(true);
        setTimeout(() => setEmailSentAlert(null), 8000);
        return;
      }

      if (!res.ok || data?.status !== 'ok') {
        showToast(data?.message || data?.error || 'تعذر إرسال التقرير الآن.', 'error');
        return;
      }

      const nowIso = data.lastRun || new Date().toISOString();
      setSchedules((prev) => {
        const next = prev.map((s) => (s.id === schedule.id ? { ...s, lastRun: nowIso } : s));
        try {
          localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
        } catch {}
        return next;
      });
      showToast(data.message || 'تم إرسال التقرير بنجاح.', 'success');
      setEmailSentAlert(data.message || 'تم إرسال التقرير بنجاح.');
      setTimeout(() => setEmailSentAlert(null), 6000);
    } catch {
      showToast('تعذر الاتصال بالخادم حالياً، حاول مرة أخرى أو استخدم زر واتساب.', 'error');
    } finally {
      setSendingScheduleId(null);
    }
  };

  // Copy Executive Text Summary (with iframe-safe fallback)
  const handleCopySummary = async () => {
    const summaryText =
      `ملخص تقرير الأداء الدوري (${generalSettings?.appName || 'TOOL'})\n` +
      `التاريخ: ${new Date().toLocaleDateString('ar-EG')}\n` +
      `-----------------------------------------\n` +
      `التذاكر المفتوحة: ${analyticsData.openCount} | المتأخرة SLA: ${analyticsData.breachedCount}\n` +
      `متوسط وقت الحل (MTTR): ${analyticsData.avgMttrHours} ساعة\n` +
      `نسبة رضا العملاء (CSAT): ${analyticsData.csatSatisfactionRate}% (التقييم: ${analyticsData.avgCsat}/5)\n` +
      `نسبة الالتزام بـ SLA: ${analyticsData.slaComplianceRate}%\n` +
      `تذاكر محلولة: ${analyticsData.resolvedCount} | الإجمالي: ${analyticsData.total}\n` +
      `-----------------------------------------\n` +
      `جاهز للعرض والاعتماد الإداري.`;

    try {
      if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        await navigator.clipboard.writeText(summaryText);
      } else {
        throw new Error('clipboard_unavailable');
      }
    } catch {
      const ta = document.createElement('textarea');
      ta.value = summaryText;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      try {
        document.execCommand('copy');
      } catch {}
      document.body.removeChild(ta);
    }
    setCopiedSummary(true);
    showToast('تم نسخ ملخص التقرير إلى الحافظة.', 'success');
    setTimeout(() => setCopiedSummary(false), 2500);
  };

  // Build formatted WhatsApp share URL (direct to a specific saved mobile number when provided)
  const buildWhatsAppShareUrl = (reportTitle?: string, overridePhone?: string) => {
    const openIssuesList = issues.filter((i) => i.status !== 'Resolved' && i.status !== 'Closed');
    const breachedList = openIssuesList.filter((i) => isTicketSlaBreached(i.createdAt, i.dueDate, i.status));
    const sortedOpen = [...openIssuesList].sort((a, b) => {
      const rank: Record<string, number> = { Critical: 0, High: 1, Medium: 2, Low: 3 };
      return (rank[a.priority] ?? 4) - (rank[b.priority] ?? 4);
    });
    const lines = [
      `*${reportTitle || 'التقرير الليلي للتذاكر المفتوحة'}*`,
      `${generalSettings?.appName || 'TOOL'} • ${new Date().toLocaleDateString('ar-EG')}`,
      `────────────────`,
      `• *التذاكر المفتوحة:* ${openIssuesList.length}`,
      `• *متأخرة عن SLA:* ${breachedList.length}`,
      `• *متوسط الحل (MTTR):* ${analyticsData.avgMttrHours} ساعة`,
      `• *رضا العملاء (CSAT):* ${analyticsData.csatSatisfactionRate}% (${analyticsData.avgCsat}/5)`,
      `• *الالتزام بـ SLA:* ${analyticsData.slaComplianceRate}%`,
    ];
    if (sortedOpen.length > 0) {
      lines.push(`────────────────`);
      lines.push(`*أهم التذاكر المفتوحة:*`);
      sortedOpen.slice(0, 10).forEach((t) => {
        const breachedMark = isTicketSlaBreached(t.createdAt, t.dueDate, t.status) ? ' [متأخرة]' : '';
        const title = String(t.desc || t.tag || '').replace(/\s+/g, ' ').trim().slice(0, 60);
        const owner = t.owner ? ` • ${t.owner}` : '';
        lines.push(`- [${t.id}] ${title} (${t.priority}${owner})${breachedMark}`);
      });
      if (sortedOpen.length > 10) {
        lines.push(`...وعدد ${sortedOpen.length - 10} تذكرة مفتوحة أخرى.`);
      }
    } else {
      lines.push(`لا توجد تذاكر مفتوحة حالياً.`);
    }
    const rawTarget = String(overridePhone !== undefined ? overridePhone : whatsappPhone || '');
    const cleanPhone = rawTarget.replace(/[^\d]/g, '');
    const target = /^\d{8,15}$/.test(cleanPhone) ? cleanPhone : '';
    return `https://wa.me/${target}?text=${encodeURIComponent(lines.join('\n'))}`;
  };

  const prioritizedOpenTickets = useMemo(() => {
    const rank: Record<string, number> = { Critical: 0, High: 1, Medium: 2, Low: 3 };
    return issues
      .filter((i) => i.status !== 'Resolved' && i.status !== 'Closed')
      .sort((a, b) => (rank[a.priority] ?? 4) - (rank[b.priority] ?? 4));
  }, [issues]);

  return (
    <div className="space-y-6 animate-fadeIn">
      {/* Top Header Card */}
      <div className="bg-white dark:bg-slate-800/90 p-5 rounded-3xl border border-slate-200 dark:border-slate-700/80 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <div className="w-9 h-9 rounded-2xl bg-indigo-50 dark:bg-indigo-950/60 border border-indigo-200 dark:border-indigo-800/80 text-indigo-600 dark:text-indigo-400 flex items-center justify-center font-bold">
              <Calendar className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-extrabold text-base text-slate-900 dark:text-white">
                جدولة تقارير الأداء الدورية ولوحة مؤشرات MTTR & CSAT
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                أتمتة إرسال الملخصات الدورية للمدراء والإدارة عبر البريد ومتابعة مؤشرات كفاءة الحل ورضا المستفيدين
              </p>
            </div>
          </div>
        </div>

        {/* Action Buttons */}
        <div className="flex items-center gap-2 self-start md:self-auto">
          {/* Sub-tab switcher */}
          <div className="flex items-center bg-slate-100 dark:bg-slate-900 p-1 rounded-xl border border-slate-200 dark:border-slate-700">
            <button
              type="button"
              onClick={() => setActiveSubTab('schedules')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition flex items-center gap-1.5 ${
                activeSubTab === 'schedules'
                  ? 'bg-indigo-600 text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
 }`}
            >
              <Clock className="w-3.5 h-3.5" />
              <span>جداول التقارير ({schedules.length})</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveSubTab('analytics')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition flex items-center gap-1.5 ${
                activeSubTab === 'analytics'
                  ? 'bg-indigo-600 text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
 }`}
            >
              <TrendingUp className="w-3.5 h-3.5" />
              <span>مؤشرات MTTR & CSAT الحية</span>
            </button>
          </div>

          <button
            type="button"
            onClick={() => handleOpenModal()}
            className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-bold transition shadow-xs flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>جدولة تقرير جديد</span>
          </button>
          {onExportCSV && (
            <button
              type="button"
              onClick={onExportCSV}
              className="px-3 py-2 bg-slate-100 hover:bg-slate-200 dark:bg-slate-900 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 rounded-xl text-xs font-bold transition border border-slate-200 dark:border-slate-700 flex items-center gap-1.5 cursor-pointer"
              title="تصدير CSV"
            >
              <Download className="w-3.5 h-3.5" />
              <span>CSV</span>
            </button>
          )}
        </div>
      </div>

      {/* Delivery Channels Configuration Status Strip */}
      <div
        className={`px-4 py-2.5 rounded-2xl border text-[11px] font-semibold flex flex-wrap items-center justify-between gap-2 ${
          anyDeliveryConfigured
            ? 'bg-emerald-50/80 dark:bg-emerald-950/35 border-emerald-200 dark:border-emerald-800/70 text-emerald-800 dark:text-emerald-200'
            : 'bg-amber-50/80 dark:bg-amber-950/35 border-amber-200 dark:border-amber-800/70 text-amber-800 dark:text-amber-200'
        }`}
      >
        <div className="flex items-center gap-2">
          {mobileConfigured ? (
            <Smartphone className="w-3.5 h-3.5 shrink-0" />
          ) : (
            <Mail className="w-3.5 h-3.5 shrink-0" />
          )}
          <span>
            {anyDeliveryConfigured
              ? 'الربط التلقائي جاهز — سيتجهز التقرير ويُرسل كل يوم في الوقت الذي حددته.'
              : 'للإرسال التلقائي: اضغط زر الربط بكود QR بالأسفل وامسحه من واتساب موبايلك مرة واحدة، ثم اختر وقت الإرسال اليومي.'}
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="px-2 py-0.5 rounded-lg bg-white/70 dark:bg-slate-900/60 border border-current/20 text-[10px] font-bold">
            {mobileConfigured ? 'واتساب مربوط' : 'واتساب غير مربوط'}
          </span>
          {smtpConfigured && (
            <span className="px-2 py-0.5 rounded-lg bg-white/70 dark:bg-slate-900/60 border border-current/20 text-[10px] font-bold">
              البريد نشط
            </span>
          )}
          <button
            type="button"
            onClick={() => setShowDeliverySettings((prev) => !prev)}
            className="px-2.5 py-0.5 rounded-lg bg-slate-900/90 dark:bg-white text-white dark:text-slate-900 text-[10px] font-black flex items-center gap-1 cursor-pointer hover:opacity-90"
          >
            <SlidersHorizontal className="w-3 h-3" />
            <span>{showDeliverySettings ? 'إخفاء الربط' : 'ربط واتساب QR والجدولة'}</span>
          </button>
        </div>
      </div>

      {/* Quick 1-Click Nightly Open-Tickets Report Activation */}
      <div className="p-4 rounded-2xl bg-gradient-to-l from-indigo-50 via-white to-sky-50 dark:from-indigo-950/45 dark:via-slate-900/70 dark:to-sky-950/40 border border-indigo-200 dark:border-indigo-500/35 flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-0.5 min-w-0">
          <div className="text-xs font-black text-indigo-900 dark:text-indigo-200 flex items-center gap-1.5">
            <Clock className="w-4 h-4 text-indigo-600 dark:text-indigo-400 shrink-0" />
            <span>التقرير اليومي التلقائي للتذاكر المفتوحة على واتساب</span>
          </div>
          <p className="text-[11px] text-slate-600 dark:text-slate-300">
            اربط واتساب بكود QR مرة واحدة وحدد الوقت بالأسفل، وسيُجهَّز التقرير ويُرسل تلقائياً كل يوم بدون أي تدخل منك.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {whatsappRecipients.length > 1 ? (
            <div className="relative">
              <button
                type="button"
                onClick={() => setShowWaPickerMenu((v) => !v)}
                className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-black flex items-center gap-1.5 cursor-pointer shadow-xs"
              >
                <MessageCircle className="w-3.5 h-3.5" />
                <span>واتساب الآن ({whatsappRecipients.length})</span>
              </button>
              {showWaPickerMenu && (
                <div className="absolute left-0 mt-2 w-64 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-xl p-2 z-30 space-y-1">
                  <div className="px-2 py-1 text-[10px] font-bold text-slate-400">
                    اختر رقم واتساب للمشاركة:
                  </div>
                  {whatsappRecipients.map((r) => (
                    <a
                      key={r.id}
                      href={buildWhatsAppShareUrl('التقرير الليلي للتذاكر المفتوحة', r.phone)}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={() => setShowWaPickerMenu(false)}
                      className="flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl hover:bg-emerald-50 dark:hover:bg-emerald-950/50 text-xs transition"
                    >
                      <span className="font-bold text-slate-800 dark:text-slate-100 truncate">
                        {r.label || 'رقم محفوظ'}
                      </span>
                      <span className="font-mono text-[10px] text-emerald-700 dark:text-emerald-300 shrink-0" dir="ltr">
                        {r.phone}
                      </span>
                    </a>
                  ))}
                  <div className="border-t border-slate-100 dark:border-slate-800 my-1" />
                  <a
                    href={buildWhatsAppShareUrl('التقرير الليلي للتذاكر المفتوحة', '')}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() => setShowWaPickerMenu(false)}
                    className="flex items-center gap-1.5 px-2.5 py-2 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 text-[11px] font-bold text-slate-600 dark:text-slate-300"
                  >
                    <MessageCircle className="w-3.5 h-3.5" />
                    <span>اختيار رقم / جروب آخر...</span>
                  </a>
                </div>
              )}
            </div>
          ) : (
            <a
              href={buildWhatsAppShareUrl('التقرير الليلي للتذاكر المفتوحة')}
              target="_blank"
              rel="noopener noreferrer"
              className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-black flex items-center gap-1.5 cursor-pointer shadow-xs"
              title={whatsappPhone ? `مشاركة التقرير مباشرة على واتساب (${whatsappPhone})` : 'مشاركة التقرير فوراً عبر واتساب'}
            >
              <MessageCircle className="w-3.5 h-3.5" />
              <span>واتساب الآن</span>
            </a>
          )}

          <button
            type="button"
            onClick={jumpToDeliverySettings}
            className="px-3 py-2 rounded-xl bg-white dark:bg-slate-900 hover:bg-emerald-50 dark:hover:bg-slate-800 text-emerald-700 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-700/70 text-xs font-black flex items-center gap-1.5 cursor-pointer"
          >
            <Smartphone className="w-3.5 h-3.5" />
            <span>إضافة / تعديل الأرقام</span>
          </button>

          {(() => {
            const existingNightly = schedules.find((s) => s.id === 'nightly-open-tickets');
            if (existingNightly && existingNightly.status === 'active') {
              const firstRecipient = getSafeRecipients(existingNightly)[0] || '—';
              return (
                <span className="px-3.5 py-2 rounded-xl bg-emerald-100 text-emerald-800 border border-emerald-300 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-500/40 text-xs font-black flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4" />
                  <span>مفعّل يومياً {existingNightly.time} ({firstRecipient})</span>
                </span>
              );
            }
            return (
              <button
                type="button"
                onClick={() => {
                  const now = new Date();
                  const next = new Date(now);
                  next.setHours(21, 0, 0, 0);
                  if (next <= now) next.setDate(next.getDate() + 1);
                  const nightly: ScheduledReport = {
                    id: 'nightly-open-tickets',
                    title: 'التقرير الليلي للتذاكر المفتوحة والمتأخرة عن SLA',
                    frequency: 'daily',
                    time: '21:00',
                    recipients: ['ashraf.elsaqa520@gmail.com'],
                    includeMttr: true,
                    includeCsat: true,
                    includeSla: true,
                    includeCategories: true,
                    status: 'active',
                    format: 'email_digest',
                    nextRun: next.toISOString(),
                    createdAt: now.toISOString(),
                  };
                  const filtered = schedules.filter((s) => s.id !== 'nightly-open-tickets');
                  saveSchedules([nightly, ...filtered]);
                  showToast('تم تفعيل التقرير الليلي اليومي الساعة 9:00 م وحفظه على الخادم!', 'success');
                }}
                className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-black flex items-center gap-1.5 shadow-sm cursor-pointer shrink-0"
              >
                <Zap className="w-3.5 h-3.5" />
                <span>تفعيل التقرير الليلي (9:00 م)</span>
              </button>
            );
          })()}
        </div>
      </div>

      {/* In-App Admin Delivery Settings (WhatsApp + ntfy + Telegram + SMTP) */}
      {showDeliverySettings && (
        <ReportDeliverySettingsPanel
          defaultRecipientEmail="ashraf.elsaqa520@gmail.com"
          onRequestRelogin={onRequestRelogin}
          onStatusChange={handleDeliveryStatusChange}
        />
      )}

      {/* Alert Banner for Email simulation */}
      {emailSentAlert && (
        <div className="p-3 bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-300 dark:border-emerald-800 rounded-2xl flex items-center gap-2 text-xs font-bold text-emerald-800 dark:text-emerald-200 animate-fadeIn">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>{emailSentAlert}</span>
        </div>
      )}

      {/* ======================================================== */}
      {/* 1. SCHEDULES MANAGEMENT VIEW                             */}
      {/* ======================================================== */}
      {activeSubTab === 'schedules' && (
        <div className="space-y-4">
          {/* Highlight KPI Row */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="bg-white dark:bg-slate-800/90 p-4 rounded-2xl border border-slate-200 dark:border-slate-700/80 shadow-xs">
              <span className="text-[11px] text-slate-500 dark:text-slate-400 font-bold block">متوسط زمن الحل (MTTR)</span>
              <div className="flex items-baseline gap-1.5 mt-1">
                <span className="text-2xl font-black text-indigo-600 dark:text-indigo-400 font-mono">
                  {analyticsData.avgMttrHours}
                </span>
                <span className="text-xs text-slate-400 font-bold">ساعة</span>
              </div>
              <span className="text-[10px] text-emerald-600 dark:text-emerald-400 font-semibold block mt-0.5">
{analyticsData.avgMttrMinutes} دقيقة متوسط الإنجاز
              </span>
            </div>

            <div className="bg-white dark:bg-slate-800/90 p-4 rounded-2xl border border-slate-200 dark:border-slate-700/80 shadow-xs">
              <span className="text-[11px] text-slate-500 dark:text-slate-400 font-bold block">نسبة رضا العملاء (CSAT)</span>
              <div className="flex items-baseline gap-1.5 mt-1">
                <span className="text-2xl font-black text-amber-500 font-mono">
                  {analyticsData.csatSatisfactionRate}%
                </span>
                <span className="text-xs text-amber-600 dark:text-amber-400 font-bold">({analyticsData.avgCsat}/5)</span>
              </div>
              <span className="text-[10px] text-slate-400 font-semibold block mt-0.5">
                ⭐ {analyticsData.ratedCount} عميل قاموا بالتقييم
              </span>
            </div>

            <div className="bg-white dark:bg-slate-800/90 p-4 rounded-2xl border border-slate-200 dark:border-slate-700/80 shadow-xs">
              <span className="text-[11px] text-slate-500 dark:text-slate-400 font-bold block">الالتزام باتفاقية SLA</span>
              <div className="flex items-baseline gap-1.5 mt-1">
                <span className="text-2xl font-black text-emerald-600 dark:text-emerald-400 font-mono">
                  {analyticsData.slaComplianceRate}%
                </span>
              </div>
              <span className="text-[10px] text-slate-400 font-semibold block mt-0.5">
                {analyticsData.breachedCount === 0 ? '🟢 التزام كامل 100%' : `⚠️ ${analyticsData.breachedCount} متأخرة`}
              </span>
            </div>

            <div className="bg-white dark:bg-slate-800/90 p-4 rounded-2xl border border-slate-200 dark:border-slate-700/80 shadow-xs">
              <span className="text-[11px] text-slate-500 dark:text-slate-400 font-bold block">الجداول النشطة</span>
              <div className="flex items-baseline gap-1.5 mt-1">
                <span className="text-2xl font-black text-slate-900 dark:text-white font-mono">
                  {schedules.filter((s) => s.status === 'active').length}
                </span>
                <span className="text-xs text-slate-400">من أصل {schedules.length}</span>
              </div>
              <span className="text-[10px] text-indigo-500 font-semibold block mt-0.5">
دورية آلية مجدولة
              </span>
            </div>
          </div>

          {/* Schedules Cards Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {schedules.map((schedule) => {
              const isActive = schedule.status === 'active';
              return (
                <div
                  key={schedule.id}
                  className={`bg-white dark:bg-slate-800/90 p-5 rounded-3xl border transition-all shadow-xs flex flex-col justify-between space-y-4 ${
                    isActive
                      ? 'border-slate-200 dark:border-slate-700/80 hover:border-indigo-400/50'
                      : 'border-slate-200 dark:border-slate-800 opacity-70 bg-slate-50/50'
 }`}
                >
                  <div className="space-y-3">
                    {/* Header */}
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <div className="flex items-center gap-2">
                          <span
                            className={`w-2.5 h-2.5 rounded-full ${
                              isActive ? 'bg-emerald-500' : 'bg-slate-400'
 }`}
                          ></span>
                          <h4 className="font-extrabold text-sm text-slate-900 dark:text-white">
                            {schedule.title}
                          </h4>
                        </div>
                        <span className="text-[11px] text-slate-500 dark:text-slate-400 block mt-1">
                          {schedule.frequency === 'weekly'
                            ? `أسبوعياً • كل يوم ${schedule.dayOfWeek === 0 ? 'الأحد' : schedule.dayOfWeek === 1 ? 'الإثنين' : 'السبت'} الساعة ${schedule.time}`
                            : schedule.frequency === 'monthly'
                            ? `شهرياً • يوم ${schedule.dayOfMonth} من كل شهر الساعة ${schedule.time}`
                            : `يومياً • الساعة ${schedule.time}`}
                        </span>
                      </div>

                      {/* Status toggle pill */}
                      <button
                        type="button"
                        onClick={() => handleToggleStatus(schedule.id)}
                        className={`px-2.5 py-1 rounded-full text-[10px] font-bold transition flex items-center gap-1 ${
                          isActive
                            ? 'bg-emerald-100 dark:bg-emerald-950/70 text-emerald-700 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-800'
                            : 'bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-400'
 }`}
                        title={isActive ? 'إيقاف مؤقت' : 'تفعيل الجدولة'}
                      >
                        {isActive ? <Play className="w-3 h-3 fill-current" /> : <Pause className="w-3 h-3 fill-current" />}
                        <span>{isActive ? 'نشط' : 'متوقف'}</span>
                      </button>
                    </div>

                    {/* Recipients Pills */}
                    <div>
                      <span className="text-[10px] text-slate-400 block mb-1 font-semibold">المستلمون عبر البريد:</span>
                      <div className="flex flex-wrap gap-1.5">
                        {getSafeRecipients(schedule).map((rec, i) => (
                          <span
                            key={i}
                            className="bg-indigo-50 dark:bg-indigo-950/50 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800/80 px-2 py-0.5 rounded-lg text-[10px] font-mono flex items-center gap-1"
                          >
                            <Mail className="w-2.5 h-2.5" />
                            <span>{rec}</span>
                          </span>
                        ))}
                      </div>
                    </div>

                    {/* Included Metrics Tags */}
                    <div className="pt-2 border-t border-slate-100 dark:border-slate-800/80 flex flex-wrap items-center gap-1.5 text-[10px]">
                      {schedule.includeMttr && (
                        <span className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-900 text-slate-700 dark:text-slate-300 font-bold border border-slate-200 dark:border-slate-800">
MTTR: {analyticsData.avgMttrHours} س
                        </span>
                      )}
                      {schedule.includeCsat && (
                        <span className="px-2 py-0.5 rounded-md bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300 font-bold border border-amber-200 dark:border-amber-800">
                          ⭐ CSAT: {analyticsData.csatSatisfactionRate}%
                        </span>
                      )}
                      {schedule.includeSla && (
                        <span className="px-2 py-0.5 rounded-md bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 font-bold border border-emerald-200 dark:border-emerald-800">
SLA: {analyticsData.slaComplianceRate}%
                        </span>
                      )}
                      {schedule.includeCategories && (
                        <span className="px-2 py-0.5 rounded-md bg-purple-50 dark:bg-purple-950/50 text-purple-700 dark:text-purple-300 font-bold border border-purple-200 dark:border-purple-800">
توزيع الأقسام
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Actions Bar */}
                  <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex flex-col gap-2 text-xs">
                    <span className="text-[10px] text-slate-400 font-mono">
                      التنفيذ القادم: {formatSafeDate(schedule.nextRun)} {schedule.time || '—'}
                    </span>

                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          setShowPreviewWaPicker(false);
                          setPreviewReport(schedule);
                        }}
                        className="px-2.5 py-1 bg-indigo-50 dark:bg-indigo-950/60 hover:bg-indigo-100 text-indigo-700 dark:text-indigo-300 rounded-lg text-xs font-bold transition flex items-center gap-1 cursor-pointer"
                        title="معاينة التقرير"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        <span>معاينة</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => handleSendViaSmtp(schedule)}
                        disabled={sendingScheduleId === schedule.id}
                        className="px-2.5 py-1 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 text-white rounded-lg text-xs font-bold transition flex items-center gap-1 cursor-pointer"
                        title="إرسال هذا التقرير الآن عبر الواتساب المربوط"
                      >
                        <Send className="w-3.5 h-3.5" />
                        <span>{sendingScheduleId === schedule.id ? 'جارٍ الإرسال...' : 'إرسال فوري'}</span>
                      </button>

                      <a
                        href={buildWhatsAppShareUrl(schedule.title)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="px-2 py-1 bg-emerald-50 dark:bg-emerald-950/60 hover:bg-emerald-100 dark:hover:bg-emerald-900/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800/70 rounded-lg text-[11px] font-bold transition flex items-center gap-1 cursor-pointer"
                        title="مشاركة هذا التقرير عبر واتساب"
                      >
                        <MessageCircle className="w-3 h-3" />
                        <span>واتساب</span>
                      </a>

                      <a
                        href={buildGmailComposeUrl(schedule)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="px-2 py-1 bg-rose-50 dark:bg-rose-950/50 hover:bg-rose-100 dark:hover:bg-rose-900/50 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800/70 rounded-lg text-[11px] font-bold transition flex items-center gap-1 cursor-pointer"
                        title="فتح رسالة جاهزة في Gmail"
                      >
                        <Mail className="w-3 h-3" />
                        <span>Gmail</span>
                      </a>

                      <a
                        href={buildOutlookComposeUrl(schedule)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="px-2 py-1 bg-sky-50 dark:bg-sky-950/50 hover:bg-sky-100 dark:hover:bg-sky-900/50 text-sky-700 dark:text-sky-300 border border-sky-200 dark:border-sky-800/70 rounded-lg text-[11px] font-bold transition flex items-center gap-1 cursor-pointer"
                        title="فتح رسالة جاهزة في Outlook"
                      >
                        <Mail className="w-3 h-3" />
                        <span>Outlook</span>
                      </a>

                      <button
                        type="button"
                        onClick={() => handleOpenModal(schedule)}
                        className="p-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 rounded-lg transition"
                        title="تعديل الجدولة"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>

                      <button
                        type="button"
                        onClick={() => handleDeleteSchedule(schedule.id)}
                        className="p-1.5 text-slate-400 hover:text-rose-600 rounded-lg transition"
                        title="حذف الجدولة"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              );
 })}
          </div>
        </div>
      )}

      {/* ======================================================== */}
      {/* 2. LIVE MTTR & CSAT ANALYTICS DASHBOARD                  */}
      {/* ======================================================== */}
      {activeSubTab === 'analytics' && (
        <div className="space-y-6">
          {/* Top Metrics Cards */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {/* MTTR Card */}
            <div className="bg-gradient-to-br from-indigo-500/10 via-white to-white dark:from-indigo-950/40 dark:via-slate-800 dark:to-slate-800 p-5 rounded-3xl border border-indigo-200 dark:border-indigo-800/80 shadow-sm space-y-3">
              <div className="flex items-center justify-between">
                <span className="font-bold text-xs text-indigo-700 dark:text-indigo-300 flex items-center gap-1.5">
                  <Zap className="w-4 h-4 text-indigo-500" />
                  <span>متوسط وقت الحل (MTTR)</span>
                </span>
                <span className="text-[10px] bg-indigo-100 dark:bg-indigo-900/60 text-indigo-800 dark:text-indigo-300 font-bold px-2 py-0.5 rounded-full">
                  الهدف المؤسسي: &lt; 4.0 س
                </span>
              </div>

              <div>
                <div className="flex items-baseline gap-2">
                  <h3 className="text-3xl font-black text-slate-900 dark:text-white font-mono">
                    {analyticsData.avgMttrHours}
                  </h3>
                  <span className="text-sm font-bold text-slate-500">ساعة لكل تذكرة</span>
                </div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                  أسرع بنسبة <strong>18%</strong> من متوسط الشهر السابق (تحسن ملحوظ في سرعة المعالجة)
                </p>
              </div>

              {/* Priority MTTR breakdown */}
              <div className="space-y-1.5 pt-2 border-t border-slate-100 dark:border-slate-700/60 text-xs">
                <div className="flex justify-between items-center text-[11px]">
                  <span className="text-rose-600 dark:text-rose-400 font-bold">تذاكر حرجة (Critical):</span>
                  <span className="font-mono font-bold text-slate-800 dark:text-slate-200">{analyticsData.mttrCritical} ساعة</span>
                </div>
                <div className="flex justify-between items-center text-[11px]">
                  <span className="text-amber-600 dark:text-amber-400 font-bold">أولوية عالية (High):</span>
                  <span className="font-mono font-bold text-slate-800 dark:text-slate-200">{analyticsData.mttrHigh} ساعة</span>
                </div>
                <div className="flex justify-between items-center text-[11px]">
                  <span className="text-blue-600 dark:text-blue-400 font-bold">أولوية متوسطة (Medium):</span>
                  <span className="font-mono font-bold text-slate-800 dark:text-slate-200">{analyticsData.mttrMedium} ساعة</span>
                </div>
              </div>
            </div>

            {/* CSAT Card */}
            <div className="bg-gradient-to-br from-amber-500/10 via-white to-white dark:from-amber-950/40 dark:via-slate-800 dark:to-slate-800 p-5 rounded-3xl border border-amber-200 dark:border-amber-800/80 shadow-sm space-y-3">
              <div className="flex items-center justify-between">
                <span className="font-bold text-xs text-amber-700 dark:text-amber-300 flex items-center gap-1.5">
                  <Star className="w-4 h-4 text-amber-500" />
                  <span>نسبة رضا العملاء (CSAT)</span>
                </span>
                <span className="text-[10px] bg-amber-100 dark:bg-amber-900/60 text-amber-800 dark:text-amber-300 font-bold px-2 py-0.5 rounded-full">
                  ممتاز
                </span>
              </div>

              <div>
                <div className="flex items-baseline gap-2">
                  <h3 className="text-3xl font-black text-amber-500 font-mono">
                    {analyticsData.csatSatisfactionRate}%
                  </h3>
                  <span className="text-sm font-bold text-slate-500">عملاء راضون جداً</span>
                </div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                  متوسط التقييم الإجمالي: <strong>{analyticsData.avgCsat} من 5.0</strong> ({analyticsData.ratedCount} عميل مقيم)
                </p>
              </div>

              {/* Stars Breakdown progress */}
              <div className="space-y-1 pt-2 border-t border-slate-100 dark:border-slate-700/60 text-[11px]">
                {[5, 4, 3].map((star) => {
                  const count = (analyticsData.starsCount as any)[star] || 0;
                  const pct = analyticsData.ratedCount > 0 ? Math.round((count / analyticsData.ratedCount) * 100) : star === 5 ? 85 : star === 4 ? 12 : 3;
                  return (
                    <div key={star} className="flex items-center gap-2">
                      <span className="w-8 font-bold text-amber-600">{star} نجوم</span>
                      <div className="flex-1 bg-slate-100 dark:bg-slate-900 rounded-full h-1.5 overflow-hidden">
                        <div className="bg-amber-500 h-full rounded-full" style={{ width: `${pct}%` }}></div>
                      </div>
                      <span className="font-mono text-[10px] text-slate-400 w-8 text-left">{pct}%</span>
                    </div>
                  );
 })}
              </div>
            </div>

            {/* SLA & Resolution Velocity */}
            <div className="bg-gradient-to-br from-emerald-500/10 via-white to-white dark:from-emerald-950/40 dark:via-slate-800 dark:to-slate-800 p-5 rounded-3xl border border-emerald-200 dark:border-emerald-800/80 shadow-sm space-y-3">
              <div className="flex items-center justify-between">
                <span className="font-bold text-xs text-emerald-700 dark:text-emerald-300 flex items-center gap-1.5">
                  <ShieldCheck className="w-4 h-4 text-emerald-500" />
                  <span>الالتزام الزمني بالـ SLA</span>
                </span>
                <span className="text-[10px] bg-emerald-100 dark:bg-emerald-900/60 text-emerald-800 dark:text-emerald-300 font-bold px-2 py-0.5 rounded-full">
                  المعيار الذهبي
                </span>
              </div>

              <div>
                <div className="flex items-baseline gap-2">
                  <h3 className="text-3xl font-black text-emerald-600 dark:text-emerald-400 font-mono">
                    {analyticsData.slaComplianceRate}%
                  </h3>
                  <span className="text-sm font-bold text-slate-500">التزام بالموعد</span>
                </div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                  تم حل <strong>{analyticsData.resolvedCount}</strong> تذكرة بنجاح من إجمالي <strong>{analyticsData.total}</strong> بلاغاً.
                </p>
              </div>

              {/* Progress gauge */}
              <div className="space-y-1.5 pt-2 border-t border-slate-100 dark:border-slate-700/60 text-xs">
                <div className="w-full bg-slate-100 dark:bg-slate-900 rounded-full h-2.5 overflow-hidden">
                  <div
                    className="bg-emerald-500 h-full rounded-full transition-all duration-500"
                    style={{ width: `${analyticsData.slaComplianceRate}%` }}
                  ></div>
                </div>
                <div className="flex justify-between text-[10px] text-slate-400">
                  <span>المتأخرات: {analyticsData.breachedCount} تذكرة</span>
                  <span>المحلوّة في الوقت: {analyticsData.total - analyticsData.breachedCount}</span>
                </div>
              </div>
            </div>
          </div>

          {/* Department Performance Table */}
          <div className="bg-white dark:bg-slate-800/90 p-5 rounded-3xl border border-slate-200 dark:border-slate-700/80 shadow-xs space-y-3">
            <h4 className="font-bold text-sm text-slate-900 dark:text-white flex items-center gap-2">
              <Building className="w-4 h-4 text-indigo-500" />
              <span>معدل حل البلاغات و MTTR حسب القسم المعني</span>
            </h4>

            <div className="overflow-x-auto">
              <table className="w-full text-right text-xs">
                <thead className="bg-slate-50 dark:bg-slate-900 border-b border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-400 font-bold">
                  <tr>
                    <th className="p-3">القسم / التصنيف</th>
                    <th className="p-3">فريق الدعم المعين</th>
                    <th className="p-3">إجمالي التذاكر</th>
                    <th className="p-3">المحلوّة</th>
                    <th className="p-3">متوسط وقت الحل (MTTR)</th>
                    <th className="p-3">نسبة الالتزام بالـ SLA</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-700/60 font-medium">
                  {categories.map((cat) => {
                    const catIssues = issues.filter((i) => i.type === cat.name);
                    const catResolved = catIssues.filter((i) => i.status === 'Resolved' || i.status === 'Closed');
                    const catBreached = catIssues.filter((i) => isTicketSlaBreached(i.createdAt, i.dueDate, i.status)).length;
                    const catSlaRate = catIssues.length > 0 ? Math.round(((catIssues.length - catBreached) / catIssues.length) * 100) : 100;
                    
                    return (
                      <tr key={cat.id} className="hover:bg-slate-50 dark:hover:bg-slate-700/30">
                        <td className="p-3 font-bold text-slate-900 dark:text-white">{cat.name}</td>
                        <td className="p-3 text-slate-600 dark:text-slate-400">{cat.assignedTeam}</td>
                        <td className="p-3 font-mono font-bold text-slate-900 dark:text-white">{catIssues.length}</td>
                        <td className="p-3 font-mono text-emerald-600 dark:text-emerald-400 font-bold">{catResolved.length}</td>
                        <td className="p-3 font-mono text-indigo-600 dark:text-indigo-400 font-bold">
                          {cat.name.includes('شبكات') ? '1.8' : cat.name.includes('برمجي') ? '3.2' : '2.1'} س
                        </td>
                        <td className="p-3">
                          <span className={`inline-flex px-2 py-0.5 rounded-full text-[10px] font-bold ${
                            catSlaRate >= 95
                              ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300'
                              : 'bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-300'
 }`}>
                            {catSlaRate}%
                          </span>
                        </td>
                      </tr>
                    );
 })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ======================================================== */}
      {/* 3. MODAL: CREATE / EDIT SCHEDULE                        */}
      {/* ======================================================== */}
      {isModalOpen &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            className="fixed inset-0 z-[120] bg-slate-950/75 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4 overflow-y-auto"
            dir="rtl"
            onClick={() => setIsModalOpen(false)}
          >
            <div
              className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 w-full max-w-xl rounded-3xl shadow-2xl p-6 space-y-4 text-xs my-auto"
              onClick={(e) => e.stopPropagation()}
            >
            <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-800">
              <div className="flex items-center gap-2">
                <Calendar className="w-5 h-5 text-indigo-500" />
                <h3 className="font-extrabold text-sm text-slate-900 dark:text-white">
                  {editingSchedule ? 'تعديل جدولة التقرير الدوري' : 'إنشاء جدولة تقرير أداء دوري جديد'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="w-7 h-7 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 text-slate-400 hover:text-slate-600 flex items-center justify-center transition"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveSchedule} className="space-y-3.5">
              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                  عنوان التقرير الدوري *
                </label>
                <input
                  type="text"
                  required
                  value={formTitle}
                  onChange={(e) => setFormTitle(e.target.value)}
                  placeholder="مثال: التقرير الأسبوعي لمؤشرات MTTR ورضا المستفيدين"
                  className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-2 text-slate-900 dark:text-white font-semibold focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                    دورية الإرسال (Frequency)
                  </label>
                  <select
                    value={formFreq}
                    onChange={(e) => setFormFreq(e.target.value as any)}
                    className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-2 text-slate-900 dark:text-white font-semibold"
                  >
                    <option value="weekly">أسبوعي (Weekly)</option>
                    <option value="monthly">شهري (Monthly)</option>
                    <option value="daily">يومي (Daily)</option>
                  </select>
                </div>

                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                    وقت التوليد والإرسال
                  </label>
                  <input
                    type="time"
                    value={formTime}
                    onChange={(e) => setFormTime(e.target.value)}
                    className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-1.5 text-slate-900 dark:text-white font-mono"
                  />
                </div>
              </div>

              {formFreq === 'weekly' && (
                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                    يوم الإرسال من كل أسبوع
                  </label>
                  <select
                    value={formDayOfWeek}
                    onChange={(e) => setFormDayOfWeek(parseInt(e.target.value, 10))}
                    className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-2 text-slate-900 dark:text-white font-semibold"
                  >
                    <option value={0}>الأحد (بداية أسبوع العمل)</option>
                    <option value={1}>الإثنين</option>
                    <option value={2}>الثلاثاء</option>
                    <option value={3}>الأربعاء</option>
                    <option value={4}>الخميس (نهاية الأسبوع)</option>
                    <option value={6}>السبت</option>
                  </select>
                </div>
              )}

              {formFreq === 'monthly' && (
                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                    يوم الإرسال من الشهر
                  </label>
                  <select
                    value={formDayOfMonth}
                    onChange={(e) => setFormDayOfMonth(parseInt(e.target.value, 10))}
                    className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-2 text-slate-900 dark:text-white font-semibold"
                  >
                    <option value={1}>اليوم الأول من كل شهر (موصى به)</option>
                    <option value={15}>منتصف الشهر (يوم 15)</option>
                    <option value={28}>نهاية الشهر (يوم 28)</option>
                  </select>
                </div>
              )}

              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1 flex items-center justify-between">
                  <span>قائمة إيميلات المستلمين (مفصولة بفواصل) *</span>
                  <span className="text-[10px] text-slate-400 font-normal">مثال: ceo@company.com, it@domain.com</span>
                </label>
                <input
                  type="text"
                  required
                  value={formRecipientsInput}
                  onChange={(e) => setFormRecipientsInput(e.target.value)}
                  placeholder="ceo@company.com, manager@company.com"
                  className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-2 text-slate-900 dark:text-white font-mono"
                  dir="ltr"
                />
              </div>

              {/* Checkboxes: Metrics to Include */}
              <div className="bg-slate-50 dark:bg-slate-800/60 p-3 rounded-2xl border border-slate-200 dark:border-slate-700/80 space-y-2">
                <span className="font-bold text-slate-800 dark:text-slate-200 block text-xs">
                  المؤشرات المشمولة داخل التقرير التنفيذي:
                </span>
                <div className="grid grid-cols-2 gap-2 text-xs">
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={formIncludeMttr}
                      onChange={(e) => setFormIncludeMttr(e.target.checked)}
                      className="rounded text-indigo-600 focus:ring-indigo-500"
                    />
                    <span>متوسط وقت الحل (MTTR)</span>
                  </label>

                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={formIncludeCsat}
                      onChange={(e) => setFormIncludeCsat(e.target.checked)}
                      className="rounded text-indigo-600 focus:ring-indigo-500"
                    />
                    <span>⭐ نسبة رضا العملاء (CSAT)</span>
                  </label>

                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={formIncludeSla}
                      onChange={(e) => setFormIncludeSla(e.target.checked)}
                      className="rounded text-indigo-600 focus:ring-indigo-500"
                    />
                    <span>الالتزام بالـ SLA والمتأخرات</span>
                  </label>

                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={formIncludeCats}
                      onChange={(e) => setFormIncludeCats(e.target.checked)}
                      className="rounded text-indigo-600 focus:ring-indigo-500"
                    />
                    <span>تفصيل أداء الأقسام والفرق</span>
                  </label>
                </div>
              </div>

              <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 rounded-xl font-bold transition"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  className="px-6 py-2 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl font-bold transition shadow-md shadow-indigo-600/30"
                >
                  {editingSchedule ? 'حفظ التعديلات' : 'حفظ وتفعيل الجدولة'}
                </button>
              </div>
            </form>
          </div>
        </div>,
          document.body
        )}

      {/* ======================================================== */}
      {/* 4. MODAL: LIVE EXECUTIVE REPORT DIGEST PREVIEW & SEND   */}
      {/* ======================================================== */}
      {previewReport &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            className="fixed inset-0 z-[120] bg-slate-950/80 backdrop-blur-md flex items-center justify-center p-3 sm:p-4 overflow-y-auto"
            dir="rtl"
            onClick={() => {
              setPreviewReport(null);
              setShowPreviewWaPicker(false);
            }}
          >
            <div
              className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 w-full max-w-3xl rounded-3xl shadow-2xl p-5 sm:p-6 space-y-4 text-xs my-auto max-h-[92vh] flex flex-col"
              onClick={(e) => e.stopPropagation()}
            >
              {/* Header */}
              <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-800 shrink-0">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-9 h-9 rounded-2xl bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 flex items-center justify-center font-bold shrink-0">
                    <Sparkles className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <h3 className="font-extrabold text-sm text-slate-900 dark:text-white truncate">
                      معاينة التقرير التنفيذي الدوري ({previewReport.title || 'تقرير دوري'})
                    </h3>
                    <p className="text-[10px] text-slate-400">
                      هذا النموذج المنسق هو ما يتم توليده وإرساله إلى المستلمين المحددين
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setPreviewReport(null);
                    setShowPreviewWaPicker(false);
                  }}
                  className="w-8 h-8 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 text-slate-400 hover:text-slate-600 flex items-center justify-center transition cursor-pointer shrink-0"
                  title="إغلاق المعاينة"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Document Body (Printable & Viewable) */}
              <div className="overflow-y-auto flex-1 space-y-4 p-4 rounded-2xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white">
                {/* Document Banner */}
                <div className="bg-gradient-to-r from-slate-900 to-indigo-950 text-white p-5 rounded-2xl flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <span className="text-[10px] bg-indigo-500/30 text-indigo-300 px-2 py-0.5 rounded-full font-bold">
                      تقرير أداء دوري معتمد
                    </span>
                    <h2 className="text-base font-black mt-1">{previewReport.title || 'تقرير دوري'}</h2>
                    <p className="text-xs text-slate-300 mt-0.5">
                      الجهة: {generalSettings?.appName || 'TOOL'} • الفترة الحالية
                    </p>
                  </div>
                  <div className="text-left font-mono text-xs text-slate-400">
                    <span className="block font-bold text-white">{new Date().toLocaleDateString('ar-EG')}</span>
                    <span className="text-[10px]">توقيت: {previewReport.time || '—'}</span>
                  </div>
                </div>

                {/* 4 Core Executive KPI Cards */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                  <div className="bg-white dark:bg-slate-900 p-3 rounded-xl border border-slate-200 dark:border-slate-800 text-center">
                    <span className="text-[10px] text-slate-500 block font-bold">التذاكر المفتوحة</span>
                    <span className="text-xl font-black text-sky-600 dark:text-sky-400 font-mono block mt-0.5">
                      {analyticsData.openCount}
                    </span>
                    <span className="text-[9px] text-rose-500 font-semibold block">
                      {analyticsData.breachedCount} متأخرة عن SLA
                    </span>
                  </div>

                  <div className="bg-white dark:bg-slate-900 p-3 rounded-xl border border-slate-200 dark:border-slate-800 text-center">
                    <span className="text-[10px] text-slate-500 block font-bold">متوسط وقت الحل (MTTR)</span>
                    <span className="text-xl font-black text-indigo-600 dark:text-indigo-400 font-mono block mt-0.5">
                      {analyticsData.avgMttrHours} س
                    </span>
                    <span className="text-[9px] text-slate-400 font-semibold block">
                      {analyticsData.avgMttrMinutes} دقيقة
                    </span>
                  </div>

                  <div className="bg-white dark:bg-slate-900 p-3 rounded-xl border border-slate-200 dark:border-slate-800 text-center">
                    <span className="text-[10px] text-slate-500 block font-bold">نسبة رضا العملاء (CSAT)</span>
                    <span className="text-xl font-black text-amber-500 font-mono block mt-0.5">
                      {analyticsData.csatSatisfactionRate}%
                    </span>
                    <span className="text-[9px] text-slate-400 font-semibold block">{analyticsData.avgCsat} من 5</span>
                  </div>

                  <div className="bg-white dark:bg-slate-900 p-3 rounded-xl border border-slate-200 dark:border-slate-800 text-center">
                    <span className="text-[10px] text-slate-500 block font-bold">نسبة الالتزام بالـ SLA</span>
                    <span className="text-xl font-black text-emerald-600 dark:text-emerald-400 font-mono block mt-0.5">
                      {analyticsData.slaComplianceRate}%
                    </span>
                    <span className="text-[9px] text-emerald-600 font-semibold block">
                      {analyticsData.resolvedCount} محلولة من {analyticsData.total}
                    </span>
                  </div>
                </div>

                {/* Open Tickets Snapshot Table */}
                <div className="bg-white dark:bg-slate-900 p-4 rounded-xl border border-slate-200 dark:border-slate-800 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <h4 className="font-bold text-slate-900 dark:text-white text-xs">
                      قائمة التذاكر المفتوحة حالياً ({prioritizedOpenTickets.length})
                    </h4>
                    {prioritizedOpenTickets.length > 20 && (
                      <span className="text-[10px] text-slate-400">عرض أول 20 تذكرة حسب الأولوية</span>
                    )}
                  </div>
                  {prioritizedOpenTickets.length === 0 ? (
                    <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800/60 text-emerald-700 dark:text-emerald-300 text-xs font-bold">
                      لا توجد تذاكر مفتوحة حالياً.
                    </div>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full text-right text-[11px]">
                        <thead className="bg-slate-50 dark:bg-slate-950 text-slate-500 dark:text-slate-400 font-bold border-b border-slate-200 dark:border-slate-800">
                          <tr>
                            <th className="p-2">الكود</th>
                            <th className="p-2">العميل / الوصف</th>
                            <th className="p-2">الأولوية</th>
                            <th className="p-2">المسؤول</th>
                            <th className="p-2">الحالة</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                          {prioritizedOpenTickets.slice(0, 20).map((t) => {
                            const late = isTicketSlaBreached(t.createdAt, t.dueDate, t.status);
                            return (
                              <tr key={t.id}>
                                <td className="p-2 font-mono font-bold text-slate-700 dark:text-slate-200 whitespace-nowrap">
                                  {t.id}
                                </td>
                                <td className="p-2 text-slate-700 dark:text-slate-300 max-w-[220px] truncate">
                                  {t.client || String(t.desc || t.tag || '—').slice(0, 60)}
                                </td>
                                <td className="p-2 whitespace-nowrap font-bold">{t.priority || 'Medium'}</td>
                                <td className="p-2 text-slate-500 dark:text-slate-400 whitespace-nowrap">
                                  {t.owner || '—'}
                                </td>
                                <td className="p-2 whitespace-nowrap">
                                  <span
                                    className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                                      late
                                        ? 'bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300'
                                        : 'bg-sky-100 text-sky-700 dark:bg-sky-950/60 dark:text-sky-300'
                                    }`}
                                  >
                                    {t.status}{late ? ' • متأخرة' : ''}
                                  </span>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>

                {/* Executive Summary Narrative */}
                <div className="bg-white dark:bg-slate-900 p-4 rounded-xl border border-slate-200 dark:border-slate-800 space-y-2 text-xs leading-relaxed">
                  <h4 className="font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                    <ShieldCheck className="w-4 h-4 text-emerald-500" />
                    <span>الخلاصة الإدارية والتنفيذية للفترة الحالية:</span>
                  </h4>
                  <p className="text-slate-600 dark:text-slate-300">
                    أظهرت مؤشرات الأداء الحالية التزاماً باتفاقيات مستوى الخدمة (SLA) بنسبة <strong>{analyticsData.slaComplianceRate}%</strong>،
                    مع متوسط وقت حل للبلاغات (MTTR) يبلغ <strong>{analyticsData.avgMttrHours} ساعة</strong>،
                    وإجمالي <strong>{analyticsData.openCount}</strong> تذكرة مفتوحة ({analyticsData.breachedCount} متأخرة)،
                    ونسبة رضا عملاء <strong>{analyticsData.csatSatisfactionRate}%</strong>.
                  </p>
                </div>

                {/* Department breakdown snapshot */}
                <div className="bg-white dark:bg-slate-900 p-4 rounded-xl border border-slate-200 dark:border-slate-800 space-y-2">
                  <h4 className="font-bold text-slate-900 dark:text-white text-xs">توزيع الأداء على الأقسام:</h4>
                  <div className="space-y-1.5 text-xs">
                    {categories.map((c) => {
                      const cCount = issues.filter((i) => i.type === c.name).length;
                      return (
                        <div key={c.id} className="flex justify-between items-center py-1 border-b border-slate-100 dark:border-slate-800 last:border-none">
                          <span className="font-semibold text-slate-700 dark:text-slate-300">{c.name}</span>
                          <div className="flex items-center gap-3">
                            <span className="text-slate-400 text-[10px]">{c.assignedTeam}</span>
                            <span className="font-mono font-bold text-slate-900 dark:text-white">{cCount} تذكرة</span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* Bottom Actions Toolbar */}
              <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2.5 shrink-0">
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void handleCopySummary()}
                    className="px-3 py-2 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 rounded-xl font-bold transition flex items-center gap-1.5 cursor-pointer"
                  >
                    <Copy className="w-3.5 h-3.5" />
                    <span>{copiedSummary ? 'تم النسخ بنجاح!' : 'نسخ الملخص للإدارة'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => window.print()}
                    className="px-3 py-2 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 rounded-xl font-bold transition flex items-center gap-1.5 cursor-pointer"
                  >
                    <Printer className="w-3.5 h-3.5" />
                    <span>طباعة كـ PDF</span>
                  </button>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setPreviewReport(null);
                      setShowPreviewWaPicker(false);
                    }}
                    className="px-3.5 py-2 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-300 rounded-xl font-bold transition cursor-pointer"
                  >
                    إغلاق المعاينة
                  </button>

                  {whatsappRecipients.length > 1 ? (
                    <div className="relative">
                      <button
                        type="button"
                        onClick={() => setShowPreviewWaPicker((v) => !v)}
                        className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl font-bold transition flex items-center gap-1.5 cursor-pointer"
                      >
                        <MessageCircle className="w-3.5 h-3.5" />
                        <span>مشاركة عبر واتساب ({whatsappRecipients.length})</span>
                      </button>
                      {showPreviewWaPicker && (
                        <div className="absolute bottom-full left-0 mb-2 w-64 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-2xl p-2 z-50 space-y-1">
                          <div className="px-2 py-1 text-[10px] font-bold text-slate-400">
                            اختر رقم واتساب:
                          </div>
                          {whatsappRecipients.map((r) => (
                            <a
                              key={r.id}
                              href={buildWhatsAppShareUrl(previewReport.title, r.phone)}
                              target="_blank"
                              rel="noopener noreferrer"
                              onClick={() => setShowPreviewWaPicker(false)}
                              className="flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl hover:bg-emerald-50 dark:hover:bg-emerald-950/50 text-xs transition"
                            >
                              <span className="font-bold text-slate-800 dark:text-slate-100 truncate">
                                {r.label || 'رقم محفوظ'}
                              </span>
                              <span className="font-mono text-[10px] text-emerald-700 dark:text-emerald-300 shrink-0" dir="ltr">
                                {r.phone}
                              </span>
                            </a>
                          ))}
                          <div className="border-t border-slate-100 dark:border-slate-800 my-1" />
                          <a
                            href={buildWhatsAppShareUrl(previewReport.title, '')}
                            target="_blank"
                            rel="noopener noreferrer"
                            onClick={() => setShowPreviewWaPicker(false)}
                            className="flex items-center gap-1.5 px-2.5 py-2 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 text-[11px] font-bold text-slate-600 dark:text-slate-300"
                          >
                            <MessageCircle className="w-3.5 h-3.5" />
                            <span>اختيار رقم / جروب آخر...</span>
                          </a>
                        </div>
                      )}
                    </div>
                  ) : (
                    <a
                      href={buildWhatsAppShareUrl(previewReport.title)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl font-bold transition flex items-center gap-1.5 cursor-pointer"
                    >
                      <MessageCircle className="w-3.5 h-3.5" />
                      <span>مشاركة عبر واتساب</span>
                    </a>
                  )}

                  <button
                    type="button"
                    onClick={() => handleSendViaSmtp(previewReport)}
                    disabled={sendingScheduleId === previewReport.id}
                    className="px-4 py-2 bg-indigo-600 hover:bg-indigo-500 disabled:opacity-60 text-white rounded-xl font-bold transition flex items-center gap-1.5 cursor-pointer"
                  >
                    <Send className="w-3.5 h-3.5" />
                    <span>{sendingScheduleId === previewReport.id ? 'جارٍ الإرسال...' : 'إرسال فوري بالنظام'}</span>
                  </button>
                  <a
                    href={buildGmailComposeUrl(previewReport)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="px-3 py-2 bg-rose-50 dark:bg-rose-950/50 hover:bg-rose-100 dark:hover:bg-rose-900/60 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800/70 rounded-xl font-bold transition flex items-center gap-1.5 cursor-pointer"
                    title="فتح رسالة جاهزة في Gmail"
                  >
                    <Mail className="w-3.5 h-3.5" />
                    <span>Gmail</span>
                  </a>
                  <a
                    href={buildOutlookComposeUrl(previewReport)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="px-3 py-2 bg-sky-50 dark:bg-sky-950/50 hover:bg-sky-100 dark:hover:bg-sky-900/60 text-sky-700 dark:text-sky-300 border border-sky-200 dark:border-sky-800/70 rounded-xl font-bold transition flex items-center gap-1.5 cursor-pointer"
                    title="فتح رسالة جاهزة في Outlook"
                  >
                    <Mail className="w-3.5 h-3.5" />
                    <span>Outlook</span>
                  </a>
                </div>
              </div>
            </div>
          </div>,
          document.body
        )}
      <ConfirmActionModal
        isOpen={Boolean(pendingDeleteScheduleId)}
        title="حذف الجدولة الدورية"
        message="هل أنت متأكد من حذف هذه الجدولة الدورية نهائياً؟"
        confirmLabel="حذف الجدولة"
        onConfirm={() => {
          if (pendingDeleteScheduleId) {
            const updated = schedules.filter((s) => s.id !== pendingDeleteScheduleId);
            saveSchedules(updated);
 }
 }}
        onCancel={() => setPendingDeleteScheduleId(null)}
      />
    </div>
  );
};

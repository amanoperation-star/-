import React, { useMemo, useState } from 'react';
import {
  Check,
  ChevronDown,
  ChevronUp,
  ClipboardList,
  Copy,
  ExternalLink,
  Mail,
  MessageCircle,
  RefreshCw,
  Send,
  Sparkles,
} from 'lucide-react';
import {
  AppUser,
  CabBusinessActivity,
  CrisisIncident,
  EpaymentJiraTicket,
  Issue,
  PersonalTask,
} from '../types';
import { ShiftCode } from '../types/handover';
import { getShiftDisplayNameAr } from '../utils/handoverSeed';
import { authFetch } from '../utils/authSession';

export interface ShiftDigestCardProps {
  currentUser: AppUser;
  selectedShift: ShiftCode;
  fromName: string;
  toName: string;
  issues: Issue[];
  crisisIncidents: CrisisIncident[];
  cabActivities: CabBusinessActivity[];
  epaymentJiraTickets: EpaymentJiraTicket[];
  personalTasks: PersonalTask[];
  whatsappConnected: boolean;
  whatsappConfigured: boolean;
  selectedRecipientIds: string[];
  selectedGroupJids: string[];
  extraPhones: string[];
  onApplyToForm: (notes: string, actionItems: string) => void;
  onNotify: (type: 'success' | 'error' | 'info', text: string) => void;
}

const getNextShiftCode = (code: ShiftCode): ShiftCode => {
  if (code === 'Am') return 'PM';
  if (code === 'PM') return 'Over';
  return 'Am';
};

export const ShiftDigestCard: React.FC<ShiftDigestCardProps> = ({
  currentUser,
  selectedShift,
  fromName,
  toName,
  issues,
  crisisIncidents,
  cabActivities,
  epaymentJiraTickets,
  personalTasks,
  whatsappConnected,
  whatsappConfigured,
  selectedRecipientIds,
  selectedGroupJids,
  extraPhones,
  onApplyToForm,
  onNotify,
}) => {
  const [expanded, setExpanded] = useState(false);
  const [customText, setCustomText] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [sendingWa, setSendingWa] = useState(false);
  const [showEmailBox, setShowEmailBox] = useState(false);
  const [emailInput, setEmailInput] = useState(currentUser?.email || '');
  const [sendingEmail, setSendingEmail] = useState(false);

  const summaryData = useMemo(() => {
    const now = new Date();
    const nowMs = now.getTime();
    const todayKey = now.toISOString().slice(0, 10);

    const openIssues = (issues || []).filter(
      (i) => i.status !== 'Resolved' && i.status !== 'Closed'
    );
    const breachedIssues = openIssues.filter((i) => {
      if (i.slaPaused || !i.dueDate) return false;
      const d = new Date(i.dueDate).getTime();
      return !Number.isNaN(d) && d < nowMs;
    });
    const closedTodayCount = (issues || []).filter((i) => {
      const done = i.status === 'Resolved' || i.status === 'Closed';
      const ref = (i.resolvedAt || i.createdAt || '').slice(0, 10);
      return done && ref === todayKey;
    }).length;

    const priorityIssues = openIssues
      .map((i) => {
        const dueMs = i.dueDate ? new Date(i.dueDate).getTime() : NaN;
        const breached = !i.slaPaused && !Number.isNaN(dueMs) && dueMs < nowMs;
        const score = breached
          ? 100
          : i.priority === 'Critical'
          ? 80
          : i.priority === 'High'
          ? 60
          : i.status === 'Pending' || i.isExternalOwner
          ? 40
          : 10;
        return { issue: i, breached, score };
      })
      .sort((a, b) => b.score - a.score);

    const activeCrises = (crisisIncidents || []).filter((c) => {
      const s = (c.status || '').toLowerCase();
      return s !== 'closed' && s !== 'resolved';
    });

    const pendingTasks = (personalTasks || [])
      .filter((t) => t.bucket !== 'done_today')
      .sort((a, b) => {
        const rank = (bkt: string) =>
          bkt === 'blocked' ? 4 : bkt === 'followup_tomorrow' ? 3 : bkt === 'remaining' ? 2 : 1;
        return rank(b.bucket) - rank(a.bucket);
      });

    const upcomingCab = (cabActivities || []).filter(
      (a) => a.status === 'Pending Approval' || a.status === 'Approved'
    );

    const openJira = (epaymentJiraTickets || []).filter((t) => {
      const s = (t.status || '').toLowerCase();
      return s !== 'closed' && s !== 'resolved' && s !== 'done' && s !== 'completed';
    });

    return {
      openIssues,
      breachedIssues,
      closedTodayCount,
      priorityIssues,
      activeCrises,
      pendingTasks,
      upcomingCab,
      openJira,
    };
  }, [issues, crisisIncidents, personalTasks, cabActivities, epaymentJiraTickets]);

  const buildDigest = () => {
    const now = new Date();
    const dateLabel = now.toLocaleDateString('ar-EG', {
      weekday: 'long',
      year: 'numeric',
      month: 'numeric',
      day: 'numeric',
    });
    const timeLabel = now.toLocaleTimeString('ar-EG', {
      hour: '2-digit',
      minute: '2-digit',
    });
    const currentLabel = getShiftDisplayNameAr(selectedShift);
    const nextLabel = getShiftDisplayNameAr(getNextShiftCode(selectedShift));
    const sender = fromName.trim() || currentUser?.name || 'غير محدد';
    const receiver = toName.trim() || 'الفترة التالية';

    const noteLines: string[] = [];
    const actionLines: string[] = [];

    const out: string[] = [
      `📋 *ملخص تسليم الشفت — AMAN Tool*`,
      `🗓️ ${dateLabel} | الساعة ${timeLabel}`,
      `🔄 من شفت: *${currentLabel}* ← إلى: *${nextLabel}*`,
      `👤 المسلّم: ${sender} | المستلم: ${receiver}`,
      ``,
      `📊 *الأرقام السريعة:*`,
      `• التذاكر المفتوحة: ${summaryData.openIssues.length} (متجاوزة SLA: ${summaryData.breachedIssues.length})`,
      `• تم إغلاقه اليوم: ${summaryData.closedTodayCount}`,
      `• الأزمات النشطة: ${summaryData.activeCrises.length}`,
      `• المهام المرحّلة للشفت القادم: ${summaryData.pendingTasks.length}`,
      `• تغييرات CAB القادمة: ${summaryData.upcomingCab.length}`,
      `• تذاكر E-Payment Jira المفتوحة: ${summaryData.openJira.length}`,
    ];

    noteLines.push(
      `• الموقف التشغيلي: ${summaryData.openIssues.length} تذكرة مفتوحة (${summaryData.breachedIssues.length} متجاوزة SLA) | أُغلق اليوم: ${summaryData.closedTodayCount} | أزمات نشطة: ${summaryData.activeCrises.length}`
    );

    if (summaryData.activeCrises.length > 0) {
      out.push(``, `🚨 *الأزمات النشطة (${summaryData.activeCrises.length}):*`);
      noteLines.push(`• الأزمات النشطة:`);
      summaryData.activeCrises.slice(0, 5).forEach((c) => {
        const line = `• [${c.systemAffected || 'نظام'}] (${c.status || 'Open'}) — ${
          c.impact || c.description?.slice(0, 90) || 'قيد المتابعة'
        }${c.owner ? ` | المسؤول: ${c.owner}` : ''}`;
        out.push(line);
        noteLines.push(`  ${line}`);
      });
    }

    if (summaryData.priorityIssues.length > 0) {
      out.push(``, `🎫 *أبرز التذاكر المفتوحة المطلوب متابعتها:*`);
      summaryData.priorityIssues.slice(0, 8).forEach(({ issue, breached }) => {
        const tag = breached
          ? '⚠️ متجاوزة SLA'
          : issue.isExternalOwner
          ? `بانتظار طرف خارجي (${issue.externalOwnerDetails?.company || issue.owner || 'مورد'})`
          : issue.status === 'Pending'
          ? 'معلقة'
          : `أولوية ${issue.priority}`;
        const line = `• #${issue.id} (${issue.client}) — ${tag}${
          issue.owner ? ` | المسؤول: ${issue.owner}` : ''
        }`;
        out.push(line);
        actionLines.push(line);
      });
    }

    if (summaryData.pendingTasks.length > 0) {
      out.push(``, `⏭️ *المهام المرحّلة للشفت التالي (${summaryData.pendingTasks.length}):*`);
      summaryData.pendingTasks.slice(0, 8).forEach((t) => {
        const extras: string[] = [];
        if (t.bucket === 'blocked') extras.push(`متوقفة على: ${t.waitingOn || 'متابعة'}`);
        if (t.linkedTicketId) extras.push(`تذكرة #${t.linkedTicketId}`);
        if (t.followUpDateTime) extras.push(`موعد: ${t.followUpDateTime.replace('T', ' ')}`);
        const line = `• ${t.title}${extras.length ? ` (${extras.join(' • ')})` : ''}`;
        out.push(line);
        actionLines.push(`• مهمة: ${t.title}${extras.length ? ` (${extras.join(' • ')})` : ''}`);
      });
    }

    if (summaryData.upcomingCab.length > 0) {
      out.push(``, `🛠️ *تغييرات CAB القادمة (${summaryData.upcomingCab.length}):*`);
      summaryData.upcomingCab.slice(0, 4).forEach((a) => {
        const line = `• ${a.activityName || a.id}${a.date ? ` (${a.date})` : ''} — ${a.status}`;
        out.push(line);
        noteLines.push(`• تغيير CAB: ${a.activityName || a.id}${a.date ? ` (${a.date})` : ''}`);
      });
    }

    if (summaryData.openJira.length > 0) {
      out.push(``, `🔗 *تذاكر E-Payment Jira المفتوحة (${summaryData.openJira.length}):*`);
      summaryData.openJira.slice(0, 4).forEach((j) => {
        const line = `• ${j.ticketKey}: ${j.summary}${j.assignee ? ` [${j.assignee}]` : ''}`;
        out.push(line);
        actionLines.push(`• متابعة Jira ${j.ticketKey}: ${j.summary}`);
      });
    }

    if (
      summaryData.activeCrises.length === 0 &&
      summaryData.priorityIssues.length === 0 &&
      summaryData.pendingTasks.length === 0
    ) {
      out.push(``, `✅ الوضع مستقر حالياً ولا توجد تذاكر أو أزمات أو مهام عاجلة مرحّلة.`);
      actionLines.push('• الوضع مستقر؛ استمرار المراقبة الدورية للأنظمة.');
    }

    return {
      text: out.join('\n'),
      notes: noteLines.join('\n'),
      actions: actionLines.join('\n'),
      subject: `ملخص تسليم الشفت (${currentLabel} ← ${nextLabel}) — ${dateLabel}`,
    };
  };

  const generated = useMemo(() => buildDigest(), [
    selectedShift,
    fromName,
    toName,
    currentUser?.name,
    summaryData,
  ]);

  const activeText = customText ?? generated.text;

  const handleOpenGenerate = () => {
    setCustomText(generated.text);
    setExpanded(true);
  };

  const handleRefreshDigest = () => {
    setCustomText(buildDigest().text);
    onNotify('info', 'تم تحديث الملخص بأحدث الأرقام والتذاكر والمهام.');
  };

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(activeText);
      setCopied(true);
      onNotify('success', 'تم نسخ ملخص الشفت — جاهز للصق في واتساب أو الإيميل.');
      window.setTimeout(() => setCopied(false), 2200);
    } catch {
      onNotify('error', 'تعذر النسخ التلقائي. يمكنك تحديد النص ونسخه يدوياً.');
    }
  };

  const handleSendWhatsAppBridge = async () => {
    setSendingWa(true);
    try {
      const resp = await authFetch('/api/handover/send-digest-whatsapp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: activeText,
          targetRecipientIds: selectedRecipientIds,
          targetGroupJids: selectedGroupJids,
          extraPhones,
        }),
      });
      const data = await resp.json().catch(() => null);
      if (!resp.ok || data?.status !== 'ok') {
        throw new Error(data?.error || 'تعذر الإرسال عبر بوابة واتساب.');
      }
      onNotify(
        'success',
        `تم إرسال ملخص الشفت عبر واتساب إلى ${data.sentCount || 1} مستلم/جروب بنجاح.`
      );
    } catch (err: any) {
      onNotify('error', err?.message || 'تعذر الإرسال عبر واتساب — يمكنك استخدام زر «فتح واتساب».');
    } finally {
      setSendingWa(false);
    }
  };

  const handleSendEmail = async () => {
    const trimmed = emailInput.trim();
    if (!trimmed) {
      onNotify('error', 'اكتب الإيميل المستلم أولاً.');
      return;
    }
    setSendingEmail(true);
    try {
      const resp = await authFetch('/api/handover/send-digest-email', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          to: trimmed,
          subject: generated.subject,
          textBody: activeText,
        }),
      });
      const data = await resp.json().catch(() => null);
      if (data?.status === 'smtp_not_configured') {
        onNotify(
          'info',
          data.message || 'SMTP غير مضبوط — استخدم زر «فتح تطبيق البريد» أو انسخ الرسالة.'
        );
        return;
      }
      if (!resp.ok || data?.status !== 'ok') {
        throw new Error(data?.error || 'تعذر إرسال الإيميل.');
      }
      onNotify('success', data.message || 'تم إرسال ملخص الشفت عبر البريد بنجاح.');
      setShowEmailBox(false);
    } catch (err: any) {
      onNotify('error', err?.message || 'تعذر إرسال البريد الإلكتروني.');
    } finally {
      setSendingEmail(false);
    }
  };

  const waHref = `https://wa.me/?text=${encodeURIComponent(activeText)}`;
  const mailtoHref = `mailto:${encodeURIComponent(emailInput.trim())}?subject=${encodeURIComponent(
    generated.subject
  )}&body=${encodeURIComponent(activeText)}`;

  return (
    <div className="rounded-3xl bg-gradient-to-br from-[#062d47] via-[#073657] to-[#052940] border border-cyan-400/30 p-4 sm:p-5 text-white shadow-md space-y-4">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="space-y-1.5 min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <Sparkles className="w-4 h-4 text-cyan-300 shrink-0" />
            <h3 className="text-sm sm:text-base font-black text-white">
              ملخص تسليم الشفت بضغطة زر
            </h3>
          </div>
          <p className="text-xs text-sky-100/80 leading-relaxed">
            يجمع التذاكر المفتوحة والأزمات النشطة والمهام المرحّلة للشفت التالي في رسالة واحدة جاهزة لواتساب أو الإيميل.
          </p>
          <div className="flex flex-wrap items-center gap-1.5 pt-0.5 text-[11px] font-bold">
            <span className="px-2 py-0.5 rounded-lg bg-sky-500/20 border border-sky-400/30 text-sky-100">
              مفتوحة: {summaryData.openIssues.length}
            </span>
            <span
              className={`px-2 py-0.5 rounded-lg border ${
                summaryData.breachedIssues.length > 0
                  ? 'bg-rose-500/25 border-rose-400/40 text-rose-100'
                  : 'bg-emerald-500/20 border-emerald-400/30 text-emerald-100'
              }`}
            >
              متجاوزة SLA: {summaryData.breachedIssues.length}
            </span>
            <span
              className={`px-2 py-0.5 rounded-lg border ${
                summaryData.activeCrises.length > 0
                  ? 'bg-rose-500/25 border-rose-400/40 text-rose-100'
                  : 'bg-white/10 border-white/15 text-sky-100'
              }`}
            >
              أزمات: {summaryData.activeCrises.length}
            </span>
            <span className="px-2 py-0.5 rounded-lg bg-amber-500/20 border border-amber-400/30 text-amber-100">
              مهام مرحّلة: {summaryData.pendingTasks.length}
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {!expanded ? (
            <button
              type="button"
              onClick={handleOpenGenerate}
              className="px-4 py-2.5 rounded-xl bg-gradient-to-l from-cyan-500 to-sky-600 hover:from-cyan-400 hover:to-sky-500 text-white text-xs sm:text-sm font-black flex items-center gap-2 shadow-md shadow-cyan-500/25 transition cursor-pointer"
            >
              <Sparkles className="w-4 h-4" />
              <span>تجهيز ملخص الشفت</span>
            </button>
          ) : (
            <>
              <button
                type="button"
                onClick={handleRefreshDigest}
                className="px-3 py-2 rounded-xl bg-white/10 hover:bg-white/20 border border-white/20 text-xs font-bold flex items-center gap-1.5 transition cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>تحديث الأرقام</span>
              </button>
              <button
                type="button"
                onClick={() => setExpanded(false)}
                className="px-3 py-2 rounded-xl bg-white/10 hover:bg-white/20 border border-white/20 text-xs font-bold flex items-center gap-1 transition cursor-pointer"
              >
                <ChevronUp className="w-4 h-4" />
                <span>إخفاء</span>
              </button>
            </>
          )}
        </div>
      </div>

      {expanded && (
        <div className="space-y-3 pt-3 border-t border-white/15">
          <textarea
            value={activeText}
            onChange={(e) => setCustomText(e.target.value)}
            rows={11}
            className="w-full rounded-2xl bg-slate-950/65 border border-cyan-400/25 text-slate-100 text-xs sm:text-[13px] leading-relaxed p-3.5 focus:outline-none focus:ring-2 focus:ring-cyan-400/50 font-sans resize-y"
          />

          {/* Action Buttons */}
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleCopy}
              className="px-3.5 py-2 rounded-xl bg-white text-slate-900 hover:bg-slate-100 text-xs font-black flex items-center gap-1.5 transition cursor-pointer"
            >
              {copied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copied ? 'تم النسخ!' : 'نسخ الرسالة'}</span>
            </button>

            {(whatsappConnected || whatsappConfigured) && (
              <button
                type="button"
                onClick={handleSendWhatsAppBridge}
                disabled={sendingWa}
                className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold flex items-center gap-1.5 transition cursor-pointer disabled:opacity-60"
              >
                <Send className="w-3.5 h-3.5" />
                <span>{sendingWa ? 'جارٍ الإرسال...' : 'إرسال عبر واتساب المربوط'}</span>
              </button>
            )}

            <a
              href={waHref}
              target="_blank"
              rel="noopener noreferrer"
              className="px-3.5 py-2 rounded-xl bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/40 text-emerald-100 text-xs font-bold flex items-center gap-1.5 transition"
            >
              <MessageCircle className="w-3.5 h-3.5" />
              <span>فتح واتساب</span>
              <ExternalLink className="w-3 h-3 opacity-80" />
            </a>

            <button
              type="button"
              onClick={() => setShowEmailBox((v) => !v)}
              className="px-3.5 py-2 rounded-xl bg-sky-500/25 hover:bg-sky-500/35 border border-sky-400/40 text-sky-100 text-xs font-bold flex items-center gap-1.5 transition cursor-pointer"
            >
              <Mail className="w-3.5 h-3.5" />
              <span>إرسال بالإيميل</span>
              <ChevronDown className={`w-3.5 h-3.5 transition ${showEmailBox ? 'rotate-180' : ''}`} />
            </button>

            <button
              type="button"
              onClick={() => {
                onApplyToForm(generated.notes, generated.actions);
                onNotify('success', 'تمت تعبئة الملخص في نموذج التسليم بالأسفل.');
              }}
              className="px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/20 border border-white/20 text-white text-xs font-bold flex items-center gap-1.5 transition cursor-pointer"
            >
              <ClipboardList className="w-3.5 h-3.5" />
              <span>تعبئة نموذج التسليم</span>
            </button>
          </div>

          {showEmailBox && (
            <div className="p-3 rounded-2xl bg-slate-950/50 border border-sky-400/25 flex flex-col sm:flex-row sm:items-center gap-2">
              <input
                type="text"
                value={emailInput}
                onChange={(e) => setEmailInput(e.target.value)}
                placeholder="اكتب إيميل المستلم (أو أكثر مفصولين بفاصلة)"
                dir="ltr"
                className="flex-1 bg-slate-900 border border-white/15 rounded-xl px-3 py-2 text-xs text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-sky-400/50"
              />
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={handleSendEmail}
                  disabled={sendingEmail}
                  className="px-3.5 py-2 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-bold flex items-center gap-1.5 transition cursor-pointer disabled:opacity-60"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>{sendingEmail ? 'جارٍ الإرسال...' : 'إرسال مباشر'}</span>
                </button>
                <a
                  href={mailtoHref}
                  className="px-3 py-2 rounded-xl bg-white/10 hover:bg-white/20 border border-white/20 text-sky-100 text-xs font-bold flex items-center gap-1.5 transition"
                >
                  <Mail className="w-3.5 h-3.5" />
                  <span>فتح تطبيق البريد</span>
                </a>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};

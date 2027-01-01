import React, { useMemo, useState } from 'react';
import {
  BellRing,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  MessageSquareOff,
  ArrowUpLeft,
  User,
} from 'lucide-react';
import { Issue } from '../types';
import { formatIdleDaysAr, getStaleTickets, StaleTicketInfo } from '../utils/staleTickets';
import { authFetch } from '../utils/authSession';

interface StaleTicketsBannerProps {
  issues: Issue[];
  onOpenDetails: (issue: Issue) => void;
  defaultThresholdDays?: number;
}

export const StaleTicketsBanner: React.FC<StaleTicketsBannerProps> = ({
  issues,
  onOpenDetails,
  defaultThresholdDays = 2,
}) => {
  const [thresholdDays, setThresholdDays] = useState<number>(defaultThresholdDays);
  const [expanded, setExpanded] = useState(false);
  const [notifying, setNotifying] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  const staleList: StaleTicketInfo[] = useMemo(
    () => getStaleTickets(issues, thresholdDays),
    [issues, thresholdDays]
  );

  const dangerCount = staleList.filter((s) => s.severity === 'danger').length;

  const showFeedback = (kind: 'ok' | 'err', text: string) => {
    setFeedback({ kind, text });
    window.setTimeout(() => {
      setFeedback((prev) => (prev?.text === text ? null : prev));
    }, 3500);
  };

  const handleNotifyTeam = async (ticketId?: string) => {
    const key = ticketId || '__ALL__';
    setNotifying(key);
    try {
      const resp = await authFetch('/api/stale-tickets/notify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          thresholdDays,
          ticketId: ticketId || undefined,
        }),
      });
      const data = await resp.json().catch(() => null);
      if (!resp.ok || data?.status !== 'ok') {
        throw new Error(data?.error || 'تعذر إرسال التنبيه للفريق.');
      }
      showFeedback(
        'ok',
        ticketId
          ? `تم إرسال تنبيه للتيم بخصوص التذكرة #${ticketId}`
          : data.notifiedCount > 0
          ? `تم تنبيه التيم بـ ${data.notifiedCount} تذكرة بدون متابعة`
          : 'تم تنبيه التيم مسبقاً بهذه التذاكر اليوم'
      );
    } catch (err: any) {
      showFeedback('err', err?.message || 'تعذر إرسال التنبيه حالياً.');
    } finally {
      setNotifying(null);
    }
  };

  if (staleList.length === 0) {
    return null;
  }

  return (
    <div className="rounded-2xl border border-amber-300/70 dark:border-amber-500/35 bg-gradient-to-l from-amber-50 via-white to-amber-50/40 dark:from-amber-950/35 dark:via-slate-900/90 dark:to-slate-900/80 shadow-xs overflow-hidden transition-all">
      {/* Compact Header Bar */}
      <div className="px-4 py-3 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex items-start sm:items-center gap-3 min-w-0">
          <div className="relative w-9 h-9 rounded-xl bg-amber-500/15 border border-amber-500/30 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
            <MessageSquareOff className="w-4 h-4" />
            <span className="absolute -top-1 -start-1 w-2.5 h-2.5 rounded-full bg-amber-500 ring-2 ring-white dark:ring-slate-900 animate-pulse" />
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h4 className="text-xs sm:text-sm font-black text-slate-900 dark:text-white">
                تذاكر مفتوحة بدون أي تعليق منذ {formatIdleDaysAr(thresholdDays)} أو أكثر
              </h4>
              <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-amber-500/15 text-amber-800 dark:text-amber-300 border border-amber-500/30 tabular-nums">
                {staleList.length} تذكرة
              </span>
              {dangerCount > 0 && (
                <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-rose-500/15 text-rose-700 dark:text-rose-300 border border-rose-500/30 tabular-nums">
                  {dangerCount} تجاوزت 4 أيام
                </span>
              )}
            </div>
            <p className="text-[11px] text-slate-600 dark:text-slate-300 mt-0.5">
              يُرسل تنبيه هادئ تلقائي للتيم مرة واحدة يومياً لكل تذكرة متأخرة حتى يتم إضافة تعليق أو إغلاقها.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <select
            value={thresholdDays}
            onChange={(e) => setThresholdDays(Number(e.target.value))}
            aria-label="المدة بدون تعليق"
            className="px-2.5 py-1.5 rounded-xl bg-white dark:bg-slate-950 border border-amber-300/70 dark:border-slate-700 text-[11px] font-bold text-slate-700 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-amber-500/40 cursor-pointer"
          >
            <option value={2}>+2 يوم</option>
            <option value={3}>+3 أيام</option>
            <option value={5}>+5 أيام</option>
            <option value={7}>+7 أيام</option>
          </select>

          <button
            type="button"
            onClick={() => handleNotifyTeam()}
            disabled={notifying === '__ALL__'}
            className="px-3 py-1.5 rounded-xl bg-amber-600 hover:bg-amber-500 text-white text-[11px] font-bold flex items-center gap-1.5 transition cursor-pointer disabled:opacity-60 shadow-xs"
          >
            <BellRing className="w-3.5 h-3.5" />
            <span>{notifying === '__ALL__' ? 'جارٍ التنبيه...' : 'تنبيه التيم الآن'}</span>
          </button>

          <button
            type="button"
            onClick={() => setExpanded((v) => !v)}
            className="px-3 py-1.5 rounded-xl bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 text-[11px] font-bold flex items-center gap-1 transition cursor-pointer"
          >
            <span>{expanded ? 'إخفاء' : 'عرض التذاكر'}</span>
            {expanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
          </button>
        </div>
      </div>

      {/* Inline Feedback Toast */}
      {feedback && (
        <div
          className={`px-4 py-2 border-t text-[11px] font-bold flex items-center gap-2 ${
            feedback.kind === 'ok'
              ? 'bg-emerald-50/90 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800/60 text-emerald-800 dark:text-emerald-200'
              : 'bg-rose-50/90 dark:bg-rose-950/40 border-rose-200 dark:border-rose-800/60 text-rose-800 dark:text-rose-200'
          }`}
        >
          <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
          <span>{feedback.text}</span>
        </div>
      )}

      {/* Collapsible Stale Tickets List */}
      {expanded && (
        <div className="border-t border-amber-200/70 dark:border-slate-800 divide-y divide-amber-100/80 dark:divide-slate-800/80 max-h-72 overflow-y-auto">
          {staleList.map(({ issue, idleDays, severity, hasComments }) => (
            <div
              key={issue.id}
              className="px-4 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 hover:bg-amber-50/70 dark:hover:bg-slate-800/50 transition"
            >
              <div className="flex items-start sm:items-center gap-2.5 min-w-0">
                <span
                  className={`w-2 h-2 rounded-full shrink-0 mt-1.5 sm:mt-0 ${
                    severity === 'danger' ? 'bg-rose-500' : 'bg-amber-500'
                  }`}
                />
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => onOpenDetails(issue)}
                      className="font-mono text-xs font-black text-sky-700 dark:text-sky-400 hover:underline cursor-pointer"
                    >
                      #{issue.id}
                    </button>
                    <span className="text-xs font-bold text-slate-900 dark:text-white truncate max-w-[200px]">
                      {issue.client}
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-bold border flex items-center gap-1 ${
                        severity === 'danger'
                          ? 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-500/15 dark:text-rose-300 dark:border-rose-500/30'
                          : 'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-500/15 dark:text-amber-300 dark:border-amber-500/30'
                      }`}
                    >
                      <Clock className="w-3 h-3" />
                      <span>
                        {hasComments ? 'آخر تعليق:' : 'بدون تعليق:'} {formatIdleDaysAr(idleDays)}
                      </span>
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                    <span className="flex items-center gap-1">
                      <User className="w-3 h-3" />
                      <span>{issue.owner || 'غير مسندة'}</span>
                    </span>
                    <span>•</span>
                    <span>{issue.status}</span>
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => handleNotifyTeam(issue.id)}
                  disabled={notifying === issue.id}
                  className="px-2.5 py-1 rounded-lg bg-amber-100 hover:bg-amber-200 dark:bg-amber-500/15 dark:hover:bg-amber-500/25 text-amber-900 dark:text-amber-200 text-[10px] font-bold transition cursor-pointer disabled:opacity-60"
                >
                  {notifying === issue.id ? 'جارٍ...' : 'تنبيه التيم'}
                </button>
                <button
                  type="button"
                  onClick={() => onOpenDetails(issue)}
                  className="px-2.5 py-1 rounded-lg bg-sky-600 hover:bg-sky-500 text-white text-[10px] font-bold flex items-center gap-1 transition cursor-pointer"
                >
                  <span>فتح ومتابعة</span>
                  <ArrowUpLeft className="w-3 h-3" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

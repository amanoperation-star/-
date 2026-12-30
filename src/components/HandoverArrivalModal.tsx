import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  ExternalLink,
  ListChecks,
  RefreshCw,
  ShieldAlert,
  UserCheck,
  X,
} from 'lucide-react';
import { AppUser } from '../types';
import { HandoverLogRecord } from '../types/handover';
import { getShiftDisplayNameAr } from '../utils/handoverSeed';
import { authFetch } from '../utils/authSession';

export interface HandoverArrivalModalProps {
  currentUser: AppUser;
  onOpenHandoverLog: () => void;
  onSelectTicketById?: (ticketId: string) => void;
}

const getDismissedKey = (userId: string, logId: string) =>
  `AMAN_HANDOVER_DISMISSED_${userId}_${logId}`;

const isAddressedToUser = (log: HandoverLogRecord, user: AppUser): boolean => {
  const toRaw = String(log.toName || '').toLowerCase();
  if (!toRaw) return false;
  const candidates = new Set<string>();
  const fullName = String(user.name || '').trim().toLowerCase();
  const username = String(user.username || '').trim().toLowerCase();
  if (fullName) {
    candidates.add(fullName);
    const firstPart = fullName.split(/\s+/)[0];
    if (firstPart && firstPart.length >= 3) candidates.add(firstPart);
  }
  if (username) {
    candidates.add(username);
    const uFirst = username.split(/[._\s-]+/)[0];
    if (uFirst && uFirst.length >= 3) candidates.add(uFirst);
  }
  const toTokens = toRaw
    .split(/\s*\/\s*|\s*,\s*|\s+/)
    .map((t) => t.trim())
    .filter(Boolean);

  for (const c of candidates) {
    if (toTokens.includes(c) || (c.length >= 4 && toRaw.includes(c))) {
      return true;
    }
  }
  return false;
};

const isCreatedByUser = (log: HandoverLogRecord, user: AppUser): boolean => {
  const creator = String(log.createdBy || '').trim().toLowerCase();
  const uname = String(user.username || '').trim().toLowerCase();
  const fname = String(user.name || '').trim().toLowerCase();
  return Boolean(creator && (creator === uname || creator === fname));
};

export const HandoverArrivalModal: React.FC<HandoverArrivalModalProps> = ({
  currentUser,
  onOpenHandoverLog,
  onSelectTicketById,
}) => {
  const [pendingList, setPendingList] = useState<HandoverLogRecord[]>([]);
  const [activeIndex, setActiveIndex] = useState(0);
  const [isOpen, setIsOpen] = useState(false);
  const [acknowledging, setAcknowledging] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const checkPendingHandovers = useCallback(async () => {
    if (!currentUser?.id) return;
    try {
      const resp = await authFetch('/api/handover/state');
      if (!resp.ok) return;
      const data = await resp.json();
      const logs: HandoverLogRecord[] = Array.isArray(data?.handoverLogs)
        ? data.handoverLogs
        : [];

      const unacknowledged = logs.filter((l) => {
        if (!l || l.status !== 'pending') return false;
        if (isCreatedByUser(l, currentUser)) return false;
        try {
          if (sessionStorage.getItem(getDismissedKey(currentUser.id, l.id)) === '1') {
            return false;
          }
        } catch {}
        return true;
      });

      // Prioritize handovers explicitly addressed to this user
      const addressedToMe = unacknowledged.filter((l) => isAddressedToUser(l, currentUser));
      const relevant = addressedToMe.length > 0 ? addressedToMe : unacknowledged.slice(0, 3);

      if (relevant.length > 0) {
        setPendingList(relevant);
        setActiveIndex(0);
        setErrorMsg(null);
        setIsOpen(true);
      } else {
        setPendingList([]);
        setIsOpen(false);
      }
    } catch {
      // Fail silently if offline
    }
  }, [currentUser]);

  useEffect(() => {
    // Small delay after login/account switch so dashboard renders smoothly behind the modal
    const timer = window.setTimeout(() => {
      checkPendingHandovers();
    }, 650);
    return () => window.clearTimeout(timer);
  }, [currentUser?.id, checkPendingHandovers]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        handleDismissAll();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  const activeLog = pendingList[activeIndex] || pendingList[0] || null;
  const isDirectlyForMe = useMemo(
    () => (activeLog ? isAddressedToUser(activeLog, currentUser) : false),
    [activeLog, currentUser]
  );

  const handleDismissCurrent = () => {
    if (!activeLog) {
      setIsOpen(false);
      return;
    }
    try {
      sessionStorage.setItem(getDismissedKey(currentUser.id, activeLog.id), '1');
    } catch {}
    const next = pendingList.filter((l) => l.id !== activeLog.id);
    if (next.length === 0) {
      setPendingList([]);
      setIsOpen(false);
    } else {
      setPendingList(next);
      setActiveIndex(Math.min(activeIndex, next.length - 1));
    }
  };

  const handleDismissAll = () => {
    pendingList.forEach((l) => {
      try {
        sessionStorage.setItem(getDismissedKey(currentUser.id, l.id), '1');
      } catch {}
    });
    setIsOpen(false);
  };

  const handleAcknowledgeAndStart = async () => {
    if (!activeLog) return;
    setAcknowledging(true);
    setErrorMsg(null);
    try {
      const resp = await authFetch(
        `/api/handover/logs/${encodeURIComponent(activeLog.id)}/acknowledge`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            acknowledgedBy: currentUser.name || currentUser.username || 'مستخدم',
          }),
        }
      );
      const data = await resp.json();
      if (!resp.ok || data.status !== 'ok') {
        throw new Error(data.error || 'تعذر تأكيد الاستلام.');
      }
      try {
        sessionStorage.setItem(getDismissedKey(currentUser.id, activeLog.id), '1');
      } catch {}
      const remaining = pendingList.filter((l) => l.id !== activeLog.id);
      if (remaining.length === 0) {
        setPendingList([]);
        setIsOpen(false);
      } else {
        setPendingList(remaining);
        setActiveIndex(Math.min(activeIndex, remaining.length - 1));
      }
    } catch (err: any) {
      setErrorMsg(err?.message || 'حدث خطأ أثناء تأكيد الاستلام.');
    } finally {
      setAcknowledging(false);
    }
  };

  if (!isOpen || !activeLog) return null;

  const dt = new Date(activeLog.createdAt);
  const formattedTime = Number.isNaN(dt.getTime())
    ? activeLog.createdAt
    : dt.toLocaleString('ar-EG', {
        weekday: 'long',
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      });

  const criticalTickets = Array.isArray(activeLog.snapshot?.criticalTickets)
    ? activeLog.snapshot.criticalTickets
    : [];

  return (
    <div
      className="fixed inset-0 z-[120] flex items-center justify-center p-4 bg-slate-950/65 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="handover-arrival-title"
      dir="rtl"
    >
      <div className="relative w-full max-w-2xl max-h-[90vh] flex flex-col rounded-3xl bg-white dark:bg-[#06243A] border border-sky-200 dark:border-cyan-400/40 shadow-[0_24px_64px_-12px_rgba(0,119,182,0.45)] overflow-hidden">
        {/* Top Accent Header */}
        <div className="relative bg-gradient-to-l from-[#005B96] via-[#0077B6] to-[#00A8C6] text-white px-6 py-5 shrink-0">
          <button
            type="button"
            onClick={handleDismissAll}
            className="absolute left-4 top-4 p-1.5 rounded-xl bg-white/15 hover:bg-white/25 text-white transition-colors cursor-pointer"
            aria-label="إغلاق"
          >
            <X className="w-4 h-4" />
          </button>

          <div className="flex items-start gap-3.5 pl-10">
            <div className="w-12 h-12 rounded-2xl bg-white/15 border border-white/25 flex items-center justify-center shrink-0">
              <ClipboardCheck className="w-6 h-6 text-white" />
            </div>
            <div className="min-w-0 space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="px-2.5 py-0.5 rounded-full bg-white/20 text-[11px] font-black tracking-wide">
                  {isDirectlyForMe ? 'تسليم موجّه لك' : 'تسليم مهام وارد'}
                </span>
                <span className="px-2.5 py-0.5 rounded-full bg-slate-950/25 text-[11px] font-bold">
                  {getShiftDisplayNameAr(activeLog.shiftType)}
                </span>
                {pendingList.length > 1 && (
                  <span className="px-2 py-0.5 rounded-full bg-amber-400 text-slate-950 text-[11px] font-black tabular-nums">
                    {activeIndex + 1} من {pendingList.length}
                  </span>
                )}
              </div>
              <h2 id="handover-arrival-title" className="text-lg md:text-xl font-black leading-snug">
                ملخص تسليم المهام لبداية فترتك، {currentUser.name?.split(/\s+/)[0] || currentUser.username}
              </h2>
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-sky-100">
                <span className="flex items-center gap-1 font-bold">
                  <UserCheck className="w-3.5 h-3.5" />
                  من: {activeLog.fromName} ← إلى: {activeLog.toName}
                </span>
                <span className="flex items-center gap-1">
                  <Clock className="w-3.5 h-3.5" />
                  {formattedTime}
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto p-5 md:p-6 space-y-4">
          {/* Snapshot KPI Strip */}
          <div className="grid grid-cols-3 sm:grid-cols-5 gap-2.5">
            {[
              { label: 'مفتوحة', value: activeLog.snapshot?.open ?? 0, tone: 'text-sky-700 dark:text-cyan-300' },
              {
                label: 'تجاوز SLA',
                value: activeLog.snapshot?.breachedSla ?? 0,
                tone:
                  (activeLog.snapshot?.breachedSla ?? 0) > 0
                    ? 'text-rose-600 dark:text-rose-400'
                    : 'text-emerald-600 dark:text-emerald-400',
              },
              {
                label: 'أزمات نشطة',
                value: activeLog.snapshot?.activeCrisis ?? 0,
                tone:
                  (activeLog.snapshot?.activeCrisis ?? 0) > 0
                    ? 'text-rose-600 dark:text-rose-400'
                    : 'text-slate-700 dark:text-slate-200',
              },
              { label: 'Jira', value: activeLog.snapshot?.openEpayJira ?? 0, tone: 'text-cyan-700 dark:text-cyan-300' },
              { label: 'CAB', value: activeLog.snapshot?.upcomingCab ?? 0, tone: 'text-indigo-700 dark:text-indigo-300' },
            ].map((kpi) => (
              <div
                key={kpi.label}
                className="rounded-2xl bg-slate-50 dark:bg-[#041C2E] border border-slate-200/80 dark:border-cyan-500/20 p-2.5 text-center"
              >
                <div className="text-[11px] font-bold text-slate-500 dark:text-slate-400">
                  {kpi.label}
                </div>
                <div className={`text-xl font-black mt-0.5 tabular-nums ${kpi.tone}`}>
                  {kpi.value}
                </div>
              </div>
            ))}
          </div>

          {/* Action Items (highlighted priority) */}
          {activeLog.actionItems && activeLog.actionItems.trim() && (
            <div className="rounded-2xl bg-emerald-50/90 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-500/35 p-4 space-y-1.5">
              <div className="text-xs font-black text-emerald-800 dark:text-emerald-300 flex items-center gap-1.5">
                <ListChecks className="w-4 h-4" />
                <span>مطلوب متابعته في فترتك</span>
              </div>
              <p className="text-sm text-slate-800 dark:text-slate-100 whitespace-pre-wrap leading-relaxed font-semibold">
                {activeLog.actionItems}
              </p>
            </div>
          )}

          {/* Handover Notes */}
          {activeLog.notes && activeLog.notes.trim() && (
            <div className="rounded-2xl bg-sky-50/80 dark:bg-[#042136] border border-sky-200 dark:border-cyan-500/25 p-4 space-y-1.5">
              <div className="text-xs font-black text-[#005B96] dark:text-cyan-300 flex items-center gap-1.5">
                <ClipboardCheck className="w-4 h-4" />
                <span>ملخص الموقف وملاحظات الفترة السابقة</span>
              </div>
              <p className="text-sm text-slate-800 dark:text-slate-100 whitespace-pre-wrap leading-relaxed">
                {activeLog.notes}
              </p>
            </div>
          )}

          {/* Critical / Breached Tickets */}
          {criticalTickets.length > 0 && (
            <div className="rounded-2xl bg-rose-50/70 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-500/30 p-4 space-y-2.5">
              <div className="text-xs font-black text-rose-800 dark:text-rose-300 flex items-center gap-1.5">
                <ShieldAlert className="w-4 h-4" />
                <span>تذاكر حرجة / متأخرة تحتاج متابعة ({criticalTickets.length})</span>
              </div>
              <div className="space-y-1.5 max-h-40 overflow-y-auto">
                {criticalTickets.map((t) => (
                  <div
                    key={t.id}
                    className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-white dark:bg-[#06243A] border border-rose-200/70 dark:border-rose-500/25 text-xs"
                  >
                    <div className="min-w-0">
                      <span className="font-black text-slate-900 dark:text-white">
                        #{t.id} — {t.client}
                      </span>
                      <span className="text-slate-500 dark:text-slate-400 mr-2">
                        [{t.priority}]
                      </span>
                      {t.breached && (
                        <span className="mr-2 px-1.5 py-0.5 rounded bg-rose-100 text-rose-700 dark:bg-rose-900/60 dark:text-rose-200 text-[10px] font-black">
                          تجاوز SLA
                        </span>
                      )}
                    </div>
                    {onSelectTicketById && (
                      <button
                        type="button"
                        onClick={() => {
                          setIsOpen(false);
                          onSelectTicketById(t.id);
                        }}
                        className="shrink-0 text-[#0077B6] dark:text-cyan-300 hover:underline font-bold flex items-center gap-1 cursor-pointer"
                      >
                        <span>فتح</span>
                        <ExternalLink className="w-3 h-3" />
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {errorMsg && (
            <div className="flex items-center gap-2 text-xs font-bold text-rose-700 dark:text-rose-300 bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-500/35 rounded-xl px-3 py-2">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}
        </div>

        {/* Footer Actions */}
        <div className="shrink-0 px-5 md:px-6 py-4 bg-slate-50 dark:bg-[#041C2E] border-t border-slate-200 dark:border-cyan-500/20 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            {pendingList.length > 1 && (
              <>
                <button
                  type="button"
                  onClick={() =>
                    setActiveIndex((prev) => (prev - 1 + pendingList.length) % pendingList.length)
                  }
                  className="p-2 rounded-xl border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-800 cursor-pointer"
                  aria-label="السابق"
                >
                  <ArrowRight className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setActiveIndex((prev) => (prev + 1) % pendingList.length)}
                  className="p-2 rounded-xl border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-800 cursor-pointer"
                  aria-label="التالي"
                >
                  <ArrowLeft className="w-4 h-4" />
                </button>
              </>
            )}

            <button
              type="button"
              onClick={handleDismissCurrent}
              className="px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-800 text-xs font-bold cursor-pointer"
            >
              تذكيري لاحقاً
            </button>

            <button
              type="button"
              onClick={() => {
                setIsOpen(false);
                onOpenHandoverLog();
              }}
              className="px-3.5 py-2 rounded-xl border border-sky-300 dark:border-cyan-500/40 text-sky-800 dark:text-cyan-200 hover:bg-sky-100 dark:hover:bg-[#0E4A70] text-xs font-bold cursor-pointer"
            >
              فتح سجل تسليم المهام
            </button>
          </div>

          <button
            type="button"
            onClick={handleAcknowledgeAndStart}
            disabled={acknowledging}
            className="px-5 py-2.5 rounded-xl bg-gradient-to-l from-emerald-600 to-teal-500 hover:from-emerald-500 hover:to-teal-400 text-white text-sm font-black shadow-md shadow-emerald-600/25 flex items-center gap-2 cursor-pointer disabled:opacity-60"
          >
            {acknowledging ? (
              <RefreshCw className="w-4 h-4 animate-spin" />
            ) : (
              <CheckCircle2 className="w-4 h-4" />
            )}
            <span>تأكيد الاستلام والبدء</span>
          </button>
        </div>
      </div>
    </div>
  );
};

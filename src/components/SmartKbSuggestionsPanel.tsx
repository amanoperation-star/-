import React, { useMemo, useState } from 'react';
import {
  BookOpen,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  Sparkles,
  Zap,
} from 'lucide-react';
import { Issue } from '../types';
import {
  buildPlaybookInsight,
  findSimilarResolvedTickets,
  formatResolutionTimeAr,
  rankCannedResponses,
  SimilarTicketSuggestion,
} from '../utils/smartKb';
import { showToast } from '../utils/toast';

interface SmartKbSuggestionsPanelProps {
  queryText: string;
  category?: string;
  serviceSystem?: string;
  issues: Issue[];
  cannedResponses?: string[];
  excludeIssueId?: string;
  mode: 'create' | 'details' | 'resolve';
  onApplySolutionText?: (text: string) => void;
  onApplyCategory?: (categoryName: string) => void;
  onOpenTicket?: (ticketId: string) => void;
}

export const SmartKbSuggestionsPanel: React.FC<SmartKbSuggestionsPanelProps> = ({
  queryText,
  category,
  serviceSystem,
  issues,
  cannedResponses = [],
  excludeIssueId,
  mode,
  onApplySolutionText,
  onApplyCategory,
  onOpenTicket,
}) => {
  const [isCollapsed, setIsCollapsed] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const allMatches = useMemo(
    () =>
      findSimilarResolvedTickets(queryText, category, issues, {
        excludeIssueId,
        serviceSystem,
        limit: 12,
      }),
    [queryText, category, serviceSystem, issues, excludeIssueId]
  );

  const similarTickets = useMemo(() => allMatches.slice(0, 3), [allMatches]);
  const insight = useMemo(() => buildPlaybookInsight(allMatches), [allMatches]);

  const suggestedCanned = useMemo(
    () => rankCannedResponses(queryText, cannedResponses, similarTickets, 3),
    [queryText, cannedResponses, similarTickets]
  );

  if (similarTickets.length === 0 && suggestedCanned.length === 0) {
    return null;
  }

  const handleCopy = async (text: string, id: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      showToast('تم نسخ الحل المقترح', 'success');
      window.setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 2000);
    } catch {
      showToast('تعذر النسخ التلقائي', 'warning');
    }
  };

  const applyButtonLabel =
    mode === 'resolve'
      ? 'اعتماد كسبب للحل'
      : mode === 'details'
      ? 'إدراج في التعليق'
      : 'إرفاق بالوصف';

  const handleApplyTicket = (item: SimilarTicketSuggestion) => {
    if (!onApplySolutionText) return;
    if (mode === 'create') {
      onApplySolutionText(
        `[مرجع حل سابق ${item.issue.id}]: ${item.bestSolution}`
      );
    } else {
      onApplySolutionText(item.bestSolution);
    }
  };

  return (
    <div className="rounded-2xl border border-emerald-200/90 dark:border-emerald-500/30 bg-emerald-50/60 dark:bg-emerald-950/25 p-3 space-y-2.5 text-xs">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <div className="w-6 h-6 rounded-lg bg-emerald-600 text-white flex items-center justify-center shrink-0">
            <BookOpen className="w-3.5 h-3.5" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 flex-wrap">
              <span className="font-extrabold text-emerald-900 dark:text-emerald-200">
                ذاكرة الحلول الذكية (Live Playbook)
              </span>
              {insight && (
                <span className="text-[10px] font-semibold text-emerald-700 dark:text-emerald-300 tabular-nums">
                  · {insight.repeatCount === 1 ? 'تكرر مرة واحدة' : `تكرر ${insight.repeatCount} مرات`}
                  {insight.avgMinutes ? ` · متوسط الحل ${formatResolutionTimeAr(insight.avgMinutes)}` : ''}
                </span>
              )}
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setIsCollapsed((v) => !v)}
          className="px-2 py-1 rounded-lg text-[11px] font-bold text-emerald-800 dark:text-emerald-300 hover:bg-emerald-100 dark:hover:bg-emerald-900/50 flex items-center gap-1 cursor-pointer shrink-0"
        >
          <span>{isCollapsed ? 'عرض' : 'إخفاء'}</span>
          {isCollapsed ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronUp className="w-3.5 h-3.5" />}
        </button>
      </div>

      {!isCollapsed && (
        <div className="space-y-2.5">
          {/* Playbook Insight Summary Banner */}
          {insight && (
            <div className="rounded-xl bg-white dark:bg-slate-900/90 border border-emerald-300/70 dark:border-emerald-500/35 px-3 py-2 text-[11px] leading-relaxed text-slate-800 dark:text-slate-100">
              <span>
                العطل ده اتكرر{' '}
                <strong className="text-emerald-700 dark:text-emerald-300 tabular-nums">
                  {insight.repeatCount === 1 ? 'مرة واحدة' : `${insight.repeatCount} مرات`}
                </strong>{' '}
                قبل كده
                {insight.avgMinutes
                  ? (
                    <>
                      ، واتحل قبل كده خلال متوسط{' '}
                      <strong className="text-emerald-700 dark:text-emerald-300 tabular-nums">
                        {formatResolutionTimeAr(insight.avgMinutes)}
                      </strong>
                    </>
                  )
                  : ''}
                {insight.lastResolvedBy ? ` بواسطة ${insight.lastResolvedBy}` : ''}.
              </span>
            </div>
          )}

          {/* Matched Resolved Tickets */}
          {similarTickets.length > 0 && (
            <div className="space-y-2">
              {similarTickets.map((item) => (
                <div
                  key={item.issue.id}
                  className="rounded-xl bg-white dark:bg-slate-900/90 border border-emerald-200/80 dark:border-emerald-700/40 p-2.5 space-y-1.5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 flex-wrap min-w-0">
                      {onOpenTicket ? (
                        <button
                          type="button"
                          onClick={() => onOpenTicket(item.issue.id)}
                          className="font-mono font-bold text-[11px] text-indigo-600 dark:text-cyan-300 hover:underline cursor-pointer"
                        >
                          {item.issue.id}
                        </button>
                      ) : (
                        <span className="font-mono font-bold text-[11px] text-indigo-600 dark:text-cyan-300">
                          {item.issue.id}
                        </span>
                      )}
                      <span className="font-bold text-slate-800 dark:text-slate-100 truncate max-w-[180px]">
                        {item.issue.client}
                      </span>
                      <span className="text-[10px] text-slate-500 dark:text-slate-400">
                        · {item.issue.type}
                      </span>
                      {item.serviceSystem && (
                        <span dir="auto" className="text-[10px] font-semibold text-sky-700 dark:text-sky-300">
                          · {item.serviceSystem}
                        </span>
                      )}
                      {item.resolutionMinutes && (
                        <span className="text-[10px] text-emerald-700 dark:text-emerald-300 font-medium tabular-nums">
                          · حُل في {formatResolutionTimeAr(item.resolutionMinutes)}
                        </span>
                      )}
                    </div>
                    <span className="font-mono text-[10px] font-bold text-emerald-700 dark:text-emerald-300 tabular-nums shrink-0">
                      تطابق {item.score}%
                    </span>
                  </div>

                  <p className="text-[11px] text-slate-700 dark:text-slate-200 leading-relaxed line-clamp-2">
                    <span className="font-bold text-emerald-700 dark:text-emerald-300">الحل المعتمد: </span>
                    {item.bestSolution}
                  </p>

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                    <span className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
                      كلمات مطابقة: {item.matchedKeywords.join('، ')}
                    </span>

                    <div className="flex items-center gap-1.5 shrink-0">
                      {mode === 'create' &&
                        onApplyCategory &&
                        item.issue.type &&
                        item.issue.type !== category && (
                          <button
                            type="button"
                            onClick={() => onApplyCategory(item.issue.type)}
                            className="px-2 py-1 rounded-lg bg-indigo-50 hover:bg-indigo-100 dark:bg-indigo-950/60 dark:hover:bg-indigo-900/60 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-700/50 text-[10px] font-bold cursor-pointer"
                          >
                            تطبيق التصنيف
                          </button>
                        )}
                      {onApplySolutionText && (
                        <button
                          type="button"
                          onClick={() => handleApplyTicket(item)}
                          className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[10px] font-bold flex items-center gap-1 cursor-pointer"
                        >
                          <Sparkles className="w-3 h-3" />
                          <span>{applyButtonLabel}</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => handleCopy(item.bestSolution, item.issue.id)}
                        className="px-2 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-[10px] font-bold flex items-center gap-1 cursor-pointer"
                      >
                        {copiedId === item.issue.id ? (
                          <Check className="w-3 h-3 text-emerald-500" />
                        ) : (
                          <Copy className="w-3 h-3" />
                        )}
                        <span>{copiedId === item.issue.id ? 'نُسخ' : 'نسخ'}</span>
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Ranked Canned Responses */}
          {suggestedCanned.length > 0 && (
            <div className="rounded-xl bg-white/85 dark:bg-slate-900/80 border border-amber-200/80 dark:border-amber-500/30 p-2.5 space-y-1.5">
              <div className="flex items-center gap-1.5 text-[11px] font-bold text-amber-800 dark:text-amber-300">
                <Zap className="w-3.5 h-3.5 text-amber-500" />
                <span>ردود جاهزة مقترحة تلقائياً لهذه المشكلة:</span>
              </div>
              <div className="space-y-1.5">
                {suggestedCanned.map((cr, idx) => (
                  <div
                    key={`${idx}-${cr.text.slice(0, 18)}`}
                    className="flex items-center justify-between gap-2 p-2 rounded-lg bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200/60 dark:border-amber-700/30"
                  >
                    <span className="text-[11px] text-slate-800 dark:text-slate-200 line-clamp-1 font-medium">
                      {cr.text}
                    </span>
                    <div className="flex items-center gap-1.5 shrink-0">
                      {onApplySolutionText && (
                        <button
                          type="button"
                          onClick={() => onApplySolutionText(cr.text)}
                          className="px-2 py-0.5 rounded-md bg-amber-600 hover:bg-amber-500 text-white text-[10px] font-bold cursor-pointer"
                        >
                          استخدام
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => handleCopy(cr.text, `canned-${idx}`)}
                        className="px-1.5 py-0.5 rounded-md bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 text-[10px] font-bold cursor-pointer"
                      >
                        {copiedId === `canned-${idx}` ? '✓' : 'نسخ'}
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};

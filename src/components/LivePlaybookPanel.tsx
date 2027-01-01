import React, { useMemo, useState } from 'react';
import { BookOpen, Search, Copy, Check, ChevronDown, ChevronUp, Clock, X } from 'lucide-react';
import { Issue } from '../types';
import {
  buildLivePlaybookCatalog,
  buildPlaybookInsight,
  findSimilarResolvedTickets,
  formatResolutionTimeAr,
} from '../utils/smartKb';
import { showToast } from '../utils/toast';

interface LivePlaybookPanelProps {
  issues: Issue[];
  onOpenDetails: (issue: Issue) => void;
  isEn?: boolean;
}

export const LivePlaybookPanel: React.FC<LivePlaybookPanelProps> = ({
  issues,
  onOpenDetails,
  isEn = false,
}) => {
  const [expanded, setExpanded] = useState(false);
  const [query, setQuery] = useState('');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const catalog = useMemo(() => buildLivePlaybookCatalog(issues), [issues]);
  const resolvedCount = useMemo(
    () => issues.filter((i) => i.status === 'Resolved' || i.status === 'Closed').length,
    [issues]
  );

  const hasQuery = query.trim().length >= 2;
  const searchMatches = useMemo(() => {
    if (!hasQuery) return [];
    return findSimilarResolvedTickets(query, undefined, issues, {
      serviceSystem: query,
      limit: 12,
    });
  }, [hasQuery, query, issues]);

  const searchInsight = useMemo(() => buildPlaybookInsight(searchMatches), [searchMatches]);

  const handleCopy = async (text: string, key: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      showToast(isEn ? 'Solution copied' : 'تم نسخ خطوات الحل', 'success');
      window.setTimeout(() => setCopiedKey((prev) => (prev === key ? null : prev)), 2000);
    } catch {
      showToast(isEn ? 'Could not copy' : 'تعذر النسخ التلقائي', 'warning');
    }
  };

  return (
    <section
      aria-label={isEn ? 'Live Solution Playbook' : 'ذاكرة الحلول الذكية'}
      className="rounded-2xl bg-white dark:bg-slate-900/95 border border-emerald-200/80 dark:border-emerald-500/25 overflow-hidden"
    >
      {/* Compact Header Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 px-4 py-3">
        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          className="flex items-center gap-2.5 text-start cursor-pointer min-w-0 flex-1"
        >
          <div className="w-8 h-8 rounded-lg bg-emerald-500/15 border border-emerald-400/30 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
            <BookOpen className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h3 className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white truncate">
                {isEn ? 'Live Solution Playbook' : 'ذاكرة الحلول الذكية'}
              </h3>
              <span aria-hidden="true" className="text-slate-300 dark:text-slate-600">
                ·
              </span>
              <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 tabular-nums">
                {isEn
                  ? `${catalog.length} solution patterns from ${resolvedCount} resolved tickets`
                  : `${catalog.length} نمط حل مبني تلقائياً من ${resolvedCount} تذكرة محلولة`}
              </span>
            </div>
          </div>
        </button>

        <div className="flex items-center gap-2 shrink-0">
          {/* Quick inline search box right on the bar */}
          <div className="relative w-52 sm:w-64">
            <Search className="w-3.5 h-3.5 absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
            <input
              type="text"
              value={query}
              onFocus={() => setExpanded(true)}
              onChange={(e) => {
                setQuery(e.target.value);
                if (!expanded) setExpanded(true);
              }}
              placeholder={isEn ? 'Type 2 words of an issue...' : 'ابحث بكلمتين عن أي عطل...'}
              className="w-full pr-8 pl-7 py-1.5 bg-slate-50 dark:bg-slate-950/70 border border-slate-200 dark:border-slate-700/80 rounded-lg text-[11px] font-medium text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-emerald-500"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                className="absolute left-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
                title={isEn ? 'Clear' : 'مسح البحث'}
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={() => setExpanded((v) => !v)}
            className="px-2.5 py-1.5 rounded-lg text-[11px] font-semibold text-emerald-700 dark:text-emerald-300 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 border border-emerald-200/80 dark:border-emerald-700/50 transition-colors flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0"
          >
            <span>{expanded ? (isEn ? 'Hide' : 'إخفاء') : isEn ? 'Browse' : 'فتح الكتالوج'}</span>
            {expanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
          </button>
        </div>
      </div>

      {/* Expandable Body */}
      {expanded && (
        <div className="px-4 pb-4 pt-3 border-t border-slate-100 dark:border-slate-800 space-y-3">
          {resolvedCount === 0 ? (
            <p className="text-xs text-slate-500 dark:text-slate-400 text-center py-4">
              {isEn
                ? 'Solutions will appear here automatically as tickets are resolved.'
                : 'بمجرد حل وإغلاق أي تذكرة، سيتم بناء كتالوج الحلول هنا تلقائياً بدون أي إدخال إضافي.'}
            </p>
          ) : hasQuery ? (
            searchMatches.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400 text-center py-4">
                {isEn
                  ? `No resolved tickets matched "${query}".`
                  : `لم يتم العثور على تذاكر محلولة مطابقة لـ «${query}».`}
              </p>
            ) : (
              <div className="space-y-3">
                {/* Headline Exact Insight Sentence */}
                {searchInsight && (
                  <div className="rounded-xl bg-emerald-50 dark:bg-emerald-950/35 border border-emerald-200 dark:border-emerald-500/30 px-3.5 py-2.5 text-xs text-slate-800 dark:text-slate-100 leading-relaxed flex flex-wrap items-center justify-between gap-2">
                    <span>
                      العطل ده اتكرر{' '}
                      <strong className="text-emerald-700 dark:text-emerald-300 tabular-nums">
                        {searchInsight.repeatCount === 1 ? 'مرة واحدة' : `${searchInsight.repeatCount} مرات`}
                      </strong>{' '}
                      قبل كده
                      {searchInsight.avgMinutes && (
                        <>
                          ، واتحل قبل كده خلال متوسط{' '}
                          <strong className="text-emerald-700 dark:text-emerald-300 tabular-nums">
                            {formatResolutionTimeAr(searchInsight.avgMinutes)}
                          </strong>
                        </>
                      )}
                      {searchInsight.lastResolvedBy ? ` بواسطة ${searchInsight.lastResolvedBy}` : ''}.
                    </span>
                    <button
                      type="button"
                      onClick={() => handleCopy(searchInsight.bestSolution, 'insight')}
                      className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-semibold flex items-center gap-1 cursor-pointer shrink-0"
                    >
                      {copiedKey === 'insight' ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                      <span>{copiedKey === 'insight' ? 'تم النسخ' : 'نسخ أفضل حل'}</span>
                    </button>
                  </div>
                )}

                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5">
                  {searchMatches.slice(0, 6).map((m) => (
                    <div
                      key={m.issue.id}
                      className="rounded-xl bg-slate-50/70 dark:bg-slate-950/55 border border-slate-200 dark:border-slate-800 p-3 flex flex-col justify-between gap-2"
                    >
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between gap-2 text-[11px]">
                          <button
                            type="button"
                            onClick={() => onOpenDetails(m.issue)}
                            className="font-mono font-bold text-sky-600 dark:text-sky-400 hover:underline cursor-pointer"
                          >
                            {m.issue.id}
                          </button>
                          <span className="font-mono text-emerald-700 dark:text-emerald-300 font-semibold tabular-nums">
                            {m.score}%
                          </span>
                        </div>
                        {m.serviceSystem && (
                          <div dir="auto" className="text-[11px] font-semibold text-slate-700 dark:text-slate-200 truncate">
                            {m.serviceSystem}
                          </div>
                        )}
                        <p className="text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed line-clamp-3">
                          {m.bestSolution}
                        </p>
                      </div>

                      <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-200/70 dark:border-slate-800 text-[10px]">
                        <span className="flex items-center gap-1 text-slate-500 dark:text-slate-400 tabular-nums">
                          <Clock className="w-3 h-3 shrink-0" />
                          <span>{formatResolutionTimeAr(m.resolutionMinutes)}</span>
                        </span>
                        <button
                          type="button"
                          onClick={() => handleCopy(m.bestSolution, m.issue.id)}
                          className="font-semibold text-emerald-700 dark:text-emerald-300 hover:underline cursor-pointer flex items-center gap-1"
                        >
                          {copiedKey === m.issue.id ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                          <span>{copiedKey === m.issue.id ? 'نُسخ' : 'نسخ'}</span>
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )
          ) : (
            /* Default Auto-Built Catalog Grid */
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-2.5">
              {catalog.slice(0, 6).map((entry) => (
                <div
                  key={entry.key}
                  className="rounded-xl bg-slate-50/70 dark:bg-slate-950/55 border border-slate-200 dark:border-slate-800 p-3 flex flex-col justify-between gap-2"
                >
                  <div className="space-y-1.5">
                    <div className="flex items-start justify-between gap-2">
                      <h4
                        dir="auto"
                        className="text-xs font-bold text-slate-900 dark:text-white truncate"
                        title={entry.title}
                      >
                        {entry.title}
                      </h4>
                      <span className="text-[10px] font-semibold text-emerald-700 dark:text-emerald-300 tabular-nums shrink-0">
                        {entry.repeatCount === 1 ? 'مرة' : `${entry.repeatCount} مرات`}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed line-clamp-2">
                      {entry.bestSolution}
                    </p>
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-200/70 dark:border-slate-800 text-[10px]">
                    <div className="flex items-center gap-2 text-slate-500 dark:text-slate-400 tabular-nums min-w-0">
                      <span className="flex items-center gap-1 shrink-0">
                        <Clock className="w-3 h-3 shrink-0" />
                        <span>متوسط {formatResolutionTimeAr(entry.avgMinutes)}</span>
                      </span>
                      <span aria-hidden="true">·</span>
                      <button
                        type="button"
                        onClick={() => onOpenDetails(entry.tickets[0].issue)}
                        className="font-mono font-semibold text-sky-600 dark:text-sky-400 hover:underline cursor-pointer truncate"
                      >
                        {entry.tickets[0].issue.id}
                      </button>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleCopy(entry.bestSolution, entry.key)}
                      className="font-semibold text-emerald-700 dark:text-emerald-300 hover:underline cursor-pointer flex items-center gap-1 shrink-0"
                    >
                      {copiedKey === entry.key ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                      <span>{copiedKey === entry.key ? 'نُسخ' : 'نسخ'}</span>
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </section>
  );
};

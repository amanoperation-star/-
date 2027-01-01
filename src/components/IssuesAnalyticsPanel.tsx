import React, { useMemo, useState } from 'react';
import { BarChart3, Layers, ChevronDown, ChevronUp, RotateCcw } from 'lucide-react';
import { Issue, IssueStatus } from '../types';

interface IssuesAnalyticsPanelProps {
  issues: Issue[];
  isEn?: boolean;
  activeStatus: string;
  activeService: string;
  activeCategory: string;
  onSelectStatus: (status: string) => void;
  onSelectService: (service: string) => void;
  onSelectCategory: (category: string) => void;
  onSelectExternalWaiting: () => void;
}

const STORAGE_COLLAPSE_KEY = 'DIRECT_TICKETS_ANALYTICS_COLLAPSED_V1';

const resolveIssueService = (issue: Issue): string => {
  const direct = (issue.serviceSystem || '').trim();
  if (direct && direct !== 'غير محدد') return direct;
  const tl = Array.isArray(issue.timeline) ? issue.timeline : [];
  for (let i = 0; i < tl.length; i += 1) {
    const ev = tl[i];
    if (ev?.title === 'تحديد الخدمة / النظام' && ev.details) {
      const val = ev.details.trim();
      if (val && val !== 'غير محدد') return val;
    }
  }
  return '';
};

const STATUS_META: {
  key: IssueStatus;
  labelAr: string;
  labelEn: string;
  barClass: string;
  activeRing: string;
  textClass: string;
}[] = [
  {
    key: 'Open',
    labelAr: 'مفتوحة',
    labelEn: 'Open',
    barClass: 'bg-gradient-to-t from-rose-600 to-rose-400',
    activeRing: 'ring-2 ring-rose-400/70 ring-offset-2 ring-offset-white dark:ring-offset-slate-900',
    textClass: 'text-rose-600 dark:text-rose-400',
  },
  {
    key: 'In Progress',
    labelAr: 'قيد المعالجة',
    labelEn: 'In Progress',
    barClass: 'bg-gradient-to-t from-indigo-600 to-sky-400',
    activeRing: 'ring-2 ring-sky-400/70 ring-offset-2 ring-offset-white dark:ring-offset-slate-900',
    textClass: 'text-indigo-600 dark:text-sky-400',
  },
  {
    key: 'Pending',
    labelAr: 'معلّقة',
    labelEn: 'Pending',
    barClass: 'bg-gradient-to-t from-amber-600 to-amber-400',
    activeRing: 'ring-2 ring-amber-400/70 ring-offset-2 ring-offset-white dark:ring-offset-slate-900',
    textClass: 'text-amber-600 dark:text-amber-400',
  },
  {
    key: 'Resolved',
    labelAr: 'تم الحل',
    labelEn: 'Resolved',
    barClass: 'bg-gradient-to-t from-emerald-600 to-emerald-400',
    activeRing: 'ring-2 ring-emerald-400/70 ring-offset-2 ring-offset-white dark:ring-offset-slate-900',
    textClass: 'text-emerald-600 dark:text-emerald-400',
  },
  {
    key: 'Closed',
    labelAr: 'مغلقة',
    labelEn: 'Closed',
    barClass: 'bg-gradient-to-t from-slate-600 to-slate-400',
    activeRing: 'ring-2 ring-slate-400/70 ring-offset-2 ring-offset-white dark:ring-offset-slate-900',
    textClass: 'text-slate-600 dark:text-slate-300',
  },
];

const getNiceIntegerTicks = (maxVal: number): number[] => {
  if (maxVal <= 0) return [0, 1];
  if (maxVal === 1) return [0, 1];
  if (maxVal === 2) return [0, 1, 2];
  if (maxVal === 3) return [0, 1, 2, 3];
  if (maxVal === 4) return [0, 2, 4];
  const step = Math.ceil(maxVal / 4);
  const top = step * 4;
  return [0, step, step * 2, step * 3, top];
};

export const IssuesAnalyticsPanel: React.FC<IssuesAnalyticsPanelProps> = ({
  issues,
  isEn = false,
  activeStatus,
  activeService,
  activeCategory,
  onSelectStatus,
  onSelectService,
  onSelectCategory,
  onSelectExternalWaiting,
}) => {
  const [collapsed, setCollapsed] = useState<boolean>(() => {
    try {
      return localStorage.getItem(STORAGE_COLLAPSE_KEY) === '1';
    } catch {
      return false;
    }
  });
  const [showAllSystems, setShowAllSystems] = useState(false);

  const serviceStats = useMemo(() => {
    const counts = new Map<string, number>();
    let taggedCount = 0;
    for (const issue of issues) {
      const srv = resolveIssueService(issue);
      if (srv) {
        taggedCount += 1;
        counts.set(srv, (counts.get(srv) || 0) + 1);
      }
    }
    const items = Array.from(counts.entries())
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
    return { items, taggedCount };
  }, [issues]);

  const categoryStats = useMemo(() => {
    const counts = new Map<string, number>();
    for (const issue of issues) {
      const cat = (issue.type || '').trim() || (isEn ? 'Uncategorized' : 'غير مصنّف');
      counts.set(cat, (counts.get(cat) || 0) + 1);
    }
    return Array.from(counts.entries())
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
  }, [issues, isEn]);

  const [impactMode, setImpactMode] = useState<'service' | 'category'>(() =>
    serviceStats.items.length > 0 ? 'service' : 'category'
  );

  // If user just tagged the first service system while empty, keep choice explicit unless toggled
  const effectiveMode: 'service' | 'category' = impactMode;
  const activeImpactItems = effectiveMode === 'service' ? serviceStats.items : categoryStats;
  const visibleImpactItems = showAllSystems ? activeImpactItems : activeImpactItems.slice(0, 5);
  const maxImpactCount = activeImpactItems[0]?.count || 1;
  const impactTotal = effectiveMode === 'service' ? serviceStats.taggedCount : issues.length;

  const statusCounts = useMemo(() => {
    const map: Record<IssueStatus, number> = {
      Open: 0,
      'In Progress': 0,
      Pending: 0,
      Resolved: 0,
      Closed: 0,
    };
    let externalActiveCount = 0;
    for (const issue of issues) {
      if (issue.status in map) {
        map[issue.status] += 1;
      }
      if (issue.isExternalOwner && issue.status !== 'Resolved' && issue.status !== 'Closed') {
        externalActiveCount += 1;
      }
    }
    const maxCount = Math.max(...Object.values(map), 0);
    return { map, maxCount, externalActiveCount };
  }, [issues]);

  const yTicks = useMemo(() => getNiceIntegerTicks(statusCounts.maxCount), [statusCounts.maxCount]);
  const chartCeiling = yTicks[yTicks.length - 1] || 1;

  const toggleCollapse = () => {
    setCollapsed((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(STORAGE_COLLAPSE_KEY, next ? '1' : '0');
      } catch {}
      return next;
    });
  };

  const hasChartFilter =
    (activeStatus !== 'ALL' && activeStatus !== 'Breached') ||
    activeService !== 'ALL' ||
    activeCategory !== 'ALL';

  const handleResetChartFilters = () => {
    onSelectStatus('ALL');
    onSelectService('ALL');
    onSelectCategory('ALL');
  };

  const totalIssues = issues.length;

  return (
    <section
      aria-label={isEn ? 'Direct Tickets Analytics' : 'تحليلات بلاغات العملاء المباشرة'}
      className="space-y-3"
    >
      {/* Compact Analytics Bar Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-1">
        <div className="flex items-center gap-2 text-xs">
          <BarChart3 className="w-4 h-4 text-sky-600 dark:text-sky-400 shrink-0" />
          <h3 className="font-bold text-slate-900 dark:text-white">
            {isEn ? 'Direct Tickets Snapshot' : 'ملخص وتحليلات البلاغات المباشرة'}
          </h3>
          <span aria-hidden="true" className="text-slate-300 dark:text-slate-600">
            ·
          </span>
          <span className="text-slate-500 dark:text-slate-400 tabular-nums">
            {isEn ? `${totalIssues} total` : `${totalIssues} تذكرة`}
          </span>
        </div>

        <div className="flex items-center gap-2">
          {hasChartFilter && (
            <button
              type="button"
              onClick={handleResetChartFilters}
              className="px-2.5 py-1 rounded-lg text-[11px] font-semibold text-sky-700 dark:text-sky-300 hover:bg-sky-50 dark:hover:bg-sky-950/50 transition-colors flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0"
            >
              <RotateCcw className="w-3 h-3" />
              <span>{isEn ? 'Clear chart filter' : 'إلغاء التصفية'}</span>
            </button>
          )}
          <button
            type="button"
            onClick={toggleCollapse}
            className="px-2.5 py-1 rounded-lg text-[11px] font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-700/80 transition-colors flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0"
          >
            <span>{collapsed ? (isEn ? 'Show Charts' : 'عرض التحليلات') : isEn ? 'Hide Charts' : 'إخفاء'}</span>
            {collapsed ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronUp className="w-3.5 h-3.5" />}
          </button>
        </div>
      </div>

      {!collapsed && (
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
          {/* ============================================================== */}
          {/* Card 1: Top Affected Systems & Services (Horizontal Ranked Bars) */}
          {/* ============================================================== */}
          <div className="rounded-2xl bg-white dark:bg-slate-900/95 border border-slate-200 dark:border-slate-800 p-5 flex flex-col min-h-[270px]">
            <div className="flex flex-wrap items-start justify-between gap-2 pb-3.5 border-b border-slate-100 dark:border-slate-800">
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <Layers className="w-4 h-4 text-sky-600 dark:text-cyan-400 shrink-0" />
                  <h4 className="font-bold text-sm text-slate-900 dark:text-white truncate">
                    {isEn ? 'Top Affected Systems & Services' : 'أبرز الأنظمة والخدمات تأثراً'}
                  </h4>
                </div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
                  {effectiveMode === 'service'
                    ? isEn
                      ? `Based on ${serviceStats.taggedCount} tickets with a system assigned`
                      : `مبني على ${serviceStats.taggedCount} تذكرة محددة الخدمة / النظام · اضغط للتصفية`
                    : isEn
                    ? `Grouped by category across ${issues.length} tickets`
                    : `حسب التصنيف الرئيسي عبر ${issues.length} تذكرة · اضغط للتصفية`}
                </p>
              </div>

              {/* Clean Segmented Switch: الأنظمة / التصنيفات */}
              <div className="inline-flex items-center p-0.5 rounded-lg bg-slate-100 dark:bg-slate-800/90 border border-slate-200/80 dark:border-slate-700/70 text-[11px] shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    setImpactMode('service');
                    setShowAllSystems(false);
                  }}
                  className={`px-2.5 py-1 rounded-md font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                    effectiveMode === 'service'
                      ? 'bg-white dark:bg-slate-950 text-sky-700 dark:text-sky-300 shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {isEn ? 'Systems' : 'الأنظمة'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setImpactMode('category');
                    setShowAllSystems(false);
                  }}
                  className={`px-2.5 py-1 rounded-md font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                    effectiveMode === 'category'
                      ? 'bg-white dark:bg-slate-950 text-sky-700 dark:text-sky-300 shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {isEn ? 'Categories' : 'التصنيفات'}
                </button>
              </div>
            </div>

            {visibleImpactItems.length === 0 ? (
              <div className="flex-1 flex flex-col items-center justify-center text-center py-8 px-4 gap-2">
                <p className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                  {isEn
                    ? 'No tickets have a Service / System assigned yet.'
                    : 'لا توجد تذاكر محدد لها «الخدمة / النظام» بعد.'}
                </p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 max-w-xs leading-relaxed">
                  {isEn
                    ? 'Assign a service when opening or updating a ticket to see impact ranking here.'
                    : 'حدد حقل «الخدمة / النظام» عند فتح أي تذكرة أو تحديثها ليظهر ترتيب الأنظمة الأكثر تأثراً هنا.'}
                </p>
                {categoryStats.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setImpactMode('category')}
                    className="mt-1 px-3 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-500 text-white text-[11px] font-semibold transition-colors cursor-pointer"
                  >
                    {isEn ? 'View by Category instead' : 'عرض التوزيع حسب التصنيف حالياً'}
                  </button>
                )}
              </div>
            ) : (
              <div className="flex-1 flex flex-col justify-between pt-4 gap-3">
                <div className="space-y-3">
                  {visibleImpactItems.map((item, idx) => {
                    const isSelected =
                      effectiveMode === 'service'
                        ? activeService === item.name
                        : activeCategory === item.name;
                    const widthPct = Math.max(8, Math.round((item.count / maxImpactCount) * 100));
                    const sharePct = impactTotal > 0 ? Math.round((item.count / impactTotal) * 100) : 0;

                    return (
                      <button
                        key={`${effectiveMode}-${item.name}`}
                        type="button"
                        onClick={() => {
                          if (effectiveMode === 'service') {
                            onSelectCategory('ALL');
                            onSelectService(activeService === item.name ? 'ALL' : item.name);
                          } else {
                            onSelectService('ALL');
                            onSelectCategory(activeCategory === item.name ? 'ALL' : item.name);
                          }
                        }}
                        className={`w-full text-start group rounded-lg transition-colors px-2 py-1.5 -mx-2 cursor-pointer ${
                          isSelected
                            ? 'bg-sky-50 dark:bg-sky-950/45 ring-1 ring-sky-400/50'
                            : 'hover:bg-slate-50 dark:hover:bg-slate-800/50'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-3 mb-1.5">
                          <div className="flex items-center gap-2 min-w-0">
                            <span className="text-[11px] font-mono tabular-nums text-slate-400 dark:text-slate-500 w-4 shrink-0">
                              {idx + 1}.
                            </span>
                            <span
                              dir="auto"
                              title={item.name}
                              className={`text-xs font-semibold truncate ${
                                isSelected
                                  ? 'text-sky-700 dark:text-sky-300'
                                  : 'text-slate-800 dark:text-slate-100 group-hover:text-sky-700 dark:group-hover:text-sky-300'
                              }`}
                            >
                              {item.name}
                            </span>
                          </div>
                          <div className="flex items-center gap-1.5 text-[11px] shrink-0 tabular-nums">
                            <span className="font-bold text-slate-900 dark:text-white">{item.count}</span>
                            <span className="text-slate-400 dark:text-slate-500">·</span>
                            <span className="text-slate-500 dark:text-slate-400 font-mono w-8 text-end">
                              {sharePct}%
                            </span>
                          </div>
                        </div>

                        <div className="h-2.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                          <div
                            className={`h-full rounded-full transition-all duration-300 ${
                              isSelected
                                ? 'bg-gradient-to-l from-sky-400 to-blue-600'
                                : 'bg-gradient-to-l from-cyan-400 to-sky-500 group-hover:from-cyan-300 group-hover:to-sky-400'
                            }`}
                            style={{ width: `${widthPct}%` }}
                          />
                        </div>
                      </button>
                    );
                  })}
                </div>

                {activeImpactItems.length > 5 && (
                  <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-[11px]">
                    <span className="text-slate-500 dark:text-slate-400 tabular-nums">
                      {showAllSystems
                        ? isEn
                          ? `Showing all ${activeImpactItems.length}`
                          : `عرض الكل (${activeImpactItems.length})`
                        : isEn
                        ? `Showing top 5 of ${activeImpactItems.length}`
                        : `عرض أعلى 5 من أصل ${activeImpactItems.length}`}
                    </span>
                    <button
                      type="button"
                      onClick={() => setShowAllSystems((prev) => !prev)}
                      className="font-semibold text-sky-600 dark:text-sky-400 hover:underline cursor-pointer"
                    >
                      {showAllSystems ? (isEn ? 'Show less' : 'عرض أقل') : isEn ? 'Show all' : 'عرض الكل'}
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* ============================================================== */}
          {/* Card 2: Status Distribution (Crisp Vertical Columns, Int Axis) */}
          {/* ============================================================== */}
          <div className="rounded-2xl bg-white dark:bg-slate-900/95 border border-slate-200 dark:border-slate-800 p-5 flex flex-col min-h-[270px]">
            <div className="flex flex-wrap items-start justify-between gap-2 pb-3.5 border-b border-slate-100 dark:border-slate-800">
              <div>
                <div className="flex items-center gap-2">
                  <BarChart3 className="w-4 h-4 text-indigo-600 dark:text-indigo-400 shrink-0" />
                  <h4 className="font-bold text-sm text-slate-900 dark:text-white">
                    {isEn ? 'Tickets by Status' : 'توزيع التذاكر حسب الحالة'}
                  </h4>
                </div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                  {isEn
                    ? 'Click any bar to filter the table below'
                    : 'توزيع فوري حسب حالة كل تذكرة · اضغط على العمود للتصفية'}
                </p>
              </div>

              {statusCounts.externalActiveCount > 0 && (
                <button
                  type="button"
                  onClick={onSelectExternalWaiting}
                  className="text-[11px] font-semibold text-indigo-600 dark:text-sky-400 hover:underline tabular-nums cursor-pointer whitespace-nowrap"
                >
                  {isEn
                    ? `${statusCounts.externalActiveCount} waiting on external party`
                    : `${statusCounts.externalActiveCount} بانتظار طرف خارجي`}
                </button>
              )}
            </div>

            {totalIssues === 0 ? (
              <div className="flex-1 flex items-center justify-center text-xs text-slate-500 dark:text-slate-400 py-8">
                {isEn ? 'No tickets available to chart yet.' : 'لا توجد تذاكر لعرض التوزيع حالياً.'}
              </div>
            ) : (
              <div className="flex-1 flex flex-col justify-end pt-5">
                <div className="relative h-44 flex items-stretch gap-3">
                  {/* Integer Y-Axis Labels */}
                  <div className="flex flex-col-reverse justify-between pb-8 text-[10px] font-mono tabular-nums text-slate-400 dark:text-slate-500 w-6 text-end shrink-0 select-none">
                    {yTicks.map((tick) => (
                      <span key={tick} className="leading-none">
                        {tick}
                      </span>
                    ))}
                  </div>

                  {/* Chart Grid + Bars */}
                  <div className="relative flex-1 flex flex-col">
                    {/* Horizontal Hairline Gridlines */}
                    <div className="relative flex-1">
                      <div className="absolute inset-0 flex flex-col-reverse justify-between pointer-events-none">
                        {yTicks.map((tick, idx) => (
                          <div
                            key={tick}
                            className={`w-full border-t ${
                              idx === 0
                                ? 'border-slate-300 dark:border-slate-700'
                                : 'border-dashed border-slate-200/80 dark:border-slate-800'
                            }`}
                          />
                        ))}
                      </div>

                      {/* Vertical Bars */}
                      <div className="relative z-10 h-full grid grid-cols-5 gap-2 sm:gap-4 items-end px-1 sm:px-3">
                        {STATUS_META.map((st) => {
                          const count = statusCounts.map[st.key];
                          const pct = totalIssues > 0 ? Math.round((count / totalIssues) * 100) : 0;
                          const heightPct = count === 0 ? 0 : Math.max(8, Math.round((count / chartCeiling) * 100));
                          const isSelected = activeStatus === st.key;

                          return (
                            <button
                              key={st.key}
                              type="button"
                              onClick={() => onSelectStatus(activeStatus === st.key ? 'ALL' : st.key)}
                              title={`${isEn ? st.labelEn : st.labelAr}: ${count} (${pct}%)`}
                              className="h-full flex flex-col justify-end items-center group cursor-pointer focus-visible:outline-none"
                            >
                              <div className="mb-1.5 text-center leading-none tabular-nums">
                                <span
                                  className={`text-xs font-bold block ${
                                    isSelected
                                      ? st.textClass
                                      : count > 0
                                      ? 'text-slate-800 dark:text-slate-100'
                                      : 'text-slate-300 dark:text-slate-600'
                                  }`}
                                >
                                  {count}
                                </span>
                                {count > 0 && (
                                  <span className="text-[10px] text-slate-400 dark:text-slate-500 font-mono">
                                    {pct}%
                                  </span>
                                )}
                              </div>

                              <div
                                className={`w-full max-w-[54px] rounded-t-lg transition-all duration-300 ${
                                  count === 0
                                    ? 'h-1 bg-slate-200 dark:bg-slate-800'
                                    : `${st.barClass} group-hover:opacity-90`
                                } ${isSelected ? st.activeRing : ''}`}
                                style={count > 0 ? { height: `${heightPct}%` } : undefined}
                              />
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* X-Axis Labels */}
                    <div className="grid grid-cols-5 gap-2 sm:gap-4 px-1 sm:px-3 pt-2.5 h-8">
                      {STATUS_META.map((st) => {
                        const isSelected = activeStatus === st.key;
                        return (
                          <button
                            key={`lbl-${st.key}`}
                            type="button"
                            onClick={() => onSelectStatus(activeStatus === st.key ? 'ALL' : st.key)}
                            className={`text-[11px] font-semibold truncate text-center cursor-pointer transition-colors ${
                              isSelected
                                ? st.textClass
                                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                            }`}
                          >
                            {isEn ? st.labelEn : st.labelAr}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </section>
  );
};

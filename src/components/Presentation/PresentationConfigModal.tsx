import React, { useState, useMemo } from 'react';
import { X, Calendar, Layers, Filter, Presentation, Check, AlertCircle } from 'lucide-react';
import { ManagedIssue, IssueMgmtStatus } from '../../types/issueMgmt';
import {
  PresentationConfig,
  PresentationPeriodPreset,
  PresentationSectionId,
  PresentationType,
} from '../../types/presentation';
import {
  ALL_ISSUE_STATUSES,
  ALL_PRESENTATION_SECTIONS,
  computeDateRangeForPreset,
  filterIssuesForPresentation,
  getSectionsForPresetType,
} from '../../utils/presentationGenerator';
import { useLanguage } from '../../context/LanguageContext';

interface PresentationConfigModalProps {
  isOpen: boolean;
  onClose: () => void;
  issues: ManagedIssue[];
  onGenerate: (config: PresentationConfig, matchedIssues: ManagedIssue[]) => void;
}

export const PresentationConfigModal: React.FC<PresentationConfigModalProps> = ({
  isOpen,
  onClose,
  issues,
  onGenerate,
}) => {
  const { language } = useLanguage();
  const isEn = language === 'en';

  const defaultRange = useMemo(() => computeDateRangeForPreset('current_month'), []);

  const [title, setTitle] = useState('Operations Review');
  const [periodPreset, setPeriodPreset] = useState<PresentationPeriodPreset>('current_month');
  const [startDate, setStartDate] = useState(defaultRange.startDate);
  const [endDate, setEndDate] = useState(defaultRange.endDate);
  const [reportingPeriodLabel, setReportingPeriodLabel] = useState(defaultRange.label);

  const [presentationType, setPresentationType] = useState<PresentationType>('detailed_review');
  const [scopeMode, setScopeMode] = useState<'all' | 'critical_only'>('all');
  const [detailMode, setDetailMode] = useState<'detailed' | 'executive'>('detailed');

  const [selectedStatuses, setSelectedStatuses] = useState<IssueMgmtStatus[]>([]);
  const [selectedServices, setSelectedServices] = useState<string[]>([]);
  const [selectedHandlers, setSelectedHandlers] = useState<string[]>([]);
  const [includedSections, setIncludedSections] = useState<PresentationSectionId[]>(() =>
    getSectionsForPresetType('detailed_review')
  );
  const [ignoreDateBounds, setIgnoreDateBounds] = useState<boolean>(false);

  const uniqueServices = useMemo(
    () => Array.from(new Set(issues.map((i) => i.serviceName).filter(Boolean))),
    [issues]
  );
  const uniqueHandlers = useMemo(
    () => Array.from(new Set(issues.map((i) => i.lastHandler).filter(Boolean))),
    [issues]
  );

  const currentConfig: PresentationConfig = {
    title,
    periodPreset,
    reportingPeriodLabel,
    startDate: ignoreDateBounds ? '' : startDate,
    endDate: ignoreDateBounds ? '' : endDate,
    presentationType,
    selectedStatuses,
    selectedServices,
    selectedHandlers,
    scopeMode,
    detailMode,
    includedSections,
  };

  const matchedIssues = useMemo(
    () => filterIssuesForPresentation(issues, currentConfig),
    [issues, currentConfig]
  );

  if (!isOpen) return null;

  const handlePresetChange = (preset: PresentationPeriodPreset) => {
    setPeriodPreset(preset);
    const range = computeDateRangeForPreset(preset);
    setStartDate(range.startDate);
    setEndDate(range.endDate);
    setReportingPeriodLabel(range.label);
    setIgnoreDateBounds(false);
  };

  const handleTypeChange = (t: PresentationType) => {
    setPresentationType(t);
    setDetailMode(t === 'executive_summary' ? 'executive' : 'detailed');
    if (t !== 'custom') {
      setIncludedSections(getSectionsForPresetType(t));
    }
  };

  const toggleStatus = (st: IssueMgmtStatus) => {
    setSelectedStatuses((prev) =>
      prev.includes(st) ? prev.filter((x) => x !== st) : [...prev, st]
    );
  };

  const toggleService = (srv: string) => {
    setSelectedServices((prev) =>
      prev.includes(srv) ? prev.filter((x) => x !== srv) : [...prev, srv]
    );
  };

  const toggleHandler = (h: string) => {
    setSelectedHandlers((prev) =>
      prev.includes(h) ? prev.filter((x) => x !== h) : [...prev, h]
    );
  };

  const toggleSection = (secId: PresentationSectionId) => {
    setPresentationType('custom');
    setIncludedSections((prev) =>
      prev.includes(secId) ? prev.filter((x) => x !== secId) : [...prev, secId]
    );
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (includedSections.length === 0) return;
    onGenerate(currentConfig, matchedIssues);
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-slate-900 border border-slate-800 rounded-2xl w-full max-w-5xl shadow-2xl overflow-hidden flex flex-col max-h-[92vh]">
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-800 flex items-center justify-between bg-slate-950/60">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-[#062A46] border border-[#00AEC7]/40 flex items-center justify-center text-[#00AEC7]">
              <Presentation className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-white">
                {isEn ? 'Generate Operations Review Presentation' : 'إعدادات إنشاء العرض التقديمي (Operations Review)'}
              </h3>
              <p className="text-xs text-slate-400">
                {isEn
                  ? 'Master Template: AMAN Operations Review 16:9 · Live Data Driven'
                  : 'القالب الرسمي المعتمد: AMAN Operations Review 16:9 · مرتبط بالبيانات الفعلية'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 flex items-center justify-center cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 overflow-y-auto space-y-6 flex-1 text-xs">
          {/* Row 1: Title & Reporting Period */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="space-y-4">
              <div>
                <label className="block font-bold text-slate-200 mb-1.5">
                  {isEn ? 'Presentation Title' : 'عنوان العرض التقديمي'}
                </label>
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2.5 text-white focus:outline-none focus:ring-2 focus:ring-[#00AEC7]"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-200 mb-1.5 flex items-center gap-1.5">
                  <Calendar className="w-3.5 h-3.5 text-[#00AEC7]" />
                  <span>{isEn ? 'Reporting Period' : 'فترة التقرير (Reporting Period)'}</span>
                </label>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 mb-3">
                  {(
                    [
                      { id: 'current_month', en: 'Current Month', ar: 'الشهر الحالي' },
                      { id: 'previous_month', en: 'Previous Month', ar: 'الشهر السابق' },
                      { id: 'last_7_days', en: 'Last 7 Days', ar: 'آخر 7 أيام' },
                      { id: 'last_30_days', en: 'Last 30 Days', ar: 'آخر 30 يوماً' },
                      { id: 'custom', en: 'Custom Range', ar: 'فترة مخصصة' },
                    ] as { id: PresentationPeriodPreset; en: string; ar: string }[]
                  ).map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => handlePresetChange(p.id)}
                      className={`px-3 py-2 rounded-lg font-bold border transition text-center whitespace-nowrap cursor-pointer ${
                        periodPreset === p.id
                          ? 'bg-[#062A46] border-[#00AEC7] text-[#00AEC7]'
                          : 'bg-slate-950 border-slate-800 text-slate-300 hover:border-slate-700'
                      }`}
                    >
                      {isEn ? p.en : p.ar}
                    </button>
                  ))}
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] text-slate-400 mb-1">
                      {isEn ? 'Start Date' : 'تاريخ البداية'}
                    </label>
                    <input
                      type="date"
                      value={startDate}
                      disabled={ignoreDateBounds}
                      onChange={(e) => {
                        setStartDate(e.target.value);
                        setPeriodPreset('custom');
                        setReportingPeriodLabel(`${e.target.value} to ${endDate}`);
                      }}
                      className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-white font-mono disabled:opacity-40"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-slate-400 mb-1">
                      {isEn ? 'End Date' : 'تاريخ النهاية'}
                    </label>
                    <input
                      type="date"
                      value={endDate}
                      disabled={ignoreDateBounds}
                      onChange={(e) => {
                        setEndDate(e.target.value);
                        setPeriodPreset('custom');
                        setReportingPeriodLabel(`${startDate} to ${e.target.value}`);
                      }}
                      className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-white font-mono disabled:opacity-40"
                    />
                  </div>
                </div>

                <div className="mt-2.5 flex items-center justify-between gap-3">
                  <input
                    type="text"
                    value={reportingPeriodLabel}
                    onChange={(e) => setReportingPeriodLabel(e.target.value)}
                    placeholder="Reporting Period Label"
                    className="flex-1 bg-slate-950 border border-slate-800 rounded-xl px-3 py-1.5 text-slate-200 text-[11px]"
                  />
                  <label className="flex items-center gap-1.5 text-[11px] text-slate-300 cursor-pointer shrink-0">
                    <input
                      type="checkbox"
                      checked={ignoreDateBounds}
                      onChange={(e) => setIgnoreDateBounds(e.target.checked)}
                      className="accent-[#00AEC7]"
                    />
                    <span>{isEn ? 'All Dates' : 'شامل كل التواريخ'}</span>
                  </label>
                </div>
              </div>
            </div>

            {/* Right Column: Presentation Type & Scope */}
            <div className="space-y-4">
              <div>
                <label className="block font-bold text-slate-200 mb-1.5 flex items-center gap-1.5">
                  <Layers className="w-3.5 h-3.5 text-[#00AEC7]" />
                  <span>{isEn ? 'Presentation Type' : 'نوع العرض التقديمي'}</span>
                </label>
                <div className="grid grid-cols-2 gap-2">
                  {(
                    [
                      { id: 'executive_summary', en: 'Executive Summary', ar: 'ملخص تنفيذي (Executive)' },
                      { id: 'detailed_review', en: 'Detailed Operations Review', ar: 'مراجعة تشغيلية تفصيلية' },
                      { id: 'full_analysis', en: 'Full Analysis', ar: 'تحليل شامل كامل (Full)' },
                      { id: 'custom', en: 'Custom Presentation', ar: 'عرض مخصص (Custom)' },
                    ] as { id: PresentationType; en: string; ar: string }[]
                  ).map((pt) => (
                    <button
                      key={pt.id}
                      type="button"
                      onClick={() => handleTypeChange(pt.id)}
                      className={`px-3 py-2.5 rounded-lg font-bold border transition text-start cursor-pointer ${
                        presentationType === pt.id
                          ? 'bg-[#062A46] border-[#00AEC7] text-white'
                          : 'bg-slate-950 border-slate-800 text-slate-300 hover:border-slate-700'
                      }`}
                    >
                      {isEn ? pt.en : pt.ar}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-200 mb-1.5">
                    {isEn ? 'Issue Scope' : 'نطاق المشاكل'}
                  </label>
                  <div className="flex gap-1.5 bg-slate-950 p-1 rounded-xl border border-slate-800">
                    <button
                      type="button"
                      onClick={() => setScopeMode('all')}
                      className={`flex-1 py-1.5 rounded-lg font-bold transition cursor-pointer ${
                        scopeMode === 'all' ? 'bg-indigo-600 text-white' : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      {isEn ? 'All Issues' : 'جميع المشاكل'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setScopeMode('critical_only')}
                      className={`flex-1 py-1.5 rounded-lg font-bold transition cursor-pointer ${
                        scopeMode === 'critical_only' ? 'bg-rose-600 text-white' : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      {isEn ? 'Critical Only' : 'الحرجة فقط'}
                    </button>
                  </div>
                </div>

                <div>
                  <label className="block font-bold text-slate-200 mb-1.5">
                    {isEn ? 'Detail Depth' : 'مستوى التفاصيل'}
                  </label>
                  <div className="flex gap-1.5 bg-slate-950 p-1 rounded-xl border border-slate-800">
                    <button
                      type="button"
                      onClick={() => setDetailMode('detailed')}
                      className={`flex-1 py-1.5 rounded-lg font-bold transition cursor-pointer ${
                        detailMode === 'detailed' ? 'bg-indigo-600 text-white' : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      {isEn ? 'Detailed' : 'تفصيلي'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setDetailMode('executive')}
                      className={`flex-1 py-1.5 rounded-lg font-bold transition cursor-pointer ${
                        detailMode === 'executive' ? 'bg-indigo-600 text-white' : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      {isEn ? 'Executive' : 'تنفيذي مختصر'}
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Row 2: Data Filters (Status, Service, Handler) */}
          <div className="border-t border-slate-800 pt-5 space-y-4">
            <div className="flex items-center justify-between">
              <h4 className="font-bold text-slate-200 flex items-center gap-1.5">
                <Filter className="w-3.5 h-3.5 text-[#00AEC7]" />
                <span>{isEn ? 'Data Filters (Leave unselected to include all)' : 'تصفية البيانات (اتركها غير محددة لتضمين الكل)'}</span>
              </h4>
              <span className="font-mono font-bold text-emerald-400 tabular-nums">
                {isEn
                  ? `${matchedIssues.length} / ${issues.length} matching records`
                  : `${matchedIssues.length} من أصل ${issues.length} مشكلة مطابقة`}
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {/* Status Multi-select */}
              <div className="bg-slate-950 border border-slate-800 rounded-xl p-3 space-y-2">
                <div className="flex items-center justify-between text-[11px] font-bold text-slate-300">
                  <span>{isEn ? 'Statuses' : 'الحالات (Status)'}</span>
                  {selectedStatuses.length > 0 && (
                    <button type="button" onClick={() => setSelectedStatuses([])} className="text-[#00AEC7] hover:underline cursor-pointer">
                      {isEn ? 'Clear' : 'الكل'}
                    </button>
                  )}
                </div>
                <div className="space-y-1 max-h-36 overflow-y-auto">
                  {ALL_ISSUE_STATUSES.map((st) => (
                    <label key={st} className="flex items-center gap-2 text-[11px] text-slate-300 cursor-pointer hover:text-white">
                      <input
                        type="checkbox"
                        checked={selectedStatuses.includes(st)}
                        onChange={() => toggleStatus(st)}
                        className="accent-[#00AEC7]"
                      />
                      <span>{st}</span>
                    </label>
                  ))}
                </div>
              </div>

              {/* Services Multi-select */}
              <div className="bg-slate-950 border border-slate-800 rounded-xl p-3 space-y-2">
                <div className="flex items-center justify-between text-[11px] font-bold text-slate-300">
                  <span>{isEn ? 'Services / Systems' : 'الخدمات والأنظمة'}</span>
                  {selectedServices.length > 0 && (
                    <button type="button" onClick={() => setSelectedServices([])} className="text-[#00AEC7] hover:underline cursor-pointer">
                      {isEn ? 'Clear' : 'الكل'}
                    </button>
                  )}
                </div>
                <div className="space-y-1 max-h-36 overflow-y-auto">
                  {uniqueServices.map((srv) => (
                    <label key={srv} className="flex items-center gap-2 text-[11px] text-slate-300 cursor-pointer hover:text-white">
                      <input
                        type="checkbox"
                        checked={selectedServices.includes(srv)}
                        onChange={() => toggleService(srv)}
                        className="accent-[#00AEC7]"
                      />
                      <span className="truncate">{srv}</span>
                    </label>
                  ))}
                </div>
              </div>

              {/* Handlers Multi-select */}
              <div className="bg-slate-950 border border-slate-800 rounded-xl p-3 space-y-2">
                <div className="flex items-center justify-between text-[11px] font-bold text-slate-300">
                  <span>{isEn ? 'Assigned Handlers' : 'المسؤولون عن المتابعة'}</span>
                  {selectedHandlers.length > 0 && (
                    <button type="button" onClick={() => setSelectedHandlers([])} className="text-[#00AEC7] hover:underline cursor-pointer">
                      {isEn ? 'Clear' : 'الكل'}
                    </button>
                  )}
                </div>
                <div className="space-y-1 max-h-36 overflow-y-auto">
                  {uniqueHandlers.map((h) => (
                    <label key={h} className="flex items-center gap-2 text-[11px] text-slate-300 cursor-pointer hover:text-white">
                      <input
                        type="checkbox"
                        checked={selectedHandlers.includes(h)}
                        onChange={() => toggleHandler(h)}
                        className="accent-[#00AEC7]"
                      />
                      <span className="truncate">{h}</span>
                    </label>
                  ))}
                </div>
              </div>
            </div>
          </div>

          {/* Row 3: Presentation Sections Selector */}
          <div className="border-t border-slate-800 pt-5 space-y-3">
            <div className="flex items-center justify-between">
              <h4 className="font-bold text-slate-200">
                {isEn ? 'Included Presentation Sections' : 'تحديد محتويات وأقسام العرض التقديمي'}
              </h4>
              <div className="flex items-center gap-3 text-[11px]">
                <button
                  type="button"
                  onClick={() => setIncludedSections(ALL_PRESENTATION_SECTIONS.map((s) => s.id))}
                  className="text-[#00AEC7] hover:underline font-bold cursor-pointer"
                >
                  {isEn ? 'Select All' : 'تحديد الكل'}
                </button>
                <button
                  type="button"
                  onClick={() => setIncludedSections(['cover', 'executive_summary', 'closing'])}
                  className="text-slate-400 hover:text-white font-bold cursor-pointer"
                >
                  {isEn ? 'Minimal' : 'الأساسية فقط'}
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
              {ALL_PRESENTATION_SECTIONS.map((sec) => {
                const active = includedSections.includes(sec.id);
                return (
                  <button
                    key={sec.id}
                    type="button"
                    onClick={() => toggleSection(sec.id)}
                    className={`px-3 py-2 rounded-lg border text-start flex items-center justify-between gap-2 transition cursor-pointer ${
                      active
                        ? 'bg-[#062A46]/70 border-[#00AEC7]/70 text-white font-semibold'
                        : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    <span className="truncate">{isEn ? sec.labelEn : sec.labelAr}</span>
                    {active && <Check className="w-3.5 h-3.5 text-[#00AEC7] shrink-0" />}
                  </button>
                );
              })}
            </div>
          </div>

          {matchedIssues.length === 0 && (
            <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-300 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>
                  {isEn
                    ? '0 issues matched the selected date range. Enable "All Dates" or adjust your filters.'
                    : 'لا توجد مشاكل مطابقة لنطاق التاريخ المحدد. يمكنك تفعيل خيار "شامل كل التواريخ" أو تعديل الفلاتر.'}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setIgnoreDateBounds(true)}
                className="px-3 py-1 bg-amber-500 text-slate-950 rounded-lg font-bold whitespace-nowrap cursor-pointer"
              >
                {isEn ? 'Include All Dates' : 'تضمين كل التواريخ'}
              </button>
            </div>
          )}

          {/* Footer */}
          <div className="pt-4 border-t border-slate-800 flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-xl font-bold cursor-pointer"
            >
              {isEn ? 'Cancel' : 'إلغاء'}
            </button>
            <button
              type="submit"
              disabled={includedSections.length === 0}
              className="px-6 py-2.5 bg-[#00AEC7] hover:bg-[#009cb3] disabled:opacity-40 text-slate-950 rounded-xl font-black transition flex items-center gap-2 cursor-pointer"
            >
              <Presentation className="w-4 h-4" />
              <span>{isEn ? 'Generate Presentation & Preview' : 'إنشاء ومعاينة العرض التقديمي'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

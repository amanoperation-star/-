import React, { useState, useMemo } from 'react';
import {
  X,
  Download,
  FileText,
  Save,
  Plus,
  Trash2,
  Eye,
  EyeOff,
  RotateCcw,
  RefreshCw,
  ArrowUp,
  ArrowDown,
  GripVertical,
  CheckCircle2,
  AlertTriangle,
  Loader2,
  Edit3,
} from 'lucide-react';
import {
  PresentationSlide,
  SavedPresentationRecord,
  SlideLayoutKind,
} from '../../types/presentation';
import { regenerateSingleSlide } from '../../utils/presentationGenerator';
import {
  buildExportFileBaseName,
  exportPresentationToPdf,
  exportPresentationToPptx,
  validatePresentationSlides,
} from '../../utils/presentationExporter';
import { SlideCanvasPreview } from './SlideCanvasPreview';
import { useLanguage } from '../../context/LanguageContext';

interface PresentationEditorModalProps {
  record: SavedPresentationRecord | null;
  isOpen: boolean;
  onClose: () => void;
  onSaveRecord: (updated: SavedPresentationRecord) => void;
}

export const PresentationEditorModal: React.FC<PresentationEditorModalProps> = ({
  record,
  isOpen,
  onClose,
  onSaveRecord,
}) => {
  const { language } = useLanguage();
  const isEn = language === 'en';

  const [slides, setSlides] = useState<PresentationSlide[]>(record?.slides || []);
  const [title, setTitle] = useState<string>(record?.title || 'Operations Review');
  const [reportingPeriod, setReportingPeriod] = useState<string>(record?.reportingPeriod || '');
  const [selectedIdx, setSelectedIdx] = useState<number>(0);
  const [dragIdx, setDragIdx] = useState<number | null>(null);

  const [isExportingPptx, setIsExportingPptx] = useState(false);
  const [isExportingPdf, setIsExportingPdf] = useState(false);
  const [exportError, setExportError] = useState<string | null>(null);
  const [saveSuccessMsg, setSaveSuccessMsg] = useState<string | null>(null);

  // Sync when opening a different record
  React.useEffect(() => {
    if (record) {
      setSlides(record.slides);
      setTitle(record.title);
      setReportingPeriod(record.reportingPeriod);
      setSelectedIdx(0);
      setExportError(null);
      setSaveSuccessMsg(null);
    }
  }, [record]);

  const validation = useMemo(() => validatePresentationSlides(slides), [slides]);

  if (!isOpen || !record) return null;

  const activeSlide = slides[selectedIdx] || slides[0];

  const updateSlideAt = (idx: number, patch: Partial<PresentationSlide>) => {
    setSlides((prev) => prev.map((s, i) => (i === idx ? { ...s, ...patch } : s)));
  };

  const handleMoveSlide = (from: number, to: number) => {
    if (to < 0 || to >= slides.length || from === to) return;
    setSlides((prev) => {
      const next = [...prev];
      const [item] = next.splice(from, 1);
      next.splice(to, 0, item);
      return next;
    });
    setSelectedIdx(to);
  };

  const handleDeleteSlide = (idx: number) => {
    if (slides.length <= 1) return;
    setSlides((prev) => prev.filter((_, i) => i !== idx));
    setSelectedIdx((prev) => Math.max(0, prev >= idx ? prev - 1 : prev));
  };

  const handleToggleHidden = (idx: number) => {
    updateSlideAt(idx, { hidden: !slides[idx].hidden });
  };

  const handleRegenerateSlide = (idx: number) => {
    const target = slides[idx];
    if (!target) return;
    const regenerated = regenerateSingleSlide(target, record.issuesSnapshot, record.config);
    setSlides((prev) => prev.map((s, i) => (i === idx ? regenerated : s)));
  };

  const handleRestoreOriginalSlide = (idx: number) => {
    const target = slides[idx];
    if (!target?.originalSnapshot) return;
    try {
      const parsed = JSON.parse(target.originalSnapshot) as PresentationSlide;
      setSlides((prev) =>
        prev.map((s, i) =>
          i === idx ? { ...parsed, originalSnapshot: target.originalSnapshot } : s
        )
      );
    } catch {
      // Ignore invalid snapshot
    }
  };

  const handleAddCustomSlide = (kind: SlideLayoutKind) => {
    const newSlide: PresentationSlide =
      kind === 'divider'
        ? {
            id: `slide-custom-${Date.now()}`,
            sectionId: 'global_incidents',
            layout: 'divider',
            slideNumberLabel: String(slides.length + 1).padStart(2, '0'),
            title: 'New Section Title',
            subtitle: reportingPeriod,
          }
        : kind === 'table'
        ? {
            id: `slide-custom-${Date.now()}`,
            sectionId: 'individual_issues',
            layout: 'table',
            titlePrefix: 'Custom ',
            title: 'Review Table',
            tableHeaders: ['Service / System', 'Details', 'Owner', 'Status', 'Next Step'],
            tableRows: [['Service Name', 'Issue summary or observation', 'Assigned Owner', 'Open', 'Follow-up action']],
            tableColumnWidths: [20, 32, 16, 12, 20],
          }
        : {
            id: `slide-custom-${Date.now()}`,
            sectionId: 'executive_summary',
            layout: 'executive_summary',
            titlePrefix: 'Executive ',
            title: 'Notes & Highlights',
            bullets: ['Add key operational takeaway or management note here.'],
          };

    newSlide.originalSnapshot = JSON.stringify(newSlide);
    const insertAt = Math.min(slides.length, selectedIdx + 1);
    setSlides((prev) => {
      const next = [...prev];
      next.splice(insertAt, 0, newSlide);
      return next;
    });
    setSelectedIdx(insertAt);
  };

  const buildUpdatedRecord = (): SavedPresentationRecord => ({
    ...record,
    title,
    reportingPeriod,
    slides,
  });

  const handleSave = () => {
    onSaveRecord(buildUpdatedRecord());
    setSaveSuccessMsg(isEn ? 'Saved to archive' : 'تم الحفظ في سجل العروض');
    setTimeout(() => setSaveSuccessMsg(null), 2500);
  };

  const handleExportPptx = async () => {
    setExportError(null);
    setIsExportingPptx(true);
    try {
      const updated = buildUpdatedRecord();
      onSaveRecord(updated);
      const baseName = buildExportFileBaseName(title, reportingPeriod);
      await exportPresentationToPptx(slides, baseName, title);
    } catch (err: any) {
      setExportError(err?.message || 'Failed to generate PowerPoint file.');
    } finally {
      setIsExportingPptx(false);
    }
  };

  const handleExportPdf = async () => {
    setExportError(null);
    setIsExportingPdf(true);
    try {
      const updated = buildUpdatedRecord();
      onSaveRecord(updated);
      const baseName = buildExportFileBaseName(title, reportingPeriod);
      await exportPresentationToPdf(slides, baseName);
    } catch (err: any) {
      setExportError(err?.message || 'Failed to generate PDF file.');
    } finally {
      setIsExportingPdf(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950 flex flex-col overflow-hidden">
      {/* Top Toolbar */}
      <div className="px-4 sm:px-6 py-3 border-b border-slate-800 bg-slate-900 flex flex-wrap items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 flex items-center justify-center cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="bg-transparent text-white font-bold text-sm border-b border-transparent hover:border-slate-700 focus:border-[#00AEC7] focus:outline-none px-1"
              />
              <span className="text-xs text-slate-400">·</span>
              <span className="text-xs text-[#00AEC7] font-semibold truncate">{reportingPeriod}</span>
            </div>
            <div className="flex items-center gap-2 text-[11px] text-slate-400">
              {validation.isValid ? (
                <span className="text-emerald-400 flex items-center gap-1">
                  <CheckCircle2 className="w-3 h-3" />
                  <span>16:9 Verified · {validation.visibleSlideCount} Active Slides</span>
                </span>
              ) : (
                <span className="text-rose-400 flex items-center gap-1">
                  <AlertTriangle className="w-3 h-3" />
                  <span>{validation.warnings[0]}</span>
                </span>
              )}
              {saveSuccessMsg && <span className="text-emerald-400 font-bold">· {saveSuccessMsg}</span>}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleSave}
            className="px-3.5 py-2 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer border border-slate-700"
          >
            <Save className="w-3.5 h-3.5 text-[#00AEC7]" />
            <span>{isEn ? 'Save' : 'حفظ'}</span>
          </button>

          <button
            type="button"
            disabled={isExportingPdf || !validation.isValid}
            onClick={handleExportPdf}
            className="px-3.5 py-2 bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer border border-slate-700"
          >
            {isExportingPdf ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <FileText className="w-3.5 h-3.5 text-rose-400" />}
            <span>{isEn ? 'Download PDF' : 'تحميل PDF'}</span>
          </button>

          <button
            type="button"
            disabled={isExportingPptx || !validation.isValid}
            onClick={handleExportPptx}
            className="px-4 py-2 bg-[#00AEC7] hover:bg-[#009cb3] disabled:opacity-40 text-slate-950 rounded-xl text-xs font-black flex items-center gap-1.5 cursor-pointer"
          >
            {isExportingPptx ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Download className="w-3.5 h-3.5" />}
            <span>{isEn ? 'Download PowerPoint (.PPTX)' : 'تحميل PowerPoint (.PPTX)'}</span>
          </button>
        </div>
      </div>

      {exportError && (
        <div className="px-6 py-2 bg-rose-500/15 border-b border-rose-500/30 text-rose-300 text-xs flex items-center justify-between">
          <span>{exportError}</span>
          <button type="button" onClick={() => setExportError(null)} className="text-rose-200 underline cursor-pointer">
            Dismiss
          </button>
        </div>
      )}

      {/* 3-Column Editor Workspace */}
      <div className="flex-1 flex flex-col lg:flex-row overflow-hidden">
        {/* Column 1: Slide Thumbnails + Drag-and-Drop Reorder */}
        <div className="w-full lg:w-64 border-b lg:border-b-0 lg:border-e border-slate-800 bg-slate-900/70 flex flex-col shrink-0 max-h-56 lg:max-h-none">
          <div className="p-3 border-b border-slate-800 flex items-center justify-between gap-2">
            <span className="text-xs font-bold text-slate-300">
              {isEn ? `Slides (${slides.length})` : `الشرائح (${slides.length})`}
            </span>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => handleAddCustomSlide('divider')}
                title={isEn ? 'Add Section Divider' : 'إضافة فاصل قسم'}
                className="px-2 py-1 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded text-[10px] font-bold cursor-pointer"
              >
                + {isEn ? 'Divider' : 'فاصل'}
              </button>
              <button
                type="button"
                onClick={() => handleAddCustomSlide('table')}
                title={isEn ? 'Add Table Slide' : 'إضافة شريحة جدول'}
                className="px-2 py-1 bg-slate-800 hover:bg-slate-700 text-[#00AEC7] rounded text-[10px] font-bold cursor-pointer"
              >
                + {isEn ? 'Table' : 'جدول'}
              </button>
            </div>
          </div>

          <div className="flex-1 overflow-x-auto lg:overflow-y-auto p-3 flex lg:flex-col gap-3">
            {slides.map((sl, idx) => (
              <div
                key={sl.id}
                draggable
                onDragStart={() => setDragIdx(idx)}
                onDragOver={(e) => e.preventDefault()}
                onDrop={() => {
                  if (dragIdx !== null) {
                    handleMoveSlide(dragIdx, idx);
                    setDragIdx(null);
                  }
                }}
                onClick={() => setSelectedIdx(idx)}
                className={`group shrink-0 w-44 lg:w-full rounded-xl p-1.5 border transition cursor-pointer ${
                  selectedIdx === idx
                    ? 'border-[#00AEC7] bg-[#062A46]/40'
                    : 'border-slate-800 bg-slate-950/60 hover:border-slate-700'
                } ${sl.hidden ? 'opacity-45' : ''}`}
              >
                <div className="flex items-center justify-between text-[10px] text-slate-400 mb-1 px-1">
                  <span className="flex items-center gap-1 font-mono font-bold">
                    <GripVertical className="w-3 h-3 text-slate-500" />
                    {idx + 1}
                  </span>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleToggleHidden(idx);
                      }}
                      title={sl.hidden ? 'إظهار' : 'إخفاء'}
                      className="hover:text-white cursor-pointer"
                    >
                      {sl.hidden ? <EyeOff className="w-3 h-3 text-amber-400" /> : <Eye className="w-3 h-3" />}
                    </button>
                    {slides.length > 1 && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleDeleteSlide(idx);
                        }}
                        title="حذف"
                        className="hover:text-rose-400 cursor-pointer"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    )}
                  </div>
                </div>
                <div className="rounded overflow-hidden border border-slate-800">
                  <SlideCanvasPreview slide={sl} compact />
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Column 2: Center 16:9 Live Slide Stage */}
        <div className="flex-1 bg-slate-950 p-4 sm:p-8 flex flex-col items-center justify-center overflow-auto">
          {activeSlide && (
            <div className="w-full max-w-4xl space-y-3">
              <div className="flex items-center justify-between text-xs text-slate-400">
                <span>
                  {isEn
                    ? `Slide ${selectedIdx + 1} of ${slides.length} · ${activeSlide.layout.toUpperCase()}`
                    : `الشريحة ${selectedIdx + 1} من ${slides.length} · ${activeSlide.hidden ? 'مخفية من التصدير' : 'نشطة'}`}
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={selectedIdx === 0}
                    onClick={() => handleMoveSlide(selectedIdx, selectedIdx - 1)}
                    className="p-1.5 rounded-lg bg-slate-900 border border-slate-800 text-slate-300 disabled:opacity-30 cursor-pointer"
                    title="Move Up"
                  >
                    <ArrowUp className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={selectedIdx === slides.length - 1}
                    onClick={() => handleMoveSlide(selectedIdx, selectedIdx + 1)}
                    className="p-1.5 rounded-lg bg-slate-900 border border-slate-800 text-slate-300 disabled:opacity-30 cursor-pointer"
                    title="Move Down"
                  >
                    <ArrowDown className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleRegenerateSlide(selectedIdx)}
                    className="px-2.5 py-1 rounded-lg bg-slate-900 border border-slate-800 hover:border-slate-700 text-slate-200 flex items-center gap-1 cursor-pointer"
                  >
                    <RefreshCw className="w-3 h-3 text-[#00AEC7]" />
                    <span>{isEn ? 'Regenerate' : 'إعادة إنشاء'}</span>
                  </button>
                  {activeSlide.originalSnapshot && (
                    <button
                      type="button"
                      onClick={() => handleRestoreOriginalSlide(selectedIdx)}
                      className="px-2.5 py-1 rounded-lg bg-slate-900 border border-slate-800 hover:border-slate-700 text-slate-200 flex items-center gap-1 cursor-pointer"
                    >
                      <RotateCcw className="w-3 h-3 text-amber-400" />
                      <span>{isEn ? 'Restore Original' : 'استعادة الأصل'}</span>
                    </button>
                  )}
                </div>
              </div>

              <div className="rounded-lg overflow-hidden ring-1 ring-slate-800 shadow-2xl">
                <SlideCanvasPreview slide={activeSlide} />
              </div>
            </div>
          )}
        </div>

        {/* Column 3: Slide Content Inspector */}
        {activeSlide && (
          <div className="w-full lg:w-88 border-t lg:border-t-0 lg:border-s border-slate-800 bg-slate-900/80 p-4 overflow-y-auto space-y-4 shrink-0 text-xs">
            <div className="flex items-center justify-between border-b border-slate-800 pb-2">
              <h4 className="font-bold text-white flex items-center gap-1.5">
                <Edit3 className="w-3.5 h-3.5 text-[#00AEC7]" />
                <span>{isEn ? 'Edit Slide Content' : 'تعديل محتوى الشريحة'}</span>
              </h4>
              <span className="text-[10px] text-slate-400">
                {isEn ? 'Does not alter live DB' : 'لا يغيّر بيانات النظام'}
              </span>
            </div>

            {activeSlide.layout !== 'cover' &&
              activeSlide.layout !== 'divider' &&
              activeSlide.layout !== 'closing' && (
                <div>
                  <label className="block text-[11px] font-bold text-slate-400 mb-1">
                    {isEn ? 'Title Prefix (Light Weight)' : 'بادئة العنوان'}
                  </label>
                  <input
                    type="text"
                    value={activeSlide.titlePrefix || ''}
                    onChange={(e) => updateSlideAt(selectedIdx, { titlePrefix: e.target.value })}
                    className="w-full bg-slate-950 border border-slate-800 rounded-lg px-2.5 py-1.5 text-white"
                  />
                </div>
              )}

            <div>
              <label className="block text-[11px] font-bold text-slate-400 mb-1">
                {isEn ? 'Main Slide Title' : 'العنوان الرئيسي للشريحة'}
              </label>
              <textarea
                rows={2}
                value={activeSlide.title}
                onChange={(e) => updateSlideAt(selectedIdx, { title: e.target.value })}
                className="w-full bg-slate-950 border border-slate-800 rounded-lg px-2.5 py-1.5 text-white"
              />
            </div>

            {(activeSlide.layout === 'cover' ||
              activeSlide.layout === 'divider' ||
              activeSlide.layout === 'closing') && (
              <div>
                <label className="block text-[11px] font-bold text-slate-400 mb-1">
                  {isEn ? 'Subtitle / Period' : 'النص الفرعي / الفترة'}
                </label>
                <input
                  type="text"
                  value={activeSlide.subtitle || ''}
                  onChange={(e) => updateSlideAt(selectedIdx, { subtitle: e.target.value })}
                  className="w-full bg-slate-950 border border-slate-800 rounded-lg px-2.5 py-1.5 text-white"
                />
              </div>
            )}

            {/* Executive Bullets Editor */}
            {activeSlide.bullets && (
              <div className="space-y-2 pt-2 border-t border-slate-800">
                <div className="flex items-center justify-between">
                  <label className="font-bold text-slate-300">
                    {isEn ? 'Executive Takeaways' : 'نقاط الملخص التنفيذي'}
                  </label>
                  <button
                    type="button"
                    onClick={() =>
                      updateSlideAt(selectedIdx, {
                        bullets: [...(activeSlide.bullets || []), 'New executive note'],
                      })
                    }
                    className="text-[#00AEC7] font-bold cursor-pointer"
                  >
                    + Add
                  </button>
                </div>
                {activeSlide.bullets.map((b, bi) => (
                  <div key={bi} className="flex gap-1.5">
                    <textarea
                      rows={2}
                      value={b}
                      onChange={(e) => {
                        const next = [...(activeSlide.bullets || [])];
                        next[bi] = e.target.value;
                        updateSlideAt(selectedIdx, { bullets: next });
                      }}
                      className="flex-1 bg-slate-950 border border-slate-800 rounded-lg p-1.5 text-slate-200 text-[11px]"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        const next = (activeSlide.bullets || []).filter((_, i) => i !== bi);
                        updateSlideAt(selectedIdx, { bullets: next });
                      }}
                      className="text-slate-500 hover:text-rose-400 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}

            {/* Table Editor */}
            {activeSlide.tableHeaders && activeSlide.tableRows && (
              <div className="space-y-2 pt-2 border-t border-slate-800">
                <div className="flex items-center justify-between">
                  <label className="font-bold text-slate-300">
                    {isEn ? 'Table Content' : 'تعديل خلايا الجدول'}
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      const emptyRow = activeSlide.tableHeaders!.map(() => '-');
                      updateSlideAt(selectedIdx, {
                        tableRows: [...(activeSlide.tableRows || []), emptyRow],
                      });
                    }}
                    className="text-[#00AEC7] font-bold cursor-pointer flex items-center gap-0.5"
                  >
                    <Plus className="w-3 h-3" /> Row
                  </button>
                </div>

                <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
                  {activeSlide.tableRows.map((row, ri) => (
                    <div key={ri} className="p-2 rounded-lg bg-slate-950 border border-slate-800 space-y-1.5">
                      <div className="flex items-center justify-between text-[10px] text-slate-400">
                        <span>Row {ri + 1}</span>
                        <button
                          type="button"
                          onClick={() => {
                            const next = activeSlide.tableRows!.filter((_, i) => i !== ri);
                            updateSlideAt(selectedIdx, { tableRows: next });
                          }}
                          className="text-rose-400 hover:underline cursor-pointer"
                        >
                          Remove
                        </button>
                      </div>
                      {row.map((cell, ci) => (
                        <div key={ci}>
                          <span className="block text-[9.5px] text-slate-500">
                            {activeSlide.tableHeaders![ci]}
                          </span>
                          <input
                            type="text"
                            value={cell}
                            onChange={(e) => {
                              const nextRows = activeSlide.tableRows!.map((r, rIdx) =>
                                rIdx === ri ? r.map((c, cIdx) => (cIdx === ci ? e.target.value : c)) : r
                              );
                              updateSlideAt(selectedIdx, { tableRows: nextRows });
                            }}
                            className="w-full bg-slate-900 border border-slate-800 rounded px-2 py-1 text-[11px] text-slate-200"
                          />
                        </div>
                      ))}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Chart Title Editor */}
            {activeSlide.chart && (
              <div className="space-y-2 pt-2 border-t border-slate-800">
                <label className="block font-bold text-slate-300">
                  {isEn ? 'Chart Title' : 'عنوان الرسم البياني'}
                </label>
                <input
                  type="text"
                  value={activeSlide.chart.chartTitle}
                  onChange={(e) =>
                    updateSlideAt(selectedIdx, {
                      chart: { ...activeSlide.chart!, chartTitle: e.target.value },
                    })
                  }
                  className="w-full bg-slate-950 border border-slate-800 rounded-lg px-2.5 py-1.5 text-white"
                />
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};

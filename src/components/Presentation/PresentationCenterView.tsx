import React, { useState } from 'react';
import {
  Presentation,
  Plus,
  Download,
  FileText,
  Edit3,
  Trash2,
  Calendar,
  User,
  Layers,
  Loader2,
} from 'lucide-react';
import { ManagedIssue } from '../../types/issueMgmt';
import {
  PresentationConfig,
  SavedPresentationRecord,
} from '../../types/presentation';
import { buildPresentationSlides } from '../../utils/presentationGenerator';
import {
  buildExportFileBaseName,
  exportPresentationToPdf,
  exportPresentationToPptx,
} from '../../utils/presentationExporter';
import { SlideCanvasPreview } from './SlideCanvasPreview';
import { PresentationConfigModal } from './PresentationConfigModal';
import { PresentationEditorModal } from './PresentationEditorModal';
import { ConfirmActionModal } from '../ConfirmActionModal';
import { useLanguage } from '../../context/LanguageContext';

interface PresentationCenterViewProps {
  issues: ManagedIssue[];
  presentations: SavedPresentationRecord[];
  onSavePresentation: (record: SavedPresentationRecord) => void;
  onDeletePresentation: (id: string) => void;
  currentUserName: string;
  initialOpenWizard?: boolean;
  onConsumeInitialWizard?: () => void;
}

export const PresentationCenterView: React.FC<PresentationCenterViewProps> = ({
  issues,
  presentations,
  onSavePresentation,
  onDeletePresentation,
  currentUserName,
  initialOpenWizard = false,
  onConsumeInitialWizard,
}) => {
  const { language } = useLanguage();
  const isEn = language === 'en';

  const [isConfigOpen, setIsConfigOpen] = useState(initialOpenWizard);
  const [editingRecord, setEditingRecord] = useState<SavedPresentationRecord | null>(null);
  const [busyExportId, setBusyExportId] = useState<string | null>(null);
  const [statusError, setStatusError] = useState<string | null>(null);
  const [pendingDeleteRec, setPendingDeleteRec] = useState<SavedPresentationRecord | null>(null);

  React.useEffect(() => {
    if (initialOpenWizard) {
      setIsConfigOpen(true);
      onConsumeInitialWizard?.();
    }
  }, [initialOpenWizard, onConsumeInitialWizard]);

  const latestPresentation = presentations[0] || null;

  const handleGenerate = (config: PresentationConfig, matchedIssues: ManagedIssue[]) => {
    const slides = buildPresentationSlides(matchedIssues, config);
    const newRecord: SavedPresentationRecord = {
      id: `PRES-${Date.now()}`,
      title: config.title.trim() || 'Operations Review',
      reportingPeriod: config.reportingPeriodLabel,
      createdAt: new Date().toISOString().replace('T', ' ').substring(0, 16),
      createdBy: currentUserName,
      presentationType: config.presentationType,
      config,
      slides,
      issuesSnapshot: JSON.parse(JSON.stringify(matchedIssues)),
      matchedIssueCount: matchedIssues.length,
    };

    onSavePresentation(newRecord);
    setIsConfigOpen(false);
    setEditingRecord(newRecord);
  };

  const handleQuickDownloadPptx = async (rec: SavedPresentationRecord) => {
    setStatusError(null);
    setBusyExportId(`${rec.id}-pptx`);
    try {
      const base = buildExportFileBaseName(rec.title, rec.reportingPeriod);
      await exportPresentationToPptx(rec.slides, base, rec.title);
    } catch (err: any) {
      setStatusError(err?.message || 'Error exporting PowerPoint file.');
    } finally {
      setBusyExportId(null);
    }
  };

  const handleQuickDownloadPdf = async (rec: SavedPresentationRecord) => {
    setStatusError(null);
    setBusyExportId(`${rec.id}-pdf`);
    try {
      const base = buildExportFileBaseName(rec.title, rec.reportingPeriod);
      await exportPresentationToPdf(rec.slides, base);
    } catch (err: any) {
      setStatusError(err?.message || 'Error exporting PDF file.');
    } finally {
      setBusyExportId(null);
    }
  };

  return (
    <div className="space-y-6 pb-12">
      {/* Header Banner */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-slate-900 border border-slate-800 p-6 rounded-2xl">
        <div className="space-y-1">
          <div className="text-xs font-semibold text-[#00AEC7]">
            {isEn
              ? 'Presentation Center · AMAN Operations Review 16:9 Master'
              : 'مركز العروض التقديمية · قالب AMAN Operations Review المعتمد'}
          </div>
          <h2 className="text-xl sm:text-2xl font-black text-white tracking-tight">
            {isEn ? 'Generate Presentation' : 'Generate Presentation – إنشاء عرض تقديمي'}
          </h2>
          <p className="text-xs text-slate-400">
            {isEn
              ? 'Generate editable PowerPoint (.PPTX) and PDF decks directly from live Issue Management data.'
              : 'إنشاء وتصدير عروض PowerPoint قابلة للتعديل وملفات PDF مباشرة من بيانات المشاكل الفعلية.'}
          </p>
        </div>

        <button
          type="button"
          onClick={() => setIsConfigOpen(true)}
          className="px-5 py-3 bg-[#00AEC7] hover:bg-[#009cb3] text-slate-950 rounded-xl text-xs font-black transition flex items-center gap-2 cursor-pointer whitespace-nowrap shrink-0"
        >
          <Plus className="w-4 h-4 stroke-[2.5]" />
          <span>{isEn ? 'Generate New Presentation' : 'Generate New Presentation'}</span>
        </button>
      </div>

      {statusError && (
        <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs flex items-center justify-between">
          <span>{statusError}</span>
          <button type="button" onClick={() => setStatusError(null)} className="underline cursor-pointer">
            {isEn ? 'Close' : 'إغلاق'}
          </button>
        </div>
      )}

      {/* Latest Presentation Spotlight Preview */}
      {latestPresentation ? (
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
          <div className="lg:col-span-5 rounded-xl overflow-hidden border border-slate-800 shadow-lg">
            <SlideCanvasPreview slide={latestPresentation.slides[0]} />
          </div>

          <div className="lg:col-span-7 space-y-4">
            <div className="space-y-1">
              <div className="text-xs font-semibold text-[#00AEC7]">
                {isEn ? 'Latest Generated Presentation' : 'معاينة آخر عرض تقديمي تم إنشاؤه'}
              </div>
              <h3 className="text-xl font-black text-white">{latestPresentation.title}</h3>
              <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400">
                <span>{latestPresentation.reportingPeriod}</span>
                <span aria-hidden="true">·</span>
                <span>{latestPresentation.createdAt}</span>
                <span aria-hidden="true">·</span>
                <span>{latestPresentation.createdBy}</span>
                <span aria-hidden="true">·</span>
                <span className="tabular-nums">{latestPresentation.slides.filter((s) => !s.hidden).length} Slides</span>
                <span aria-hidden="true">·</span>
                <span className="tabular-nums">{latestPresentation.matchedIssueCount} Issues</span>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setEditingRecord(latestPresentation)}
                className="px-4 py-2 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl text-xs font-bold flex items-center gap-2 cursor-pointer"
              >
                <Edit3 className="w-3.5 h-3.5" />
                <span>{isEn ? 'Open & Edit Slides' : 'فتح وتعديل الشرائح'}</span>
              </button>

              <button
                type="button"
                disabled={busyExportId === `${latestPresentation.id}-pptx`}
                onClick={() => handleQuickDownloadPptx(latestPresentation)}
                className="px-4 py-2 bg-[#00AEC7] hover:bg-[#009cb3] text-slate-950 rounded-xl text-xs font-black flex items-center gap-2 cursor-pointer"
              >
                {busyExportId === `${latestPresentation.id}-pptx` ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Download className="w-3.5 h-3.5" />
                )}
                <span>{isEn ? 'Download .PPTX' : 'تحميل PowerPoint (.PPTX)'}</span>
              </button>

              <button
                type="button"
                disabled={busyExportId === `${latestPresentation.id}-pdf`}
                onClick={() => handleQuickDownloadPdf(latestPresentation)}
                className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-xl text-xs font-bold flex items-center gap-2 cursor-pointer border border-slate-700"
              >
                {busyExportId === `${latestPresentation.id}-pdf` ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <FileText className="w-3.5 h-3.5 text-rose-400" />
                )}
                <span>{isEn ? 'Download .PDF' : 'تحميل PDF'}</span>
              </button>
            </div>
          </div>
        </div>
      ) : (
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-10 text-center space-y-3">
          <Presentation className="w-10 h-10 text-[#00AEC7] mx-auto" />
          <h3 className="text-base font-bold text-white">
            {isEn ? 'No Presentations Generated Yet' : 'لم يتم إنشاء أي عروض تقديمية بعد'}
          </h3>
          <p className="text-xs text-slate-400 max-w-md mx-auto">
            {isEn
              ? 'Click "Generate New Presentation" to build your first Operations Review PowerPoint from live issue records.'
              : 'اضغط على "Generate New Presentation" لإنشاء أول عرض Operations Review تلقائياً من بيانات المشاكل الحقيقية.'}
          </p>
          <button
            type="button"
            onClick={() => setIsConfigOpen(true)}
            className="px-5 py-2.5 bg-[#00AEC7] hover:bg-[#009cb3] text-slate-950 rounded-xl text-xs font-black cursor-pointer inline-flex items-center gap-2"
          >
            <Plus className="w-4 h-4" />
            <span>{isEn ? 'Create First Presentation' : 'إنشاء أول عرض تقديمي'}</span>
          </button>
        </div>
      )}

      {/* Previous Presentations Archive */}
      <div className="bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-800 flex items-center justify-between bg-slate-950/40">
          <h3 className="text-sm font-bold text-white flex items-center gap-2">
            <Layers className="w-4 h-4 text-[#00AEC7]" />
            <span>
              {isEn
                ? `Previous Presentations Archive (${presentations.length})`
                : `سجل العروض السابقة (${presentations.length})`}
            </span>
          </h3>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs text-start">
            <thead className="bg-slate-950 text-slate-400 font-bold border-b border-slate-800">
              <tr>
                <th className="p-3.5 text-start">{isEn ? 'Presentation Name' : 'اسم العرض'}</th>
                <th className="p-3.5 text-start">{isEn ? 'Reporting Period' : 'فترة التقرير'}</th>
                <th className="p-3.5 text-start">{isEn ? 'Created At' : 'تاريخ الإنشاء'}</th>
                <th className="p-3.5 text-start">{isEn ? 'Created By' : 'المستخدم'}</th>
                <th className="p-3.5 text-start">{isEn ? 'Type & Scope' : 'النوع والنطاق'}</th>
                <th className="p-3.5 text-center">{isEn ? 'Slides / Issues' : 'الشرائح / المشاكل'}</th>
                <th className="p-3.5 text-center">{isEn ? 'Actions' : 'الإجراءات'}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800 text-slate-300">
              {presentations.length === 0 ? (
                <tr>
                  <td colSpan={7} className="text-center py-10 text-slate-500">
                    {isEn ? 'Archive is empty.' : 'لا توجد عروض محفوظة في السجل حتى الآن.'}
                  </td>
                </tr>
              ) : (
                presentations.map((rec) => (
                  <tr key={rec.id} className="hover:bg-slate-800/40 transition">
                    <td className="p-3.5 font-bold text-white">{rec.title}</td>
                    <td className="p-3.5">
                      <span className="inline-flex items-center gap-1.5 text-slate-300">
                        <Calendar className="w-3.5 h-3.5 text-[#00AEC7]" />
                        {rec.reportingPeriod}
                      </span>
                    </td>
                    <td className="p-3.5 font-mono tabular-nums text-[11px] text-slate-400">{rec.createdAt}</td>
                    <td className="p-3.5">
                      <span className="inline-flex items-center gap-1.5">
                        <User className="w-3.5 h-3.5 text-slate-500" />
                        {rec.createdBy}
                      </span>
                    </td>
                    <td className="p-3.5 text-slate-300">
                      {rec.presentationType.replace('_', ' ')} · {rec.config.scopeMode === 'critical_only' ? 'Critical' : 'All'}
                    </td>
                    <td className="p-3.5 text-center font-mono tabular-nums">
                      {rec.slides.filter((s) => !s.hidden).length} / {rec.matchedIssueCount}
                    </td>
                    <td className="p-3.5 text-center whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setEditingRecord(rec)}
                          title={isEn ? 'Open & Edit' : 'فتح وتعديل'}
                          className="px-2.5 py-1.5 bg-indigo-600/20 hover:bg-indigo-600 text-indigo-300 hover:text-white rounded-lg font-bold transition cursor-pointer border border-indigo-500/30 inline-flex items-center gap-1"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                          <span>{isEn ? 'Edit' : 'فتح'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleQuickDownloadPptx(rec)}
                          title="Download PPTX"
                          className="px-2.5 py-1.5 bg-[#00AEC7]/20 hover:bg-[#00AEC7] text-[#00AEC7] hover:text-slate-950 rounded-lg font-bold transition cursor-pointer border border-[#00AEC7]/30 inline-flex items-center gap-1"
                        >
                          <Download className="w-3.5 h-3.5" />
                          <span>PPTX</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleQuickDownloadPdf(rec)}
                          title="Download PDF"
                          className="px-2.5 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-lg font-bold transition cursor-pointer border border-slate-700 inline-flex items-center gap-1"
                        >
                          <FileText className="w-3.5 h-3.5 text-rose-400" />
                          <span>PDF</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setPendingDeleteRec(rec)}
                          title={isEn ? 'Delete' : 'حذف'}
                          className="p-1.5 bg-rose-600/20 hover:bg-rose-600 text-rose-300 hover:text-white rounded-lg transition cursor-pointer border border-rose-500/30"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Configuration Wizard Modal */}
      <PresentationConfigModal
        isOpen={isConfigOpen}
        onClose={() => setIsConfigOpen(false)}
        issues={issues}
        onGenerate={handleGenerate}
      />

      {/* Slide Studio & Editor Modal */}
      <PresentationEditorModal
        record={editingRecord}
        isOpen={Boolean(editingRecord)}
        onClose={() => setEditingRecord(null)}
        onSaveRecord={(updated) => {
          onSavePresentation(updated);
          setEditingRecord(updated);
        }}
      />
      <ConfirmActionModal
        isOpen={Boolean(pendingDeleteRec)}
        title={isEn ? 'Delete Presentation' : 'حذف العرض التقديمي'}
        message={
          pendingDeleteRec
            ? isEn
              ? `Are you sure you want to delete "${pendingDeleteRec.title}"?`
              : `هل أنت متأكد من حذف العرض "${pendingDeleteRec.title}" نهائياً؟`
            : ''
        }
        onConfirm={() => {
          if (pendingDeleteRec) {
            onDeletePresentation(pendingDeleteRec.id);
          }
        }}
        onCancel={() => setPendingDeleteRec(null)}
      />
    </div>
  );
};

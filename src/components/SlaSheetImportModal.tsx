import React, { useEffect, useMemo, useState } from 'react';
import {
  X,
  Upload,
  FileSpreadsheet,
  CheckCircle2,
  AlertCircle,
  Download,
  Trash2,
  RefreshCw,
  PlusCircle,
} from 'lucide-react';
import * as XLSX from 'xlsx';
import { CategoryRule, Priority } from '../types';
import { DEFAULT_SLA_HOURS } from '../utils/sla';

export interface ImportedSlaRowDraft {
  categoryId?: string;
  categoryName: string;
  assignedTeam?: string;
  defaultOwner?: string;
  description?: string;
  businessHoursOnly?: boolean;
  slaHours: Record<Priority, number>;
  matchedCategoryId?: string;
  isNewCategory: boolean;
}

export interface SlaSheetImportOptions {
  createMissingCategories: boolean;
  recalculateOpenTicketsDueDate: boolean;
}

interface SlaSheetImportModalProps {
  isOpen: boolean;
  onClose: () => void;
  categories: CategoryRule[];
  onConfirmImport: (drafts: ImportedSlaRowDraft[], options: SlaSheetImportOptions) => void;
}

function normalizeHeaderKey(key: string): string {
  return String(key || '')
    .trim()
    .toLowerCase()
    .replace(/[\u064B-\u065F]/g, '')
    .replace(/\s+/g, ' ');
}

function pickColumnValue(row: Record<string, any>, aliases: string[]): string {
  const keys = Object.keys(row);
  for (const alias of aliases) {
    const targetNorm = normalizeHeaderKey(alias);
    const matchedKey = keys.find((k) => {
      const kNorm = normalizeHeaderKey(k);
      return kNorm === targetNorm || kNorm.includes(targetNorm);
    });
    if (
      matchedKey &&
      row[matchedKey] !== undefined &&
      row[matchedKey] !== null &&
      String(row[matchedKey]).trim() !== ''
    ) {
      return String(row[matchedKey]).trim();
    }
  }
  return '';
}

function parseSlaHoursValue(raw: unknown, fallback: number): number {
  if (typeof raw === 'number' && !Number.isNaN(raw) && raw > 0) {
    return Math.max(0.5, Math.round(raw * 10) / 10);
  }
  const str = String(raw ?? '').trim().toLowerCase();
  if (!str) return fallback;

  const numMatch = str.match(/(\d+(?:\.\d+)?)/);
  if (!numMatch) return fallback;
  const value = parseFloat(numMatch[1]);
  if (Number.isNaN(value) || value <= 0) return fallback;

  if (
    str.includes('d') ||
    str.includes('day') ||
    str.includes('يوم') ||
    str.includes('ايام') ||
    str.includes('أيام')
  ) {
    return Math.max(0.5, Math.round(value * 24 * 10) / 10);
  }
  if (
    (str.includes('m') && !str.includes('medium')) ||
    str.includes('min') ||
    str.includes('دقيقة') ||
    str.includes('دقائق')
  ) {
    return Math.max(0.5, Math.round((value / 60) * 10) / 10);
  }
  return Math.max(0.5, Math.round(value * 10) / 10);
}

function normalizePriorityLabel(raw: string): Priority | null {
  const s = String(raw || '').toLowerCase().trim();
  if (!s) return null;
  if (s.includes('crit') || s.includes('p1') || s.includes('حرج') || s.includes('عاجل')) {
    return 'Critical';
  }
  if (s.includes('high') || s.includes('p2') || s.includes('مرتفع') || s.includes('عالي')) {
    return 'High';
  }
  if (s.includes('med') || s.includes('p3') || s.includes('متوسط')) {
    return 'Medium';
  }
  if (s.includes('low') || s.includes('p4') || s.includes('منخفض')) {
    return 'Low';
  }
  return null;
}

function parseBoolOptional(raw: string): boolean | undefined {
  const s = String(raw || '').trim().toLowerCase();
  if (!s) return undefined;
  if (['yes', 'true', '1', 'نعم', 'صح', 'مفعل'].includes(s)) return true;
  if (['no', 'false', '0', 'لا', 'غير مفعل'].includes(s)) return false;
  return undefined;
}

export function downloadSlaMatrixWorkbook(categories: CategoryRule[]) {
  const sourceCategories: CategoryRule[] =
    categories.length > 0
      ? categories
      : [
          {
            id: 'cat-sample-1',
            name: 'بوابة الدفع الإلكتروني',
            assignedTeam: 'فريق المدفوعات',
            defaultOwner: 'مسؤول المدفوعات',
            slaHours: { Critical: 2, High: 6, Medium: 12, Low: 24 },
            businessHoursOnly: false,
          },
          {
            id: 'cat-sample-2',
            name: 'دعم فني عام / Technical',
            assignedTeam: 'فريق الدعم الفني',
            defaultOwner: 'مشرف الدعم',
            slaHours: { Critical: 4, High: 12, Medium: 24, Low: 48 },
            businessHoursOnly: true,
          },
        ];

  const matrixRows = sourceCategories.map((cat) => ({
    'كود القسم (اختياري)': cat.id,
    'اسم القسم / التصنيف': cat.name,
    'الفريق المختص': cat.assignedTeam || '',
    'المسؤول الافتراضي': cat.defaultOwner || '',
    'حرجة جداً Critical (ساعات)': cat.slaHours?.Critical ?? DEFAULT_SLA_HOURS.Critical,
    'مرتفعة High (ساعات)': cat.slaHours?.High ?? DEFAULT_SLA_HOURS.High,
    'متوسطة Medium (ساعات)': cat.slaHours?.Medium ?? DEFAULT_SLA_HOURS.Medium,
    'منخفضة Low (ساعات)': cat.slaHours?.Low ?? DEFAULT_SLA_HOURS.Low,
    'ساعات العمل فقط': cat.businessHoursOnly ? 'نعم' : 'لا',
  }));

  const instructionsRows = [
    {
      'البند / Field': 'اسم القسم / التصنيف',
      'التوضيح / Description':
        'اسم القسم كما هو ظاهر في المنظومة، أو اسم قسم جديد ليتم إضافته تلقائياً.',
    },
    {
      'البند / Field': 'الأعمدة الزمنية (Critical / High / Medium / Low)',
      'التوضيح / Description':
        'أدخل عدد الساعات (مثال: 4) أو بصيغة وحدات مثل (2d = 48 ساعة، 30m = 0.5 ساعة).',
    },
    {
      'البند / Field': 'ساعات العمل فقط',
      'التوضيح / Description': 'اكتب "نعم" لتطبيق ساعات العمل الرسمية على القسم أو "لا" للعمل 24/7.',
    },
    {
      'البند / Field': 'دعم الصيغة الطولية (اختياري)',
      'التوضيح / Description':
        'يمكنك أيضاً رفع شيت يحتوي على أعمدة (القسم | الأولوية | الساعات) وسيتم تجميعها تلقائياً.',
    },
  ];

  const wsMatrix = XLSX.utils.json_to_sheet(matrixRows);
  wsMatrix['!cols'] = [
    { wch: 22 },
    { wch: 30 },
    { wch: 24 },
    { wch: 22 },
    { wch: 24 },
    { wch: 20 },
    { wch: 22 },
    { wch: 20 },
    { wch: 18 },
  ];

  const wsInstructions = XLSX.utils.json_to_sheet(instructionsRows);
  wsInstructions['!cols'] = [{ wch: 36 }, { wch: 76 }];

  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, wsMatrix, 'SLA_Matrix');
  XLSX.utils.book_append_sheet(wb, wsInstructions, 'Instructions');
  XLSX.writeFile(wb, `AMAN_SLA_Sheet_${new Date().toISOString().slice(0, 10)}.xlsx`);
}

export const SlaSheetImportModal: React.FC<SlaSheetImportModalProps> = ({
  isOpen,
  onClose,
  categories,
  onConfirmImport,
}) => {
  const [fileName, setFileName] = useState('');
  const [drafts, setDrafts] = useState<ImportedSlaRowDraft[]>([]);
  const [errorMsg, setErrorMsg] = useState('');
  const [isDragging, setIsDragging] = useState(false);
  const [createMissingCategories, setCreateMissingCategories] = useState(true);
  const [recalculateOpenTicketsDueDate, setRecalculateOpenTicketsDueDate] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        handleClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  const summary = useMemo(() => {
    const existingCount = drafts.filter((d) => !d.isNewCategory).length;
    const newCount = drafts.filter((d) => d.isNewCategory).length;
    return { existingCount, newCount };
  }, [drafts]);

  if (!isOpen) return null;

  const resetState = () => {
    setFileName('');
    setDrafts([]);
    setErrorMsg('');
  };

  function handleClose() {
    resetState();
    onClose();
  }

  const findMatchedCategory = (rawId: string, rawName: string): CategoryRule | undefined => {
    const cleanId = rawId.trim().toLowerCase();
    const cleanName = rawName.trim().toLowerCase();
    if (cleanId) {
      const byId = categories.find((c) => c.id.trim().toLowerCase() === cleanId);
      if (byId) return byId;
    }
    if (cleanName) {
      const exact = categories.find((c) => c.name.trim().toLowerCase() === cleanName);
      if (exact) return exact;
      const partial = categories.find(
        (c) =>
          c.name.trim().toLowerCase().includes(cleanName) ||
          cleanName.includes(c.name.trim().toLowerCase())
      );
      if (partial) return partial;
    }
    return undefined;
  };

  const processWorkbookFile = (file: File) => {
    setFileName(file.name);
    setErrorMsg('');

    const reader = new FileReader();
    reader.onload = (evt) => {
      try {
        const data = evt.target?.result;
        if (!data) {
          setErrorMsg('تعذر قراءة محتوى الملف.');
          return;
        }
        const wb = XLSX.read(data, { type: 'array' });
        const targetSheetName =
          wb.SheetNames.find((n) => n.toLowerCase().includes('sla')) || wb.SheetNames[0];
        if (!targetSheetName) {
          setErrorMsg('لم يتم العثور على صفحات بيانات داخل الملف.');
          return;
        }

        const ws = wb.Sheets[targetSheetName];
        const rows = XLSX.utils.sheet_to_json<Record<string, any>>(ws, { defval: '' });
        if (!rows || rows.length === 0) {
          setErrorMsg('الشيت المرفوع فارغ ولا يحتوي على صفوف.');
          return;
        }

        const firstRowKeys = Object.keys(rows[0] || {}).map(normalizeHeaderKey);
        const hasWidePriorityCols = firstRowKeys.some(
          (k) =>
            k.includes('critical') ||
            k.includes('حرج') ||
            k.includes('high') ||
            k.includes('مرتفع') ||
            k.includes('p1')
        );
        const hasLongPriorityCol =
          !hasWidePriorityCols &&
          firstRowKeys.some((k) => k.includes('priority') || k.includes('الأولوية') || k.includes('الاولوية'));

        const parsedDrafts: ImportedSlaRowDraft[] = [];

        if (hasLongPriorityCol) {
          // Row-per-priority format: group by category name
          const grouped = new Map<string, ImportedSlaRowDraft>();

          rows.forEach((row) => {
            const rawId = pickColumnValue(row, ['كود القسم', 'Category ID', 'ID']);
            const categoryName = pickColumnValue(row, [
              'اسم القسم',
              'القسم',
              'التصنيف',
              'Category',
              'Department',
              'Service',
            ]);
            const prio = normalizePriorityLabel(
              pickColumnValue(row, ['الأولوية', 'الاولوية', 'Priority', 'Severity'])
            );
            const rawHours = pickColumnValue(row, [
              'الساعات',
              'المهلة',
              'المدة',
              'SLA',
              'Hours',
              'Target Hours',
              'Resolution Time',
            ]);
            if (!categoryName || !prio) return;

            const key = (rawId || categoryName).trim().toLowerCase();
            const matched = findMatchedCategory(rawId, categoryName);
            const existing = grouped.get(key) || {
              categoryId: rawId || undefined,
              categoryName: matched?.name || categoryName,
              assignedTeam:
                pickColumnValue(row, ['الفريق المختص', 'الفريق', 'Team', 'Assigned Team']) ||
                matched?.assignedTeam ||
                'فريق الدعم الفني',
              defaultOwner:
                pickColumnValue(row, ['المسؤول الافتراضي', 'المسؤول', 'Default Owner', 'Owner']) ||
                matched?.defaultOwner ||
                'مشرف النظام',
              businessHoursOnly:
                parseBoolOptional(
                  pickColumnValue(row, ['ساعات العمل فقط', 'Business Hours'])
                ) ?? matched?.businessHoursOnly,
              slaHours: {
                Critical: matched?.slaHours?.Critical ?? DEFAULT_SLA_HOURS.Critical,
                High: matched?.slaHours?.High ?? DEFAULT_SLA_HOURS.High,
                Medium: matched?.slaHours?.Medium ?? DEFAULT_SLA_HOURS.Medium,
                Low: matched?.slaHours?.Low ?? DEFAULT_SLA_HOURS.Low,
              },
              matchedCategoryId: matched?.id,
              isNewCategory: !matched,
            };

            existing.slaHours[prio] = parseSlaHoursValue(rawHours, existing.slaHours[prio]);
            grouped.set(key, existing);
          });

          parsedDrafts.push(...Array.from(grouped.values()));
        } else {
          // Standard wide SLA Matrix format
          rows.forEach((row) => {
            const rawId = pickColumnValue(row, ['كود القسم', 'Category ID', 'ID']);
            const categoryName = pickColumnValue(row, [
              'اسم القسم',
              'القسم',
              'التصنيف',
              'Category',
              'Department',
              'Service',
            ]);
            if (!categoryName && !rawId) return;

            const matched = findMatchedCategory(rawId, categoryName);
            const baseHours = matched?.slaHours || DEFAULT_SLA_HOURS;

            const critRaw = pickColumnValue(row, ['Critical', 'حرجة', 'حرج', 'P1']);
            const highRaw = pickColumnValue(row, ['High', 'مرتفعة', 'عالية', 'P2']);
            const medRaw = pickColumnValue(row, ['Medium', 'متوسطة', 'متوسط', 'P3']);
            const lowRaw = pickColumnValue(row, ['Low', 'منخفضة', 'منخفض', 'P4']);

            const assignedTeam =
              pickColumnValue(row, ['الفريق المختص', 'الفريق', 'Team', 'Assigned Team']) ||
              matched?.assignedTeam ||
              'فريق الدعم الفني';
            const defaultOwner =
              pickColumnValue(row, ['المسؤول الافتراضي', 'المسؤول', 'Default Owner', 'Owner']) ||
              matched?.defaultOwner ||
              'مشرف النظام';
            const description =
              pickColumnValue(row, ['الوصف', 'Description', 'Notes']) || matched?.description;
            const businessHoursOnly =
              parseBoolOptional(
                pickColumnValue(row, ['ساعات العمل فقط', 'Business Hours'])
              ) ?? matched?.businessHoursOnly;

            parsedDrafts.push({
              categoryId: rawId || undefined,
              categoryName: matched?.name || categoryName || rawId,
              assignedTeam,
              defaultOwner,
              description,
              businessHoursOnly,
              slaHours: {
                Critical: parseSlaHoursValue(critRaw, baseHours.Critical),
                High: parseSlaHoursValue(highRaw, baseHours.High),
                Medium: parseSlaHoursValue(medRaw, baseHours.Medium),
                Low: parseSlaHoursValue(lowRaw, baseHours.Low),
              },
              matchedCategoryId: matched?.id,
              isNewCategory: !matched,
            });
          });
        }

        if (parsedDrafts.length === 0) {
          setErrorMsg(
            'لم يتم التعرف على صفوف SLA صالحة. يرجى استخدام القالب الجاهز أو التأكد من وجود عمود اسم القسم وساعات الأولويات.'
          );
          return;
        }

        setDrafts(parsedDrafts);
      } catch (err: any) {
        setErrorMsg(`تعذر قراءة الملف: ${err?.message || 'صيغة غير صالحة'}`);
      }
    };
    reader.readAsArrayBuffer(file);
  };

  const handleFileInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      processWorkbookFile(file);
      e.target.value = '';
    }
  };

  const handleDrop = (e: React.DragEvent<HTMLLabelElement>) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) processWorkbookFile(file);
  };

  const handleUpdateDraftHour = (idx: number, prio: Priority, rawVal: string) => {
    const num = parseFloat(rawVal);
    if (Number.isNaN(num) || num <= 0) return;
    setDrafts((prev) =>
      prev.map((d, i) =>
        i === idx
          ? {
              ...d,
              slaHours: {
                ...d.slaHours,
                [prio]: Math.max(0.5, Math.round(num * 10) / 10),
              },
            }
          : d
      )
    );
  };

  const handleRemoveDraft = (idx: number) => {
    setDrafts((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleConfirm = () => {
    if (drafts.length === 0) return;
    const filtered = createMissingCategories
      ? drafts
      : drafts.filter((d) => !d.isNewCategory);
    if (filtered.length === 0) {
      setErrorMsg('جميع الصفوف في الشيت لأقسام جديدة، فعّل خيار إضافة الأقسام الجديدة أولاً.');
      return;
    }
    onConfirmImport(filtered, {
      createMissingCategories,
      recalculateOpenTicketsDueDate,
    });
    handleClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/65 dark:bg-slate-950/80 backdrop-blur-xs flex items-center justify-center p-4"
      dir="rtl"
      role="dialog"
      aria-modal="true"
      aria-labelledby="sla-sheet-import-title"
      onClick={handleClose}
    >
      <div
        className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 w-full max-w-4xl max-h-[90vh] rounded-3xl shadow-2xl flex flex-col overflow-hidden text-xs"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-6 py-4 bg-gradient-to-l from-indigo-950 via-slate-900 to-indigo-950 text-white flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-2xl bg-emerald-500/20 border border-emerald-400/35 flex items-center justify-center shrink-0">
              <FileSpreadsheet className="w-5 h-5 text-emerald-300" />
            </div>
            <div className="min-w-0">
              <h2 id="sla-sheet-import-title" className="text-base font-black truncate">
                رفع وتحديث شيت SLA (Excel / CSV)
              </h2>
              <p className="text-[11px] text-slate-300 truncate mt-0.5">
                حمّل الشيت الجاهز بالأقسام الحالية، عدّل الساعات في Excel، ثم ارفعه لتحديث المصفوفة دفعة واحدة.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleClose}
            aria-label="إغلاق"
            className="w-8 h-8 rounded-xl bg-white/10 hover:bg-white/20 text-white flex items-center justify-center transition cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-5">
          {/* Step 1: Download Ready Sheet + Upload Area */}
          <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
            {/* Download Template Box */}
            <div className="md:col-span-5 rounded-2xl bg-indigo-50/80 dark:bg-indigo-950/35 border border-indigo-200 dark:border-indigo-800/60 p-4 flex flex-col justify-between gap-3">
              <div className="space-y-1.5">
                <div className="flex items-center gap-2 text-indigo-950 dark:text-indigo-200 font-black text-xs">
                  <Download className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                  <span>1. تحميل شيت SLA الجاهز</span>
                </div>
                <p className="text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed">
                  يحتوي الملف على جميع الأقسام المسجلة حالياً وساعات كل أولوية (Critical / High / Medium / Low) مع ورقة تعليمات واضحة.
                </p>
              </div>
              <button
                type="button"
                onClick={() => downloadSlaMatrixWorkbook(categories)}
                className="w-full py-2.5 px-4 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-xs transition flex items-center justify-center gap-2 cursor-pointer shadow-sm"
              >
                <Download className="w-4 h-4" />
                <span>تحميل شيت SLA (Excel)</span>
              </button>
            </div>

            {/* Upload Dropzone */}
            <label
              onDragOver={(e) => {
                e.preventDefault();
                setIsDragging(true);
              }}
              onDragLeave={() => setIsDragging(false)}
              onDrop={handleDrop}
              className={`md:col-span-7 rounded-2xl border-2 border-dashed p-5 flex flex-col items-center justify-center text-center gap-2 cursor-pointer transition ${
                isDragging
                  ? 'border-emerald-500 bg-emerald-50/70 dark:bg-emerald-950/30'
                  : 'border-slate-300 dark:border-slate-700 bg-slate-50/80 dark:bg-slate-800/40 hover:border-indigo-400 hover:bg-indigo-50/40 dark:hover:bg-slate-800'
              }`}
            >
              <input
                type="file"
                accept=".xlsx,.xls,.csv"
                onChange={handleFileInputChange}
                className="sr-only"
              />
              <div className="w-11 h-11 rounded-2xl bg-emerald-100 dark:bg-emerald-950/70 border border-emerald-200 dark:border-emerald-800 flex items-center justify-center text-emerald-700 dark:text-emerald-300">
                <Upload className="w-5 h-5" />
              </div>
              <div className="space-y-0.5">
                <p className="font-bold text-slate-900 dark:text-white text-xs">
                  {fileName ? `الملف المختار: ${fileName}` : '2. اضغط هنا أو اسحب ملف الشيت لرفعه'}
                </p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  يدعم ملفات Excel (.xlsx, .xls) أو CSV — بصيغة المصفوفة أو صيغة الصف لكل أولوية
                </p>
              </div>
            </label>
          </div>

          {errorMsg && (
            <div className="p-3.5 rounded-2xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 font-bold flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* Parsed Preview Table */}
          {drafts.length > 0 && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2 text-xs font-bold">
                  <span className="text-slate-800 dark:text-slate-100">
                    معاينة البيانات قبل التطبيق ({drafts.length} قسم):
                  </span>
                  <span className="text-emerald-700 dark:text-emerald-300 tabular-nums">
                    {summary.existingCount} تحديث
                  </span>
                  <span aria-hidden="true" className="text-slate-400">·</span>
                  <span className="text-amber-600 dark:text-amber-300 tabular-nums">
                    {summary.newCount} جديد
                  </span>
                </div>

                <button
                  type="button"
                  onClick={resetState}
                  className="text-[11px] font-bold text-slate-500 hover:text-rose-600 transition cursor-pointer"
                >
                  تفريغ ورفع ملف آخر
                </button>
              </div>

              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 overflow-hidden">
                <div className="overflow-x-auto max-h-72 overflow-y-auto">
                  <table className="w-full text-right text-xs">
                    <thead className="sticky top-0 z-10 bg-slate-100 dark:bg-slate-800 border-b border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 font-bold">
                      <tr>
                        <th className="p-3">الحالة</th>
                        <th className="p-3">القسم / التصنيف</th>
                        <th className="p-3">الفريق المختص</th>
                        <th className="p-3 text-center text-rose-600 dark:text-rose-400">Critical (س)</th>
                        <th className="p-3 text-center text-amber-600 dark:text-amber-400">High (س)</th>
                        <th className="p-3 text-center text-blue-600 dark:text-blue-400">Medium (س)</th>
                        <th className="p-3 text-center text-emerald-600 dark:text-emerald-400">Low (س)</th>
                        <th className="p-3 text-center">حذف</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800 bg-white dark:bg-slate-900">
                      {drafts.map((row, idx) => (
                        <tr key={`${row.categoryName}-${idx}`} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                          <td className="p-2.5 whitespace-nowrap">
                            {row.isNewCategory ? (
                              <span className="inline-flex items-center gap-1 text-[11px] font-bold text-amber-700 dark:text-amber-300">
                                <PlusCircle className="w-3.5 h-3.5" />
                                <span>قسم جديد</span>
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-700 dark:text-emerald-300">
                                <RefreshCw className="w-3.5 h-3.5" />
                                <span>تحديث</span>
                              </span>
                            )}
                          </td>
                          <td className="p-2.5 font-bold text-slate-900 dark:text-white">
                            <div>{row.categoryName}</div>
                            {row.businessHoursOnly !== undefined && (
                              <div className="text-[10px] font-medium text-slate-500">
                                {row.businessHoursOnly ? 'ساعات العمل الرسمية' : 'عمل 24/7'}
                              </div>
                            )}
                          </td>
                          <td className="p-2.5 text-slate-600 dark:text-slate-300">
                            {row.assignedTeam || '-'}
                          </td>
                          {(['Critical', 'High', 'Medium', 'Low'] as Priority[]).map((prio) => (
                            <td key={prio} className="p-2 text-center">
                              <input
                                type="number"
                                step="0.5"
                                min="0.5"
                                value={row.slaHours[prio]}
                                onChange={(e) => handleUpdateDraftHour(idx, prio, e.target.value)}
                                className="w-16 text-center font-mono tabular-nums font-bold bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg px-1.5 py-1 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                              />
                            </td>
                          ))}
                          <td className="p-2.5 text-center">
                            <button
                              type="button"
                              onClick={() => handleRemoveDraft(idx)}
                              aria-label="إزالة الصف"
                              className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Import Behavior Options */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                <label className="flex items-start gap-2.5 p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={createMissingCategories}
                    onChange={(e) => setCreateMissingCategories(e.target.checked)}
                    className="mt-0.5 w-4 h-4 rounded accent-indigo-600 cursor-pointer"
                  />
                  <div>
                    <div className="font-bold text-slate-900 dark:text-white">
                      إضافة الأقسام الجديدة تلقائياً ({summary.newCount})
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">
                      إنشاء أي قسم غير موجود مسبقاً مع ربط ساعات SLA الخاصة به مباشرة.
                    </div>
                  </div>
                </label>

                <label className="flex items-start gap-2.5 p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={recalculateOpenTicketsDueDate}
                    onChange={(e) => setRecalculateOpenTicketsDueDate(e.target.checked)}
                    className="mt-0.5 w-4 h-4 rounded accent-indigo-600 cursor-pointer"
                  />
                  <div>
                    <div className="font-bold text-slate-900 dark:text-white">
                      إعادة احتساب مهلة التذاكر المفتوحة حالياً
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">
                      تحديث الموعد النهائي (Due Date) للبلاغات المفتوحة لتطابق ساعات الشيت الجديدة.
                    </div>
                  </div>
                </label>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-4 bg-slate-50 dark:bg-slate-950/60 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3 shrink-0">
          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            يتم حفظ التعديلات ومزامنتها فوراً عبر المنظومة وسجل التدقيق.
          </p>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleClose}
              className="px-4 py-2 rounded-xl bg-slate-200 hover:bg-slate-300 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 font-bold transition cursor-pointer"
            >
              إلغاء
            </button>
            <button
              type="button"
              onClick={handleConfirm}
              disabled={drafts.length === 0}
              className="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold transition flex items-center gap-2 cursor-pointer shadow-sm disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>تطبيق وتحديث SLA ({drafts.length})</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

import React, { useState } from 'react';
import {
  X,
  Upload,
  FileSpreadsheet,
  CheckCircle2,
  AlertCircle,
  Download,
  Trash2,
} from 'lucide-react';
import * as XLSX from 'xlsx';
import { Issue, IssueStatus, Priority, CategoryRule } from '../types';
import { useLanguage } from '../context/LanguageContext';

export interface ImportedTicketDraft {
  id?: string;
  client: string;
  clientEmail?: string;
  clientPhone?: string;
  tag: string;
  type: string;
  desc: string;
  assigned: string;
  owner: string;
  priority: Priority;
  status: IssueStatus;
  createdAt?: string;
  notes?: string;
}

interface IssuesSheetImportModalProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirmImport: (drafts: ImportedTicketDraft[], updateExistingById: boolean) => void;
  defaultOwnerName: string;
  defaultTags: string[];
  categories: CategoryRule[];
}

function normalizePriority(raw: unknown): Priority {
  const s = String(raw || '').toLowerCase().trim();
  if (s.includes('crit') || s.includes('حرج') || s.includes('عاجل') || s.includes('طوارئ')) return 'Critical';
  if (s.includes('high') || s.includes('عالي') || s.includes('مرتفع')) return 'High';
  if (s.includes('low') || s.includes('منخفض')) return 'Low';
  return 'Medium';
}

function normalizeStatus(raw: unknown): IssueStatus {
  const s = String(raw || '').toLowerCase().trim();
  if (s.includes('progress') || s.includes('قيد') || s.includes('تنفيذ') || s.includes('جاري')) return 'In Progress';
  if (s.includes('pend') || s.includes('معلق') || s.includes('انتظار') || s.includes('waiting') || s.includes('external')) return 'Pending';
  if (s.includes('resolv') || s.includes('محلول') || s.includes('تم الحل')) return 'Resolved';
  if (s.includes('clos') || s.includes('مغلق')) return 'Closed';
  return 'Open';
}

function pickCol(row: Record<string, any>, candidates: string[]): string {
  const keys = Object.keys(row);
  for (const cand of candidates) {
    const exact = row[cand];
    if (exact !== undefined && exact !== null && String(exact).trim() !== '') {
      return String(exact).trim();
    }
    const foundKey = keys.find((k) => k.trim().toLowerCase() === cand.toLowerCase());
    if (foundKey && row[foundKey] !== undefined && row[foundKey] !== null && String(row[foundKey]).trim() !== '') {
      return String(row[foundKey]).trim();
    }
  }
  return '';
}

export const IssuesSheetImportModal: React.FC<IssuesSheetImportModalProps> = ({
  isOpen,
  onClose,
  onConfirmImport,
  defaultOwnerName,
  defaultTags,
  categories,
}) => {
  const { language } = useLanguage();
  const isEn = language === 'en';

  const [fileName, setFileName] = useState('');
  const [drafts, setDrafts] = useState<ImportedTicketDraft[]>([]);
  const [updateExistingById, setUpdateExistingById] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');

  if (!isOpen) return null;

  const resetState = () => {
    setFileName('');
    setDrafts([]);
    setErrorMsg('');
  };

  const handleClose = () => {
    resetState();
    onClose();
  };

  const handleDownloadSampleTemplate = () => {
    const sampleRows = [
      {
        'اسم العميل': 'شركة أمان للمدفوعات',
        'البريد الإلكتروني': 'support@client.com',
        'رقم الهاتف': '01000000000',
        'الوسم': defaultTags[0] || 'VIP Client',
        'نوع المشكلة': categories[0]?.name || 'تقني / Technical',
        'الوصف': 'بطء في استجابة بوابة الدفع الإلكتروني عند الذروة',
        'الفريق المستلم': categories[0]?.assignedTeam || 'فريق الدعم الفني',
        'المسؤول الحالي': defaultOwnerName,
        'الأولوية': 'High',
        'الحالة': 'Open',
      },
    ];
    const ws = XLSX.utils.json_to_sheet(sampleRows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Issues');
    XLSX.writeFile(wb, 'Tickets_Import_Template.xlsx');
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setFileName(file.name);
    setErrorMsg('');

    const reader = new FileReader();
    reader.onload = (evt) => {
      try {
        const data = evt.target?.result;
        if (!data) {
          setErrorMsg(isEn ? 'Failed to read file.' : 'تعذر قراءة الملف.');
          return;
        }
        const wb = XLSX.read(data, { type: 'array' });
        const firstSheet = wb.SheetNames[0];
        if (!firstSheet) {
          setErrorMsg(isEn ? 'No sheets found in workbook.' : 'لم يتم العثور على صفحات داخل الملف.');
          return;
        }
        const ws = wb.Sheets[firstSheet];
        const rows = XLSX.utils.sheet_to_json<Record<string, any>>(ws, { defval: '' });

        if (!rows || rows.length === 0) {
          setErrorMsg(isEn ? 'The uploaded sheet is empty.' : 'الشيت المرفوع فارغ ولا يحتوي على صفوف بيانات.');
          return;
        }

        const parsed: ImportedTicketDraft[] = rows
          .map((row, idx) => {
            const rawId = pickCol(row, ['كود المشكلة', 'ID', 'Ticket ID', 'Code', 'الكود']);
            const client =
              pickCol(row, [
                'اسم العميل',
                'العميل',
                'Client',
                'Customer',
                'Client Name',
                'Issue Service / System',
                'Service',
                'System',
                'الخدمة / النظام',
                'الخدمة',
              ]) || `عميل مستورد ${idx + 1}`;

            const clientEmail = pickCol(row, ['البريد الإلكتروني', 'Email', 'Client Email']);
            const clientPhone = pickCol(row, ['رقم الهاتف', 'الهاتف', 'Phone', 'Mobile', 'هاتف المسؤول الخارجي']);
            const tag = pickCol(row, ['الوسم', 'Tag', 'التصنيف']) || defaultTags[0] || 'VIP Client';
            const type =
              pickCol(row, ['نوع المشكلة', 'الفئة', 'Type', 'Category']) ||
              categories[0]?.name ||
              'تقني / Technical';
            const desc =
              pickCol(row, [
                'الوصف',
                'وصف المشكلة',
                'تفاصيل المشكلة',
                'Description',
                'Desc',
                'Issue Description',
                'Details',
              ]) || client;

            const assigned =
              pickCol(row, ['الفريق المستلم', 'الفريق', 'Assigned', 'Team']) ||
              categories.find((c) => c.name === type)?.assignedTeam ||
              categories[0]?.assignedTeam ||
              'فريق الدعم';

            const owner =
              pickCol(row, [
                'المسؤول الحالي',
                'المسؤول',
                'Owner',
                'Assignee',
                'Last Handler',
                'Handler',
              ]) || defaultOwnerName;

            const priority = normalizePriority(pickCol(row, ['الأولوية', 'Priority']));
            const status = normalizeStatus(
              pickCol(row, ['الحالة', 'Status', 'Status / Next Step'])
            );
            const createdAt = pickCol(row, ['تاريخ الإنشاء', 'Created At', 'Date', 'Last Time Update']);
            const notes = pickCol(row, ['آخر إجراء', 'Last Action', 'Notes', 'ملاحظات']);

            return {
              id: rawId || undefined,
              client,
              clientEmail: clientEmail || undefined,
              clientPhone: clientPhone || undefined,
              tag,
              type,
              desc,
              assigned,
              owner,
              priority,
              status,
              createdAt: createdAt || undefined,
              notes: notes || undefined,
            };
          })
          .filter((d) => d.client || d.desc);

        if (parsed.length === 0) {
          setErrorMsg(isEn ? 'No valid rows detected.' : 'لم يتم العثور على صفوف صالحة للاستيراد.');
          return;
        }

        setDrafts(parsed);
      } catch (err: any) {
        setErrorMsg(
          isEn
            ? `Error parsing file: ${err?.message || 'Invalid format'}`
            : `حدث خطأ أثناء قراءة الملف: ${err?.message || 'صيغة غير مدعومة'}`
        );
      }
    };
    reader.readAsArrayBuffer(file);
  };

  const handleRemoveDraft = (idx: number) => {
    setDrafts((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleImportSubmit = () => {
    if (drafts.length === 0) return;
    onConfirmImport(drafts, updateExistingById);
    resetState();
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl w-full max-w-5xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between bg-slate-50 dark:bg-slate-950/60">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-emerald-600/15 border border-emerald-500/30 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
              <FileSpreadsheet className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-black text-slate-900 dark:text-white">
                {isEn ? 'Bulk Import Tickets from Excel / CSV' : 'رفع واستيراد شيت المشاكل دفعة واحدة (Excel / CSV)'}
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {isEn
                  ? 'Upload .xlsx, .xls, or .csv to preview and add all tickets at once.'
                  : 'ارفع ملف Excel أو CSV لمعاينة جميع المشاكل وإضافتها لسجل المشاكل مرة واحدة'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleClose}
            className="w-8 h-8 rounded-full bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-500 dark:text-slate-300 flex items-center justify-center cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-6 overflow-y-auto space-y-4 flex-1 text-xs">
          {/* Upload Dropzone & Sample Template */}
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 bg-slate-50 dark:bg-slate-950/60 border border-dashed border-slate-300 dark:border-slate-700 rounded-2xl p-4">
            <div className="flex items-center gap-3">
              <Upload className="w-6 h-6 text-emerald-500 shrink-0" />
              <div>
                <p className="font-bold text-slate-800 dark:text-slate-200">
                  {fileName
                    ? `${isEn ? 'Selected File:' : 'الملف المختار:'} ${fileName}`
                    : isEn
                    ? 'Choose an Excel (.xlsx / .xls) or CSV file'
                    : 'اختر ملف Excel (.xlsx / .xls) أو ملف CSV'}
                </p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  {isEn
                    ? 'Supports Arabic & English headers (Client, Description, Owner, Priority, Status, Type)'
                    : 'يدعم الأعمدة بالعربية والإنجليزية (اسم العميل، الوصف، نوع المشكلة، المسؤول، الأولوية، الحالة)'}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={handleDownloadSampleTemplate}
                className="px-3.5 py-2 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 border border-slate-300 dark:border-slate-700 rounded-xl font-bold flex items-center gap-1.5 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5 text-indigo-500" />
                <span>{isEn ? 'Sample Template' : 'تحميل نموذج جاهز'}</span>
              </button>

              <label className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl font-bold flex items-center gap-1.5 cursor-pointer shadow-md shadow-emerald-600/20">
                <Upload className="w-3.5 h-3.5" />
                <span>{isEn ? 'Select Sheet File' : 'اختيار ملف الشيت'}</span>
                <input
                  type="file"
                  accept=".xlsx,.xls,.csv"
                  onChange={handleFileChange}
                  className="hidden"
                />
              </label>
            </div>
          </div>

          {errorMsg && (
            <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-600 dark:text-rose-400 font-bold flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          {drafts.length > 0 && (
            <>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2 text-emerald-600 dark:text-emerald-400 font-bold">
                  <CheckCircle2 className="w-4 h-4" />
                  <span>
                    {isEn
                      ? `${drafts.length} tickets ready to import`
                      : `تمت قراءة ${drafts.length} مشكلة جاهزة للاستيراد في سجل المشاكل`}
                  </span>
                </div>

                <label className="flex items-center gap-2 text-slate-700 dark:text-slate-300 font-semibold cursor-pointer">
                  <input
                    type="checkbox"
                    checked={updateExistingById}
                    onChange={(e) => setUpdateExistingById(e.target.checked)}
                    className="accent-emerald-600"
                  />
                  <span>
                    {isEn
                      ? 'Update existing tickets if ID matches (avoid duplicates)'
                      : 'تحديث التذاكر الحالية إذا تطابق كود المشكلة (منع التكرار)'}
                  </span>
                </label>
              </div>

              <div className="border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden">
                <div className="max-h-72 overflow-auto">
                  <table className="w-full text-xs text-start">
                    <thead className="bg-slate-100 dark:bg-slate-950 text-slate-600 dark:text-slate-400 font-bold sticky top-0 border-b border-slate-200 dark:border-slate-800">
                      <tr>
                        <th className="p-2.5 text-start">#</th>
                        <th className="p-2.5 text-start">{isEn ? 'ID' : 'الكود'}</th>
                        <th className="p-2.5 text-start">{isEn ? 'Client / Service' : 'العميل / الخدمة'}</th>
                        <th className="p-2.5 text-start">{isEn ? 'Description' : 'الوصف'}</th>
                        <th className="p-2.5 text-start">{isEn ? 'Type' : 'النوع'}</th>
                        <th className="p-2.5 text-start">{isEn ? 'Owner' : 'المسؤول'}</th>
                        <th className="p-2.5 text-start">{isEn ? 'Priority' : 'الأولوية'}</th>
                        <th className="p-2.5 text-start">{isEn ? 'Status' : 'الحالة'}</th>
                        <th className="p-2.5 text-center">{isEn ? 'Remove' : 'إزالة'}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200 dark:divide-slate-800 text-slate-700 dark:text-slate-200">
                      {drafts.map((d, idx) => (
                        <tr key={idx} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                          <td className="p-2.5 font-mono text-slate-400">{idx + 1}</td>
                          <td className="p-2.5 font-mono text-indigo-500">{d.id || 'Auto'}</td>
                          <td className="p-2.5 font-bold">{d.client}</td>
                          <td className="p-2.5 max-w-xs truncate" title={d.desc}>{d.desc}</td>
                          <td className="p-2.5">{d.type}</td>
                          <td className="p-2.5">{d.owner}</td>
                          <td className="p-2.5 font-semibold">{d.priority}</td>
                          <td className="p-2.5 font-semibold">{d.status}</td>
                          <td className="p-2.5 text-center">
                            <button
                              type="button"
                              onClick={() => handleRemoveDraft(idx)}
                              className="p-1 text-rose-500 hover:bg-rose-500/10 rounded cursor-pointer"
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
            </>
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-4 border-t border-slate-200 dark:border-slate-800 flex items-center justify-end gap-3 bg-slate-50 dark:bg-slate-950/60">
          <button
            type="button"
            onClick={handleClose}
            className="px-4 py-2 bg-slate-200 dark:bg-slate-800 hover:bg-slate-300 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 rounded-xl text-xs font-bold cursor-pointer"
          >
            {isEn ? 'Cancel' : 'إلغاء'}
          </button>
          <button
            type="button"
            disabled={drafts.length === 0}
            onClick={handleImportSubmit}
            className="px-5 py-2.5 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 text-white rounded-xl text-xs font-black transition shadow-lg shadow-emerald-600/25 flex items-center gap-2 cursor-pointer"
          >
            <CheckCircle2 className="w-4 h-4" />
            <span>
              {isEn
                ? `Import ${drafts.length} Tickets Now`
                : `تأكيد واستيراد (${drafts.length}) مشكلة دفعة واحدة`}
            </span>
          </button>
        </div>
      </div>
    </div>
  );
};

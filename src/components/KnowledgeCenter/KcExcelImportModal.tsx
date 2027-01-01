import React, { useEffect, useMemo, useState } from 'react';
import * as XLSX from 'xlsx';
import {
  X,
  FileSpreadsheet,
  Upload,
  Download,
  CheckCircle2,
  AlertCircle,
  RefreshCw,
} from 'lucide-react';
import { KcApprovalStatus, KcCategory, KcItem, KcSubcategory } from '../../types/knowledge';
import {
  autoMapHeaders,
  convertRowsToKcItems,
  downloadCategoryExcelTemplate,
  extractSheetRows,
  getExcelFieldsForCategory,
  readExcelWorkbook,
} from './kcExcel';
import { showToast } from '../../utils/toast';

interface KcExcelImportModalProps {
  isOpen: boolean;
  isEn: boolean;
  categories: KcCategory[];
  subcategories: KcSubcategory[];
  lockedCategoryId?: string;
  defaultSubcategoryId?: string;
  currentUserName: string;
  canApprove: boolean;
  onClose: () => void;
  onImport: (
    categoryId: string,
    items: KcItem[],
    mode: 'append' | 'upsert',
    fileName: string
  ) => void;
}

export const KcExcelImportModal: React.FC<KcExcelImportModalProps> = ({
  isOpen,
  isEn,
  categories,
  subcategories,
  lockedCategoryId,
  defaultSubcategoryId,
  currentUserName,
  canApprove,
  onClose,
  onImport,
}) => {
  const [selectedCategoryId, setSelectedCategoryId] = useState<string>(
    lockedCategoryId || categories[0]?.id || ''
  );
  const [selectedSubId, setSelectedSubId] = useState<string>(defaultSubcategoryId || '');
  const [importMode, setImportMode] = useState<'append' | 'upsert'>('append');
  const [approvalStatus, setApprovalStatus] = useState<KcApprovalStatus>(
    canApprove ? 'approved' : 'pending'
  );

  const [fileName, setFileName] = useState('');
  const [workbook, setWorkbook] = useState<XLSX.WorkBook | null>(null);
  const [sheetNames, setSheetNames] = useState<string[]>([]);
  const [activeSheet, setActiveSheet] = useState('');
  const [headers, setHeaders] = useState<string[]>([]);
  const [rows, setRows] = useState<Record<string, string>[]>([]);
  const [mapping, setMapping] = useState<Record<string, string>>({});
  const [isDragging, setIsDragging] = useState(false);

  const selectedCategory = useMemo(
    () => categories.find((c) => c.id === selectedCategoryId) || null,
    [categories, selectedCategoryId]
  );

  const targetSubcategories = useMemo(
    () => subcategories.filter((s) => s.categoryId === selectedCategoryId && s.active),
    [subcategories, selectedCategoryId]
  );

  const fields = useMemo(
    () => (selectedCategory ? getExcelFieldsForCategory(selectedCategory.type) : []),
    [selectedCategory]
  );

  useEffect(() => {
    if (!isOpen) return;
    setSelectedCategoryId(lockedCategoryId || categories[0]?.id || '');
    setSelectedSubId(defaultSubcategoryId || '');
    setImportMode('append');
    setApprovalStatus(canApprove ? 'approved' : 'pending');
    setFileName('');
    setWorkbook(null);
    setSheetNames([]);
    setActiveSheet('');
    setHeaders([]);
    setRows([]);
    setMapping({});
  }, [isOpen, lockedCategoryId, defaultSubcategoryId, categories, canApprove]);

  // Re-run auto-mapping when category or headers change
  useEffect(() => {
    if (selectedCategory && headers.length > 0) {
      setMapping(autoMapHeaders(headers, selectedCategory.type));
    }
  }, [selectedCategory, headers]);

  const conversion = useMemo(() => {
    if (!selectedCategory || rows.length === 0) return { items: [], skippedCount: 0 };
    return convertRowsToKcItems(rows, mapping, selectedCategory, {
      defaultSubcategoryId: selectedSubId || undefined,
      subcategories,
      currentUserName,
      defaultApprovalStatus: canApprove ? approvalStatus : 'pending',
    });
  }, [
    selectedCategory,
    rows,
    mapping,
    selectedSubId,
    subcategories,
    currentUserName,
    canApprove,
    approvalStatus,
  ]);

  if (!isOpen) return null;

  const processFile = async (file: File) => {
    if (!/\.(xlsx|xls|csv)$/i.test(file.name)) {
      showToast(
        isEn ? 'Please select an Excel (.xlsx, .xls) or CSV file' : 'يرجى اختيار ملف إكسيل (.xlsx / .xls) أو CSV',
        'warning'
      );
      return;
    }
    try {
      const { workbook: wb, sheetNames: names } = await readExcelWorkbook(file);
      if (!names.length) {
        showToast(isEn ? 'Workbook contains no sheets' : 'الملف لا يحتوي على أي صفحات بيانات', 'warning');
        return;
      }
      const firstSheet = names[0];
      const extracted = extractSheetRows(wb, firstSheet);
      setFileName(file.name);
      setWorkbook(wb);
      setSheetNames(names);
      setActiveSheet(firstSheet);
      setHeaders(extracted.headers);
      setRows(extracted.rows);
      if (selectedCategory) {
        setMapping(autoMapHeaders(extracted.headers, selectedCategory.type));
      }
    } catch {
      showToast(isEn ? 'Could not read Excel file' : 'تعذر قراءة ملف الإكسيل', 'error');
    }
  };

  const handleSheetChange = (name: string) => {
    if (!workbook) return;
    const extracted = extractSheetRows(workbook, name);
    setActiveSheet(name);
    setHeaders(extracted.headers);
    setRows(extracted.rows);
    if (selectedCategory) {
      setMapping(autoMapHeaders(extracted.headers, selectedCategory.type));
    }
  };

  const handleConfirmImport = () => {
    if (!selectedCategory) return;
    if (!mapping.title) {
      showToast(
        isEn ? 'Please map the required Title/Name column' : 'يرجى تحديد عمود الاسم / العنوان المطلوب',
        'warning'
      );
      return;
    }
    if (conversion.items.length === 0) {
      showToast(isEn ? 'No valid rows found to import' : 'لا توجد صفوف صالحة للاستيراد', 'warning');
      return;
    }
    onImport(selectedCategory.id, conversion.items, importMode, fileName || 'excel_import.xlsx');
    onClose();
  };

  const inputClass =
    'w-full rounded-xl border border-[#38BDF8]/25 bg-[#031B2E]/85 px-3 py-2 text-xs text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-cyan-400/50 focus:border-cyan-400';

  return (
    <div className="fixed inset-0 z-50 bg-[#021221]/80 backdrop-blur-sm flex items-center justify-center p-3 sm:p-5 overflow-y-auto">
      <div className="w-full max-w-4xl rounded-2xl bg-gradient-to-b from-[#07314F] to-[#042036] border border-[#38BDF8]/30 shadow-2xl overflow-hidden my-auto text-slate-100">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 bg-[#031B2E]/75 border-b border-[#38BDF8]/20">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-emerald-500/15 border border-emerald-400/35 text-emerald-300 flex items-center justify-center">
              <FileSpreadsheet className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-bold text-sm sm:text-base text-white">
                {isEn ? 'Import from Excel Sheet' : 'رفع بيانات من شيت إكسيل'}
              </h3>
              <p className="text-[11px] text-sky-200/75">
                {isEn
                  ? 'Upload .xlsx, .xls, or .csv directly into any Support & Systems Hub section.'
                  : 'ارفع ملف Excel أو CSV مباشرة داخل أي قسم في دليل الأنظمة والدعم.'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg hover:bg-white/10 text-sky-200 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4 text-xs max-h-[80vh] overflow-y-auto">
          {/* Target Section + Template Download */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block font-semibold text-sky-200 mb-1">
                {isEn ? 'Target Section' : 'القسم المستهدف'}
              </label>
              <select
                value={selectedCategoryId}
                disabled={Boolean(lockedCategoryId)}
                onChange={(e) => {
                  setSelectedCategoryId(e.target.value);
                  setSelectedSubId('');
                }}
                className={`${inputClass} disabled:opacity-70`}
              >
                {categories.map((c) => (
                  <option key={c.id} value={c.id} className="bg-[#042036] text-white">
                    {isEn ? c.nameEn : c.nameAr}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block font-semibold text-sky-200 mb-1">
                {isEn ? 'Subcategory (Optional)' : 'القسم الفرعي (اختياري)'}
              </label>
              <select
                value={selectedSubId}
                onChange={(e) => setSelectedSubId(e.target.value)}
                className={inputClass}
              >
                <option value="" className="bg-[#042036] text-white">
                  {isEn ? 'Use Excel column / General' : 'حسب الشيت / عام'}
                </option>
                {targetSubcategories.map((s) => (
                  <option key={s.id} value={s.id} className="bg-[#042036] text-white">
                    {isEn ? s.nameEn : s.nameAr}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex items-end">
              {selectedCategory && (
                <button
                  type="button"
                  onClick={() => downloadCategoryExcelTemplate(selectedCategory, isEn)}
                  className="w-full h-[38px] rounded-xl border border-emerald-400/35 bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-200 font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>{isEn ? 'Download Template' : 'تحميل نموذج Excel'}</span>
                </button>
              )}
            </div>
          </div>

          {/* Drop Zone */}
          <label
            onDragOver={(e) => {
              e.preventDefault();
              setIsDragging(true);
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={(e) => {
              e.preventDefault();
              setIsDragging(false);
              const f = e.dataTransfer.files?.[0];
              if (f) processFile(f);
            }}
            className={`block rounded-2xl border-2 border-dashed p-6 text-center cursor-pointer transition-all ${
              isDragging
                ? 'border-cyan-400 bg-cyan-500/15'
                : 'border-[#38BDF8]/30 bg-[#031B2E]/55 hover:border-cyan-400/55 hover:bg-[#031B2E]/75'
            }`}
          >
            <input
              type="file"
              accept=".xlsx,.xls,.csv"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) processFile(f);
                e.target.value = '';
              }}
            />
            <Upload className="w-8 h-8 text-cyan-300 mx-auto mb-2" />
            {fileName ? (
              <div className="space-y-1">
                <div className="font-bold text-white">{fileName}</div>
                <div className="text-[11px] text-emerald-300">
                  {isEn
                    ? `${rows.length} rows detected · Click to replace file`
                    : `تم قراءة ${rows.length} صف · اضغط لتغيير الملف`}
                </div>
              </div>
            ) : (
              <div className="space-y-1">
                <div className="font-bold text-white">
                  {isEn
                    ? 'Drop your Excel sheet here or click to browse'
                    : 'اسحب ملف الإكسيل هنا أو اضغط لاختيار ملف'}
                </div>
                <div className="text-[11px] text-sky-200/70">
                  {isEn ? 'Supports .xlsx, .xls, .csv (Arabic & English headers)' : 'يدعم صيغ .xlsx و .xls و .csv (بعناوين عربي أو إنجليزي)'}
                </div>
              </div>
            )}
          </label>

          {/* Sheet Selector & Import Options */}
          {rows.length > 0 && (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 p-3.5 rounded-xl bg-[#031B2E]/60 border border-[#38BDF8]/20">
                {sheetNames.length > 1 && (
                  <div>
                    <label className="block text-[11px] font-semibold text-sky-200 mb-1">
                      {isEn ? 'Excel Sheet Tab' : 'صفحة الشيت'}
                    </label>
                    <select
                      value={activeSheet}
                      onChange={(e) => handleSheetChange(e.target.value)}
                      className={inputClass}
                    >
                      {sheetNames.map((name) => (
                        <option key={name} value={name} className="bg-[#042036] text-white">
                          {name}
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                <div>
                  <label className="block text-[11px] font-semibold text-sky-200 mb-1">
                    {isEn ? 'Import Mode' : 'طريقة الاستيراد'}
                  </label>
                  <select
                    value={importMode}
                    onChange={(e) => setImportMode(e.target.value as 'append' | 'upsert')}
                    className={inputClass}
                  >
                    <option value="append" className="bg-[#042036] text-white">
                      {isEn ? 'Add all as new records' : 'إضافة الكل كسجلات جديدة'}
                    </option>
                    <option value="upsert" className="bg-[#042036] text-white">
                      {isEn ? 'Update matching titles & add new' : 'تحديث المتطابق بالاسم وإضافة الجديد'}
                    </option>
                  </select>
                </div>

                {canApprove && (
                  <div>
                    <label className="block text-[11px] font-semibold text-sky-200 mb-1">
                      {isEn ? 'Publish Status' : 'حالة النشر'}
                    </label>
                    <select
                      value={approvalStatus}
                      onChange={(e) => setApprovalStatus(e.target.value as KcApprovalStatus)}
                      className={inputClass}
                    >
                      <option value="approved" className="bg-[#042036] text-white">
                        {isEn ? 'Approved (Visible immediately)' : 'معتمد (ظاهر مباشرة)'}
                      </option>
                      <option value="pending" className="bg-[#042036] text-white">
                        {isEn ? 'Pending Review' : 'قيد المراجعة'}
                      </option>
                      <option value="draft" className="bg-[#042036] text-white">
                        {isEn ? 'Draft' : 'مسودة'}
                      </option>
                    </select>
                  </div>
                )}
              </div>

              {/* Column Mapping */}
              <div className="rounded-xl bg-[#031B2E]/55 border border-[#38BDF8]/20 p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h4 className="font-bold text-white text-xs">
                    {isEn ? 'Column Mapping (Auto-Detected)' : 'ربط أعمدة الإكسيل (تم التعرف التلقائي)'}
                  </h4>
                  <button
                    type="button"
                    onClick={() => selectedCategory && setMapping(autoMapHeaders(headers, selectedCategory.type))}
                    className="text-[11px] text-cyan-300 hover:text-cyan-200 inline-flex items-center gap-1 cursor-pointer"
                  >
                    <RefreshCw className="w-3 h-3" />
                    <span>{isEn ? 'Auto-map again' : 'إعادة الربط التلقائي'}</span>
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                  {fields.map((f) => (
                    <div key={f.key} className="space-y-1">
                      <label className="text-[11px] text-sky-200/85 font-medium flex items-center gap-1">
                        <span>{isEn ? f.labelEn : f.labelAr}</span>
                        {f.required && <span className="text-rose-400">*</span>}
                      </label>
                      <select
                        value={mapping[f.key] || ''}
                        onChange={(e) =>
                          setMapping((prev) => ({
                            ...prev,
                            [f.key]: e.target.value,
                          }))
                        }
                        className="w-full rounded-lg border border-[#38BDF8]/25 bg-[#042036] px-2.5 py-1.5 text-[11px] text-white focus:outline-none focus:ring-1 focus:ring-cyan-400"
                      >
                        <option value="">{isEn ? '— Skip —' : '— تجاهل —'}</option>
                        {headers.map((h) => (
                          <option key={h} value={h}>
                            {h}
                          </option>
                        ))}
                      </select>
                    </div>
                  ))}
                </div>
              </div>

              {/* Validation Banner & Preview Table */}
              <div className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                  <div className="flex items-center gap-2 text-emerald-300 font-semibold">
                    <CheckCircle2 className="w-4 h-4" />
                    <span className="tabular-nums">
                      {isEn
                        ? `${conversion.items.length} ready to import`
                        : `${conversion.items.length} سجل جاهز للاستيراد`}
                    </span>
                  </div>
                  {conversion.skippedCount > 0 && (
                    <div className="flex items-center gap-1.5 text-amber-300">
                      <AlertCircle className="w-3.5 h-3.5" />
                      <span className="tabular-nums">
                        {isEn
                          ? `${conversion.skippedCount} rows skipped (missing title)`
                          : `تم تخطي ${conversion.skippedCount} صف (بدون عنوان/اسم)`}
                      </span>
                    </div>
                  )}
                </div>

                {conversion.items.length > 0 && (
                  <div className="rounded-xl border border-[#38BDF8]/20 overflow-hidden bg-[#031B2E]/60">
                    <div className="overflow-x-auto">
                      <table className="w-full text-[11px] text-start">
                        <thead className="bg-[#07314F]/90 text-sky-200 border-b border-[#38BDF8]/20">
                          <tr>
                            <th className="py-2 px-3 text-start font-bold">#</th>
                            <th className="py-2 px-3 text-start font-bold">
                              {isEn ? 'Title / Name' : 'الاسم / العنوان'}
                            </th>
                            <th className="py-2 px-3 text-start font-bold">
                              {isEn ? 'Summary / Key Info' : 'الوصف / المعلومة الأساسية'}
                            </th>
                            <th className="py-2 px-3 text-start font-bold">
                              {isEn ? 'Owner' : 'المالك'}
                            </th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#38BDF8]/10 text-slate-200">
                          {conversion.items.slice(0, 6).map((item, idx) => {
                            const keyInfo =
                              item.summary ||
                              item.details?.systemUrl ||
                              item.details?.email ||
                              item.details?.phone ||
                              item.details?.code ||
                              item.details?.meaning ||
                              '—';
                            return (
                              <tr key={item.id}>
                                <td className="py-2 px-3 text-sky-300/70 tabular-nums">{idx + 1}</td>
                                <td className="py-2 px-3 font-semibold text-white">{item.title}</td>
                                <td className="py-2 px-3 text-sky-100/80 max-w-xs truncate">{keyInfo}</td>
                                <td className="py-2 px-3 text-sky-200/75">{item.owner}</td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}
              </div>
            </>
          )}

          {/* Footer Actions */}
          <div className="flex items-center justify-end gap-2 pt-3 border-t border-[#38BDF8]/20">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl border border-[#38BDF8]/25 bg-white/5 hover:bg-white/10 text-sky-100 font-semibold cursor-pointer"
            >
              {isEn ? 'Cancel' : 'إلغاء'}
            </button>
            <button
              type="button"
              disabled={conversion.items.length === 0 || !mapping.title}
              onClick={handleConfirmImport}
              className="px-5 py-2 rounded-xl bg-gradient-to-r from-[#00AEC7] to-emerald-500 hover:from-[#00C2DE] hover:to-emerald-400 disabled:opacity-40 text-white font-bold flex items-center gap-1.5 shadow-lg shadow-cyan-900/40 cursor-pointer"
            >
              <Upload className="w-4 h-4" />
              <span>
                {isEn
                  ? `Import ${conversion.items.length} Records`
                  : `استيراد وحفظ ${conversion.items.length} سجل`}
              </span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

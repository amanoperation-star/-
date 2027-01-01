import React, { useState } from 'react';
import { X, Upload, FileSpreadsheet, CheckCircle, AlertCircle, ArrowRight, Layers } from 'lucide-react';
import * as XLSX from 'xlsx';
import { ManagedIssue, IssueMgmtStatus } from '../../types/issueMgmt';

interface ExcelImportModalProps {
  isOpen: boolean;
  onClose: () => void;
  onImport: (importedIssues: Partial<ManagedIssue>[]) => void;
  currentHandlerDefault: string;
}

export const ExcelImportModal: React.FC<ExcelImportModalProps> = ({
  isOpen,
  onClose,
  onImport,
  currentHandlerDefault,
}) => {
  const [parsedRows, setParsedRows] = useState<any[]>([]);
  const [fileName, setFileName] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [previewMode, setPreviewMode] = useState(false);

  if (!isOpen) return null;

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setFileName(file.name);
    setErrorMsg('');

    const reader = new FileReader();
    reader.onload = (evt) => {
      try {
        const bstr = evt.target?.result;
        const wb = XLSX.read(bstr, { type: 'binary' });
        const wsname = wb.SheetNames[0];
        const ws = wb.Sheets[wsname];
        const data = XLSX.utils.sheet_to_json(ws, { defval: '' });

        if (!data || data.length === 0) {
          setErrorMsg('الملف المرفوع فارغ أو لا يحتوي على بيانات صالحة.');
          return;
        }

        // Map columns flexibly
        const mapped = data.map((row: any, idx: number) => {
          const serviceName = 
            row['Issue Service / System'] || 
            row['Service'] || 
            row['System'] || 
            row['الخدمة'] || 
            row['النظام'] || 
            row['الخدمة / النظام'] || 
            `System Service ${idx + 1}`;

          const description = 
            row['Issue Description'] || 
            row['Description'] || 
            row['الوصف'] || 
            row['تفاصيل المشكلة'] || 
            '';

          const lastAction = 
            row['Last Action'] || 
            row['Action'] || 
            row['الإجراء الأخير'] || 
            row['آخر إجراء'] || 
            'Imported via Excel';

          const rawDate =
            row['Created Date'] ||
            row['Created At'] ||
            row['Open Date'] ||
            row['تاريخ الفتح'] ||
            row['تاريخ الإنشاء'] ||
            row['Last Time Update'] ||
            row['Update Time'] ||
            row['تاريخ التحديث'] ||
            row['آخر تحديث'];

          const parsedCreatedIso = (() => {
            if (typeof rawDate === 'number' && rawDate > 20000 && rawDate < 80000) {
              const ed = XLSX.SSF.parse_date_code(rawDate);
              if (ed && ed.y) {
                const dt = new Date(ed.y, ed.m - 1, ed.d, ed.H || 0, ed.M || 0, Math.floor(ed.S || 0));
                if (!isNaN(dt.getTime())) return dt.toISOString();
              }
            }
            const s = String(rawDate || '').trim();
            if (!s) return '';
            const dmy = s.match(/^(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{2,4})(?:\s+(\d{1,2}):(\d{2}))?/);
            if (dmy) {
              const p1 = parseInt(dmy[1], 10);
              const p2 = parseInt(dmy[2], 10);
              const yr = parseInt(dmy[3], 10);
              const fullYr = yr < 100 ? 2000 + yr : yr;
              const day = p1 <= 12 && p2 > 12 ? p2 : p1;
              const month = p1 <= 12 && p2 > 12 ? p1 : p2;
              const h = dmy[4] ? parseInt(dmy[4], 10) : 0;
              const m = dmy[5] ? parseInt(dmy[5], 10) : 0;
              const dt = new Date(fullYr, month - 1, day, h, m, 0);
              if (!isNaN(dt.getTime())) return dt.toISOString();
            }
            const dt = new Date(s);
            return !isNaN(dt.getTime()) ? dt.toISOString() : '';
          })();

          const lastTimeUpdate =
            (rawDate !== undefined && rawDate !== null && String(rawDate).trim() !== ''
              ? (parsedCreatedIso ? parsedCreatedIso.replace('T', ' ').substring(0, 16) : String(rawDate))
              : new Date().toISOString().replace('T', ' ').substring(0, 16));

          const lastHandler = 
            row['Last Handler'] || 
            row['Handler'] || 
            row['المسؤول'] || 
            currentHandlerDefault;

          const rawStatus = 
            row['Status / Next Step'] || 
            row['Status'] || 
            row['الحالة'] || 
            'Open';

          let status: IssueMgmtStatus = 'Open';
          const stLower = String(rawStatus).toLowerCase();
          if (stLower.includes('progress') || stLower.includes('قيد العمل')) status = 'In Progress';
          else if (stLower.includes('pending') || stLower.includes('معلقة')) status = 'Pending';
          else if (stLower.includes('external') || stLower.includes('خارجي')) status = 'Waiting for External Party';
          else if (stLower.includes('escalated') || stLower.includes('مصعّدة')) status = 'Escalated';
          else if (stLower.includes('resolved') || stLower.includes('تم الحل')) status = 'Resolved';
          else if (stLower.includes('closed') || stLower.includes('مغلقة')) status = 'Closed';

          const nextStep = 
            row['Next Step'] || 
            row['الخطوة القادمة'] || 
            (typeof rawStatus === 'string' && rawStatus.includes('/') ? rawStatus.split('/')[1]?.trim() : '') || 
            'Review and follow up';

          return {
            id: `IM-EX-${Date.now().toString().slice(-4)}-${idx}`,
            serviceName: String(serviceName),
            description: String(description),
            lastAction: String(lastAction),
            lastTimeUpdate: String(lastTimeUpdate),
            lastHandler: String(lastHandler),
            status,
            nextStep: String(nextStep),
            history: [
              {
                id: `H-IMP-${Math.random().toString(36).substr(2, 6)}`,
                timestamp: String(lastTimeUpdate),
                actor: String(lastHandler),
                action: String(lastAction),
                status,
                notes: 'Imported from Excel file'
              }
            ],
            createdAt: parsedCreatedIso || new Date().toISOString()
          };
        });

        setParsedRows(mapped);
        setPreviewMode(true);
      } catch (err: any) {
        setErrorMsg('حدث خطأ أثناء قراءة ملف Excel: ' + (err.message || 'تنسيق غير ممدوح'));
      }
    };
    reader.onerror = () => {
      setErrorMsg('تعذر قراءة الملف.');
    };
    reader.readAsBinaryString(file);
  };

  const handleConfirmImport = () => {
    onImport(parsedRows);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-slate-900 border border-slate-800 rounded-3xl w-full max-w-4xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-800 flex items-center justify-between bg-slate-950/40">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-400 flex items-center justify-center">
              <FileSpreadsheet className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-white">استيراد بيانات المشاكل من ملف Excel</h3>
              <p className="text-xs text-slate-400">رفع واستعراض البيانات وتحديث السجلات تلقائياً دون تكرار</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-slate-800 hover:bg-slate-700 text-slate-300 flex items-center justify-center transition cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Content */}
        <div className="p-6 overflow-y-auto space-y-6 flex-1">
          {!previewMode ? (
            <div className="border-2 border-dashed border-slate-700 hover:border-emerald-500/50 rounded-3xl p-10 text-center space-y-4 bg-slate-950/30 transition group">
              <div className="w-16 h-16 mx-auto rounded-2xl bg-emerald-500/10 text-emerald-400 flex items-center justify-center group-hover:scale-110 transition-transform">
                <Upload className="w-8 h-8" />
              </div>
              <div className="space-y-1">
                <p className="text-sm font-bold text-white">اختر ملف Excel أو اسحبه وأفله هنا</p>
                <p className="text-xs text-slate-400">يدعم تنسيقات .xlsx, .xls, .csv بالأعمدة المطلوبة</p>
              </div>
              <label className="inline-block">
                <input
                  type="file"
                  accept=".xlsx, .xls, .csv"
                  onChange={handleFileUpload}
                  className="hidden"
                />
                <span className="px-5 py-2.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-bold transition shadow-lg shadow-emerald-600/30 cursor-pointer inline-flex items-center gap-2">
                  <FileSpreadsheet className="w-4 h-4" />
                  استعراض الملف
                </span>
              </label>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="flex items-center justify-between bg-slate-950/50 p-3.5 rounded-2xl border border-slate-800">
                <div className="flex items-center gap-2 text-xs font-bold text-emerald-400">
                  <CheckCircle className="w-4 h-4" />
                  <span>تم بنجاح قراءة الملف: <strong className="text-white">{fileName}</strong> ({parsedRows.length} سجل)</span>
                </div>
                <button
                  onClick={() => setPreviewMode(false)}
                  className="text-xs text-slate-400 hover:text-white underline cursor-pointer"
                >
                  اختيار ملف آخر
                </button>
              </div>

              {/* Preview Table */}
              <div className="border border-slate-800 rounded-2xl overflow-hidden">
                <div className="max-h-72 overflow-y-auto">
                  <table className="w-full text-right text-xs">
                    <thead className="bg-slate-950 text-slate-400 font-bold sticky top-0 border-b border-slate-800">
                      <tr>
                        <th className="p-3">الخدمة / النظام</th>
                        <th className="p-3">وصف المشكلة</th>
                        <th className="p-3">الإجراء الأخير</th>
                        <th className="p-3">المسؤول</th>
                        <th className="p-3">الحالة</th>
                        <th className="p-3">الخطوة القادمة</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800 text-slate-300">
                      {parsedRows.map((row, idx) => (
                        <tr key={idx} className="hover:bg-slate-800/40">
                          <td className="p-3 font-bold text-white">{row.serviceName}</td>
                          <td className="p-3 max-w-xs truncate" title={row.description}>{row.description}</td>
                          <td className="p-3">{row.lastAction}</td>
                          <td className="p-3">{row.lastHandler}</td>
                          <td className="p-3">
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-800 text-slate-200">
                              {row.status}
                            </span>
                          </td>
                          <td className="p-3">{row.nextStep}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {errorMsg && (
            <div className="p-3 rounded-xl bg-rose-500/15 border border-rose-500/30 text-rose-300 text-xs flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-4 border-t border-slate-800 flex items-center justify-end gap-3 bg-slate-950/40">
          <button
            onClick={onClose}
            className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-xl text-xs font-bold transition cursor-pointer"
          >
            إلغاء
          </button>
          {previewMode && (
            <button
              onClick={handleConfirmImport}
              className="px-5 py-2 bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white rounded-xl text-xs font-bold transition shadow-lg shadow-emerald-600/30 flex items-center gap-2 cursor-pointer"
            >
              <span>تأكيد الاستيراد وحفظ البيانات</span>
              <ArrowRight className="w-4 h-4 rtl:rotate-180" />
            </button>
          )}
        </div>
      </div>
    </div>
  );
};

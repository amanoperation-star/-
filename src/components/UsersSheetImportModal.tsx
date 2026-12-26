import React, { useMemo, useRef, useState } from 'react';
import * as XLSX from 'xlsx';
import {
  Download,
  Upload,
  X,
  FileSpreadsheet,
  CheckCircle2,
  AlertTriangle,
  Users,
  RefreshCw,
} from 'lucide-react';
import { AppUser, UserRole } from '../types';
import { getDefaultPermissionsForRole } from '../utils/permissions';
import { getDefaultPasswordForRole, hashPassword } from '../utils/password';

export interface BulkImportUserPayload {
  toAdd: Omit<AppUser, 'id'>[];
  toUpdate: { userId: string; updates: Partial<AppUser> }[];
}

interface UsersSheetImportModalProps {
  isOpen: boolean;
  onClose: () => void;
  existingUsers: AppUser[];
  onImportUsers: (payload: BulkImportUserPayload) => void;
}

interface ParsedUserRow {
  rowNum: number;
  name: string;
  username: string;
  email: string;
  password: string;
  role: UserRole;
  department: string;
  status: 'new' | 'duplicate' | 'invalid';
  reason?: string;
  existingUserId?: string;
}

const normalizeKey = (raw: string): string =>
  String(raw || '')
    .trim()
    .toLowerCase()
    .replace(/[\s_\-\/()]+/g, '');

const pickField = (row: Record<string, any>, aliases: string[]): string => {
  const keys = Object.keys(row);
  for (const alias of aliases) {
    const target = normalizeKey(alias);
    const matched = keys.find((k) => normalizeKey(k) === target);
    if (matched !== undefined && row[matched] !== undefined && row[matched] !== null) {
      const val = String(row[matched]).trim();
      if (val) return val;
    }
  }
  return '';
};

const normalizeRole = (raw: string): UserRole => {
  const v = String(raw || '').trim().toLowerCase();
  if (v === 'admin' || v === 'administrator' || v === 'مدير' || v === 'أدمن' || v === 'ادمن') {
    return 'Admin';
  }
  if (v === 'supervisor' || v === 'lead' || v === 'manager' || v === 'مشرف' || v === 'رئيس فريق') {
    return 'Supervisor';
  }
  return 'Agent';
};

export const downloadUsersExcelTemplate = () => {
  const sampleRows = [
    {
      name: 'أحمد محمد علي',
      username: 'ahmed.ali',
      email: 'ahmed.ali@company.com',
      password: '123',
      role: 'Agent',
      department: 'الدعم الفني والعمليات',
    },
    {
      name: 'سارة حسن',
      username: 'sara.hassan',
      email: 'sara.hassan@company.com',
      password: '123',
      role: 'Supervisor',
      department: 'إدارة الجودة والمتابعة',
    },
  ];

  const instructionsRows = [
    { Column: 'name', Required: 'Yes', Notes: 'الاسم الكامل للموظف (مثال: أحمد محمد علي)' },
    { Column: 'username', Required: 'Yes', Notes: 'اسم المستخدم للدخول بدون مسافات (مثال: ahmed.ali)' },
    { Column: 'email', Required: 'Optional', Notes: 'البريد الإلكتروني — لو تركته فارغاً سيتم توليده تلقائياً' },
    { Column: 'password', Required: 'Optional', Notes: 'كلمة المرور — الافتراضي 123 لو تركت فارغة' },
    { Column: 'role', Required: 'Optional', Notes: 'القيم المسموحة: Admin / Supervisor / Agent (الافتراضي Agent)' },
    { Column: 'department', Required: 'Optional', Notes: 'اسم القسم أو الفريق (الافتراضي: الدعم الفني والعمليات)' },
  ];

  const wb = XLSX.utils.book_new();
  const wsUsers = XLSX.utils.json_to_sheet(sampleRows);
  wsUsers['!cols'] = [
    { wch: 24 },
    { wch: 18 },
    { wch: 28 },
    { wch: 14 },
    { wch: 14 },
    { wch: 24 },
  ];
  XLSX.utils.book_append_sheet(wb, wsUsers, 'Users');

  const wsGuide = XLSX.utils.json_to_sheet(instructionsRows);
  wsGuide['!cols'] = [{ wch: 14 }, { wch: 10 }, { wch: 52 }];
  XLSX.utils.book_append_sheet(wb, wsGuide, 'Instructions');

  XLSX.writeFile(wb, 'Users_Template.xlsx');
};

export const exportCurrentUsersExcel = (users: AppUser[]) => {
  const rows = users.map((u) => ({
    name: u.name,
    username: u.username,
    email: u.email,
    password: '', // لا يتم تصدير كلمات المرور لأمان الحسابات — املأها فقط عند الرغبة في التغيير
    role: u.role,
    department: u.department,
  }));
  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.json_to_sheet(rows);
  ws['!cols'] = [
    { wch: 24 },
    { wch: 18 },
    { wch: 28 },
    { wch: 14 },
    { wch: 14 },
    { wch: 24 },
  ];
  XLSX.utils.book_append_sheet(wb, ws, 'Users');
  XLSX.writeFile(wb, `Users_Export_${new Date().toISOString().slice(0, 10)}.xlsx`);
};

export const UsersSheetImportModal: React.FC<UsersSheetImportModalProps> = ({
  isOpen,
  onClose,
  existingUsers,
  onImportUsers,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [fileName, setFileName] = useState<string>('');
  const [parsedRows, setParsedRows] = useState<ParsedUserRow[]>([]);
  const [updateExisting, setUpdateExisting] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string>('');
  const [isDragging, setIsDragging] = useState<boolean>(false);

  const existingByUsername = useMemo(() => {
    const map = new Map<string, AppUser>();
    for (const u of existingUsers) {
      map.set((u.username || '').trim().toLowerCase(), u);
    }
    return map;
  }, [existingUsers]);

  const parseFile = (file: File) => {
    setErrorMsg('');
    const reader = new FileReader();
    reader.onload = (ev) => {
      try {
        const data = new Uint8Array(ev.target?.result as ArrayBuffer);
        const wb = XLSX.read(data, { type: 'array' });
        const sheetName = wb.SheetNames[0];
        if (!sheetName) {
          setErrorMsg('الملف لا يحتوي على أي ورقة بيانات (Sheet).');
          return;
        }
        const ws = wb.Sheets[sheetName];
        const rawRows = XLSX.utils.sheet_to_json<Record<string, any>>(ws, { defval: '' });
        if (!rawRows || rawRows.length === 0) {
          setErrorMsg('الشيت فارغ — تأكد من إضافة صفوف اليوزرات أسفل العناوين.');
          return;
        }

        const seenInFile = new Set<string>();
        const rows: ParsedUserRow[] = rawRows.map((row, idx) => {
          const name = pickField(row, ['name', 'full_name', 'fullname', 'الاسم', 'الاسم الكامل', 'اسم الموظف', 'employee']);
          const rawUsername = pickField(row, ['username', 'user', 'login', 'userid', 'اسم المستخدم', 'اليوزر', 'معرف الدخول']);
          const email = pickField(row, ['email', 'mail', 'البريد', 'البريد الإلكتروني', 'الايميل', 'الإيميل']);
          const password = pickField(row, ['password', 'pass', 'pwd', 'كلمة المرور', 'الباسورد', 'الرقم السري']);
          const roleRaw = pickField(row, ['role', 'type', 'permission', 'الدور', 'الصلاحية', 'الوظيفة']);
          const department = pickField(row, ['department', 'dept', 'team', 'القسم', 'الفريق', 'الإدارة', 'الادارة']) || 'الدعم الفني والعمليات';

          const cleanUsername = (rawUsername || (email ? email.split('@')[0] : '')).trim().replace(/\s+/g, '.');
          const lowerUsername = cleanUsername.toLowerCase();
          const finalEmail = email || (cleanUsername ? `${cleanUsername}@company.com` : '');
          const role = normalizeRole(roleRaw);

          if (!name || !cleanUsername) {
            return {
              rowNum: idx + 2,
              name,
              username: cleanUsername,
              email: finalEmail,
              password,
              role,
              department,
              status: 'invalid' as const,
              reason: !name ? 'الاسم مفقود' : 'username مفقود',
            };
          }

          if (seenInFile.has(lowerUsername)) {
            return {
              rowNum: idx + 2,
              name,
              username: cleanUsername,
              email: finalEmail,
              password,
              role,
              department,
              status: 'invalid' as const,
              reason: 'مكرر داخل الشيت',
            };
          }
          seenInFile.add(lowerUsername);

          const existing = existingByUsername.get(lowerUsername);
          if (existing) {
            return {
              rowNum: idx + 2,
              name,
              username: cleanUsername,
              email: finalEmail,
              password,
              role,
              department,
              status: 'duplicate' as const,
              existingUserId: existing.id,
              reason: 'موجود مسبقاً',
            };
          }

          return {
            rowNum: idx + 2,
            name,
            username: cleanUsername,
            email: finalEmail,
            password,
            role,
            department,
            status: 'new' as const,
          };
        });

        setFileName(file.name);
        setParsedRows(rows);
      } catch (err: any) {
        setErrorMsg(`تعذر قراءة الملف: ${err?.message || 'صيغة غير مدعومة'}`);
      }
    };
    reader.readAsArrayBuffer(file);
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) parseFile(file);
    e.target.value = '';
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) parseFile(file);
  };

  const stats = useMemo(() => {
    let added = 0;
    let duplicate = 0;
    let invalid = 0;
    for (const r of parsedRows) {
      if (r.status === 'new') added++;
      else if (r.status === 'duplicate') duplicate++;
      else invalid++;
    }
    return { total: parsedRows.length, added, duplicate, invalid };
  }, [parsedRows]);

  const actionableCount = stats.added + (updateExisting ? stats.duplicate : 0);

  const handleConfirmImport = async () => {
    const toAdd: Omit<AppUser, 'id'>[] = [];
    const toUpdate: { userId: string; updates: Partial<AppUser> }[] = [];

    for (const r of parsedRows) {
      if (r.status === 'new') {
        const rawPass = r.password ? r.password : getDefaultPasswordForRole(r.role);
        const hashedPassword = await hashPassword(rawPass);
        toAdd.push({
          name: r.name,
          username: r.username,
          email: r.email,
          password: hashedPassword,
          role: r.role,
          department: r.department,
          avatar: r.name.trim().charAt(0).toUpperCase() || 'U',
          permissions: getDefaultPermissionsForRole(r.role),
        });
      } else if (r.status === 'duplicate' && updateExisting && r.existingUserId) {
        const updates: Partial<AppUser> = {
          name: r.name,
          email: r.email,
          role: r.role,
          department: r.department,
          permissions: getDefaultPermissionsForRole(r.role),
        };
        if (r.password) {
          updates.password = await hashPassword(r.password);
        }
        toUpdate.push({
          userId: r.existingUserId,
          updates,
        });
      }
    }

    if (toAdd.length === 0 && toUpdate.length === 0) return;
    onImportUsers({ toAdd, toUpdate });
    setParsedRows([]);
    setFileName('');
    onClose();
  };

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/65 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="w-full max-w-4xl max-h-[90vh] flex flex-col rounded-2xl bg-white dark:bg-[#073A5B] border border-sky-200 dark:border-[#38BDF8]/36 shadow-xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
        dir="rtl"
      >
        {/* Header */}
        <div className="px-5 py-4 flex flex-wrap items-center justify-between gap-3 border-b border-sky-100 dark:border-[#38BDF8]/24 bg-sky-50/80 dark:bg-[#06324E]">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-emerald-100 dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 flex items-center justify-center">
              <FileSpreadsheet className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-sm sm:text-base font-black text-slate-900 dark:text-white">
                رفع واستيراد حسابات الموظفين (Excel / CSV)
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-sky-100/75">
                حمّل الشيت النموذج، املأ بيانات الموظفين، وارفعه مباشرة لإنشاء الحسابات دفعة واحدة.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-500 hover:bg-white dark:text-sky-200 dark:hover:bg-[#0E5683] transition cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 overflow-y-auto space-y-4 flex-1">
          {/* Template & Export Row */}
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={downloadUsersExcelTemplate}
              className="px-3.5 py-2 rounded-xl text-xs font-bold bg-emerald-600 hover:bg-emerald-700 text-white flex items-center gap-1.5 transition cursor-pointer shadow-xs"
            >
              <Download className="w-3.5 h-3.5" />
              <span>تحميل شيت نموذج جاهز (Users_Template.xlsx)</span>
            </button>
            <button
              type="button"
              onClick={() => exportCurrentUsersExcel(existingUsers)}
              className="px-3.5 py-2 rounded-xl text-xs font-bold bg-white hover:bg-sky-50 text-sky-800 border border-sky-300 dark:bg-[#0A4E78] dark:hover:bg-[#0E6091] dark:text-white dark:border-[#38BDF8]/30 flex items-center gap-1.5 transition cursor-pointer"
            >
              <Users className="w-3.5 h-3.5" />
              <span>تصدير اليوزرات الحالية ({existingUsers.length})</span>
            </button>
          </div>

          {/* Dropzone */}
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setIsDragging(true);
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={handleDrop}
            onClick={() => fileInputRef.current?.click()}
            className={`rounded-2xl border-2 border-dashed p-6 text-center transition cursor-pointer ${
              isDragging
                ? 'border-sky-500 bg-sky-50 dark:bg-sky-500/15'
                : 'border-sky-300 dark:border-[#38BDF8]/35 bg-sky-50/40 dark:bg-[#06324E]/60 hover:bg-sky-50/80 dark:hover:bg-[#0A4E78]/40'
            }`}
          >
            <input
              ref={fileInputRef}
              type="file"
              accept=".xlsx,.xls,.csv"
              onChange={handleFileChange}
              className="hidden"
            />
            <Upload className="w-8 h-8 mx-auto text-sky-600 dark:text-cyan-300 mb-2" />
            <p className="text-xs sm:text-sm font-black text-slate-800 dark:text-white">
              {fileName
                ? `تم اختيار الملف: ${fileName} — اضغط لتغييره`
                : 'اضغط هنا لاختيار شيت Excel / CSV أو اسحبه وأفلته'}
            </p>
            <p className="text-[11px] text-slate-500 dark:text-sky-200/70 mt-1">
              يدعم الأعمدة بالعربي أو الإنجليزي: name / username / email / password / role / department
            </p>
          </div>

          {errorMsg && (
            <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-400/35 text-xs font-bold text-rose-700 dark:text-rose-200 flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* Summary & Preview Table */}
          {parsedRows.length > 0 && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2 text-xs font-bold tabular-nums">
                  <span className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-[#06324E] text-slate-700 dark:text-sky-100">
                    Total: {stats.total}
                  </span>
                  <span className="px-2.5 py-1 rounded-lg bg-emerald-100 dark:bg-emerald-500/20 text-emerald-800 dark:text-emerald-300">
                    New: {stats.added}
                  </span>
                  {stats.duplicate > 0 && (
                    <span className="px-2.5 py-1 rounded-lg bg-amber-100 dark:bg-amber-500/20 text-amber-800 dark:text-amber-300">
                      Existing: {stats.duplicate}
                    </span>
                  )}
                  {stats.invalid > 0 && (
                    <span className="px-2.5 py-1 rounded-lg bg-rose-100 dark:bg-rose-500/20 text-rose-800 dark:text-rose-300">
                      Invalid: {stats.invalid}
                    </span>
                  )}
                </div>

                {stats.duplicate > 0 && (
                  <label className="inline-flex items-center gap-2 text-xs font-bold text-slate-700 dark:text-sky-100 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={updateExisting}
                      onChange={(e) => setUpdateExisting(e.target.checked)}
                      className="w-4 h-4 rounded accent-sky-600 cursor-pointer"
                    />
                    <span className="inline-flex items-center gap-1">
                      <RefreshCw className="w-3.5 h-3.5 text-amber-500" />
                      تحديث بيانات الحسابات الموجودة تلقائياً
                    </span>
                  </label>
                )}
              </div>

              <div className="rounded-2xl border border-slate-200 dark:border-[#38BDF8]/24 overflow-x-auto max-h-72">
                <table className="w-full text-right text-xs">
                  <thead className="bg-slate-50 dark:bg-[#06324E] text-slate-700 dark:text-sky-100 font-bold sticky top-0 border-b border-slate-200 dark:border-[#38BDF8]/22">
                    <tr>
                      <th className="p-2.5">#</th>
                      <th className="p-2.5">الاسم</th>
                      <th className="p-2.5">Username</th>
                      <th className="p-2.5">Email</th>
                      <th className="p-2.5">Password</th>
                      <th className="p-2.5">Role</th>
                      <th className="p-2.5">Department</th>
                      <th className="p-2.5">الحالة</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-white/10">
                    {parsedRows.map((row) => (
                      <tr
                        key={`${row.rowNum}-${row.username}`}
                        className="bg-white/80 dark:bg-[#083F62]/60"
                      >
                        <td className="p-2.5 font-mono text-slate-400 tabular-nums">{row.rowNum}</td>
                        <td className="p-2.5 font-bold text-slate-900 dark:text-white">{row.name || '—'}</td>
                        <td className="p-2.5 font-mono text-slate-700 dark:text-sky-100">{row.username || '—'}</td>
                        <td className="p-2.5 font-mono text-slate-500 dark:text-sky-200/75 text-[11px]">{row.email || '—'}</td>
                        <td className="p-2.5 font-mono text-slate-600 dark:text-sky-200/80">{row.password}</td>
                        <td className="p-2.5 font-bold text-indigo-700 dark:text-indigo-300">{row.role}</td>
                        <td className="p-2.5 text-slate-600 dark:text-sky-100/80">{row.department}</td>
                        <td className="p-2.5">
                          {row.status === 'new' && (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-100 text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-300 text-[10px] font-bold">
                              <CheckCircle2 className="w-3 h-3" />
                              New
                            </span>
                          )}
                          {row.status === 'duplicate' && (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-100 text-amber-800 dark:bg-amber-500/20 dark:text-amber-300 text-[10px] font-bold">
                              {updateExisting ? 'Update' : 'Skip'}
                            </span>
                          )}
                          {row.status === 'invalid' && (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-rose-100 text-rose-800 dark:bg-rose-500/20 dark:text-rose-300 text-[10px] font-bold">
                              {row.reason || 'Invalid'}
                            </span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-3.5 border-t border-sky-100 dark:border-[#38BDF8]/24 bg-sky-50/70 dark:bg-[#06324E] flex items-center justify-between gap-3">
          <span className="text-[11px] font-bold text-slate-600 dark:text-sky-100/75">
            {parsedRows.length > 0
              ? `سيتم تنفيذ ${actionableCount} عملية (${stats.added} حساب جديد${updateExisting && stats.duplicate > 0 ? ` + ${stats.duplicate} تحديث` : ''})`
              : 'بانتظار رفع ملف Excel أو CSV...'}
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl text-xs font-bold bg-slate-200 hover:bg-slate-300 text-slate-700 dark:bg-[#0A4E78] dark:hover:bg-[#0E6091] dark:text-sky-100 transition cursor-pointer"
            >
              إلغاء
            </button>
            <button
              type="button"
              disabled={actionableCount === 0}
              onClick={handleConfirmImport}
              className="px-4 py-2 rounded-xl text-xs font-bold bg-sky-600 hover:bg-sky-700 dark:bg-gradient-to-r dark:from-[#00B4C7] dark:to-[#0866FF] text-white transition cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed flex items-center gap-1.5"
            >
              <Upload className="w-3.5 h-3.5" />
              <span>استيراد وتفعيل ({actionableCount})</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

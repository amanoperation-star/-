import React, { useState, useEffect, useCallback } from 'react';
import {
  Database,
  Table as TableIcon,
  Search,
  RefreshCw,
  Trash2,
  Copy,
  Check,
  Code2,
  CheckCircle2,
  AlertTriangle,
  FileCode,
  ShieldAlert,
  Lock,
} from 'lucide-react';
import { authFetch } from '../utils/authSession';
import { ConfirmActionModal } from './ConfirmActionModal';
import supabaseSchemaSql from '../data/supabase_schema.sql?raw';

interface TableEditorTabProps {
  supabaseConfig: { url: string; key: string };
  onSyncNow?: () => void;
}

type TableName =
  | 'issues'
  | 'app_users'
  | 'cab_activities'
  | 'crisis_incidents'
  | 'personal_tasks'
  | 'system_cloud_store'
  | 'audit_logs';

const TABLE_ITEMS: { key: TableName; label: string; hint: string }[] = [
  { key: 'issues', label: 'التذاكر والبلاغات', hint: 'issues' },
  { key: 'app_users', label: 'المستخدمين', hint: 'app_users' },
  { key: 'cab_activities', label: 'اعتماد التغيير', hint: 'cab_activities' },
  { key: 'crisis_incidents', label: 'مركز الأزمات', hint: 'crisis_incidents' },
  { key: 'personal_tasks', label: 'المهام اليومية', hint: 'personal_tasks' },
  { key: 'system_cloud_store', label: 'تخزين النظام', hint: 'system_cloud_store' },
  { key: 'audit_logs', label: 'سجل التدقيق', hint: 'audit_logs' },
];

const DEFAULT_COLUMNS: Record<TableName, string[]> = {
  issues: ['id', 'client', 'type', 'status', 'priority', 'assigned', 'created_at'],
  app_users: ['id', 'name', 'username', 'email', 'role', 'department'],
  cab_activities: ['id', 'activity_name', 'status', 'requestor', 'risk_level'],
  crisis_incidents: ['id', 'sender', 'system_affected', 'start_time', 'impact', 'owner', 'status'],
  personal_tasks: ['id', 'user_name', 'date_key', 'bucket', 'title', 'priority'],
  system_cloud_store: ['key', 'data', 'updated_at'],
  audit_logs: ['id', 'timestamp', 'user_name', 'action', 'details'],
};

interface TableErrorState {
  title: string;
  description: string;
  raw?: string;
  kind: 'rls' | 'missing' | 'general';
}

export const TableEditorTab: React.FC<TableEditorTabProps> = ({ supabaseConfig }) => {
  const [selectedTable, setSelectedTable] = useState<TableName>('issues');
  const [tableData, setTableData] = useState<any[]>([]);
  const [loading, setLoading] = useState<boolean>(false);
  const [searchTerm, setSearchTerm] = useState<string>('');
  const [errorState, setErrorState] = useState<TableErrorState | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [copiedSql, setCopiedSql] = useState<boolean>(false);
  const [showSqlCode, setShowSqlCode] = useState<boolean>(false);
  const [hasServiceKey, setHasServiceKey] = useState<boolean>(true);
  const [pendingDeleteKey, setPendingDeleteKey] = useState<string | null>(null);

  const loadTableData = useCallback(async () => {
    setLoading(true);
    setErrorState(null);
    setSuccessMessage(null);

    try {
      const res = await authFetch(`/api/supabase/proxy/table/${encodeURIComponent(selectedTable)}`);
      const payload = await res.json().catch(() => null);

      if (typeof payload?.hasServiceRoleKey === 'boolean') {
        setHasServiceKey(payload.hasServiceRoleKey);
      }

      if (!res.ok || payload?.status !== 'ok') {
        const rawErr = String(payload?.error || `HTTP ${res.status}`);
        const isRls =
          payload?.code === 'rls_denied' ||
          res.status === 403 ||
          /permission denied|row-level security/i.test(rawErr);
        const isMissing =
          payload?.code === 'missing_table' ||
          res.status === 404 ||
          /does not exist|could not find the table/i.test(rawErr);

        setTableData([]);
        if (isRls) {
          setErrorState({
            kind: 'rls',
            title: `الجدول «${selectedTable}» محمي بصلاحيات الأمان (RLS)`,
            description: payload?.hasServiceRoleKey
              ? 'رغم وجود مفتاح الخدمة، قاعدة البيانات رفضت القراءة — راجع صلاحيات الجدول في Supabase.'
              : 'مفتاح التصفح العام (anon) ممنوع من قراءة هذا الجدول لحماية البيانات. أضف مفتاح SUPABASE_SERVICE_ROLE_KEY في AI Studio ← Settings ← Secrets ثم اضغط تحديث.',
            raw: rawErr,
          });
        } else if (isMissing) {
          setErrorState({
            kind: 'missing',
            title: `الجدول «${selectedTable}» غير موجود بعد`,
            description: 'يمكنك فتح كود SQL بالأعلى وتنفيذه في Supabase SQL Editor لإنشاء الجدول.',
            raw: rawErr,
          });
        } else {
          setErrorState({
            kind: 'general',
            title: 'تعذر تحميل بيانات الجدول حالياً',
            description: 'تأكد من إعدادات الاتصال بـ Supabase وحاول مرة أخرى.',
            raw: rawErr,
          });
        }
        return;
      }

      setTableData(Array.isArray(payload.rows) ? payload.rows : []);
    } catch (err: any) {
      setTableData([]);
      setErrorState({
        kind: 'general',
        title: 'تعذر الاتصال بالسيرفر',
        description: 'تحقق من تشغيل الخادم ثم أعد المحاولة.',
        raw: err?.message || 'Network error',
      });
    } finally {
      setLoading(false);
    }
  }, [selectedTable]);

  useEffect(() => {
    loadTableData();
  }, [loadTableData, supabaseConfig.url]);

  const executeDeleteRow = async (idOrKey: string) => {
    setErrorState(null);
    try {
      const res = await authFetch('/api/supabase/proxy/delete', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          table: selectedTable,
          ids: [String(idOrKey)],
        }),
      });
      const payload = await res.json().catch(() => null);

      if (!res.ok || payload?.status !== 'ok') {
        setErrorState({
          kind: 'general',
          title: 'تعذر حذف السجل',
          description:
            payload?.error ||
            'تأكد من إضافة SUPABASE_SERVICE_ROLE_KEY في الإعدادات لتفعيل الحذف عبر الخادم.',
        });
        return;
      }

      setSuccessMessage(`تم حذف السجل (${idOrKey}) بنجاح من جدول ${selectedTable}`);
      setTableData((prev) => prev.filter((item) => String(item.id ?? item.key) !== String(idOrKey)));
      setTimeout(() => setSuccessMessage(null), 3000);
    } catch (err: any) {
      setErrorState({
        kind: 'general',
        title: 'حدث خطأ أثناء الحذف',
        description: err?.message || 'تعذر تنفيذ عملية الحذف.',
      });
    }
  };

  const filteredData = tableData.filter((row) => {
    if (!searchTerm.trim()) return true;
    return JSON.stringify(row).toLowerCase().includes(searchTerm.toLowerCase().trim());
  });

  const handleCopySql = () => {
    navigator.clipboard.writeText(supabaseSchemaSql);
    setCopiedSql(true);
    setTimeout(() => setCopiedSql(false), 2500);
  };

  const columns: string[] =
    tableData.length === 0
      ? DEFAULT_COLUMNS[selectedTable]
      : Array.from<string>(
          tableData.slice(0, 10).reduce<Set<string>>((set, row) => {
            Object.keys(row || {}).forEach((k) => {
              if (!(selectedTable === 'app_users' && k === 'password')) set.add(k);
            });
            return set;
          }, new Set<string>())
        );

  const activeMeta = TABLE_ITEMS.find((t) => t.key === selectedTable);

  return (
    <div className="space-y-4">
      {/* Compact Header Card */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700/80 rounded-2xl p-4 sm:p-5 shadow-xs space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-sky-50 dark:bg-sky-500/15 border border-sky-200 dark:border-sky-500/30 flex items-center justify-center shrink-0">
              <TableIcon className="w-5 h-5 text-sky-600 dark:text-sky-400" />
            </div>
            <div>
              <h3 className="text-sm sm:text-base font-black text-slate-900 dark:text-white">
                مستعرض جداول قاعدة البيانات السحابية
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                يعرض السجلات المخزنة فعلياً في Supabase عبر الخادم بشكل آمن بدون كشف كلمات المرور
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleCopySql}
              className="px-3 py-1.5 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-[11px] font-bold flex items-center gap-1.5 transition cursor-pointer"
            >
              {copiedSql ? <Check className="w-3.5 h-3.5 text-emerald-200" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copiedSql ? 'تم النسخ' : 'نسخ كود SQL'}</span>
            </button>
            <button
              type="button"
              onClick={() => setShowSqlCode((v) => !v)}
              className="px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 text-[11px] font-bold flex items-center gap-1.5 transition cursor-pointer"
            >
              <Code2 className="w-3.5 h-3.5 text-sky-500" />
              <span>{showSqlCode ? 'إخفاء SQL' : 'عرض SQL'}</span>
            </button>
          </div>
        </div>

        {showSqlCode && (
          <div className="rounded-xl bg-slate-950 border border-slate-800 p-3.5 space-y-2">
            <div className="flex items-center justify-between text-[11px] font-bold text-emerald-400 border-b border-slate-800 pb-2">
              <span className="flex items-center gap-1.5">
                <FileCode className="w-3.5 h-3.5" />
                <span>كود إنشاء وتحديث جداول Supabase (SQL Editor)</span>
              </span>
              <span className="font-mono text-[10px] text-slate-500">PostgreSQL</span>
            </div>
            <pre
              dir="ltr"
              className="p-2.5 rounded-lg bg-slate-900 text-emerald-300 font-mono text-[11px] overflow-x-auto max-h-56 leading-relaxed"
            >
              {supabaseSchemaSql}
            </pre>
          </div>
        )}
      </div>

      {/* Clear Error Banner */}
      {errorState && (
        <div
          className={`p-4 rounded-2xl border flex items-start gap-3 ${
            errorState.kind === 'rls'
              ? 'bg-amber-50 dark:bg-amber-950/40 border-amber-300 dark:border-amber-500/40 text-amber-950 dark:text-amber-100'
              : 'bg-rose-50 dark:bg-rose-950/40 border-rose-300 dark:border-rose-500/40 text-rose-950 dark:text-rose-100'
          }`}
        >
          {errorState.kind === 'rls' ? (
            <ShieldAlert className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
          ) : (
            <AlertTriangle className="w-5 h-5 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
          )}
          <div className="min-w-0 flex-1 space-y-1">
            <div className="text-xs font-black">{errorState.title}</div>
            <p className="text-[11px] opacity-90 leading-relaxed">{errorState.description}</p>
            {errorState.raw && (
              <div className="text-[10px] font-mono opacity-65 pt-0.5 truncate" dir="ltr">
                {errorState.raw}
              </div>
            )}
          </div>
          <button
            type="button"
            onClick={loadTableData}
            className="px-3 py-1.5 rounded-xl bg-white/80 dark:bg-slate-900/70 border border-current/20 text-[11px] font-bold hover:opacity-80 transition cursor-pointer shrink-0"
          >
            إعادة المحاولة
          </button>
        </div>
      )}

      {/* Success Toast */}
      {successMessage && (
        <div className="p-3.5 rounded-2xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-300 dark:border-emerald-700 text-emerald-900 dark:text-emerald-200 text-xs font-bold flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
          <span>{successMessage}</span>
        </div>
      )}

      {/* Main Table Card */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700/80 rounded-2xl overflow-hidden shadow-xs">
        {/* Table Picker Row (Full width, wraps cleanly — never clips!) */}
        <div className="p-4 border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 space-y-3">
          <div className="flex flex-wrap gap-2">
            {TABLE_ITEMS.map((item) => {
              const active = selectedTable === item.key;
              return (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => setSelectedTable(item.key)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold transition cursor-pointer flex items-center gap-1.5 border ${
                    active
                      ? 'bg-sky-600 text-white border-sky-500 shadow-sm'
                      : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:border-sky-400/60 hover:text-sky-600 dark:hover:text-sky-300'
                  }`}
                >
                  <Database className="w-3.5 h-3.5 opacity-80" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </div>

          {/* Dedicated Search & Refresh Row */}
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div className="relative flex-1 min-w-[200px] max-w-md">
              <Search className="w-4 h-4 absolute right-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder={`بحث داخل ${activeMeta?.label || selectedTable}...`}
                className="w-full bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl pr-9 pl-3 py-2 text-xs font-medium text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-sky-500/40"
              />
            </div>

            <div className="flex items-center gap-2">
              {!hasServiceKey && (
                <span className="px-2.5 py-1 rounded-full text-[10px] font-bold bg-amber-50 text-amber-700 border border-amber-200 dark:bg-amber-500/15 dark:text-amber-300 dark:border-amber-500/30 flex items-center gap-1">
                  <Lock className="w-3 h-3" />
                  <span>وضع القراءة المقيد</span>
                </span>
              )}
              <button
                type="button"
                onClick={loadTableData}
                disabled={loading}
                className="px-3 py-2 rounded-xl bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-bold flex items-center gap-1.5 transition cursor-pointer disabled:opacity-60"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin text-sky-500' : ''}`} />
                <span>تحديث</span>
              </button>
            </div>
          </div>
        </div>

        {/* High-Contrast Data Table */}
        <div className="overflow-x-auto">
          <table className="w-full text-right text-xs">
            <thead className="bg-slate-100 dark:bg-slate-800/90 text-slate-700 dark:text-slate-200 font-bold border-b border-slate-200 dark:border-slate-700">
              <tr>
                <th className="px-3 py-3 w-12 text-center text-slate-500 dark:text-slate-400">#</th>
                {columns.map((col) => (
                  <th
                    key={col}
                    className="px-3 py-3 whitespace-nowrap font-mono text-[11px] font-bold text-slate-800 dark:text-slate-100"
                  >
                    {col}
                  </th>
                ))}
                <th className="px-3 py-3 text-center w-20 text-slate-600 dark:text-slate-300">حذف</th>
              </tr>
            </thead>

            <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-slate-800 dark:text-slate-200">
              {loading ? (
                <tr>
                  <td colSpan={columns.length + 2} className="py-12 px-4 text-center text-slate-500 dark:text-slate-400">
                    <div className="flex items-center justify-center gap-2 font-medium">
                      <RefreshCw className="w-4 h-4 animate-spin text-sky-500" />
                      <span>جارٍ تحميل سجلات «{activeMeta?.label}»...</span>
                    </div>
                  </td>
                </tr>
              ) : filteredData.length === 0 ? (
                <tr>
                  <td colSpan={columns.length + 2} className="py-12 px-4 text-center">
                    <div className="flex flex-col items-center gap-2 text-slate-500 dark:text-slate-400">
                      {errorState?.kind === 'rls' ? (
                        <>
                          <Lock className="w-6 h-6 text-amber-500" />
                          <span className="font-bold text-slate-700 dark:text-slate-200">
                            البيانات غير معروضة بسبب حماية الصلاحيات (RLS)
                          </span>
                          <span className="text-[11px]">
                            بعد إضافة SUPABASE_SERVICE_ROLE_KEY في Settings ← Secrets ستظهر السجلات هنا فوراً.
                          </span>
                        </>
                      ) : (
                        <>
                          <Database className="w-6 h-6 opacity-40" />
                          <span className="font-medium">
                            {searchTerm.trim()
                              ? 'لا توجد نتائج مطابقة للبحث'
                              : 'لا توجد بيانات مسجلة في هذا الجدول حالياً'}
                          </span>
                        </>
                      )}
                    </div>
                  </td>
                </tr>
              ) : (
                filteredData.map((row, idx) => {
                  const primaryKey = String(row.id ?? row.key ?? idx);
                  return (
                    <tr
                      key={primaryKey + '-' + idx}
                      className="hover:bg-slate-50 dark:hover:bg-slate-800/50 transition"
                    >
                      <td className="px-3 py-2.5 text-center text-slate-400 font-mono text-[11px]">
                        {idx + 1}
                      </td>
                      {columns.map((col) => {
                        const val = row[col];
                        const renderedVal =
                          typeof val === 'object' && val !== null
                            ? JSON.stringify(val)
                            : String(val ?? '—');
                        return (
                          <td
                            key={col}
                            className="px-3 py-2.5 max-w-[240px] truncate font-mono text-[11px]"
                            title={renderedVal}
                          >
                            {renderedVal.length > 60 ? `${renderedVal.slice(0, 60)}...` : renderedVal}
                          </td>
                        );
                      })}
                      <td className="px-3 py-2.5 text-center">
                        <button
                          type="button"
                          onClick={() => setPendingDeleteKey(primaryKey)}
                          className="p-1.5 text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-500/15 rounded-lg transition cursor-pointer"
                          title="حذف السجل"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Clean Footer */}
        <div className="px-4 py-2.5 bg-slate-50/70 dark:bg-slate-800/40 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400">
          <span>
            المعروض: <strong className="text-slate-900 dark:text-white">{filteredData.length}</strong> من{' '}
            <strong className="text-slate-900 dark:text-white">{tableData.length}</strong> سجل
          </span>
          <span className="font-mono text-slate-600 dark:text-slate-300">
            table: <strong className="text-sky-600 dark:text-sky-400">{selectedTable}</strong>
          </span>
        </div>
      </div>

      <ConfirmActionModal
        isOpen={Boolean(pendingDeleteKey)}
        title={`حذف السجل [${pendingDeleteKey || ''}]`}
        message={`هل أنت متأكد من حذف السجل [${pendingDeleteKey || ''}] نهائياً من جدول ${selectedTable}؟`}
        confirmLabel="حذف السجل"
        onConfirm={() => {
          if (pendingDeleteKey) {
            executeDeleteRow(pendingDeleteKey);
          }
          setPendingDeleteKey(null);
        }}
        onCancel={() => setPendingDeleteKey(null)}
      />
    </div>
  );
};

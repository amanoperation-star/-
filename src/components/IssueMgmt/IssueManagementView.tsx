import React, { useState, useMemo } from 'react';
import { 
  FileSpreadsheet, 
  Upload, 
  Plus, 
  Search, 
  Filter, 
  BarChart3, 
  Layers, 
  CheckCircle2, 
  Clock, 
  AlertTriangle, 
  ShieldAlert, 
  ArrowUpDown, 
  Download, 
  RefreshCw, 
  ExternalLink,
  ChevronRight,
  User,
  SlidersHorizontal,
  FolderKanban,
  X,
  Trash2,
  Presentation
} from 'lucide-react';
import { 
  BarChart, 
  Bar, 
  XAxis, 
  YAxis, 
  Tooltip, 
  ResponsiveContainer, 
  PieChart, 
  Pie, 
  Cell, 
  Legend 
} from 'recharts';
import { ManagedIssue, IssueMgmtStatus } from '../../types/issueMgmt';
import { ExcelImportModal } from './ExcelImportModal';
import { IssueDetailModal } from './IssueDetailModal';
import { ConfirmActionModal } from '../ConfirmActionModal';

interface IssueManagementViewProps {
  issues: ManagedIssue[];
  onAddIssue: (issue: ManagedIssue) => void;
  onUpdateIssue: (issue: ManagedIssue) => void;
  onImportExcel: (imported: Partial<ManagedIssue>[]) => void;
  onDeleteIssue: (id: string) => void;
  onClearAll: () => void;
  onGeneratePresentation?: () => void;
  currentUserName: string;
}

const STATUS_COLORS: Record<IssueMgmtStatus, { bg: string; text: string; border: string }> = {
  'Open': { bg: 'bg-rose-500/10', text: 'text-rose-600 dark:text-rose-400', border: 'border-rose-500/30' },
  'In Progress': { bg: 'bg-indigo-500/10', text: 'text-indigo-600 dark:text-indigo-400', border: 'border-indigo-500/30' },
  'Pending': { bg: 'bg-amber-500/10', text: 'text-amber-600 dark:text-amber-400', border: 'border-amber-500/30' },
  'Waiting for External Party': { bg: 'bg-purple-500/10', text: 'text-purple-600 dark:text-purple-400', border: 'border-purple-500/30' },
  'Escalated': { bg: 'bg-orange-500/10', text: 'text-orange-600 dark:text-orange-400', border: 'border-orange-500/30' },
  'Resolved': { bg: 'bg-emerald-500/10', text: 'text-emerald-600 dark:text-emerald-400', border: 'border-emerald-500/30' },
  'Closed': { bg: 'bg-slate-500/10', text: 'text-slate-600 dark:text-slate-400', border: 'border-slate-500/30' },
};

const PIE_COLORS = ['#f43f5e', '#6366f1', '#f59e0b', '#a855f7', '#f97316', '#10b981', '#64748b'];

export const IssueManagementView: React.FC<IssueManagementViewProps> = ({
  issues,
  onAddIssue,
  onUpdateIssue,
  onImportExcel,
  onDeleteIssue,
  onClearAll,
  onGeneratePresentation,
  currentUserName,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [filterStatus, setFilterStatus] = useState<string>('ALL');
  const [filterService, setFilterService] = useState<string>('ALL');
  const [filterHandler, setFilterHandler] = useState<string>('ALL');
  const [filterResolution, setFilterResolution] = useState<string>('ALL'); // ALL, RESOLVED, UNRESOLVED

  const [isImportModalOpen, setIsImportModalOpen] = useState(false);
  const [selectedIssueForDetail, setSelectedIssueForDetail] = useState<ManagedIssue | null>(null);
  const [isNewIssueModalOpen, setIsNewIssueModalOpen] = useState(false);
  const [confirmState, setConfirmState] = useState<{
    title: string;
    message: string;
    confirmLabel?: string;
    onConfirm: () => void;
  } | null>(null);

  // New Issue Form state
  const [newServiceName, setNewServiceName] = useState('');
  const [newDescription, setNewDescription] = useState('');
  const [newLastAction, setNewLastAction] = useState('Created initial issue record');
  const [newHandler, setNewHandler] = useState(currentUserName);
  const [newStatus, setNewStatus] = useState<IssueMgmtStatus>('Open');
  const [newNextStep, setNewNextStep] = useState('Initial review and triage');

  // Unique services and handlers for filters
  const uniqueServices = useMemo(() => Array.from(new Set(issues.map(i => i.serviceName))), [issues]);
  const uniqueHandlers = useMemo(() => Array.from(new Set(issues.map(i => i.lastHandler))), [issues]);

  // Filtered issues
  const filteredIssues = useMemo(() => {
    return issues.filter((i) => {
      const matchQuery = 
        i.serviceName.toLowerCase().includes(searchQuery.toLowerCase()) ||
        i.description.toLowerCase().includes(searchQuery.toLowerCase()) ||
        i.id.toLowerCase().includes(searchQuery.toLowerCase()) ||
        i.lastAction.toLowerCase().includes(searchQuery.toLowerCase()) ||
        i.lastHandler.toLowerCase().includes(searchQuery.toLowerCase());

      if (!matchQuery) return false;
      if (filterStatus !== 'ALL' && i.status !== filterStatus) return false;
      if (filterService !== 'ALL' && i.serviceName !== filterService) return false;
      if (filterHandler !== 'ALL' && i.lastHandler !== filterHandler) return false;
      if (filterResolution === 'RESOLVED' && i.status !== 'Resolved' && i.status !== 'Closed') return false;
      if (filterResolution === 'UNRESOLVED' && (i.status === 'Resolved' || i.status === 'Closed')) return false;

      return true;
    });
  }, [issues, searchQuery, filterStatus, filterService, filterHandler, filterResolution]);

  // KPIs
  const kpiTotal = issues.length;
  const kpiOpen = issues.filter(i => i.status === 'Open').length;
  const kpiInProgress = issues.filter(i => i.status === 'In Progress').length;
  const kpiPending = issues.filter(i => i.status === 'Pending').length;
  const kpiWaiting = issues.filter(i => i.status === 'Waiting for External Party').length;
  const kpiEscalated = issues.filter(i => i.status === 'Escalated').length;
  const kpiResolved = issues.filter(i => i.status === 'Resolved').length;
  const kpiClosed = issues.filter(i => i.status === 'Closed').length;

  // Chart data: Status distribution
  const statusChartData = useMemo(() => {
    const counts: Record<string, number> = {};
    issues.forEach(i => {
      counts[i.status] = (counts[i.status] || 0) + 1;
    });
    return Object.keys(counts).map(st => ({ name: st, count: counts[st] }));
  }, [issues]);

  // Chart data: Service distribution
  const serviceChartData = useMemo(() => {
    const counts: Record<string, number> = {};
    issues.forEach(i => {
      const s = i.serviceName.length > 18 ? i.serviceName.substring(0, 16) + '...' : i.serviceName;
      counts[s] = (counts[s] || 0) + 1;
    });
    return Object.keys(counts).map(srv => ({ name: srv, count: counts[srv] }));
  }, [issues]);

  // Chart data: Handler workload
  const handlerChartData = useMemo(() => {
    const counts: Record<string, number> = {};
    issues.forEach(i => {
      counts[i.lastHandler] = (counts[i.lastHandler] || 0) + 1;
    });
    return Object.keys(counts).map(h => ({ name: h, count: counts[h] }));
  }, [issues]);

  const handleCreateNewIssue = (e: React.FormEvent) => {
    e.preventDefault();
    const nowStr = new Date().toISOString().replace('T', ' ').substring(0, 16);
    const newIssue: ManagedIssue = {
      id: `IM-${Math.floor(1000 + Math.random() * 9000)}`,
      serviceName: newServiceName,
      description: newDescription,
      lastAction: newLastAction,
      lastTimeUpdate: nowStr,
      lastHandler: newHandler,
      status: newStatus,
      nextStep: newNextStep,
      createdAt: new Date().toISOString(),
      history: [
        {
          id: `H-${Date.now()}`,
          timestamp: nowStr,
          actor: currentUserName,
          action: newLastAction,
          status: newStatus,
          notes: 'Created manually in Issue Management'
        }
      ]
    };

    onAddIssue(newIssue);
    setIsNewIssueModalOpen(false);
    setNewServiceName('');
    setNewDescription('');
  };

  const handleExportCSV = () => {
    const headers = ['ID', 'Service/System', 'Description', 'Last Action', 'Last Time Update', 'Last Handler', 'Status', 'Next Step'];
    const rows = filteredIssues.map(i => [
      i.id,
      `"${i.serviceName}"`,
      `"${i.description.replace(/"/g, '""')}"`,
      `"${i.lastAction.replace(/"/g, '""')}"`,
      i.lastTimeUpdate,
      `"${i.lastHandler}"`,
      i.status,
      `"${i.nextStep.replace(/"/g, '""')}"`
    ]);

    const csvContent = '\uFEFF' + [headers.join(','), ...rows.map(e => e.join(','))].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.setAttribute('href', url);
    link.setAttribute('download', `Issue_Management_Report_${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <div className="space-y-6 pb-12">
      {/* Section Header & Top Actions — Emerald Identity (Operational & Service Issues) */}
      <div className="bg-gradient-to-l from-emerald-950 via-slate-900 to-slate-900 border border-emerald-500/35 p-5 sm:p-6 rounded-3xl backdrop-blur-xl shadow-xl space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full text-xs font-bold bg-emerald-500/15 text-emerald-300 border border-emerald-500/35">
              <FolderKanban className="w-3.5 h-3.5" />
              <span>مخصص لخدمة أو نظام كامل • بدون عميل فردي</span>
            </div>
            <h2 className="text-xl sm:text-2xl font-black text-white tracking-tight">
              الأعطال التشغيلية والخدمات (Issue Management)
            </h2>
            <p className="text-xs text-emerald-100/80 leading-relaxed">
              استخدم هذا القسم لتوثيق مشاكل الخدمات والأنظمة العامة ومتابعة الإجراءات والخطوة القادمة.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {onGeneratePresentation && (
              <button
                type="button"
                onClick={onGeneratePresentation}
                className="px-4 py-2.5 bg-[#00AEC7] hover:bg-[#009cb3] text-slate-950 rounded-2xl text-xs font-black transition shadow-lg shadow-[#00AEC7]/25 flex items-center gap-2 cursor-pointer active:scale-95 whitespace-nowrap"
              >
                <Presentation className="w-4 h-4" />
                <span>Generate Presentation</span>
              </button>
            )}

            <button
              onClick={() => setIsImportModalOpen(true)}
              className="px-4 py-2.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-2xl text-xs font-bold transition shadow-lg shadow-emerald-600/30 flex items-center gap-2 cursor-pointer active:scale-95"
            >
              <FileSpreadsheet className="w-4 h-4" />
              <span>رفع واستيراد ملف Excel</span>
            </button>

            <button
              onClick={handleExportCSV}
              className="px-4 py-2.5 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-2xl text-xs font-bold transition flex items-center gap-2 cursor-pointer active:scale-95 border border-slate-700/80"
            >
              <Download className="w-4 h-4 text-emerald-400" />
              <span>تصدير التقرير (CSV)</span>
            </button>

            <button
              onClick={() => setIsNewIssueModalOpen(true)}
              className="px-4 py-2.5 bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white rounded-2xl text-xs font-bold transition shadow-lg shadow-emerald-600/30 flex items-center gap-2 cursor-pointer active:scale-95"
            >
              <Plus className="w-4 h-4" />
              <span>تسجيل عطل على خدمة</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setConfirmState({
                  title: 'حذف جميع المشاكل',
                  message: 'هل أنت متأكد من مسح وحذف جميع سجلات المشاكل نهائياً؟',
                  confirmLabel: 'حذف الكل',
                  onConfirm: () => {
                    onClearAll();
                    setSelectedIssueForDetail(null);
                  },
                });
              }}
              className="px-4 py-2.5 bg-rose-600/20 hover:bg-rose-600 text-rose-300 hover:text-white rounded-2xl text-xs font-bold transition flex items-center gap-2 cursor-pointer active:scale-95 border border-rose-500/30"
            >
              <Trash2 className="w-4 h-4" />
              <span>حذف الكل</span>
            </button>
          </div>
        </div>

        {/* Content-Based Guide */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5 text-[11px]">
          <div className="rounded-xl bg-emerald-500/10 border border-emerald-400/25 px-3.5 py-2.5">
            <div className="font-black text-emerald-200 mb-0.5">إيه اللي بيتسجل هنا؟</div>
            <p className="text-slate-200/90 leading-snug">
              عطل أو بطء على مستوى خدمة أو نظام كامل (مثال: بوابة الدفع، ربط بنك، Core API، خدمة الرسائل).
            </p>
          </div>
          <div className="rounded-xl bg-emerald-500/10 border border-emerald-400/25 px-3.5 py-2.5">
            <div className="font-black text-emerald-200 mb-0.5">البيانات المتابعة هنا</div>
            <p className="text-slate-200/90 leading-snug">
              اسم الخدمة/النظام المتأثر + آخر إجراء متخذ + المسؤول + الخطوة القادمة + رفع Excel وتقارير الإدارة.
            </p>
          </div>
          <div className="rounded-xl bg-slate-950/45 border border-slate-700/70 px-3.5 py-2.5">
            <div className="font-black text-amber-300 mb-0.5">مش مخصص لـ</div>
            <p className="text-slate-300 leading-snug">
              شكوى عميل فردي محتاج رد مباشر أو عداد SLA ← مكانها قسم «بلاغات العملاء المباشرة».
            </p>
          </div>
        </div>
      </div>

      {/* KPI Cards Grid */}
      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-3">
        <div className="bg-slate-900 border border-slate-800 p-4 rounded-2xl text-center space-y-1">
          <p className="text-[11px] font-bold text-slate-400">إجمالي المشاكل</p>
          <p className="text-2xl font-black text-white">{kpiTotal}</p>
        </div>
        <div className="bg-slate-900 border border-slate-800 p-4 rounded-2xl text-center space-y-1">
          <p className="text-[11px] font-bold text-rose-400">مفتوحة (Open)</p>
          <p className="text-2xl font-black text-rose-500">{kpiOpen}</p>
        </div>
        <div className="bg-slate-900 border border-slate-800 p-4 rounded-2xl text-center space-y-1">
          <p className="text-[11px] font-bold text-indigo-400">قيد العمل</p>
          <p className="text-2xl font-black text-indigo-400">{kpiInProgress}</p>
        </div>
        <div className="bg-slate-900 border border-slate-800 p-4 rounded-2xl text-center space-y-1">
          <p className="text-[11px] font-bold text-amber-400">معلقة (Pending)</p>
          <p className="text-2xl font-black text-amber-400">{kpiPending}</p>
        </div>
        <div className="bg-slate-900 border border-slate-800 p-4 rounded-2xl text-center space-y-1">
          <p className="text-[11px] font-bold text-purple-400">طرف خارجي</p>
          <p className="text-2xl font-black text-purple-400">{kpiWaiting}</p>
        </div>
        <div className="bg-slate-900 border border-slate-800 p-4 rounded-2xl text-center space-y-1">
          <p className="text-[11px] font-bold text-orange-400">مصعّدة (Esc.)</p>
          <p className="text-2xl font-black text-orange-400">{kpiEscalated}</p>
        </div>
        <div className="bg-slate-900 border border-slate-800 p-4 rounded-2xl text-center space-y-1">
          <p className="text-[11px] font-bold text-emerald-400">تم الحل</p>
          <p className="text-2xl font-black text-emerald-400">{kpiResolved}</p>
        </div>
        <div className="bg-slate-900 border border-slate-800 p-4 rounded-2xl text-center space-y-1">
          <p className="text-[11px] font-bold text-slate-400">مغلقة (Closed)</p>
          <p className="text-2xl font-black text-slate-300">{kpiClosed}</p>
        </div>
      </div>

      {/* Analytics Charts Section */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Status Distribution Chart */}
        <div className="bg-slate-900 border border-slate-800 p-6 rounded-3xl space-y-4 shadow-lg">
          <div className="flex items-center justify-between border-b border-slate-800 pb-3">
            <h3 className="text-sm font-bold text-white flex items-center gap-2">
              <BarChart3 className="w-4 h-4 text-indigo-400" />
              <span>توزيع المشاكل حسب الحالة (Status Distribution)</span>
            </h3>
            <span className="text-xs text-slate-400 font-mono">Real-time stats</span>
          </div>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={statusChartData}>
                <XAxis dataKey="name" stroke="#64748b" fontSize={11} tickLine={false} />
                <YAxis stroke="#64748b" fontSize={11} tickLine={false} />
                <Tooltip 
                  contentStyle={{ backgroundColor: '#0f172a', borderColor: '#334155', borderRadius: '12px', color: '#fff', fontSize: '12px' }} 
                />
                <Bar dataKey="count" fill="#6366f1" radius={[8, 8, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Service Distribution Chart */}
        <div className="bg-slate-900 border border-slate-800 p-6 rounded-3xl space-y-4 shadow-lg">
          <div className="flex items-center justify-between border-b border-slate-800 pb-3">
            <h3 className="text-sm font-bold text-white flex items-center gap-2">
              <Layers className="w-4 h-4 text-cyan-400" />
              <span>أبرز الأنظمة والخدمات تأثراً (Service / System)</span>
            </h3>
            <span className="text-xs text-slate-400 font-mono">Impact Analysis</span>
          </div>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={serviceChartData} layout="vertical">
                <XAxis type="number" stroke="#64748b" fontSize={11} tickLine={false} />
                <YAxis type="category" dataKey="name" stroke="#64748b" fontSize={11} width={130} tickLine={false} />
                <Tooltip 
                  contentStyle={{ backgroundColor: '#0f172a', borderColor: '#334155', borderRadius: '12px', color: '#fff', fontSize: '12px' }} 
                />
                <Bar dataKey="count" fill="#0ea5e9" radius={[0, 8, 8, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Advanced Filters & Search Bar */}
      <div className="bg-slate-900 border border-slate-800 p-5 rounded-3xl space-y-4 shadow-lg">
        <div className="flex flex-col lg:flex-row items-center justify-between gap-4">
          {/* Search */}
          <div className="relative w-full lg:w-80">
            <input
              type="text"
              placeholder="بحث بالاسم، الخدمة، أو الوصف..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full bg-slate-950 border border-slate-800 rounded-2xl px-4 py-2.5 pr-10 text-white text-xs focus:ring-2 focus:ring-indigo-500 placeholder-slate-500"
            />
            <Search className="w-4 h-4 text-slate-400 absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          </div>

          {/* Filters Group */}
          <div className="flex flex-wrap items-center gap-2.5 w-full lg:w-auto">
            {/* Status Filter */}
            <select
              value={filterStatus}
              onChange={(e) => setFilterStatus(e.target.value)}
              className="bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-slate-300 focus:ring-2 focus:ring-indigo-500"
            >
              <option value="ALL">جميع الحالات (All Statuses)</option>
              {Object.keys(STATUS_COLORS).map((st) => (
                <option key={st} value={st}>{st}</option>
              ))}
            </select>

            {/* Service Filter */}
            <select
              value={filterService}
              onChange={(e) => setFilterService(e.target.value)}
              className="bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-slate-300 focus:ring-2 focus:ring-indigo-500"
            >
              <option value="ALL">جميع الخدمات والأنظمة (All Services)</option>
              {uniqueServices.map((srv) => (
                <option key={srv} value={srv}>{srv}</option>
              ))}
            </select>

            {/* Handler Filter */}
            <select
              value={filterHandler}
              onChange={(e) => setFilterHandler(e.target.value)}
              className="bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-slate-300 focus:ring-2 focus:ring-indigo-500"
            >
              <option value="ALL">جميع المسؤولين (All Handlers)</option>
              {uniqueHandlers.map((h) => (
                <option key={h} value={h}>{h}</option>
              ))}
            </select>

            {/* Resolution Filter */}
            <select
              value={filterResolution}
              onChange={(e) => setFilterResolution(e.target.value)}
              className="bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-slate-300 focus:ring-2 focus:ring-indigo-500"
            >
              <option value="ALL">الحالة الإجمالية (Resolved / Unresolved)</option>
              <option value="RESOLVED">المنجزة فقط (Resolved & Closed)</option>
              <option value="UNRESOLVED">غير المنجزة (Active / Open)</option>
            </select>
          </div>
        </div>
      </div>

      {/* Issues Table Data Grid */}
      <div className="bg-slate-900 border border-slate-800 rounded-3xl overflow-hidden shadow-xl">
        <div className="px-6 py-4 border-b border-slate-800 flex items-center justify-between bg-slate-950/40">
          <h3 className="text-sm font-bold text-white flex items-center gap-2">
            <Layers className="w-4 h-4 text-indigo-400" />
            <span>جدول سجل المشاكل الفنية ({filteredIssues.length})</span>
          </h3>
          <span className="text-xs text-slate-400">انقر على أي صف لعرض وتعديل التفاصيل وسجل التاريخ</span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-right text-xs">
            <thead className="bg-slate-950 text-slate-400 font-bold border-b border-slate-800">
              <tr>
                <th className="p-3.5">الرمز (ID)</th>
                <th className="p-3.5">الخدمة / النظام (Issue Service / System)</th>
                <th className="p-3.5">وصف المشكلة (Description)</th>
                <th className="p-3.5">الإجراء الأخير (Last Action)</th>
                <th className="p-3.5">وقت التحديث (Last Time Update)</th>
                <th className="p-3.5">المسؤول (Last Handler)</th>
                <th className="p-3.5">الحالة (Status)</th>
                <th className="p-3.5">الخطوة القادمة (Next Step)</th>
                <th className="p-3.5 text-center">الإجراءات</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800 text-slate-300">
              {filteredIssues.length === 0 ? (
                <tr>
                  <td colSpan={9} className="text-center py-12 text-slate-500">
                    لا توجد مشاكل مطابقة للبحث أو الفلتر المختار.
                  </td>
                </tr>
              ) : (
                filteredIssues.map((issue) => {
                  const stColor = STATUS_COLORS[issue.status] || STATUS_COLORS['Open'];
                  return (
                    <tr 
                      key={issue.id}
                      onClick={() => setSelectedIssueForDetail(issue)}
                      className="hover:bg-slate-800/50 transition cursor-pointer group"
                    >
                      <td className="p-3.5 font-mono font-bold text-indigo-300 whitespace-nowrap">{issue.id}</td>
                      <td className="p-3.5 font-bold text-white whitespace-nowrap">{issue.serviceName}</td>
                      <td className="p-3.5 max-w-xs truncate text-slate-300" title={issue.description}>
                        {issue.description}
                      </td>
                      <td className="p-3.5 max-w-xs truncate text-slate-400" title={issue.lastAction}>
                        {issue.lastAction}
                      </td>
                      <td className="p-3.5 font-mono text-[11px] text-slate-400 whitespace-nowrap">{issue.lastTimeUpdate}</td>
                      <td className="p-3.5 text-slate-300 whitespace-nowrap">{issue.lastHandler}</td>
                      <td className="p-3.5 whitespace-nowrap">
                        <span className={`px-2.5 py-1 rounded-full text-[11px] font-bold border ${stColor.bg} ${stColor.text} ${stColor.border}`}>
                          {issue.status}
                        </span>
                      </td>
                      <td className="p-3.5 max-w-xs truncate text-slate-400" title={issue.nextStep}>
                        {issue.nextStep}
                      </td>
                      <td className="p-3.5 text-center whitespace-nowrap flex items-center justify-center gap-1.5">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setConfirmState({
                              title: `حذف المشكلة ${issue.id}`,
                              message: `هل أنت متأكد من حذف المشكلة ${issue.id} (${issue.serviceName}) نهائياً؟`,
                              confirmLabel: 'حذف المشكلة',
                              onConfirm: () => {
                                onDeleteIssue(issue.id);
                                if (selectedIssueForDetail?.id === issue.id) {
                                  setSelectedIssueForDetail(null);
                                }
                              },
                            });
                          }}
                          title="حذف هذه المشكلة"
                          className="p-1.5 bg-rose-600/20 hover:bg-rose-600 text-rose-300 hover:text-white rounded-lg text-xs transition cursor-pointer border border-rose-500/30"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            setSelectedIssueForDetail(issue);
                          }}
                          className="px-2.5 py-1 bg-indigo-600/20 hover:bg-indigo-600 text-indigo-300 hover:text-white rounded-lg text-xs font-bold transition inline-flex items-center gap-1 cursor-pointer border border-indigo-500/30"
                        >
                          <span>التفاصيل</span>
                          <ChevronRight className="w-3 h-3 rtl:rotate-180" />
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Excel Import Modal */}
      <ExcelImportModal
        isOpen={isImportModalOpen}
        onClose={() => setIsImportModalOpen(false)}
        onImport={onImportExcel}
        currentHandlerDefault={currentUserName}
      />

      {/* Issue Detail & History Modal */}
      <IssueDetailModal
        issue={selectedIssueForDetail}
        isOpen={Boolean(selectedIssueForDetail)}
        onClose={() => setSelectedIssueForDetail(null)}
        onUpdateIssue={onUpdateIssue}
        onDeleteIssue={onDeleteIssue}
        currentActorName={currentUserName}
      />

      {/* Create New Issue Modal */}
      {isNewIssueModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-slate-800 rounded-3xl w-full max-w-lg shadow-2xl overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-800 flex items-center justify-between bg-slate-950/60">
              <h3 className="text-base font-bold text-white">تسجيل عطل على خدمة أو نظام</h3>
              <button onClick={() => setIsNewIssueModalOpen(false)} className="text-slate-400 hover:text-white">
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleCreateNewIssue} className="p-6 space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-300 mb-1">الخدمة أو النظام المتأثر (وليس اسم عميل)</label>
                <input
                  type="text"
                  required
                  placeholder="مثال: Core Banking API / بوابة الدفع / ربط بنك"
                  value={newServiceName}
                  onChange={(e) => setNewServiceName(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-white text-xs"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-300 mb-1">وصف العطل وتأثيره على الخدمة</label>
                <textarea
                  rows={3}
                  required
                  placeholder="اشرح العطل الفني العام وتأثيره على الخدمة..."
                  value={newDescription}
                  onChange={(e) => setNewDescription(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl p-3 text-white text-xs"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-300 mb-1">المسؤول (Handler)</label>
                  <input
                    type="text"
                    required
                    value={newHandler}
                    onChange={(e) => setNewHandler(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-white text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-300 mb-1">الحالة (Status)</label>
                  <select
                    value={newStatus}
                    onChange={(e) => setNewStatus(e.target.value as IssueMgmtStatus)}
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-white text-xs"
                  >
                    {Object.keys(STATUS_COLORS).map(st => (
                      <option key={st} value={st}>{st}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-300 mb-1">الخطوة القادمة (Next Step)</label>
                <input
                  type="text"
                  value={newNextStep}
                  onChange={(e) => setNewNextStep(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-white text-xs"
                />
              </div>

              <div className="pt-3 border-t border-slate-800 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsNewIssueModalOpen(false)}
                  className="px-4 py-2 bg-slate-800 text-slate-300 rounded-xl text-xs font-bold"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl text-xs font-bold"
                >
                  حفظ المشكلة
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      <ConfirmActionModal
        isOpen={Boolean(confirmState)}
        title={confirmState?.title || ''}
        message={confirmState?.message || ''}
        confirmLabel={confirmState?.confirmLabel}
        onConfirm={() => confirmState?.onConfirm()}
        onCancel={() => setConfirmState(null)}
      />
    </div>
  );
};

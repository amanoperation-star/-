import React, { useState, useMemo, useRef, useEffect, useCallback } from 'react';
import * as XLSX from 'xlsx';
import {
  Ticket,
  Plus,
  Search,
  FileSpreadsheet,
  Image as ImageIcon,
  UploadCloud,
  Sparkles,
  Download,
  Copy,
  Check,
  Edit3,
  Trash2,
  X,
  ExternalLink,
  Loader2,
  AlertCircle,
  CheckCircle2,
  Table as TableIcon,
  LayoutGrid,
  Columns3,
  ClipboardPaste,
  SlidersHorizontal,
  ArrowUpDown,
  CreditCard,
  Smartphone,
  Layers,
  User,
  Calendar,
  Building2,
  Link2,
  RefreshCw,
} from 'lucide-react';
import { AppUser, EpaymentJiraStream, EpaymentJiraTicket } from '../types';
import {
  JIRA_ENVIRONMENTS,
  JIRA_FIELD_DEFINITIONS,
  JIRA_ISSUE_TYPES,
  JIRA_PRIORITIES,
  JIRA_STATUSES,
  JIRA_STREAMS,
  JiraImportFieldKey,
  autoDetectColumnMapping,
  detectJiraStream,
  downloadJiraExcelTemplate,
  exportJiraTicketsToExcel,
  extractJiraFromImageLocally,
  formatJiraTicketText,
  isJiraClosedStatus,
  mapExcelRowToTicket,
  normalizeJiraPriority,
  normalizeJiraStatus,
  parseJiraText,
} from '../utils/epaymentJira';
import { useLanguage } from '../context/LanguageContext';
import { ConfirmActionModal } from './ConfirmActionModal';
import { authFetch, isRateLimitResponse, recordRateLimitHit } from '../utils/authSession';

interface EpaymentJiraViewProps {
  tickets: EpaymentJiraTicket[];
  onAddTicket: (ticket: EpaymentJiraTicket) => void;
  onBulkUpsertTickets: (
    tickets: EpaymentJiraTicket[],
    mode: 'upsert' | 'skip' | 'append'
  ) => { added: number; updated: number; skipped: number };
  onUpdateTicket: (ticket: EpaymentJiraTicket) => void;
  onDeleteTicket: (id: string) => void;
  onBulkDeleteTickets: (ids: string[]) => void;
  currentUser: AppUser;
  externalSearchQuery?: string;
  onExternalSearchApplied?: () => void;
}

type ViewMode = 'table' | 'cards' | 'board';
type UploadTab = 'excel' | 'image' | 'text';
type SortKey = 'ticketKey' | 'summary' | 'stream' | 'priority' | 'status' | 'assignee' | 'updatedDate';

const EMPTY_FORM: Omit<EpaymentJiraTicket, 'id'> = {
  ticketKey: '',
  summary: '',
  stream: 'E-Payment',
  issueType: 'Incident',
  status: 'Open',
  priority: 'Medium',
  assignee: '',
  reporter: '',
  component: '',
  merchantOrClient: '',
  environment: 'Production',
  sprint: '',
  description: '',
  rootCauseOrNotes: '',
  createdDate: '',
  updatedDate: '',
  dueDate: '',
  jiraUrl: '',
  source: 'manual',
};

const getStreamStyle = (stream: string) => {
  if (stream === 'Acceptance') {
    return {
      surface: 'bg-teal-50 text-teal-700 border-teal-200 dark:bg-teal-950/60 dark:text-teal-300 dark:border-teal-500/35',
      bar: 'bg-teal-500',
      dot: 'bg-teal-500',
    };
  }
  if (stream === 'Both') {
    return {
      surface: 'bg-indigo-50 text-indigo-700 border-indigo-200 dark:bg-indigo-950/60 dark:text-indigo-300 dark:border-indigo-500/35',
      bar: 'bg-indigo-500',
      dot: 'bg-indigo-500',
    };
  }
  return {
    surface: 'bg-sky-50 text-sky-700 border-sky-200 dark:bg-sky-950/60 dark:text-sky-300 dark:border-sky-500/35',
    bar: 'bg-sky-500',
    dot: 'bg-sky-500',
  };
};

const getPriorityStyle = (priority: string) => {
  const lower = (priority || '').toLowerCase();
  if (lower === 'critical' || lower === 'highest') {
    return 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/60 dark:text-rose-300 dark:border-rose-500/35';
  }
  if (lower === 'high') {
    return 'bg-orange-50 text-orange-700 border-orange-200 dark:bg-orange-950/60 dark:text-orange-300 dark:border-orange-500/35';
  }
  if (lower === 'medium') {
    return 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-500/35';
  }
  return 'bg-slate-100 text-slate-600 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700';
};

const getStatusStyle = (status: string) => {
  const lower = (status || '').toLowerCase();
  if (isJiraClosedStatus(lower)) {
    return 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-500/35';
  }
  if (lower.includes('progress')) {
    return 'bg-sky-50 text-sky-700 border-sky-200 dark:bg-sky-950/60 dark:text-sky-300 dark:border-sky-500/35';
  }
  if (lower.includes('qa') || lower.includes('uat') || lower.includes('review')) {
    return 'bg-purple-50 text-purple-700 border-purple-200 dark:bg-purple-950/60 dark:text-purple-300 dark:border-purple-500/35';
  }
  if (lower.includes('blocked')) {
    return 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/60 dark:text-rose-300 dark:border-rose-500/35';
  }
  if (lower.includes('waiting') || lower.includes('pending')) {
    return 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-500/35';
  }
  return 'bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-200 dark:border-slate-700';
};

const PRIORITY_RANK: Record<string, number> = {
  Critical: 6,
  Highest: 5,
  High: 4,
  Medium: 3,
  Low: 2,
  Lowest: 1,
};

const getBoardBucket = (status: string): 'open' | 'in_progress' | 'waiting' | 'qa' | 'done' => {
  const s = (status || '').toLowerCase();
  if (isJiraClosedStatus(s)) return 'done';
  if (s.includes('qa') || s.includes('uat') || s.includes('review')) return 'qa';
  if (s.includes('waiting') || s.includes('blocked') || s.includes('pending')) return 'waiting';
  if (s.includes('progress')) return 'in_progress';
  return 'open';
};

type DateFilterField = 'createdDate' | 'updatedDate' | 'dueDate';
type DatePreset = 'ALL' | 'TODAY' | 'LAST_7' | 'LAST_30' | 'THIS_MONTH' | 'CUSTOM';

const toLocalYmd = (d: Date): string => {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
};

const parseTicketDateKey = (raw?: string): string | null => {
  if (!raw) return null;
  const s = String(raw).trim();
  if (!s) return null;
  // ISO or YYYY-MM-DD / YYYY/MM/DD
  const isoMatch = s.match(/^(\d{4})[\/\-](\d{1,2})[\/\-](\d{1,2})/);
  if (isoMatch) {
    return `${isoMatch[1]}-${isoMatch[2].padStart(2, '0')}-${isoMatch[3].padStart(2, '0')}`;
  }
  // DD/MM/YYYY or DD-MM-YYYY
  const dmyMatch = s.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{2,4})/);
  if (dmyMatch) {
    let year = dmyMatch[3];
    if (year.length === 2) year = `20${year}`;
    const p1 = Number(dmyMatch[1]);
    const p2 = Number(dmyMatch[2]);
    // If first part <= 12 and second > 12, treat as MM/DD/YYYY
    const day = p1 <= 12 && p2 > 12 ? p2 : p1;
    const month = p1 <= 12 && p2 > 12 ? p1 : p2;
    if (month >= 1 && month <= 12 && day >= 1 && day <= 31) {
      return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    }
  }
  const parsed = Date.parse(s);
  if (!Number.isNaN(parsed)) {
    return toLocalYmd(new Date(parsed));
  }
  return null;
};

export const EpaymentJiraView: React.FC<EpaymentJiraViewProps> = ({
  tickets,
  onAddTicket,
  onBulkUpsertTickets,
  onUpdateTicket,
  onDeleteTicket,
  onBulkDeleteTickets,
  currentUser,
  externalSearchQuery,
  onExternalSearchApplied,
}) => {
  const { language, direction } = useLanguage();
  const isEn = language === 'en';

  // Filters & view state
  const [searchQuery, setSearchQuery] = useState('');
  const [streamFilter, setStreamFilter] = useState<'ALL' | EpaymentJiraStream>('ALL');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [priorityFilter, setPriorityFilter] = useState<string>('ALL');
  const [typeFilter, setTypeFilter] = useState<string>('ALL');
  const [assigneeFilter, setAssigneeFilter] = useState<string>('ALL');
  const [dateFilterField, setDateFilterField] = useState<DateFilterField>('createdDate');
  const [datePreset, setDatePreset] = useState<DatePreset>('ALL');
  const [dateFrom, setDateFrom] = useState<string>('');
  const [dateTo, setDateTo] = useState<string>('');
  const [viewMode, setViewMode] = useState<ViewMode>('table');
  const [sortKey, setSortKey] = useState<SortKey>('updatedDate');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [inlineFeedback, setInlineFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [displayLimit, setDisplayLimit] = useState<number>(100);
  const [isSearchingLiveJira, setIsSearchingLiveJira] = useState<boolean>(false);

  // Confirm delete modals
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [confirmBulkDelete, setConfirmBulkDelete] = useState(false);

  // Add / Edit / Detail modal
  const [showTicketModal, setShowTicketModal] = useState(false);
  const [editingTicket, setEditingTicket] = useState<EpaymentJiraTicket | null>(null);
  const [formData, setFormData] = useState<Omit<EpaymentJiraTicket, 'id'>>(EMPTY_FORM);
  const [formError, setFormError] = useState<string | null>(null);

  // Smart Upload modal (Excel / Image / Text)
  const [showUploadModal, setShowUploadModal] = useState(false);
  const [uploadTab, setUploadTab] = useState<UploadTab>('excel');

  // Excel upload state
  const [excelFileName, setExcelFileName] = useState('');
  const [excelWorkbook, setExcelWorkbook] = useState<XLSX.WorkBook | null>(null);
  const [excelSheets, setExcelSheets] = useState<string[]>([]);
  const [selectedSheet, setSelectedSheet] = useState('');
  const [excelHeaders, setExcelHeaders] = useState<string[]>([]);
  const [excelRawRows, setExcelRawRows] = useState<Record<string, any>[]>([]);
  const [columnMapping, setColumnMapping] = useState<Record<JiraImportFieldKey, string>>(() =>
    autoDetectColumnMapping([])
  );
  const [showColumnMapper, setShowColumnMapper] = useState(false);
  const [duplicateMode, setDuplicateMode] = useState<'upsert' | 'skip' | 'append'>('upsert');
  const [excelError, setExcelError] = useState<string | null>(null);
  const [isDraggingExcel, setIsDraggingExcel] = useState(false);

  // Image extraction state
  const [isExtractingImage, setIsExtractingImage] = useState(false);
  const [imagePreviewUrl, setImagePreviewUrl] = useState<string | null>(null);
  const [imageError, setImageError] = useState<string | null>(null);
  const [imageSuccess, setImageSuccess] = useState<string | null>(null);
  const [extractedTickets, setExtractedTickets] = useState<EpaymentJiraTicket[]>([]);
  const [isDraggingImage, setIsDraggingImage] = useState(false);

  // Text paste parser state
  const [rawPasteText, setRawPasteText] = useState('');
  const [textError, setTextError] = useState<string | null>(null);
  const [textSuccess, setTextSuccess] = useState<string | null>(null);

  // Jira Cloud live API sync & two-way push state
  const [jiraStatus, setJiraStatus] = useState<{
    configured: boolean;
    baseUrl: string;
    email: string;
    defaultJql: string;
  }>({
    configured: false,
    baseUrl: 'https://amanpmo.atlassian.net',
    email: 'mohamed.abbas@aman.eg',
    defaultJql: 'textfields ~ "b*"',
  });
  const [showJiraSyncModal, setShowJiraSyncModal] = useState(false);
  const [jiraJqlInput, setJiraJqlInput] = useState(
    'https://amanpmo.atlassian.net/issues/?jql=textfields%20~%20%22b%2A%22&wildcardFlag=true'
  );
  const [isSyncingJira, setIsSyncingJira] = useState(false);
  const [jiraSyncError, setJiraSyncError] = useState<string | null>(null);
  const [jiraSyncSummary, setJiraSyncSummary] = useState<string | null>(null);

  const excelInputRef = useRef<HTMLInputElement | null>(null);
  const imageInputRef = useRef<HTMLInputElement | null>(null);

  const showNotice = useCallback((type: 'success' | 'error', text: string) => {
    setInlineFeedback({ type, text });
    window.setTimeout(() => {
      setInlineFeedback((prev) => (prev?.text === text ? null : prev));
    }, 5000);
  }, []);

  const refreshJiraStatus = useCallback(async () => {
    try {
      const res = await authFetch('/api/jira/status');
      if (!res.ok) return;
      const data = await res.json();
      if (!data || data.status !== 'ok') return;
      setJiraStatus({
        configured: Boolean(data.configured),
        baseUrl: String(data.baseUrl || 'https://amanpmo.atlassian.net'),
        email: String(data.email || ''),
        defaultJql: String(data.defaultJql || 'textfields ~ "b*"'),
      });
    } catch {
      // ignore transient network check error
    }
  }, []);

  useEffect(() => {
    void refreshJiraStatus();
  }, [refreshJiraStatus]);

  const handleSyncFromJira = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setJiraSyncError(null);
    setJiraSyncSummary(null);
    setIsSyncingJira(true);
    try {
      const resp = await authFetch('/api/jira/sync', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          jqlOrUrl: jiraJqlInput,
          maxResults: 100,
          months: 3,
        }),
      });
      if (isRateLimitResponse(resp)) {
        recordRateLimitHit();
        setJiraSyncError(isEn ? 'Rate limit reached, please try again shortly.' : 'تم تجاوز حد الطلبات المؤقت، يرجى المحاولة بعد قليل.');
        return;
      }
      const data = await resp.json().catch(() => ({}));
      if (!resp.ok) {
        setJiraSyncError(
          data?.error ||
            (isEn ? 'Failed to sync tickets from Jira Cloud.' : 'تعذر مزامنة التذاكر من Jira Cloud.')
        );
        return;
      }
      const fetchedTickets: EpaymentJiraTicket[] = Array.isArray(data?.tickets) ? data.tickets : [];
      if (fetchedTickets.length > 0) {
        onBulkUpsertTickets(fetchedTickets, 'upsert');
      }
      const msg = isEn
        ? `Synced ${fetchedTickets.length} Jira ticket(s) from the last 3 months (${data?.added || 0} new, ${data?.updated || 0} updated).`
        : `تمت مزامنة ${fetchedTickets.length} تذكرة من Jira لآخر 3 شهور بنجاح (${data?.added || 0} جديدة، ${data?.updated || 0} محدثة).`;
      setJiraSyncSummary(msg);
      showNotice('success', msg);
    } catch (err: any) {
      setJiraSyncError(err?.message || (isEn ? 'Connection error while syncing Jira.' : 'حدث خطأ أثناء الاتصال بخدمة Jira.'));
    } finally {
      setIsSyncingJira(false);
    }
  };

  const handleLiveJiraSearch = async (queryOverride?: string) => {
    const q = (queryOverride ?? searchQuery).trim();
    if (q.length < 2) {
      showNotice(
        'error',
        isEn ? 'Enter at least 2 characters to search Jira Cloud.' : 'اكتب حرفين على الأقل للبحث في Jira.'
      );
      return;
    }
    setIsSearchingLiveJira(true);
    try {
      const resp = await authFetch(`/api/jira/search-live?q=${encodeURIComponent(q)}`);
      if (isRateLimitResponse(resp)) {
        recordRateLimitHit();
        showNotice(
          'error',
          isEn ? 'Rate limit reached, please try again shortly.' : 'تم تجاوز حد الطلبات المؤقت، يرجى المحاولة بعد قليل.'
        );
        return;
      }
      const data = await resp.json().catch(() => ({}));
      if (!resp.ok) {
        showNotice(
          'error',
          data?.error || (isEn ? 'Failed to search Jira Cloud.' : 'تعذر البحث المباشر في Jira.')
        );
        return;
      }
      const fetched: EpaymentJiraTicket[] = Array.isArray(data?.tickets) ? data.tickets : [];
      if (fetched.length > 0) {
        onBulkUpsertTickets(fetched, 'upsert');
        showNotice(
          'success',
          isEn
            ? `Found & saved ${fetched.length} ticket(s) from Jira Cloud.`
            : `تم العثور على ${fetched.length} تذكرة من Jira مباشرة وإضافتها للقائمة.`
        );
      } else {
        showNotice(
          'error',
          isEn
            ? `No Jira tickets matched "${q}".`
            : `لم يتم العثور على أي تذكرة في Jira مطابقة لـ "${q}".`
        );
      }
    } catch (err: any) {
      showNotice(
        'error',
        err?.message || (isEn ? 'Connection error while searching Jira.' : 'حدث خطأ أثناء الاتصال بخدمة Jira.')
      );
    } finally {
      setIsSearchingLiveJira(false);
    }
  };

  useEffect(() => {
    if (externalSearchQuery && externalSearchQuery.trim()) {
      setSearchQuery(externalSearchQuery.trim());
      setStreamFilter('ALL');
      setStatusFilter('ALL');
      setPriorityFilter('ALL');
      setTypeFilter('ALL');
      setAssigneeFilter('ALL');
      setDatePreset('ALL');
      setDateFrom('');
      setDateTo('');
      setDisplayLimit(100);
      onExternalSearchApplied?.();
    }
  }, [externalSearchQuery, onExternalSearchApplied]);

  // Derived KPI stats
  const stats = useMemo(() => {
    const total = tickets.length;
    const epay = tickets.filter((t) => t.stream === 'E-Payment').length;
    const acceptance = tickets.filter((t) => t.stream === 'Acceptance').length;
    const both = tickets.filter((t) => t.stream === 'Both').length;
    const closed = tickets.filter((t) => isJiraClosedStatus(t.status)).length;
    const open = total - closed;
    const criticalHigh = tickets.filter((t) => {
      const p = (t.priority || '').toLowerCase();
      return (p === 'critical' || p === 'highest' || p === 'high') && !isJiraClosedStatus(t.status);
    }).length;
    return { total, epay, acceptance, both, open, closed, criticalHigh };
  }, [tickets]);

  const dynamicAssignees = useMemo(
    () =>
      Array.from(
        new Set(tickets.map((t) => (t.assignee || '').trim()).filter(Boolean))
      ).sort(),
    [tickets]
  );

  const dynamicStatuses = useMemo(
    () =>
      Array.from(
        new Set([...JIRA_STATUSES, ...tickets.map((t) => (t.status || '').trim()).filter(Boolean)])
      ),
    [tickets]
  );

  const dynamicTypes = useMemo(
    () =>
      Array.from(
        new Set([...JIRA_ISSUE_TYPES, ...tickets.map((t) => (t.issueType || '').trim()).filter(Boolean)])
      ),
    [tickets]
  );

  const filteredAndSortedTickets = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const filtered = tickets.filter((t) => {
      if (streamFilter !== 'ALL' && t.stream !== streamFilter) return false;
      if (statusFilter !== 'ALL' && (t.status || '').toLowerCase() !== statusFilter.toLowerCase()) return false;
      if (priorityFilter !== 'ALL' && (t.priority || '').toLowerCase() !== priorityFilter.toLowerCase()) return false;
      if (typeFilter !== 'ALL' && (t.issueType || '').toLowerCase() !== typeFilter.toLowerCase()) return false;
      if (assigneeFilter !== 'ALL' && (t.assignee || '').toLowerCase() !== assigneeFilter.toLowerCase()) return false;

      if (dateFrom || dateTo) {
        const rawDate =
          dateFilterField === 'createdDate'
            ? t.createdDate || t.createdAt
            : dateFilterField === 'updatedDate'
            ? t.updatedDate || t.updatedAt
            : t.dueDate;
        const ticketYmd = parseTicketDateKey(rawDate);
        if (!ticketYmd) return false;
        if (dateFrom && ticketYmd < dateFrom) return false;
        if (dateTo && ticketYmd > dateTo) return false;
      }

      if (!q) return true;
      return [
        t.ticketKey,
        t.summary,
        t.stream,
        t.issueType,
        t.status,
        t.priority,
        t.assignee,
        t.reporter,
        t.component,
        t.merchantOrClient,
        t.environment,
        t.sprint,
        t.description,
        t.rootCauseOrNotes,
      ]
        .filter(Boolean)
        .some((val) => String(val).toLowerCase().includes(q));
    });

    const sorted = [...filtered].sort((a, b) => {
      let cmp = 0;
      if (sortKey === 'priority') {
        cmp = (PRIORITY_RANK[a.priority] || 0) - (PRIORITY_RANK[b.priority] || 0);
      } else {
        const av = String(a[sortKey] || '').toLowerCase();
        const bv = String(b[sortKey] || '').toLowerCase();
        cmp = av.localeCompare(bv);
      }
      return sortDir === 'asc' ? cmp : -cmp;
    });
    return sorted;
  }, [
    tickets,
    searchQuery,
    streamFilter,
    statusFilter,
    priorityFilter,
    typeFilter,
    assigneeFilter,
    dateFilterField,
    dateFrom,
    dateTo,
    sortKey,
    sortDir,
  ]);

  useEffect(() => {
    setDisplayLimit(100);
  }, [searchQuery, streamFilter, statusFilter, priorityFilter, typeFilter, assigneeFilter, dateFilterField, dateFrom, dateTo, sortKey, sortDir, viewMode]);

  const visibleTickets = useMemo(
    () => filteredAndSortedTickets.slice(0, displayLimit),
    [filteredAndSortedTickets, displayLimit]
  );

  const applyDatePreset = (preset: DatePreset) => {
    setDatePreset(preset);
    const now = new Date();
    const todayStr = toLocalYmd(now);
    if (preset === 'ALL') {
      setDateFrom('');
      setDateTo('');
    } else if (preset === 'TODAY') {
      setDateFrom(todayStr);
      setDateTo(todayStr);
    } else if (preset === 'LAST_7') {
      const start = new Date(now);
      start.setDate(start.getDate() - 6);
      setDateFrom(toLocalYmd(start));
      setDateTo(todayStr);
    } else if (preset === 'LAST_30') {
      const start = new Date(now);
      start.setDate(start.getDate() - 29);
      setDateFrom(toLocalYmd(start));
      setDateTo(todayStr);
    } else if (preset === 'THIS_MONTH') {
      const start = new Date(now.getFullYear(), now.getMonth(), 1);
      setDateFrom(toLocalYmd(start));
      setDateTo(todayStr);
    }
  };

  // Existing keys lookup for duplicate detection
  const existingKeysSet = useMemo(
    () =>
      new Set(
        tickets
          .map((t) => (t.ticketKey || '').trim().toUpperCase())
          .filter(Boolean)
      ),
    [tickets]
  );

  // Mapped Excel preview rows (recomputed dynamically when column mapping changes!)
  const excelMappedTickets = useMemo(() => {
    if (excelRawRows.length === 0) return [];
    const results: EpaymentJiraTicket[] = [];
    excelRawRows.forEach((row, idx) => {
      const mapped = mapExcelRowToTicket(row, columnMapping, currentUser.name, idx);
      if (mapped) results.push(mapped);
    });
    return results;
  }, [excelRawRows, columnMapping, currentUser.name]);

  const excelDuplicateCount = useMemo(
    () =>
      excelMappedTickets.filter((t) =>
        existingKeysSet.has((t.ticketKey || '').trim().toUpperCase())
      ).length,
    [excelMappedTickets, existingKeysSet]
  );

  const toggleSort = (key: SortKey) => {
    if (sortKey === key) {
      setSortDir((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortKey(key);
      setSortDir(key === 'priority' || key === 'updatedDate' ? 'desc' : 'asc');
    }
  };

  const handleCopyTicket = async (ticket: EpaymentJiraTicket) => {
    try {
      await navigator.clipboard.writeText(formatJiraTicketText(ticket));
      setCopiedId(ticket.id);
      setTimeout(() => setCopiedId((prev) => (prev === ticket.id ? null : prev)), 1800);
    } catch {
      showNotice('error', isEn ? 'Could not copy to clipboard.' : 'تعذر النسخ إلى الحافظة.');
    }
  };

  const openAddModal = () => {
    const today = new Date().toISOString().slice(0, 10);
    setEditingTicket(null);
    setFormData({
      ...EMPTY_FORM,
      reporter: currentUser.name || '',
      createdDate: today,
      updatedDate: today,
      source: 'manual',
    });
    setFormError(null);
    setShowTicketModal(true);
  };

  const openEditModal = (ticket: EpaymentJiraTicket) => {
    setEditingTicket(ticket);
    setFormData({
      ticketKey: ticket.ticketKey || '',
      summary: ticket.summary || '',
      stream: ticket.stream || 'E-Payment',
      issueType: ticket.issueType || 'Incident',
      status: ticket.status || 'Open',
      priority: ticket.priority || 'Medium',
      assignee: ticket.assignee || '',
      reporter: ticket.reporter || '',
      component: ticket.component || '',
      merchantOrClient: ticket.merchantOrClient || '',
      environment: ticket.environment || 'Production',
      sprint: ticket.sprint || '',
      description: ticket.description || '',
      rootCauseOrNotes: ticket.rootCauseOrNotes || '',
      createdDate: ticket.createdDate || '',
      updatedDate: ticket.updatedDate || '',
      dueDate: ticket.dueDate || '',
      jiraUrl: ticket.jiraUrl || '',
      source: ticket.source || 'manual',
    });
    setFormError(null);
    setShowTicketModal(true);
  };

  const handleSaveTicketForm = (e: React.FormEvent) => {
    e.preventDefault();
    const summaryTrimmed = formData.summary.trim();
    if (!summaryTrimmed) {
      setFormError(isEn ? 'Ticket summary/title is required.' : 'يرجى إدخال عنوان/ملخص التذكرة.');
      return;
    }

    const nowIso = new Date().toISOString();
    const prefix = formData.stream === 'Acceptance' ? 'ACC' : 'EPAY';
    const finalKey =
      formData.ticketKey.trim() ||
      `${prefix}-${new Date().getFullYear().toString().slice(-2)}${String(tickets.length + 1).padStart(3, '0')}`;

    if (editingTicket) {
      const updated: EpaymentJiraTicket = {
        ...editingTicket,
        ...formData,
        ticketKey: finalKey,
        summary: summaryTrimmed,
        updatedDate: formData.updatedDate || nowIso.slice(0, 10),
        updatedAt: nowIso,
      };
      onUpdateTicket(updated);
      showNotice(
        'success',
        isEn ? `Updated ticket ${finalKey}.` : `تم تحديث التذكرة ${finalKey} محلياً بنجاح.`
      );
    } else {
      const created: EpaymentJiraTicket = {
        ...formData,
        id: `JIRA-${finalKey.replace(/[^a-zA-Z0-9_-]/g, '')}-${Date.now().toString(36)}`,
        ticketKey: finalKey,
        summary: summaryTrimmed,
        createdDate: formData.createdDate || nowIso.slice(0, 10),
        updatedDate: formData.updatedDate || nowIso.slice(0, 10),
        createdAt: nowIso,
        updatedAt: nowIso,
        createdBy: currentUser.name,
      };
      onAddTicket(created);
      showNotice(
        'success',
        isEn ? `Added ticket ${finalKey}.` : `تمت إضافة التذكرة ${finalKey} بنجاح.`
      );
    }
    setShowTicketModal(false);
  };

  // Load Excel sheet data & auto-map headers
  const loadExcelSheet = useCallback((wb: XLSX.WorkBook, sheetName: string) => {
    const ws = wb.Sheets[sheetName];
    if (!ws) return;
    const rows = XLSX.utils.sheet_to_json<Record<string, any>>(ws, {
      defval: '',
      raw: false,
    });
    if (!rows || rows.length === 0) {
      setExcelRawRows([]);
      setExcelHeaders([]);
      setExcelError(
        isEn
          ? `Sheet "${sheetName}" appears empty.`
          : `ورقة العمل "${sheetName}" فارغة أو لا تحتوي على صفوف بيانات.`
      );
      return;
    }
    const headerSet = new Set<string>();
    rows.slice(0, 20).forEach((r) => {
      Object.keys(r).forEach((k) => {
        if (k && !k.startsWith('__EMPTY')) headerSet.add(k);
      });
    });
    const headers = Array.from(headerSet);
    setExcelHeaders(headers);
    setExcelRawRows(rows);
    setColumnMapping(autoDetectColumnMapping(headers));
    setExcelError(null);
  }, [isEn]);

  const handleExcelFile = useCallback(
    (file: File) => {
      setExcelError(null);
      setExcelFileName(file.name);
      const reader = new FileReader();
      reader.onload = (evt) => {
        try {
          const data = new Uint8Array(evt.target?.result as ArrayBuffer);
          const wb = XLSX.read(data, { type: 'array', cellDates: true });
          if (!wb.SheetNames || wb.SheetNames.length === 0) {
            setExcelError(isEn ? 'No sheets found in file.' : 'لم يتم العثور على أوراق عمل داخل الملف.');
            return;
          }
          setExcelWorkbook(wb);
          setExcelSheets(wb.SheetNames);
          const firstSheet = wb.SheetNames[0];
          setSelectedSheet(firstSheet);
          loadExcelSheet(wb, firstSheet);
        } catch (err: any) {
          setExcelError(
            (isEn ? 'Failed to read Excel file: ' : 'حدث خطأ أثناء قراءة ملف Excel: ') +
              (err?.message || '')
          );
        }
      };
      reader.onerror = () => {
        setExcelError(isEn ? 'Could not read the selected file.' : 'تعذر قراءة الملف المختار.');
      };
      reader.readAsArrayBuffer(file);
    },
    [isEn, loadExcelSheet]
  );

  const handleConfirmExcelImport = () => {
    if (excelMappedTickets.length === 0) {
      setExcelError(
        isEn
          ? 'No valid tickets detected. Check the column mapping.'
          : 'لم يتم اكتشاف صفوف تذاكر صالحة. يرجى مراجعة ربط الأعمدة.'
      );
      return;
    }
    const result = onBulkUpsertTickets(excelMappedTickets, duplicateMode);
    setShowUploadModal(false);
    setExcelWorkbook(null);
    setExcelRawRows([]);
    setExcelHeaders([]);
    setExcelFileName('');
    showNotice(
      'success',
      isEn
        ? `Excel imported: ${result.added} added, ${result.updated} updated${result.skipped > 0 ? `, ${result.skipped} skipped` : ''}.`
        : `تم استيراد Excel بنجاح: إضافة ${result.added} تذكرة، تحديث ${result.updated}${result.skipped > 0 ? `، تخطي ${result.skipped}` : ''}.`
    );
  };

  // Image extraction via Gemini Vision backend with local Tesseract OCR fallback
  const handleExtractImageFile = useCallback(
    async (file: File) => {
      if (!file.type.startsWith('image/')) {
        setImageError(isEn ? 'Please select a valid image file (PNG, JPG, WebP).' : 'يرجى اختيار ملف صورة صالح (PNG, JPG, WebP).');
        return;
      }
      setImageError(null);
      setImageSuccess(null);
      setIsExtractingImage(true);
      setExtractedTickets([]);

      const reader = new FileReader();
      reader.onload = async (evt) => {
        const dataUrl = String(evt.target?.result || '');
        setImagePreviewUrl(dataUrl);
        try {
          let resp: Response | null = null;
          let result: any = null;
          let rateLimited = false;
          try {
            resp = await authFetch('/api/epayment-jira/extract-from-image', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                imageBase64: dataUrl,
                mimeType: file.type,
              }),
            });
            const rawBody = await resp.text().catch(() => '');
            try {
              result = rawBody ? JSON.parse(rawBody) : null;
            } catch {
              result = null;
            }
            if (isRateLimitResponse(resp, rawBody)) {
              rateLimited = true;
              recordRateLimitHit(resp.headers.get('Retry-After'));
            }
          } catch (netErr) {
            console.warn('[EpaymentJira Image API] Network error, falling back to OCR:', netErr);
          }

          let rawList: any[] = Array.isArray(result?.tickets) ? result.tickets : [];

          if ((!resp || !resp.ok || rawList.length === 0) && dataUrl) {
            try {
              const localParsed = await extractJiraFromImageLocally(dataUrl, currentUser.name);
              if (localParsed) {
                rawList = [localParsed];
              }
            } catch (ocrErr) {
              console.warn('[EpaymentJira OCR Fallback] Error:', ocrErr);
            }
          }

          if (rawList.length === 0) {
            if (rateLimited) {
              setImageError(
                result?.error && !/rate\s*exceeded/i.test(result.error)
                  ? result.error
                  : isEn
                    ? 'Too many requests in a short time. Please wait a few seconds and try again, or paste the text directly.'
                    : 'تم تجاوز حد الطلبات المؤقت، يرجى الانتظار قليلاً والمحاولة مجدداً أو استخدام تبويب لصق النص.'
              );
              return;
            }
            setImageError(
              result?.error ||
                (isEn
                  ? 'Could not detect Jira tickets in this screenshot. Try a clearer image or paste the text directly.'
                  : 'لم يتم التعرف على تذاكر Jira واضحة داخل الصورة. جرّب صورة أوضح أو استخدم تبويب لصق النص.')
            );
            return;
          }

          const nowIso = new Date().toISOString();
          const mapped: EpaymentJiraTicket[] = rawList.map((item, idx) => {
            const stream = detectJiraStream({
              stream: item.stream,
              ticketKey: item.ticketKey,
              summary: item.summary,
              component: item.component,
              description: item.description,
              merchantOrClient: item.merchantOrClient,
            });
            const prefix = stream === 'Acceptance' ? 'ACC' : 'EPAY';
            const key =
              String(item.ticketKey || '').trim() ||
              `${prefix}-${new Date().getFullYear().toString().slice(-2)}${String(tickets.length + idx + 1).padStart(3, '0')}`;
            return {
              id: `JIRA-IMG-${key.replace(/[^a-zA-Z0-9_-]/g, '')}-${Date.now().toString(36)}-${idx}`,
              ticketKey: key,
              summary: String(item.summary || '').trim() || `Extracted Ticket ${key}`,
              stream,
              issueType: String(item.issueType || 'Incident').trim() || 'Incident',
              status: normalizeJiraStatus(item.status),
              priority: normalizeJiraPriority(item.priority),
              assignee: String(item.assignee || '').trim(),
              reporter: String(item.reporter || currentUser.name || '').trim(),
              component: String(item.component || '').trim(),
              merchantOrClient: String(item.merchantOrClient || '').trim(),
              environment: String(item.environment || 'Production').trim(),
              sprint: String(item.sprint || '').trim(),
              description: String(item.description || '').trim(),
              rootCauseOrNotes: String(item.rootCauseOrNotes || '').trim(),
              createdDate: String(item.createdDate || nowIso.slice(0, 10)).trim(),
              updatedDate: String(item.updatedDate || nowIso.slice(0, 10)).trim(),
              dueDate: String(item.dueDate || '').trim(),
              jiraUrl: String(item.jiraUrl || '').trim(),
              source: 'image',
              createdAt: nowIso,
              updatedAt: nowIso,
              createdBy: currentUser.name,
            };
          });

          setExtractedTickets(mapped);
          setImageSuccess(
            isEn
              ? `Extracted ${mapped.length} ticket(s) from screenshot. Review and click Save to place them in the table.`
              : `تم قراءة الصورة واستخراج (${mapped.length}) تذكرة وتوزيعها في الحقول تلقائياً! راجعها ثم اضغط حفظ.`
          );
        } catch (err: any) {
          setImageError(err?.message || (isEn ? 'Failed to analyze image.' : 'حدث خطأ أثناء تحليل الصورة.'));
        } finally {
          setIsExtractingImage(false);
        }
      };
      reader.onerror = () => {
        setIsExtractingImage(false);
        setImageError(isEn ? 'Failed to read image file.' : 'تعذر قراءة ملف الصورة.');
      };
      reader.readAsDataURL(file);
    },
    [currentUser.name, isEn, tickets.length]
  );

  // Support Ctrl+V image paste while Upload modal is open
  useEffect(() => {
    if (!showUploadModal) return;
    const handlePaste = (e: ClipboardEvent) => {
      const items = e.clipboardData?.items;
      if (!items) return;
      for (let i = 0; i < items.length; i++) {
        if (items[i].type.startsWith('image/')) {
          const blob = items[i].getAsFile();
          if (blob) {
            e.preventDefault();
            setUploadTab('image');
            handleExtractImageFile(blob);
          }
          break;
        }
      }
    };
    window.addEventListener('paste', handlePaste);
    return () => window.removeEventListener('paste', handlePaste);
  }, [showUploadModal, handleExtractImageFile]);

  const updateExtractedTicketField = (
    idx: number,
    key: keyof EpaymentJiraTicket,
    value: string
  ) => {
    setExtractedTickets((prev) =>
      prev.map((item, i) => (i === idx ? { ...item, [key]: value } : item))
    );
  };

  const handleSaveExtractedTickets = () => {
    if (extractedTickets.length === 0) return;
    const result = onBulkUpsertTickets(extractedTickets, duplicateMode);
    setShowUploadModal(false);
    setExtractedTickets([]);
    setImagePreviewUrl(null);
    setImageSuccess(null);
    showNotice(
      'success',
      isEn
        ? `Saved from image: ${result.added} added, ${result.updated} updated.`
        : `تم حفظ بيانات الصورة بنجاح: إضافة ${result.added} تذكرة، تحديث ${result.updated}.`
    );
  };

  const handleParsePastedText = () => {
    setTextError(null);
    setTextSuccess(null);
    if (!rawPasteText.trim()) {
      setTextError(isEn ? 'Please paste Jira ticket text first.' : 'يرجى لصق نص التذكرة أولاً.');
      return;
    }
    const parsed = parseJiraText(rawPasteText, currentUser.name);
    if (!parsed.summary && !parsed.ticketKey) {
      setTextError(
        isEn
          ? 'Could not detect ticket details. Try adding labels like Key:, Summary:, Status:.'
          : 'لم يتم التعرف على تفاصيل التذكرة. تأكد من وجود عناوين مثل Key:, Summary:, Status:.'
      );
      return;
    }
    const nowIso = new Date().toISOString();
    const stream = parsed.stream || 'E-Payment';
    const prefix = stream === 'Acceptance' ? 'ACC' : 'EPAY';
    const key =
      parsed.ticketKey ||
      `${prefix}-${new Date().getFullYear().toString().slice(-2)}${String(tickets.length + 1).padStart(3, '0')}`;
    const newTicket: EpaymentJiraTicket = {
      id: `JIRA-TXT-${key.replace(/[^a-zA-Z0-9_-]/g, '')}-${Date.now().toString(36)}`,
      ticketKey: key,
      summary: parsed.summary || `Ticket ${key}`,
      stream,
      issueType: parsed.issueType || 'Incident',
      status: parsed.status || 'Open',
      priority: parsed.priority || 'Medium',
      assignee: parsed.assignee || '',
      reporter: parsed.reporter || currentUser.name,
      component: parsed.component || '',
      merchantOrClient: parsed.merchantOrClient || '',
      environment: parsed.environment || 'Production',
      sprint: parsed.sprint || '',
      description: parsed.description || rawPasteText.trim(),
      rootCauseOrNotes: parsed.rootCauseOrNotes || '',
      createdDate: parsed.createdDate || nowIso.slice(0, 10),
      updatedDate: parsed.updatedDate || nowIso.slice(0, 10),
      dueDate: parsed.dueDate || '',
      jiraUrl: parsed.jiraUrl || '',
      source: 'manual',
      createdAt: nowIso,
      updatedAt: nowIso,
      createdBy: currentUser.name,
    };
    setExtractedTickets([newTicket]);
    setUploadTab('image');
    setImageSuccess(
      isEn
        ? 'Parsed text into all fields. Review below and click Save.'
        : 'تم تحليل النص وتوزيعه في جميع الحقول! راجعه بالأسفل ثم اضغط حفظ.'
    );
    setRawPasteText('');
  };

  const openSmartUpload = (tab: UploadTab) => {
    setUploadTab(tab);
    setExcelError(null);
    setImageError(null);
    setImageSuccess(null);
    setTextError(null);
    setTextSuccess(null);
    setShowUploadModal(true);
  };

  const toggleSelectAll = () => {
    if (selectedIds.length === filteredAndSortedTickets.length && filteredAndSortedTickets.length > 0) {
      setSelectedIds([]);
    } else {
      setSelectedIds(filteredAndSortedTickets.map((t) => t.id));
    }
  };

  const toggleSelectOne = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const handleConfirmSingleDelete = () => {
    if (!confirmDeleteId) return;
    onDeleteTicket(confirmDeleteId);
    setSelectedIds((prev) => prev.filter((x) => x !== confirmDeleteId));
    setConfirmDeleteId(null);
    showNotice('success', isEn ? 'Ticket deleted.' : 'تم حذف التذكرة بنجاح.');
  };

  const handleConfirmBulkDeleteAction = () => {
    if (selectedIds.length === 0) return;
    onBulkDeleteTickets(selectedIds);
    showNotice(
      'success',
      isEn
        ? `Deleted ${selectedIds.length} ticket(s).`
        : `تم حذف ${selectedIds.length} تذكرة بنجاح.`
    );
    setSelectedIds([]);
    setConfirmBulkDelete(false);
  };

  const BOARD_COLUMNS: Array<{
    id: 'open' | 'in_progress' | 'waiting' | 'qa' | 'done';
    label: string;
    targetStatus: string;
    accent: string;
  }> = [
    { id: 'open', label: isEn ? 'Open / To Do' : 'مفتوحة / جديدة', targetStatus: 'Open', accent: 'border-t-slate-400' },
    { id: 'in_progress', label: isEn ? 'In Progress' : 'قيد التنفيذ', targetStatus: 'In Progress', accent: 'border-t-sky-500' },
    { id: 'waiting', label: isEn ? 'Waiting / Blocked' : 'معلقة / بانتظار طرف', targetStatus: 'Waiting for Vendor', accent: 'border-t-amber-500' },
    { id: 'qa', label: isEn ? 'QA / UAT' : 'اختبار ومراجعة (QA/UAT)', targetStatus: 'QA / UAT', accent: 'border-t-purple-500' },
    { id: 'done', label: isEn ? 'Resolved / Done' : 'تم الحل / مغلقة', targetStatus: 'Resolved', accent: 'border-t-emerald-500' },
  ];

  return (
    <div className="space-y-5" dir={direction}>
      {/* Inline Feedback Banner */}
      {inlineFeedback && (
        <div
          className={`px-4 py-3 rounded-2xl border text-xs font-bold flex items-center justify-between gap-3 ${
            inlineFeedback.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800 dark:bg-emerald-950/60 dark:border-emerald-500/35 dark:text-emerald-200'
              : 'bg-rose-50 border-rose-200 text-rose-800 dark:bg-rose-950/60 dark:border-rose-500/35 dark:text-rose-200'
          }`}
        >
          <div className="flex items-center gap-2">
            {inlineFeedback.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 shrink-0" />
            )}
            <span>{inlineFeedback.text}</span>
          </div>
          <button
            type="button"
            onClick={() => setInlineFeedback(null)}
            className="opacity-70 hover:opacity-100 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Header Hero Section */}
      <div className="rounded-3xl bg-white dark:bg-[#06324E]/90 border border-sky-200 dark:border-[#38BDF8]/30 p-5 sm:p-6 shadow-sm">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex items-start gap-3.5 min-w-0">
            <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-sky-500 via-cyan-500 to-teal-500 text-white flex items-center justify-center shadow-lg shadow-sky-500/25 shrink-0">
              <Ticket className="w-6 h-6" />
            </div>
            <div className="min-w-0">
              <h1 className="text-lg sm:text-xl font-black text-slate-900 dark:text-white tracking-tight">
                E-Payment &amp; Acceptance Jira Ticket
              </h1>
              <p className="text-xs text-slate-600 dark:text-sky-100/75 mt-1 leading-relaxed max-w-2xl">
                {isEn
                  ? 'Central tracker for E-Payment & Merchant Acceptance Jira tickets. Upload Excel/CSV sheets or screenshots — fields are extracted and routed automatically into the right columns.'
                  : 'إدارة ومتابعة تذاكر Jira الخاصة بمساري E-Payment و Acceptance. ارفع شيت Excel/CSV أو صورة (Screenshot) وسيتم استخراج البيانات وتوزيع كل حقل في مكانه تلقائياً.'}
              </p>
            </div>
          </div>

          {/* Primary Actions */}
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                setJiraSyncError(null);
                setJiraSyncSummary(null);
                setShowJiraSyncModal(true);
                void refreshJiraStatus();
              }}
              className="px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold transition shadow-sm flex items-center gap-1.5 cursor-pointer active:scale-95"
              title={isEn ? 'Sync directly with amanpmo.atlassian.net Jira' : 'ربط ومزامنة مباشرة مع Jira (amanpmo.atlassian.net)'}
            >
              <RefreshCw className="w-4 h-4" />
              <span>{isEn ? 'Sync Jira' : 'مزامنة Jira'}</span>
            </button>

            <button
              type="button"
              onClick={() => openSmartUpload('excel')}
              className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold transition shadow-sm flex items-center gap-1.5 cursor-pointer active:scale-95"
            >
              <FileSpreadsheet className="w-4 h-4" />
              <span>{isEn ? 'Upload Excel' : 'رفع Excel'}</span>
            </button>

            <button
              type="button"
              onClick={() => openSmartUpload('image')}
              className="px-3.5 py-2 rounded-xl bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-bold transition shadow-sm flex items-center gap-1.5 cursor-pointer active:scale-95"
            >
              <ImageIcon className="w-4 h-4" />
              <span>{isEn ? 'Upload Image' : 'رفع صورة'}</span>
            </button>

            <button
              type="button"
              onClick={openAddModal}
              className="px-3.5 py-2 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-bold transition shadow-sm flex items-center gap-1.5 cursor-pointer active:scale-95"
            >
              <Plus className="w-4 h-4" />
              <span>{isEn ? 'New Ticket' : 'إضافة تذكرة'}</span>
            </button>

            <button
              type="button"
              onClick={downloadJiraExcelTemplate}
              className="px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 dark:bg-[#0A4A72] dark:hover:bg-[#0E5A88] dark:text-sky-100 border border-slate-200 dark:border-[#38BDF8]/30 text-xs font-bold transition flex items-center gap-1.5 cursor-pointer"
              title={isEn ? 'Download ready Excel template' : 'تحميل قالب Excel جاهز'}
            >
              <Download className="w-3.5 h-3.5" />
              <span>{isEn ? 'Template' : 'قالب Excel'}</span>
            </button>

            <button
              type="button"
              onClick={() => exportJiraTicketsToExcel(filteredAndSortedTickets)}
              disabled={filteredAndSortedTickets.length === 0}
              className="px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 disabled:opacity-45 disabled:cursor-not-allowed text-slate-700 dark:bg-[#0A4A72] dark:hover:bg-[#0E5A88] dark:text-sky-100 border border-slate-200 dark:border-[#38BDF8]/30 text-xs font-bold transition flex items-center gap-1.5 cursor-pointer"
              title={isEn ? 'Export filtered tickets to Excel' : 'تصدير التذاكر المعروضة إلى Excel'}
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              <span>{isEn ? 'Export' : 'تصدير'}</span>
            </button>
          </div>
        </div>
      </div>

      {/* KPI Summary Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        {[
          {
            label: isEn ? 'Total Tickets' : 'إجمالي التذاكر',
            value: stats.total,
            accent: 'text-slate-900 dark:text-white',
            border: 'border-slate-200 dark:border-[#38BDF8]/25',
            onClick: () => {
              setStreamFilter('ALL');
              setStatusFilter('ALL');
              setPriorityFilter('ALL');
            },
          },
          {
            label: 'E-Payment',
            value: stats.epay,
            accent: 'text-sky-600 dark:text-sky-300',
            border: 'border-sky-200 dark:border-sky-500/35',
            onClick: () => setStreamFilter('E-Payment'),
          },
          {
            label: 'Acceptance',
            value: stats.acceptance,
            accent: 'text-teal-600 dark:text-teal-300',
            border: 'border-teal-200 dark:border-teal-500/35',
            onClick: () => setStreamFilter('Acceptance'),
          },
          {
            label: isEn ? 'Open / Active' : 'مفتوحة / نشطة',
            value: stats.open,
            accent: 'text-amber-600 dark:text-amber-300',
            border: 'border-amber-200 dark:border-amber-500/35',
            onClick: () => setStatusFilter('Open'),
          },
          {
            label: isEn ? 'Critical & High' : 'حرجة وعالية (نشطة)',
            value: stats.criticalHigh,
            accent: 'text-rose-600 dark:text-rose-300',
            border: 'border-rose-200 dark:border-rose-500/35',
            onClick: () => setPriorityFilter('Critical'),
          },
          {
            label: isEn ? 'Resolved / Closed' : 'تم الحل / مغلقة',
            value: stats.closed,
            accent: 'text-emerald-600 dark:text-emerald-300',
            border: 'border-emerald-200 dark:border-emerald-500/35',
            onClick: () => setStatusFilter('Resolved'),
          },
        ].map((kpi) => (
          <button
            key={kpi.label}
            type="button"
            onClick={kpi.onClick}
            className={`rounded-2xl bg-white dark:bg-[#06324E]/80 border ${kpi.border} p-3.5 text-right transition hover:shadow-sm hover:-translate-y-0.5 cursor-pointer`}
          >
            <div className="text-[11px] font-bold text-slate-500 dark:text-sky-100/70 truncate">
              {kpi.label}
            </div>
            <div className={`text-2xl font-black mt-1 tabular-nums ${kpi.accent}`}>
              {kpi.value}
            </div>
          </button>
        ))}
      </div>

      {/* Stream Tabs & Filter Toolbar */}
      <div className="rounded-2xl bg-white dark:bg-[#06324E]/85 border border-sky-200 dark:border-[#38BDF8]/25 p-3.5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          {/* Stream Switcher */}
          <div className="flex flex-wrap items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-[#00243A] border border-slate-200 dark:border-[#38BDF8]/20">
            {(
              [
                { id: 'ALL', label: isEn ? `All (${stats.total})` : `الكل (${stats.total})`, icon: Layers },
                { id: 'E-Payment', label: `E-Payment (${stats.epay})`, icon: Smartphone },
                { id: 'Acceptance', label: `Acceptance (${stats.acceptance})`, icon: CreditCard },
                { id: 'Both', label: isEn ? `Both (${stats.both})` : `مشترك (${stats.both})`, icon: Layers },
              ] as const
            ).map((tab) => {
              const Icon = tab.icon;
              const active = streamFilter === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setStreamFilter(tab.id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 transition cursor-pointer ${
                    active
                      ? 'bg-sky-600 text-white shadow-xs'
                      : 'text-slate-600 dark:text-sky-100/80 hover:bg-white dark:hover:bg-[#0A4A72]'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>

          {/* View Mode & Bulk Delete */}
          <div className="flex items-center gap-2">
            {selectedIds.length > 0 && (
              <button
                type="button"
                onClick={() => setConfirmBulkDelete(true)}
                className="px-3 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold flex items-center gap-1.5 transition cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>
                  {isEn ? `Delete Selected (${selectedIds.length})` : `حذف المحدد (${selectedIds.length})`}
                </span>
              </button>
            )}

            <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-[#00243A] border border-slate-200 dark:border-[#38BDF8]/20">
              {(
                [
                  { id: 'table', icon: TableIcon, title: isEn ? 'Table View' : 'عرض جدول' },
                  { id: 'cards', icon: LayoutGrid, title: isEn ? 'Cards View' : 'عرض بطاقات' },
                  { id: 'board', icon: Columns3, title: isEn ? 'Board View' : 'لوحة حالات' },
                ] as const
              ).map((vm) => {
                const Icon = vm.icon;
                const active = viewMode === vm.id;
                return (
                  <button
                    key={vm.id}
                    type="button"
                    onClick={() => setViewMode(vm.id)}
                    title={vm.title}
                    className={`p-1.5 rounded-lg transition cursor-pointer ${
                      active
                        ? 'bg-sky-600 text-white'
                        : 'text-slate-600 dark:text-slate-300 hover:bg-white dark:hover:bg-[#0A4A72]'
                    }`}
                  >
                    <Icon className="w-4 h-4" />
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Search & Filter Controls */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2.5">
          <div className="lg:col-span-2 flex items-center gap-1.5">
            <div className="relative flex-1 min-w-0">
              <Search className="w-4 h-4 text-slate-400 absolute top-1/2 -translate-y-1/2 start-3 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && searchQuery.trim().length >= 2) {
                    e.preventDefault();
                    void handleLiveJiraSearch();
                  }
                }}
                placeholder={
                  isEn
                    ? 'Search key, summary, merchant, component...'
                    : 'بحث برقم التذكرة، العنوان، التاجر، الخدمة، المسؤول...'
                }
                className="w-full ps-9 pe-3 py-2 rounded-xl bg-slate-50 dark:bg-[#00243A] border border-slate-200 dark:border-[#38BDF8]/25 text-xs font-medium text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-sky-500"
              />
            </div>
            {searchQuery.trim().length >= 2 && (
              <button
                type="button"
                onClick={() => void handleLiveJiraSearch()}
                disabled={isSearchingLiveJira}
                title={isEn ? 'Search Jira Cloud directly' : 'بحث مباشر في Jira Cloud'}
                className="px-2.5 py-2 rounded-xl bg-cyan-600 hover:bg-cyan-500 disabled:opacity-60 text-white text-[11px] font-bold flex items-center gap-1.5 shrink-0 transition cursor-pointer"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isSearchingLiveJira ? 'animate-spin' : ''}`} />
                <span className="hidden sm:inline whitespace-nowrap">
                  {isSearchingLiveJira
                    ? isEn
                      ? 'Searching...'
                      : 'جاري البحث...'
                    : isEn
                    ? 'Search Jira'
                    : 'بحث مباشر في Jira'}
                </span>
              </button>
            )}
          </div>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#00243A] border border-slate-200 dark:border-[#38BDF8]/25 text-xs font-bold text-slate-700 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-sky-500"
          >
            <option value="ALL">{isEn ? 'All Statuses' : 'كل الحالات'}</option>
            {dynamicStatuses.map((st) => (
              <option key={st} value={st}>
                {st}
              </option>
            ))}
          </select>

          <select
            value={priorityFilter}
            onChange={(e) => setPriorityFilter(e.target.value)}
            className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#00243A] border border-slate-200 dark:border-[#38BDF8]/25 text-xs font-bold text-slate-700 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-sky-500"
          >
            <option value="ALL">{isEn ? 'All Priorities' : 'كل الأولويات'}</option>
            {JIRA_PRIORITIES.map((p) => (
              <option key={p} value={p}>
                {p}
              </option>
            ))}
          </select>

          <select
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value)}
            className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#00243A] border border-slate-200 dark:border-[#38BDF8]/25 text-xs font-bold text-slate-700 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-sky-500"
          >
            <option value="ALL">{isEn ? 'All Types' : 'كل الأنواع'}</option>
            {dynamicTypes.map((tp) => (
              <option key={tp} value={tp}>
                {tp}
              </option>
            ))}
          </select>

          <select
            value={assigneeFilter}
            onChange={(e) => setAssigneeFilter(e.target.value)}
            className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#00243A] border border-slate-200 dark:border-[#38BDF8]/25 text-xs font-bold text-slate-700 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-sky-500"
          >
            <option value="ALL">{isEn ? 'All Assignees' : 'كل المسؤولين'}</option>
            {dynamicAssignees.map((as) => (
              <option key={as} value={as}>
                {as}
              </option>
            ))}
          </select>
        </div>

        {/* Date Filter Bar */}
        <div className="pt-2.5 border-t border-slate-100 dark:border-[#38BDF8]/15 flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1.5 text-xs font-extrabold text-slate-600 dark:text-sky-100/85">
              <Calendar className="w-4 h-4 text-sky-600 dark:text-cyan-300 shrink-0" />
              <span>{isEn ? 'Date:' : 'فلتر التاريخ:'}</span>
            </div>

            <select
              value={dateFilterField}
              onChange={(e) => setDateFilterField(e.target.value as DateFilterField)}
              aria-label={isEn ? 'Date field' : 'حقل التاريخ'}
              className="px-2.5 py-1.5 rounded-xl bg-slate-50 dark:bg-[#00243A] border border-slate-200 dark:border-[#38BDF8]/25 text-xs font-bold text-slate-700 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-sky-500 cursor-pointer"
            >
              <option value="createdDate">{isEn ? 'Created Date' : 'تاريخ الإنشاء'}</option>
              <option value="updatedDate">{isEn ? 'Updated Date' : 'آخر تحديث'}</option>
              <option value="dueDate">{isEn ? 'Due Date' : 'تاريخ الاستحقاق'}</option>
            </select>

            <div className="flex flex-wrap items-center gap-1 p-0.5 rounded-xl bg-slate-100 dark:bg-[#00243A] border border-slate-200 dark:border-[#38BDF8]/20">
              {(
                [
                  { id: 'ALL', label: isEn ? 'All Dates' : 'الكل' },
                  { id: 'TODAY', label: isEn ? 'Today' : 'اليوم' },
                  { id: 'LAST_7', label: isEn ? '7 Days' : 'آخر 7 أيام' },
                  { id: 'LAST_30', label: isEn ? '30 Days' : 'آخر 30 يوم' },
                  { id: 'THIS_MONTH', label: isEn ? 'This Month' : 'هذا الشهر' },
                ] as const
              ).map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => applyDatePreset(preset.id)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition cursor-pointer ${
                    datePreset === preset.id
                      ? 'bg-sky-600 text-white shadow-2xs'
                      : 'text-slate-600 dark:text-sky-100/80 hover:bg-white dark:hover:bg-[#0A4A72]'
                  }`}
                >
                  {preset.label}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-1.5 text-xs">
              <label className="text-[11px] font-bold text-slate-500 dark:text-sky-100/70">
                {isEn ? 'From' : 'من'}
              </label>
              <input
                type="date"
                value={dateFrom}
                onChange={(e) => {
                  setDateFrom(e.target.value);
                  setDatePreset(e.target.value || dateTo ? 'CUSTOM' : 'ALL');
                }}
                aria-label={isEn ? 'From date' : 'من تاريخ'}
                className="px-2.5 py-1.5 rounded-xl bg-slate-50 dark:bg-[#00243A] border border-slate-200 dark:border-[#38BDF8]/25 text-xs font-bold text-slate-700 dark:text-white focus:outline-none focus:ring-2 focus:ring-sky-500 tabular-nums"
              />
              <label className="text-[11px] font-bold text-slate-500 dark:text-sky-100/70">
                {isEn ? 'To' : 'إلى'}
              </label>
              <input
                type="date"
                value={dateTo}
                onChange={(e) => {
                  setDateTo(e.target.value);
                  setDatePreset(dateFrom || e.target.value ? 'CUSTOM' : 'ALL');
                }}
                aria-label={isEn ? 'To date' : 'إلى تاريخ'}
                className="px-2.5 py-1.5 rounded-xl bg-slate-50 dark:bg-[#00243A] border border-slate-200 dark:border-[#38BDF8]/25 text-xs font-bold text-slate-700 dark:text-white focus:outline-none focus:ring-2 focus:ring-sky-500 tabular-nums"
              />
            </div>

            {(dateFrom || dateTo) && (
              <button
                type="button"
                onClick={() => applyDatePreset('ALL')}
                className="px-2.5 py-1.5 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 dark:bg-rose-950/50 dark:hover:bg-rose-950/80 dark:text-rose-300 dark:border-rose-500/30 text-[11px] font-bold flex items-center gap-1 transition cursor-pointer"
              >
                <X className="w-3 h-3" />
                <span>{isEn ? 'Clear Date' : 'مسح التاريخ'}</span>
              </button>
            )}
          </div>

          <span className="text-[11px] font-bold text-slate-500 dark:text-sky-100/70 tabular-nums">
            {isEn
              ? `Showing ${filteredAndSortedTickets.length} of ${tickets.length}`
              : `عرض ${filteredAndSortedTickets.length} من ${tickets.length} تذكرة`}
          </span>
        </div>
      </div>

      {/* Empty State */}
      {filteredAndSortedTickets.length === 0 ? (
        <div className="rounded-3xl bg-white dark:bg-[#06324E]/80 border border-dashed border-sky-300 dark:border-[#38BDF8]/35 p-10 text-center space-y-4">
          <div className="w-16 h-16 mx-auto rounded-2xl bg-sky-100 dark:bg-[#0A4A72] text-sky-600 dark:text-cyan-300 flex items-center justify-center">
            <Ticket className="w-8 h-8" />
          </div>
          <div className="space-y-1">
            <h3 className="text-base font-black text-slate-900 dark:text-white">
              {tickets.length === 0
                ? isEn
                  ? 'No Jira tickets uploaded yet'
                  : 'لا توجد تذاكر Jira مضافة بعد'
                : isEn
                ? 'No tickets match your filters'
                : 'لا توجد تذاكر مطابقة لخيارات البحث والفلترة'}
            </h3>
            <p className="text-xs text-slate-500 dark:text-sky-100/70 max-w-md mx-auto">
              {tickets.length === 0
                ? isEn
                  ? 'Upload your Jira Excel sheet or drop/paste a screenshot — every ticket and field will land in the right column automatically.'
                  : 'ارفع ملف Excel من Jira أو صورة/Screenshot، وسيتم قراءة وتوزيع جميع الحقول في أماكنها تلقائياً.'
                : isEn
                ? 'Try clearing your search or status filter.'
                : 'جرّب مسح نص البحث أو تغيير الفلاتر لعرض التذاكر.'}
            </p>
          </div>
          {tickets.length === 0 ? (
            <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => openSmartUpload('excel')}
                className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
              >
                <FileSpreadsheet className="w-4 h-4" />
                <span>{isEn ? 'Upload Excel File' : 'رفع ملف Excel'}</span>
              </button>
              <button
                type="button"
                onClick={() => openSmartUpload('image')}
                className="px-4 py-2 rounded-xl bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
              >
                <ImageIcon className="w-4 h-4" />
                <span>{isEn ? 'Upload Screenshot' : 'رفع صورة / Screenshot'}</span>
              </button>
              <button
                type="button"
                onClick={openAddModal}
                className="px-4 py-2 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>{isEn ? 'Add Manually' : 'إضافة يدوياً'}</span>
              </button>
            </div>
          ) : (
            <div className="flex flex-wrap items-center justify-center gap-2.5">
              {searchQuery.trim().length >= 2 && (
                <button
                  type="button"
                  onClick={() => void handleLiveJiraSearch()}
                  disabled={isSearchingLiveJira}
                  className="px-4 py-2 rounded-xl bg-cyan-600 hover:bg-cyan-500 disabled:opacity-60 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${isSearchingLiveJira ? 'animate-spin' : ''}`} />
                  <span>
                    {isEn
                      ? `Search Jira Cloud for "${searchQuery.trim()}"`
                      : `بحث مباشر في Jira عن "${searchQuery.trim()}"`}
                  </span>
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setStreamFilter('ALL');
                  setStatusFilter('ALL');
                  setPriorityFilter('ALL');
                  setTypeFilter('ALL');
                  setAssigneeFilter('ALL');
                  applyDatePreset('ALL');
                }}
                className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-[#0A4A72] text-slate-700 dark:text-white text-xs font-bold cursor-pointer"
              >
                {isEn ? 'Reset Filters' : 'إعادة تعيين الفلاتر'}
              </button>
            </div>
          )}
        </div>
      ) : viewMode === 'table' ? (
        /* TABLE VIEW */
        <div className="rounded-2xl bg-white dark:bg-[#06324E]/85 border border-sky-200 dark:border-[#38BDF8]/25 overflow-hidden shadow-sm">
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-slate-50 dark:bg-[#00243A] border-b border-slate-200 dark:border-[#38BDF8]/20 text-slate-600 dark:text-sky-100/80 font-extrabold">
                <tr>
                  <th className="p-3 w-10 text-center">
                    <input
                      type="checkbox"
                      checked={
                        selectedIds.length === filteredAndSortedTickets.length &&
                        filteredAndSortedTickets.length > 0
                      }
                      onChange={toggleSelectAll}
                      className="rounded accent-sky-600 cursor-pointer"
                    />
                  </th>
                  {(
                    [
                      { key: 'ticketKey', label: isEn ? 'Key' : 'رقم التذكرة' },
                      { key: 'summary', label: isEn ? 'Summary' : 'العنوان / الملخص' },
                      { key: 'stream', label: isEn ? 'Stream' : 'المسار' },
                      { key: 'priority', label: isEn ? 'Priority' : 'الأولوية' },
                      { key: 'status', label: isEn ? 'Status' : 'الحالة' },
                    ] as const
                  ).map((col) => (
                    <th key={col.key} className="p-3 text-start whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => toggleSort(col.key)}
                        className="inline-flex items-center gap-1 hover:text-sky-600 dark:hover:text-cyan-300 cursor-pointer"
                      >
                        <span>{col.label}</span>
                        <ArrowUpDown className="w-3 h-3 opacity-60" />
                      </button>
                    </th>
                  ))}
                  <th className="p-3 text-start whitespace-nowrap">
                    {isEn ? 'Component / Merchant' : 'الخدمة / التاجر'}
                  </th>
                  <th className="p-3 text-start whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => toggleSort('assignee')}
                      className="inline-flex items-center gap-1 hover:text-sky-600 dark:hover:text-cyan-300 cursor-pointer"
                    >
                      <span>{isEn ? 'Assignee' : 'المسؤول'}</span>
                      <ArrowUpDown className="w-3 h-3 opacity-60" />
                    </button>
                  </th>
                  <th className="p-3 text-start whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => toggleSort('updatedDate')}
                      className="inline-flex items-center gap-1 hover:text-sky-600 dark:hover:text-cyan-300 cursor-pointer"
                    >
                      <span>{isEn ? 'Updated / Due' : 'آخر تحديث'}</span>
                      <ArrowUpDown className="w-3 h-3 opacity-60" />
                    </button>
                  </th>
                  <th className="p-3 text-center whitespace-nowrap">
                    {isEn ? 'Actions' : 'إجراءات'}
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-[#38BDF8]/12">
                {visibleTickets.map((ticket) => {
                  const streamStyle = getStreamStyle(ticket.stream);
                  const checked = selectedIds.includes(ticket.id);
                  return (
                    <tr
                      key={ticket.id}
                      className={`hover:bg-sky-50/60 dark:hover:bg-[#0A4A72]/50 transition ${
                        checked ? 'bg-sky-50/80 dark:bg-sky-900/25' : ''
                      }`}
                    >
                      <td className="p-3 text-center">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleSelectOne(ticket.id)}
                          className="rounded accent-sky-600 cursor-pointer"
                        />
                      </td>
                      <td className="p-3 whitespace-nowrap">
                        <div className="flex items-center gap-1.5">
                          <span className="font-mono font-black text-sky-700 dark:text-cyan-300 bg-sky-50 dark:bg-[#00243A] border border-sky-200 dark:border-[#38BDF8]/30 px-2 py-0.5 rounded-lg">
                            {ticket.ticketKey}
                          </span>
                          {ticket.jiraUrl && /^https?:\/\//i.test(ticket.jiraUrl) && (
                            <a
                              href={ticket.jiraUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-slate-400 hover:text-sky-600 dark:hover:text-cyan-300"
                              title={isEn ? 'Open Jira link' : 'فتح رابط Jira'}
                            >
                              <ExternalLink className="w-3.5 h-3.5" />
                            </a>
                          )}
                        </div>
                        <div className="text-[10px] text-slate-400 mt-0.5 flex items-center gap-1.5">
                          <span>{ticket.issueType}</span>
                          {ticket.source === 'jira-api' && (
                            <span className="text-indigo-600 dark:text-indigo-300 font-bold">Jira API</span>
                          )}
                          {ticket.source === 'excel' && (
                            <span className="text-emerald-600 dark:text-emerald-400 font-bold">Excel</span>
                          )}
                          {ticket.source === 'image' && (
                            <span className="text-cyan-600 dark:text-cyan-400 font-bold">Image</span>
                          )}
                        </div>
                      </td>
                      <td className="p-3 max-w-[300px]">
                        <button
                          type="button"
                          onClick={() => openEditModal(ticket)}
                          className="text-start font-bold text-slate-900 dark:text-white hover:text-sky-600 dark:hover:text-cyan-300 line-clamp-2 cursor-pointer"
                        >
                          {ticket.summary}
                        </button>
                        {ticket.rootCauseOrNotes && (
                          <div className="text-[10px] text-slate-500 dark:text-sky-100/65 line-clamp-1 mt-0.5">
                            {ticket.rootCauseOrNotes}
                          </div>
                        )}
                      </td>
                      <td className="p-3 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-lg border text-[11px] font-bold ${streamStyle.surface}`}
                        >
                          <span className={`w-1.5 h-1.5 rounded-full ${streamStyle.dot}`} />
                          {ticket.stream}
                        </span>
                      </td>
                      <td className="p-3 whitespace-nowrap">
                        <span
                          className={`inline-block px-2 py-0.5 rounded-lg border text-[11px] font-bold ${getPriorityStyle(
                            ticket.priority
                          )}`}
                        >
                          {ticket.priority}
                        </span>
                      </td>
                      <td className="p-3 whitespace-nowrap">
                        <select
                          value={ticket.status}
                          onChange={(e) =>
                            onUpdateTicket({
                              ...ticket,
                              status: e.target.value,
                              updatedDate: new Date().toISOString().slice(0, 10),
                              updatedAt: new Date().toISOString(),
                            })
                          }
                          className={`px-2 py-1 rounded-lg border text-[11px] font-bold cursor-pointer focus:outline-none ${getStatusStyle(
                            ticket.status
                          )}`}
                        >
                          {dynamicStatuses.map((st) => (
                            <option key={st} value={st} className="bg-white dark:bg-slate-900 text-slate-900 dark:text-white">
                              {st}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="p-3 max-w-[180px]">
                        <div className="font-semibold text-slate-700 dark:text-sky-100 truncate">
                          {ticket.component || '—'}
                        </div>
                        {ticket.merchantOrClient && (
                          <div className="text-[10px] text-slate-500 dark:text-sky-100/60 truncate">
                            {ticket.merchantOrClient}
                          </div>
                        )}
                      </td>
                      <td className="p-3 whitespace-nowrap text-slate-700 dark:text-sky-100 font-semibold">
                        {ticket.assignee || '—'}
                      </td>
                      <td className="p-3 whitespace-nowrap tabular-nums text-[11px] text-slate-500 dark:text-sky-100/70">
                        <div>{ticket.updatedDate || ticket.createdDate || '—'}</div>
                        {ticket.dueDate && (
                          <div className="text-[10px] text-amber-600 dark:text-amber-400">
                            {isEn ? 'Due: ' : 'الاستحقاق: '}
                            {ticket.dueDate}
                          </div>
                        )}
                      </td>
                      <td className="p-3 whitespace-nowrap">
                        <div className="flex items-center justify-center gap-1">
                          <button
                            type="button"
                            onClick={() => handleCopyTicket(ticket)}
                            className="p-1.5 rounded-lg text-slate-500 hover:text-sky-600 hover:bg-sky-50 dark:text-slate-300 dark:hover:text-cyan-300 dark:hover:bg-[#00243A] transition cursor-pointer"
                            title={isEn ? 'Copy details' : 'نسخ البيانات'}
                          >
                            {copiedId === ticket.id ? (
                              <Check className="w-3.5 h-3.5 text-emerald-500" />
                            ) : (
                              <Copy className="w-3.5 h-3.5" />
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={() => openEditModal(ticket)}
                            className="p-1.5 rounded-lg text-slate-500 hover:text-sky-600 hover:bg-sky-50 dark:text-slate-300 dark:hover:text-cyan-300 dark:hover:bg-[#00243A] transition cursor-pointer"
                            title={isEn ? 'Edit / Details' : 'تعديل / التفاصيل'}
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(ticket.id)}
                            className="p-1.5 rounded-lg text-slate-500 hover:text-rose-600 hover:bg-rose-50 dark:text-slate-300 dark:hover:text-rose-300 dark:hover:bg-rose-950/50 transition cursor-pointer"
                            title={isEn ? 'Delete' : 'حذف'}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          {filteredAndSortedTickets.length > visibleTickets.length && (
            <div className="p-3 bg-slate-50/80 dark:bg-[#00243A]/70 border-t border-slate-100 dark:border-[#38BDF8]/15 flex items-center justify-center gap-3">
              <span className="text-[11px] font-bold text-slate-500 dark:text-sky-100/75 tabular-nums">
                {isEn
                  ? `Showing ${visibleTickets.length} of ${filteredAndSortedTickets.length}`
                  : `معروض ${visibleTickets.length} من أصل ${filteredAndSortedTickets.length}`}
              </span>
              <button
                type="button"
                onClick={() => setDisplayLimit((prev) => prev + 100)}
                className="px-4 py-1.5 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-bold transition cursor-pointer"
              >
                {isEn ? 'Show More (+100)' : 'عرض المزيد (+100)'}
              </button>
            </div>
          )}
        </div>
      ) : viewMode === 'cards' ? (
        /* CARDS VIEW */
        <div className="space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {visibleTickets.map((ticket) => {
            const streamStyle = getStreamStyle(ticket.stream);
            return (
              <div
                key={ticket.id}
                className="rounded-2xl bg-white dark:bg-[#06324E]/85 border border-sky-200 dark:border-[#38BDF8]/25 overflow-hidden flex flex-col shadow-sm hover:shadow-md transition"
              >
                <div className={`h-1.5 w-full ${streamStyle.bar}`} />
                <div className="p-4 flex-1 flex flex-col gap-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-mono text-xs font-black text-sky-700 dark:text-cyan-300 bg-sky-50 dark:bg-[#00243A] border border-sky-200 dark:border-[#38BDF8]/30 px-2 py-0.5 rounded-lg">
                        {ticket.ticketKey}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded-lg border text-[10px] font-bold ${streamStyle.surface}`}
                      >
                        {ticket.stream}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded-lg border text-[10px] font-bold ${getPriorityStyle(
                          ticket.priority
                        )}`}
                      >
                        {ticket.priority}
                      </span>
                    </div>
                    <span
                      className={`px-2 py-0.5 rounded-lg border text-[10px] font-bold shrink-0 ${getStatusStyle(
                        ticket.status
                      )}`}
                    >
                      {ticket.status}
                    </span>
                  </div>

                  <div>
                    <h3 className="text-sm font-black text-slate-900 dark:text-white leading-snug">
                      {ticket.summary}
                    </h3>
                    {ticket.description && (
                      <p className="text-xs text-slate-600 dark:text-sky-100/75 mt-1 line-clamp-2">
                        {ticket.description}
                      </p>
                    )}
                  </div>

                  <div className="grid grid-cols-2 gap-2 text-[11px] text-slate-600 dark:text-sky-100/80 pt-2 border-t border-slate-100 dark:border-[#38BDF8]/15">
                    <div className="flex items-center gap-1.5 truncate">
                      <User className="w-3.5 h-3.5 text-sky-500 shrink-0" />
                      <span className="truncate">{ticket.assignee || '—'}</span>
                    </div>
                    <div className="flex items-center gap-1.5 truncate">
                      <Building2 className="w-3.5 h-3.5 text-teal-500 shrink-0" />
                      <span className="truncate">
                        {ticket.merchantOrClient || ticket.component || '—'}
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5 truncate">
                      <Calendar className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                      <span className="truncate tabular-nums">
                        {ticket.updatedDate || ticket.createdDate || '—'}
                      </span>
                    </div>
                    <div className="text-[10px] text-slate-400 truncate text-end">
                      {ticket.issueType}
                      {ticket.environment ? ` • ${ticket.environment}` : ''}
                    </div>
                  </div>
                </div>
                <div className="px-4 py-2.5 bg-slate-50 dark:bg-[#00243A]/60 border-t border-slate-100 dark:border-[#38BDF8]/15 flex items-center justify-between">
                  <div className="text-[10px] font-bold text-slate-400">
                    {ticket.source === 'jira-api'
                      ? 'Jira Cloud API'
                      : ticket.source === 'excel'
                      ? 'Excel Import'
                      : ticket.source === 'image'
                      ? 'Image OCR/AI'
                      : 'Manual'}
                  </div>
                  <div className="flex items-center gap-1">
                    {ticket.jiraUrl && /^https?:\/\//i.test(ticket.jiraUrl) && (
                      <a
                        href={ticket.jiraUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="p-1.5 rounded-lg text-slate-500 hover:text-sky-600 dark:hover:text-cyan-300"
                        title="Open Jira"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                      </a>
                    )}
                    <button
                      type="button"
                      onClick={() => handleCopyTicket(ticket)}
                      className="p-1.5 rounded-lg text-slate-500 hover:text-sky-600 dark:hover:text-cyan-300 cursor-pointer"
                      title={isEn ? 'Copy' : 'نسخ'}
                    >
                      {copiedId === ticket.id ? (
                        <Check className="w-3.5 h-3.5 text-emerald-500" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" />
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => openEditModal(ticket)}
                      className="p-1.5 rounded-lg text-slate-500 hover:text-sky-600 dark:hover:text-cyan-300 cursor-pointer"
                      title={isEn ? 'Edit' : 'تعديل'}
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(ticket.id)}
                      className="p-1.5 rounded-lg text-slate-500 hover:text-rose-600 dark:hover:text-rose-300 cursor-pointer"
                      title={isEn ? 'Delete' : 'حذف'}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
        {filteredAndSortedTickets.length > visibleTickets.length && (
          <div className="p-3 rounded-2xl bg-white dark:bg-[#06324E]/80 border border-sky-200 dark:border-[#38BDF8]/25 flex items-center justify-center gap-3">
            <span className="text-[11px] font-bold text-slate-500 dark:text-sky-100/75 tabular-nums">
              {isEn
                ? `Showing ${visibleTickets.length} of ${filteredAndSortedTickets.length}`
                : `معروض ${visibleTickets.length} من أصل ${filteredAndSortedTickets.length}`}
            </span>
            <button
              type="button"
              onClick={() => setDisplayLimit((prev) => prev + 100)}
              className="px-4 py-1.5 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-bold transition cursor-pointer"
            >
              {isEn ? 'Show More (+100)' : 'عرض المزيد (+100)'}
            </button>
          </div>
        )}
        </div>
      ) : (
        /* BOARD (KANBAN) VIEW */
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-3">
          {BOARD_COLUMNS.map((col) => {
            const colTickets = filteredAndSortedTickets.filter(
              (t) => getBoardBucket(t.status) === col.id
            );
            return (
              <div
                key={col.id}
                className={`rounded-2xl bg-slate-50/90 dark:bg-[#00243A]/70 border border-slate-200 dark:border-[#38BDF8]/20 border-t-4 ${col.accent} p-3 space-y-2.5 min-h-[240px]`}
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-black text-slate-800 dark:text-white">
                    {col.label}
                  </span>
                  <span className="text-[11px] font-black px-2 py-0.5 rounded-lg bg-white dark:bg-[#0A4A72] text-slate-700 dark:text-sky-100 border border-slate-200 dark:border-[#38BDF8]/25 tabular-nums">
                    {colTickets.length}
                  </span>
                </div>
                <div className="space-y-2">
                  {colTickets.map((t) => (
                    <div
                      key={t.id}
                      className="rounded-xl bg-white dark:bg-[#06324E] border border-slate-200 dark:border-[#38BDF8]/20 p-2.5 space-y-2 shadow-2xs"
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span className="font-mono text-[10px] font-black text-sky-700 dark:text-cyan-300">
                          {t.ticketKey}
                        </span>
                        <span
                          className={`text-[9px] font-bold px-1.5 py-0.5 rounded border ${getPriorityStyle(
                            t.priority
                          )}`}
                        >
                          {t.priority}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => openEditModal(t)}
                        className="text-start text-xs font-bold text-slate-900 dark:text-white hover:text-sky-600 dark:hover:text-cyan-300 line-clamp-2 cursor-pointer"
                      >
                        {t.summary}
                      </button>
                      <div className="flex items-center justify-between gap-1 pt-1 border-t border-slate-100 dark:border-[#38BDF8]/10">
                        <span className="text-[10px] text-slate-500 dark:text-sky-100/70 truncate">
                          {t.stream}
                        </span>
                        <select
                          value={t.status}
                          onChange={(e) =>
                            onUpdateTicket({
                              ...t,
                              status: e.target.value,
                              updatedDate: new Date().toISOString().slice(0, 10),
                              updatedAt: new Date().toISOString(),
                            })
                          }
                          className="text-[10px] font-bold bg-slate-100 dark:bg-[#00243A] text-slate-700 dark:text-sky-100 rounded px-1.5 py-0.5 border border-slate-200 dark:border-[#38BDF8]/25 cursor-pointer"
                        >
                          {dynamicStatuses.map((st) => (
                            <option key={st} value={st}>
                              {st}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>
                  ))}
                  {colTickets.length === 0 && (
                    <div className="text-center text-[11px] text-slate-400 py-8">
                      {isEn ? 'Empty' : 'فارغ'}
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* ==================== SMART UPLOAD MODAL (EXCEL / IMAGE / TEXT) ==================== */}
      {showUploadModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4">
          <div className="bg-white dark:bg-[#052B44] border border-sky-200 dark:border-[#38BDF8]/35 rounded-3xl w-full max-w-5xl shadow-2xl overflow-hidden flex flex-col max-h-[92vh]">
            {/* Modal Header */}
            <div className="px-5 py-4 border-b border-slate-200 dark:border-[#38BDF8]/20 flex flex-wrap items-center justify-between gap-3 bg-slate-50 dark:bg-[#00243A]/80">
              <div className="flex items-center gap-2.5">
                <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-emerald-500 to-cyan-600 text-white flex items-center justify-center shrink-0">
                  <Sparkles className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="text-base font-black text-slate-900 dark:text-white">
                    {isEn
                      ? 'Smart Import — Excel or Screenshot'
                      : 'الاستيراد الذكي — Excel أو صورة (Screenshot)'}
                  </h2>
                  <p className="text-[11px] text-slate-500 dark:text-sky-100/70">
                    {isEn
                      ? 'Upload a Jira Excel/CSV file, screenshot, or pasted text — every field goes to its right place automatically.'
                      : 'ارفع ملف Excel/CSV أو صورة أو الصق نص التذكرة وسيتم توزيع كل بيان في خانته الصحيحة تلقائياً.'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowUploadModal(false)}
                className="w-8 h-8 rounded-full bg-slate-200 hover:bg-slate-300 dark:bg-[#0A4A72] dark:hover:bg-[#0E5A88] text-slate-700 dark:text-white flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Tabs */}
            <div className="px-5 pt-3 pb-2 border-b border-slate-100 dark:border-[#38BDF8]/15 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-1.5 p-1 rounded-xl bg-slate-100 dark:bg-[#00243A]">
                <button
                  type="button"
                  onClick={() => setUploadTab('excel')}
                  className={`px-3.5 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 transition cursor-pointer ${
                    uploadTab === 'excel'
                      ? 'bg-emerald-600 text-white shadow-xs'
                      : 'text-slate-600 dark:text-sky-100/80 hover:bg-white dark:hover:bg-[#0A4A72]'
                  }`}
                >
                  <FileSpreadsheet className="w-3.5 h-3.5" />
                  <span>{isEn ? 'Excel / CSV' : 'ملف Excel / CSV'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setUploadTab('image')}
                  className={`px-3.5 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 transition cursor-pointer ${
                    uploadTab === 'image'
                      ? 'bg-cyan-600 text-white shadow-xs'
                      : 'text-slate-600 dark:text-sky-100/80 hover:bg-white dark:hover:bg-[#0A4A72]'
                  }`}
                >
                  <ImageIcon className="w-3.5 h-3.5" />
                  <span>{isEn ? 'Image / Screenshot' : 'صورة / Screenshot'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setUploadTab('text')}
                  className={`px-3.5 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 transition cursor-pointer ${
                    uploadTab === 'text'
                      ? 'bg-sky-600 text-white shadow-xs'
                      : 'text-slate-600 dark:text-sky-100/80 hover:bg-white dark:hover:bg-[#0A4A72]'
                  }`}
                >
                  <ClipboardPaste className="w-3.5 h-3.5" />
                  <span>{isEn ? 'Paste Text' : 'لصق نص'}</span>
                </button>
              </div>

              <div className="flex items-center gap-2 text-[11px]">
                <span className="font-bold text-slate-500 dark:text-sky-100/70">
                  {isEn ? 'If Ticket Key exists:' : 'عند تكرار رقم التذكرة:'}
                </span>
                <select
                  value={duplicateMode}
                  onChange={(e) => setDuplicateMode(e.target.value as any)}
                  className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-[#00243A] border border-slate-200 dark:border-[#38BDF8]/25 font-bold text-slate-700 dark:text-white cursor-pointer"
                >
                  <option value="upsert">{isEn ? 'Update existing' : 'تحديث الموجود'}</option>
                  <option value="skip">{isEn ? 'Skip duplicates' : 'تخطي المكرر'}</option>
                  <option value="append">{isEn ? 'Add as new' : 'إضافة كجديد'}</option>
                </select>
              </div>
            </div>

            {/* Modal Body */}
            <div className="p-5 overflow-y-auto flex-1 space-y-4">
              {uploadTab === 'excel' && (
                <>
                  <input
                    ref={excelInputRef}
                    type="file"
                    accept=".xlsx,.xls,.csv"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) handleExcelFile(f);
                      e.target.value = '';
                    }}
                  />

                  {excelRawRows.length === 0 ? (
                    <div
                      onClick={() => excelInputRef.current?.click()}
                      onDragOver={(e) => {
                        e.preventDefault();
                        setIsDraggingExcel(true);
                      }}
                      onDragLeave={() => setIsDraggingExcel(false)}
                      onDrop={(e) => {
                        e.preventDefault();
                        setIsDraggingExcel(false);
                        const f = e.dataTransfer?.files?.[0];
                        if (f) handleExcelFile(f);
                      }}
                      className={`border-2 border-dashed rounded-3xl p-10 text-center space-y-3 cursor-pointer transition ${
                        isDraggingExcel
                          ? 'border-emerald-500 bg-emerald-50 dark:bg-emerald-950/30'
                          : 'border-slate-300 dark:border-[#38BDF8]/35 bg-slate-50 dark:bg-[#00243A]/40 hover:border-emerald-500'
                      }`}
                    >
                      <div className="w-16 h-16 mx-auto rounded-2xl bg-emerald-100 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-300 flex items-center justify-center">
                        <UploadCloud className="w-8 h-8" />
                      </div>
                      <div>
                        <p className="text-sm font-black text-slate-900 dark:text-white">
                          {isEn
                            ? 'Click to select or drag & drop your Excel / CSV file'
                            : 'اضغط لاختيار ملف Excel / CSV أو اسحبه وأفلته هنا'}
                        </p>
                        <p className="text-xs text-slate-500 dark:text-sky-100/70 mt-1">
                          {isEn
                            ? 'Auto-maps Jira & custom columns (Key, Summary, Stream, Type, Status, Priority, Assignee, Merchant, Component, Dates, Notes).'
                            : 'يتعرف تلقائياً على أعمدة Jira العربية والإنجليزية ويصنف E-Payment / Acceptance تلقائياً.'}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          downloadJiraExcelTemplate();
                        }}
                        className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-700 dark:text-emerald-300 hover:underline cursor-pointer"
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>{isEn ? 'Download sample Excel template' : 'تحميل قالب Excel نموذجي'}</span>
                      </button>
                    </div>
                  ) : (
                    <div className="space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2 p-3 rounded-2xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-500/30 text-xs">
                        <div className="flex flex-wrap items-center gap-2 font-bold text-emerald-800 dark:text-emerald-200">
                          <CheckCircle2 className="w-4 h-4 shrink-0" />
                          <span>{excelFileName}</span>
                          <span className="px-2 py-0.5 rounded-lg bg-white dark:bg-[#00243A] text-slate-800 dark:text-white border border-emerald-200 dark:border-emerald-500/30 tabular-nums">
                            {excelMappedTickets.length} {isEn ? 'tickets' : 'تذكرة'}
                          </span>
                          {excelDuplicateCount > 0 && (
                            <span className="px-2 py-0.5 rounded-lg bg-amber-100 dark:bg-amber-950/70 text-amber-800 dark:text-amber-300 tabular-nums">
                              {excelDuplicateCount} {isEn ? 'existing keys' : 'موجودة مسبقاً'}
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-2">
                          {excelSheets.length > 1 && excelWorkbook && (
                            <select
                              value={selectedSheet}
                              onChange={(e) => {
                                setSelectedSheet(e.target.value);
                                loadExcelSheet(excelWorkbook, e.target.value);
                              }}
                              className="px-2 py-1 rounded-lg bg-white dark:bg-[#00243A] border border-emerald-300 text-xs font-bold text-slate-800 dark:text-white cursor-pointer"
                            >
                              {excelSheets.map((sh) => (
                                <option key={sh} value={sh}>
                                  {sh}
                                </option>
                              ))}
                            </select>
                          )}
                          <button
                            type="button"
                            onClick={() => setShowColumnMapper((prev) => !prev)}
                            className="px-2.5 py-1 rounded-lg bg-white dark:bg-[#00243A] border border-emerald-300 dark:border-emerald-500/40 text-emerald-700 dark:text-emerald-300 font-bold flex items-center gap-1 cursor-pointer"
                          >
                            <SlidersHorizontal className="w-3.5 h-3.5" />
                            <span>{isEn ? 'Adjust Mapping' : 'تعديل ربط الأعمدة'}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => excelInputRef.current?.click()}
                            className="text-slate-600 dark:text-sky-100 underline font-bold cursor-pointer"
                          >
                            {isEn ? 'Change file' : 'تغيير الملف'}
                          </button>
                        </div>
                      </div>

                      {showColumnMapper && (
                        <div className="p-4 rounded-2xl bg-slate-50 dark:bg-[#00243A]/70 border border-slate-200 dark:border-[#38BDF8]/25 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
                          {JIRA_FIELD_DEFINITIONS.map((field) => (
                            <div key={field.key} className="space-y-1">
                              <label className="block text-[11px] font-bold text-slate-600 dark:text-sky-100/80">
                                {isEn ? field.labelEn : field.labelAr}
                              </label>
                              <select
                                value={columnMapping[field.key] || ''}
                                onChange={(e) =>
                                  setColumnMapping((prev) => ({
                                    ...prev,
                                    [field.key]: e.target.value,
                                  }))
                                }
                                className="w-full px-2.5 py-1.5 rounded-lg bg-white dark:bg-[#06324E] border border-slate-200 dark:border-[#38BDF8]/25 text-slate-800 dark:text-white font-semibold cursor-pointer"
                              >
                                <option value="">{isEn ? '— Not mapped —' : '— غير مربوط —'}</option>
                                {excelHeaders.map((h) => (
                                  <option key={h} value={h}>
                                    {h}
                                  </option>
                                ))}
                              </select>
                            </div>
                          ))}
                        </div>
                      )}

                      {/* Live Preview Table */}
                      <div className="border border-slate-200 dark:border-[#38BDF8]/25 rounded-2xl overflow-hidden">
                        <div className="max-h-80 overflow-auto">
                          <table className="w-full text-[11px]">
                            <thead className="bg-slate-100 dark:bg-[#00243A] sticky top-0 font-bold text-slate-600 dark:text-sky-100/80 border-b border-slate-200 dark:border-[#38BDF8]/20">
                              <tr>
                                <th className="p-2.5 text-start">{isEn ? 'Action' : 'الإجراء'}</th>
                                <th className="p-2.5 text-start">{isEn ? 'Key' : 'الكود'}</th>
                                <th className="p-2.5 text-start">{isEn ? 'Summary' : 'العنوان'}</th>
                                <th className="p-2.5 text-start">{isEn ? 'Stream' : 'المسار'}</th>
                                <th className="p-2.5 text-start">{isEn ? 'Status' : 'الحالة'}</th>
                                <th className="p-2.5 text-start">{isEn ? 'Priority' : 'الأولوية'}</th>
                                <th className="p-2.5 text-start">{isEn ? 'Assignee' : 'المسؤول'}</th>
                                <th className="p-2.5 text-start">{isEn ? 'Component' : 'الخدمة'}</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100 dark:divide-[#38BDF8]/12">
                              {excelMappedTickets.slice(0, 100).map((row) => {
                                const isDup = existingKeysSet.has(row.ticketKey.toUpperCase());
                                return (
                                  <tr key={row.id} className="hover:bg-slate-50 dark:hover:bg-[#0A4A72]/40">
                                    <td className="p-2.5 whitespace-nowrap">
                                      {isDup ? (
                                        <span className="px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 dark:bg-amber-950/70 dark:text-amber-300 font-bold">
                                          {duplicateMode === 'skip'
                                            ? isEn ? 'Skip' : 'تخطي'
                                            : duplicateMode === 'upsert'
                                            ? isEn ? 'Update' : 'تحديث'
                                            : isEn ? 'New' : 'جديد'}
                                        </span>
                                      ) : (
                                        <span className="px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-300 font-bold">
                                          {isEn ? 'New' : 'جديد'}
                                        </span>
                                      )}
                                    </td>
                                    <td className="p-2.5 font-mono font-bold text-sky-700 dark:text-cyan-300 whitespace-nowrap">
                                      {row.ticketKey}
                                    </td>
                                    <td className="p-2.5 max-w-[240px] truncate text-slate-900 dark:text-white font-semibold">
                                      {row.summary}
                                    </td>
                                    <td className="p-2.5 whitespace-nowrap">{row.stream}</td>
                                    <td className="p-2.5 whitespace-nowrap">{row.status}</td>
                                    <td className="p-2.5 whitespace-nowrap">{row.priority}</td>
                                    <td className="p-2.5 whitespace-nowrap">{row.assignee || '—'}</td>
                                    <td className="p-2.5 whitespace-nowrap">{row.component || '—'}</td>
                                  </tr>
                                );
                              })}
                            </tbody>
                          </table>
                        </div>
                      </div>
                    </div>
                  )}

                  {excelError && (
                    <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-500/35 text-rose-700 dark:text-rose-300 text-xs font-bold flex items-center gap-2">
                      <AlertCircle className="w-4 h-4 shrink-0" />
                      <span>{excelError}</span>
                    </div>
                  )}
                </>
              )}

              {uploadTab === 'image' && (
                <div className="space-y-4">
                  <input
                    ref={imageInputRef}
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) handleExtractImageFile(f);
                      e.target.value = '';
                    }}
                  />

                  <div
                    onClick={() => imageInputRef.current?.click()}
                    onDragOver={(e) => {
                      e.preventDefault();
                      setIsDraggingImage(true);
                    }}
                    onDragLeave={() => setIsDraggingImage(false)}
                    onDrop={(e) => {
                      e.preventDefault();
                      setIsDraggingImage(false);
                      const f = e.dataTransfer?.files?.[0];
                      if (f) handleExtractImageFile(f);
                    }}
                    className={`border-2 border-dashed rounded-3xl p-6 text-center cursor-pointer transition flex flex-col sm:flex-row items-center justify-center gap-4 ${
                      isDraggingImage
                        ? 'border-cyan-500 bg-cyan-50 dark:bg-cyan-950/30'
                        : 'border-slate-300 dark:border-[#38BDF8]/35 bg-slate-50 dark:bg-[#00243A]/40 hover:border-cyan-500'
                    }`}
                  >
                    {imagePreviewUrl ? (
                      <img
                        src={imagePreviewUrl}
                        alt="Uploaded screenshot"
                        className="max-h-28 rounded-xl border border-sky-200 dark:border-[#38BDF8]/30 object-contain shrink-0"
                      />
                    ) : (
                      <div className="w-14 h-14 rounded-2xl bg-cyan-100 dark:bg-cyan-950/60 text-cyan-600 dark:text-cyan-300 flex items-center justify-center shrink-0">
                        {isExtractingImage ? (
                          <Loader2 className="w-7 h-7 animate-spin" />
                        ) : (
                          <ImageIcon className="w-7 h-7" />
                        )}
                      </div>
                    )}
                    <div className="text-start space-y-1">
                      <p className="text-sm font-black text-slate-900 dark:text-white">
                        {isExtractingImage
                          ? isEn
                            ? 'Analyzing screenshot & mapping all Jira fields...'
                            : 'جاري قراءة الصورة وتوزيع بيانات التذاكر في الحقول...'
                          : isEn
                          ? 'Click to upload, drag & drop, or press Ctrl+V to paste screenshot'
                          : 'اضغط لاختيار صورة، اسحبها هنا، أو الصقها مباشرة بـ Ctrl+V'}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-sky-100/70">
                        {isEn
                          ? 'Works with single Jira ticket screenshots, Jira board/table lists, Excel screenshots, or WhatsApp/Teams messages.'
                          : 'يدعم لقطات شاشة تذكرة Jira واحدة، أو جدول/لوحة بعدة تذاكر، أو صور Excel أو رسائل WhatsApp/Teams.'}
                      </p>
                    </div>
                  </div>

                  {imageError && (
                    <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-500/35 text-rose-700 dark:text-rose-300 text-xs font-bold flex items-center gap-2">
                      <AlertCircle className="w-4 h-4 shrink-0" />
                      <span>{imageError}</span>
                    </div>
                  )}

                  {imageSuccess && (
                    <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-500/35 text-emerald-700 dark:text-emerald-300 text-xs font-bold flex items-center gap-2">
                      <CheckCircle2 className="w-4 h-4 shrink-0" />
                      <span>{imageSuccess}</span>
                    </div>
                  )}

                  {/* Editable Extracted Tickets Preview */}
                  {extractedTickets.length > 0 && (
                    <div className="space-y-3">
                      {extractedTickets.map((item, idx) => (
                        <div
                          key={item.id}
                          className="rounded-2xl bg-slate-50 dark:bg-[#00243A]/70 border border-sky-200 dark:border-[#38BDF8]/25 p-4 space-y-3"
                        >
                          <div className="flex items-center justify-between">
                            <span className="text-xs font-black text-sky-700 dark:text-cyan-300">
                              {isEn ? `Extracted Ticket #${idx + 1}` : `تذكرة مستخرجة #${idx + 1}`}
                            </span>
                            <button
                              type="button"
                              onClick={() =>
                                setExtractedTickets((prev) => prev.filter((_, i) => i !== idx))
                              }
                              className="text-rose-500 hover:text-rose-600 text-xs font-bold flex items-center gap-1 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                              <span>{isEn ? 'Remove' : 'إزالة'}</span>
                            </button>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 text-xs">
                            <div>
                              <label className="block text-[10px] font-bold text-slate-500 dark:text-sky-100/70 mb-1">
                                Ticket Key
                              </label>
                              <input
                                type="text"
                                value={item.ticketKey}
                                onChange={(e) =>
                                  updateExtractedTicketField(idx, 'ticketKey', e.target.value)
                                }
                                className="w-full px-2.5 py-1.5 rounded-lg bg-white dark:bg-[#06324E] border border-slate-200 dark:border-[#38BDF8]/25 font-mono font-bold text-slate-900 dark:text-white"
                              />
                            </div>
                            <div className="sm:col-span-2">
                              <label className="block text-[10px] font-bold text-slate-500 dark:text-sky-100/70 mb-1">
                                Summary
                              </label>
                              <input
                                type="text"
                                value={item.summary}
                                onChange={(e) =>
                                  updateExtractedTicketField(idx, 'summary', e.target.value)
                                }
                                className="w-full px-2.5 py-1.5 rounded-lg bg-white dark:bg-[#06324E] border border-slate-200 dark:border-[#38BDF8]/25 font-bold text-slate-900 dark:text-white"
                              />
                            </div>
                            <div>
                              <label className="block text-[10px] font-bold text-slate-500 dark:text-sky-100/70 mb-1">
                                Stream
                              </label>
                              <select
                                value={item.stream}
                                onChange={(e) =>
                                  updateExtractedTicketField(idx, 'stream', e.target.value)
                                }
                                className="w-full px-2.5 py-1.5 rounded-lg bg-white dark:bg-[#06324E] border border-slate-200 dark:border-[#38BDF8]/25 font-bold text-slate-900 dark:text-white"
                              >
                                {JIRA_STREAMS.map((s) => (
                                  <option key={s} value={s}>
                                    {s}
                                  </option>
                                ))}
                              </select>
                            </div>
                            <div>
                              <label className="block text-[10px] font-bold text-slate-500 dark:text-sky-100/70 mb-1">
                                Status
                              </label>
                              <select
                                value={item.status}
                                onChange={(e) =>
                                  updateExtractedTicketField(idx, 'status', e.target.value)
                                }
                                className="w-full px-2.5 py-1.5 rounded-lg bg-white dark:bg-[#06324E] border border-slate-200 dark:border-[#38BDF8]/25 font-bold text-slate-900 dark:text-white"
                              >
                                {dynamicStatuses.map((s) => (
                                  <option key={s} value={s}>
                                    {s}
                                  </option>
                                ))}
                              </select>
                            </div>
                            <div>
                              <label className="block text-[10px] font-bold text-slate-500 dark:text-sky-100/70 mb-1">
                                Priority
                              </label>
                              <select
                                value={item.priority}
                                onChange={(e) =>
                                  updateExtractedTicketField(idx, 'priority', e.target.value)
                                }
                                className="w-full px-2.5 py-1.5 rounded-lg bg-white dark:bg-[#06324E] border border-slate-200 dark:border-[#38BDF8]/25 font-bold text-slate-900 dark:text-white"
                              >
                                {JIRA_PRIORITIES.map((p) => (
                                  <option key={p} value={p}>
                                    {p}
                                  </option>
                                ))}
                              </select>
                            </div>
                            <div>
                              <label className="block text-[10px] font-bold text-slate-500 dark:text-sky-100/70 mb-1">
                                Assignee
                              </label>
                              <input
                                type="text"
                                value={item.assignee}
                                onChange={(e) =>
                                  updateExtractedTicketField(idx, 'assignee', e.target.value)
                                }
                                className="w-full px-2.5 py-1.5 rounded-lg bg-white dark:bg-[#06324E] border border-slate-200 dark:border-[#38BDF8]/25 text-slate-900 dark:text-white"
                              />
                            </div>
                            <div>
                              <label className="block text-[10px] font-bold text-slate-500 dark:text-sky-100/70 mb-1">
                                Component / Service
                              </label>
                              <input
                                type="text"
                                value={item.component || ''}
                                onChange={(e) =>
                                  updateExtractedTicketField(idx, 'component', e.target.value)
                                }
                                className="w-full px-2.5 py-1.5 rounded-lg bg-white dark:bg-[#06324E] border border-slate-200 dark:border-[#38BDF8]/25 text-slate-900 dark:text-white"
                              />
                            </div>
                            <div className="sm:col-span-2 lg:col-span-2">
                              <label className="block text-[10px] font-bold text-slate-500 dark:text-sky-100/70 mb-1">
                                Merchant / Client
                              </label>
                              <input
                                type="text"
                                value={item.merchantOrClient || ''}
                                onChange={(e) =>
                                  updateExtractedTicketField(idx, 'merchantOrClient', e.target.value)
                                }
                                className="w-full px-2.5 py-1.5 rounded-lg bg-white dark:bg-[#06324E] border border-slate-200 dark:border-[#38BDF8]/25 text-slate-900 dark:text-white"
                              />
                            </div>
                            <div className="sm:col-span-2 lg:col-span-2">
                              <label className="block text-[10px] font-bold text-slate-500 dark:text-sky-100/70 mb-1">
                                Root Cause / Notes
                              </label>
                              <input
                                type="text"
                                value={item.rootCauseOrNotes || ''}
                                onChange={(e) =>
                                  updateExtractedTicketField(idx, 'rootCauseOrNotes', e.target.value)
                                }
                                className="w-full px-2.5 py-1.5 rounded-lg bg-white dark:bg-[#06324E] border border-slate-200 dark:border-[#38BDF8]/25 text-slate-900 dark:text-white"
                              />
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {uploadTab === 'text' && (
                <div className="space-y-3">
                  <textarea
                    rows={8}
                    dir="ltr"
                    value={rawPasteText}
                    onChange={(e) => setRawPasteText(e.target.value)}
                    placeholder={`Ticket Key: EPAY-1042\nSummary: Timeout on Electricity Prepaid recharge biller\nStream: E-Payment\nIssue Type: Incident\nStatus: In Progress\nPriority: High\nAssignee: Ahmed Ali\nComponent: Billers / Electricity\nDescription: Customers face timeout when recharging prepaid electricity cards.\nRoot Cause: Biller gateway latency.`}
                    className="w-full rounded-2xl bg-slate-50 dark:bg-[#00243A] border border-slate-200 dark:border-[#38BDF8]/25 p-4 text-xs font-mono text-slate-800 dark:text-white focus:outline-none focus:ring-2 focus:ring-sky-500"
                  />
                  {textError && (
                    <div className="p-2.5 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 text-rose-700 dark:text-rose-300 text-xs font-bold">
                      {textError}
                    </div>
                  )}
                  {textSuccess && (
                    <div className="p-2.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 text-emerald-700 dark:text-emerald-300 text-xs font-bold">
                      {textSuccess}
                    </div>
                  )}
                  <div className="flex justify-end">
                    <button
                      type="button"
                      onClick={handleParsePastedText}
                      className="px-4 py-2 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                    >
                      <Sparkles className="w-4 h-4" />
                      <span>{isEn ? 'Parse & Map Fields' : 'تحليل النص وتوزيع الحقول'}</span>
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* Modal Footer */}
            <div className="px-5 py-3.5 border-t border-slate-200 dark:border-[#38BDF8]/20 bg-slate-50 dark:bg-[#00243A]/80 flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setShowUploadModal(false)}
                className="px-4 py-2 rounded-xl bg-slate-200 hover:bg-slate-300 dark:bg-[#0A4A72] dark:hover:bg-[#0E5A88] text-slate-700 dark:text-white text-xs font-bold cursor-pointer"
              >
                {isEn ? 'Close' : 'إغلاق'}
              </button>

              {uploadTab === 'excel' && excelMappedTickets.length > 0 && (
                <button
                  type="button"
                  onClick={handleConfirmExcelImport}
                  className="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold flex items-center gap-1.5 shadow-sm cursor-pointer"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  <span>
                    {isEn
                      ? `Import ${excelMappedTickets.length} Ticket(s)`
                      : `تأكيد استيراد ${excelMappedTickets.length} تذكرة`}
                  </span>
                </button>
              )}

              {uploadTab === 'image' && extractedTickets.length > 0 && (
                <button
                  type="button"
                  onClick={handleSaveExtractedTickets}
                  className="px-5 py-2 rounded-xl bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-bold flex items-center gap-1.5 shadow-sm cursor-pointer"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  <span>
                    {isEn
                      ? `Save ${extractedTickets.length} Ticket(s)`
                      : `حفظ ${extractedTickets.length} تذكرة في القسم`}
                  </span>
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ==================== ADD / EDIT / DETAIL MODAL ==================== */}
      {showTicketModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4">
          <div className="bg-white dark:bg-[#052B44] border border-sky-200 dark:border-[#38BDF8]/35 rounded-3xl w-full max-w-3xl shadow-2xl overflow-hidden flex flex-col max-h-[92vh]">
            <div className="px-5 py-4 border-b border-slate-200 dark:border-[#38BDF8]/20 flex items-center justify-between bg-slate-50 dark:bg-[#00243A]/80">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-sky-600 text-white flex items-center justify-center">
                  <Ticket className="w-4 h-4" />
                </div>
                <div>
                  <h2 className="text-base font-black text-slate-900 dark:text-white">
                    {editingTicket
                      ? isEn
                        ? `Edit Jira Ticket — ${editingTicket.ticketKey}`
                        : `تعديل تذكرة Jira — ${editingTicket.ticketKey}`
                      : isEn
                      ? 'Add E-Payment / Acceptance Jira Ticket'
                      : 'إضافة تذكرة E-Payment / Acceptance Jira'}
                  </h2>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowTicketModal(false)}
                className="w-8 h-8 rounded-full bg-slate-200 hover:bg-slate-300 dark:bg-[#0A4A72] dark:hover:bg-[#0E5A88] text-slate-700 dark:text-white flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveTicketForm} className="flex flex-col flex-1 overflow-hidden">
              <div className="p-5 overflow-y-auto space-y-4 text-xs flex-1">
                {formError && (
                  <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/60 border border-rose-200 text-rose-700 dark:text-rose-300 font-bold">
                    {formError}
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block font-bold text-slate-700 dark:text-sky-100 mb-1">
                      {isEn ? 'Ticket Key' : 'رقم التذكرة (Key)'}
                    </label>
                    <input
                      type="text"
                      value={formData.ticketKey}
                      onChange={(e) => setFormData({ ...formData, ticketKey: e.target.value })}
                      placeholder="EPAY-1042 / ACC-2088"
                      className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#00243A] border border-slate-200 dark:border-[#38BDF8]/25 font-mono font-bold text-slate-900 dark:text-white"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block font-bold text-slate-700 dark:text-sky-100 mb-1">
                      {isEn ? 'Summary / Title *' : 'العنوان / الملخص *'}
                    </label>
                    <input
                      type="text"
                      required
                      value={formData.summary}
                      onChange={(e) => setFormData({ ...formData, summary: e.target.value })}
                      placeholder={isEn ? 'Brief Jira ticket summary' : 'ملخص واضح للمشكلة أو الطلب'}
                      className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#00243A] border border-slate-200 dark:border-[#38BDF8]/25 font-bold text-slate-900 dark:text-white"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                  <div>
                    <label className="block font-bold text-slate-700 dark:text-sky-100 mb-1">
                      {isEn ? 'Stream' : 'المسار'}
                    </label>
                    <select
                      value={formData.stream}
                      onChange={(e) =>
                        setFormData({ ...formData, stream: e.target.value as EpaymentJiraStream })
                      }
                      className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#00243A] border border-slate-200 dark:border-[#38BDF8]/25 font-bold text-slate-900 dark:text-white"
                    >
                      {JIRA_STREAMS.map((s) => (
                        <option key={s} value={s}>
                          {s}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block font-bold text-slate-700 dark:text-sky-100 mb-1">
                      {isEn ? 'Issue Type' : 'النوع'}
                    </label>
                    <select
                      value={formData.issueType}
                      onChange={(e) => setFormData({ ...formData, issueType: e.target.value })}
                      className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#00243A] border border-slate-200 dark:border-[#38BDF8]/25 font-bold text-slate-900 dark:text-white"
                    >
                      {dynamicTypes.map((tp) => (
                        <option key={tp} value={tp}>
                          {tp}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block font-bold text-slate-700 dark:text-sky-100 mb-1">
                      {isEn ? 'Priority' : 'الأولوية'}
                    </label>
                    <select
                      value={formData.priority}
                      onChange={(e) => setFormData({ ...formData, priority: e.target.value })}
                      className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#00243A] border border-slate-200 dark:border-[#38BDF8]/25 font-bold text-slate-900 dark:text-white"
                    >
                      {JIRA_PRIORITIES.map((p) => (
                        <option key={p} value={p}>
                          {p}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block font-bold text-slate-700 dark:text-sky-100 mb-1">
                      {isEn ? 'Status' : 'الحالة'}
                    </label>
                    <select
                      value={formData.status}
                      onChange={(e) => setFormData({ ...formData, status: e.target.value })}
                      className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#00243A] border border-slate-200 dark:border-[#38BDF8]/25 font-bold text-slate-900 dark:text-white"
                    >
                      {dynamicStatuses.map((st) => (
                        <option key={st} value={st}>
                          {st}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                  <div>
                    <label className="block font-bold text-slate-700 dark:text-sky-100 mb-1">
                      {isEn ? 'Assignee' : 'المسؤول'}
                    </label>
                    <input
                      type="text"
                      value={formData.assignee}
                      onChange={(e) => setFormData({ ...formData, assignee: e.target.value })}
                      className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#00243A] border border-slate-200 dark:border-[#38BDF8]/25 text-slate-900 dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-slate-700 dark:text-sky-100 mb-1">
                      {isEn ? 'Reporter' : 'المبلّغ'}
                    </label>
                    <input
                      type="text"
                      value={formData.reporter}
                      onChange={(e) => setFormData({ ...formData, reporter: e.target.value })}
                      className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#00243A] border border-slate-200 dark:border-[#38BDF8]/25 text-slate-900 dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-slate-700 dark:text-sky-100 mb-1">
                      {isEn ? 'Component / Service' : 'الخدمة / المكون'}
                    </label>
                    <input
                      type="text"
                      value={formData.component || ''}
                      onChange={(e) => setFormData({ ...formData, component: e.target.value })}
                      placeholder="POS / Billers / Gateway"
                      className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#00243A] border border-slate-200 dark:border-[#38BDF8]/25 text-slate-900 dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-slate-700 dark:text-sky-100 mb-1">
                      {isEn ? 'Merchant / Client' : 'التاجر / العميل'}
                    </label>
                    <input
                      type="text"
                      value={formData.merchantOrClient || ''}
                      onChange={(e) => setFormData({ ...formData, merchantOrClient: e.target.value })}
                      className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#00243A] border border-slate-200 dark:border-[#38BDF8]/25 text-slate-900 dark:text-white"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                  <div>
                    <label className="block font-bold text-slate-700 dark:text-sky-100 mb-1">
                      {isEn ? 'Environment' : 'البيئة'}
                    </label>
                    <select
                      value={formData.environment || 'Production'}
                      onChange={(e) => setFormData({ ...formData, environment: e.target.value })}
                      className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#00243A] border border-slate-200 dark:border-[#38BDF8]/25 text-slate-900 dark:text-white"
                    >
                      {JIRA_ENVIRONMENTS.map((env) => (
                        <option key={env} value={env}>
                          {env}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block font-bold text-slate-700 dark:text-sky-100 mb-1">
                      {isEn ? 'Sprint / Labels' : 'السبرنت / الوسوم'}
                    </label>
                    <input
                      type="text"
                      value={formData.sprint || ''}
                      onChange={(e) => setFormData({ ...formData, sprint: e.target.value })}
                      className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#00243A] border border-slate-200 dark:border-[#38BDF8]/25 text-slate-900 dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-slate-700 dark:text-sky-100 mb-1">
                      {isEn ? 'Created Date' : 'تاريخ الإنشاء'}
                    </label>
                    <input
                      type="text"
                      value={formData.createdDate || ''}
                      onChange={(e) => setFormData({ ...formData, createdDate: e.target.value })}
                      placeholder="YYYY-MM-DD"
                      className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#00243A] border border-slate-200 dark:border-[#38BDF8]/25 text-slate-900 dark:text-white tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-slate-700 dark:text-sky-100 mb-1">
                      {isEn ? 'Due Date' : 'تاريخ الاستحقاق'}
                    </label>
                    <input
                      type="text"
                      value={formData.dueDate || ''}
                      onChange={(e) => setFormData({ ...formData, dueDate: e.target.value })}
                      placeholder="YYYY-MM-DD"
                      className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#00243A] border border-slate-200 dark:border-[#38BDF8]/25 text-slate-900 dark:text-white tabular-nums"
                    />
                  </div>
                </div>

                <div>
                  <label className="block font-bold text-slate-700 dark:text-sky-100 mb-1 flex items-center gap-1.5">
                    <Link2 className="w-3.5 h-3.5" />
                    <span>{isEn ? 'Jira Ticket URL' : 'رابط التذكرة على Jira'}</span>
                  </label>
                  <input
                    type="url"
                    dir="ltr"
                    value={formData.jiraUrl || ''}
                    onChange={(e) => setFormData({ ...formData, jiraUrl: e.target.value })}
                    placeholder="https://company.atlassian.net/browse/EPAY-1042"
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#00243A] border border-slate-200 dark:border-[#38BDF8]/25 text-slate-900 dark:text-white font-mono"
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-700 dark:text-sky-100 mb-1">
                    {isEn ? 'Description' : 'الوصف التفصيلي'}
                  </label>
                  <textarea
                    rows={3}
                    value={formData.description || ''}
                    onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#00243A] border border-slate-200 dark:border-[#38BDF8]/25 text-slate-900 dark:text-white"
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-700 dark:text-sky-100 mb-1">
                    {isEn ? 'Root Cause / Notes / Last Action' : 'السبب الجذري / الملاحظات / آخر إجراء'}
                  </label>
                  <textarea
                    rows={2}
                    value={formData.rootCauseOrNotes || ''}
                    onChange={(e) => setFormData({ ...formData, rootCauseOrNotes: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#00243A] border border-slate-200 dark:border-[#38BDF8]/25 text-slate-900 dark:text-white"
                  />
                </div>
              </div>

              <div className="px-5 py-3.5 border-t border-slate-200 dark:border-[#38BDF8]/20 bg-slate-50 dark:bg-[#00243A]/80 flex items-center justify-between gap-2">
                <div>
                  {editingTicket && (
                    <button
                      type="button"
                      onClick={() => handleCopyTicket(editingTicket)}
                      className="px-3 py-2 rounded-xl bg-slate-200 hover:bg-slate-300 dark:bg-[#0A4A72] text-slate-700 dark:text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                    >
                      <Copy className="w-3.5 h-3.5" />
                      <span>{isEn ? 'Copy' : 'نسخ الملخص'}</span>
                    </button>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setShowTicketModal(false)}
                    className="px-4 py-2 rounded-xl bg-slate-200 hover:bg-slate-300 dark:bg-[#0A4A72] text-slate-700 dark:text-white text-xs font-bold cursor-pointer"
                  >
                    {isEn ? 'Cancel' : 'إلغاء'}
                  </button>
                  <button
                    type="submit"
                    className="px-5 py-2 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-bold cursor-pointer shadow-sm"
                  >
                    {editingTicket
                      ? isEn ? 'Save Changes' : 'حفظ التعديلات'
                      : isEn ? 'Create Ticket' : 'إضافة التذكرة'}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Jira Cloud Integration Sync Modal */}
      {showJiraSyncModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/65 backdrop-blur-sm flex items-center justify-center p-3 sm:p-5">
          <div className="w-full max-w-xl rounded-3xl bg-white dark:bg-[#052940] border border-sky-200 dark:border-[#38BDF8]/35 shadow-2xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 dark:border-[#38BDF8]/20 flex items-center justify-between bg-slate-50 dark:bg-[#00243A]/70">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-indigo-600 text-white flex items-center justify-center">
                  <RefreshCw className={`w-4 h-4 ${isSyncingJira ? 'animate-spin' : ''}`} />
                </div>
                <div>
                  <h2 className="text-sm font-black text-slate-900 dark:text-white">
                    {isEn ? 'Jira Cloud Live Integration' : 'الربط والمزامنة المباشرة مع Jira Cloud'}
                  </h2>
                  <p className="text-[11px] text-slate-500 dark:text-sky-100/70 font-mono" dir="ltr">
                    {jiraStatus.baseUrl} • {jiraStatus.email}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowJiraSyncModal(false)}
                className="p-2 rounded-xl text-slate-500 hover:bg-slate-200 dark:hover:bg-[#0A4A72] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSyncFromJira} className="p-5 space-y-4 text-xs">
              <div
                className={`p-3 rounded-2xl border flex items-start justify-between gap-3 ${
                  jiraStatus.configured
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-800 dark:bg-emerald-950/40 dark:border-emerald-500/35 dark:text-emerald-200'
                    : 'bg-amber-50 border-amber-200 text-amber-800 dark:bg-amber-950/40 dark:border-amber-500/35 dark:text-amber-200'
                }`}
              >
                <div className="space-y-1">
                  <div className="font-black flex items-center gap-1.5">
                    {jiraStatus.configured ? (
                      <CheckCircle2 className="w-4 h-4 shrink-0" />
                    ) : (
                      <AlertCircle className="w-4 h-4 shrink-0" />
                    )}
                    <span>
                      {jiraStatus.configured
                        ? isEn ? 'Jira Cloud API is connected and ready' : 'الربط مع Jira Cloud مفعّل وجاهز للمزامنة'
                        : isEn ? 'Jira API Token is not configured yet' : 'بانتظار إضافة JIRA_API_TOKEN في إعدادات الأسرار'}
                    </span>
                  </div>
                  <p className="text-[11px] opacity-90 leading-relaxed">
                    {jiraStatus.configured
                      ? isEn
                        ? 'Read-only pull sync (last 3 months): tickets updated in the last 90 days are imported locally. Edits or deletions here never modify Jira.'
                        : 'سحب أحادي الاتجاه (للقراءة فقط): يتم جلب تذاكر آخر 3 شهور فقط (90 يوم) وحفظها محلياً، وأي تعديل أو حذف هنا لا يؤثر إطلاقاً على Jira.'
                      : isEn
                        ? 'Add JIRA_EMAIL and JIRA_API_TOKEN in Settings > Secrets on the server. Meanwhile, you can import CSV/Excel exported from that Jira filter.'
                        : 'لجلب التذاكر آلياً، أضف متغيري JIRA_EMAIL و JIRA_API_TOKEN في إعدادات الأسرار (Settings > Secrets). ويمكنك أيضاً استيراد ملف CSV/Excel من نفس رابط الفلتر الآن.'}
                  </p>
                </div>
              </div>

              <div className="px-3 py-2 rounded-xl bg-sky-50 dark:bg-sky-950/40 border border-sky-200 dark:border-sky-500/30 text-sky-800 dark:text-cyan-200 text-[11px] font-bold flex items-center justify-between gap-2">
                <span>
                  {isEn
                    ? 'Sync Date Window: Last 3 Months (90 days)'
                    : 'نطاق السحب التلقائي: آخر 3 شهور فقط (آخر 90 يوم)'}
                </span>
                <span className="font-mono text-[10px] px-2 py-0.5 rounded-full bg-white/80 dark:bg-slate-900/70 border border-sky-200 dark:border-sky-500/30">
                  updated &gt;= -90d
                </span>
              </div>

              <div>
                <label className="block font-bold text-slate-700 dark:text-sky-100 mb-1.5">
                  {isEn ? 'Jira Filter URL or JQL Query' : 'رابط فلتر Jira أو استعلام JQL'}
                </label>
                <input
                  type="text"
                  dir="ltr"
                  value={jiraJqlInput}
                  onChange={(e) => setJiraJqlInput(e.target.value)}
                  placeholder='textfields ~ "b*"'
                  className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-[#00243A] border border-slate-200 dark:border-[#38BDF8]/25 font-mono text-[11px] text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
                <p className="text-[10px] text-slate-500 dark:text-sky-100/60 mt-1">
                  {isEn
                    ? 'Paste a Jira filter link or write a JQL query directly (e.g. textfields ~ "b*").'
                    : 'يمكنك لصق رابط فلتر Jira بالكامل أو كتابة جملة JQL مباشرة، وسيتم استخراج الاستعلام تلقائياً.'}
                </p>
              </div>

              {jiraSyncError && (
                <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-500/35 text-rose-700 dark:text-rose-200 font-bold">
                  {jiraSyncError}
                </div>
              )}

              {jiraSyncSummary && (
                <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-500/35 text-emerald-700 dark:text-emerald-200 font-bold">
                  {jiraSyncSummary}
                </div>
              )}

              <div className="pt-2 border-t border-slate-200 dark:border-[#38BDF8]/20 flex flex-wrap items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setShowJiraSyncModal(false);
                    openSmartUpload('excel');
                  }}
                  className="px-3 py-2 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-700 dark:bg-emerald-950/40 dark:hover:bg-emerald-950/60 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-500/30 font-bold flex items-center gap-1.5 cursor-pointer"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5" />
                  <span>{isEn ? 'Or Upload Jira CSV/Excel' : 'أو رفع ملف CSV/Excel من Jira'}</span>
                </button>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setShowJiraSyncModal(false)}
                    className="px-4 py-2 rounded-xl bg-slate-200 hover:bg-slate-300 dark:bg-[#0A4A72] text-slate-700 dark:text-white font-bold cursor-pointer"
                  >
                    {isEn ? 'Close' : 'إغلاق'}
                  </button>
                  <button
                    type="submit"
                    disabled={isSyncingJira}
                    className="px-5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-60 text-white font-bold cursor-pointer shadow-sm flex items-center gap-1.5"
                  >
                    {isSyncingJira ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <RefreshCw className="w-3.5 h-3.5" />
                    )}
                    <span>{isEn ? 'Pull & Sync Tickets' : 'جلب ومزامنة التذاكر'}</span>
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Confirm Modals */}
      <ConfirmActionModal
        isOpen={Boolean(confirmDeleteId)}
        title={isEn ? 'Delete Jira Ticket' : 'حذف تذكرة Jira'}
        message={
          isEn
            ? 'Are you sure you want to permanently delete this ticket?'
            : 'هل أنت متأكد من حذف هذه التذكرة نهائياً؟'
        }
        confirmLabel={isEn ? 'Delete' : 'حذف'}
        cancelLabel={isEn ? 'Cancel' : 'إلغاء'}
        tone="danger"
        onConfirm={handleConfirmSingleDelete}
        onCancel={() => setConfirmDeleteId(null)}
      />

      <ConfirmActionModal
        isOpen={confirmBulkDelete}
        title={isEn ? 'Delete Selected Tickets' : 'حذف التذاكر المحددة'}
        message={
          isEn
            ? `Are you sure you want to permanently delete ${selectedIds.length} selected ticket(s)?`
            : `هل أنت متأكد من حذف ${selectedIds.length} تذكرة محددة نهائياً؟`
        }
        confirmLabel={isEn ? 'Delete All Selected' : 'حذف المحدد'}
        cancelLabel={isEn ? 'Cancel' : 'إلغاء'}
        tone="danger"
        onConfirm={handleConfirmBulkDeleteAction}
        onCancel={() => setConfirmBulkDelete(false)}
      />
    </div>
  );
};

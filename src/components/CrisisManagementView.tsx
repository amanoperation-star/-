import React, { useState, useMemo, useRef, useEffect, useCallback } from 'react';
import * as XLSX from 'xlsx';
import {
  ShieldAlert,
  Plus,
  Search,
  Image as ImageIcon,
  UploadCloud,
  Sparkles,
  Copy,
  Check,
  Edit3,
  Trash2,
  X,
  Clock,
  Server,
  User,
  AlertTriangle,
  FileText,
  Download,
  LayoutGrid,
  Table as TableIcon,
  CheckCircle2,
  Radio,
  Wrench,
  Activity,
  Loader2,
  ClipboardPaste,
} from 'lucide-react';
import { AppUser, CrisisIncident } from '../types';
import {
  computeCrisisDuration,
  computeCrisisDurationMs,
  computeLiveOutageDuration,
  extractCrisisFromImageLocally,
  formatCrisisDurationMs,
  formatCrisisIncidentText,
  formatCurrentCrisisDateTime,
  fromDateTimeLocalInput,
  isCrisisClosedStatus,
  parseCrisisDateTime,
  parseCrisisText,
  toDateTimeLocalInput,
} from '../utils/crisisSeed';
import { useLanguage } from '../context/LanguageContext';
import { authFetch, isRateLimitResponse, recordRateLimitHit } from '../utils/authSession';
import { WarRoomPanel, WarRoomPreset } from './WarRoomPanel';
import { getGoogleMeetAccessToken, signInWithGoogleMeet, DEFAULT_GOOGLE_MEET_EMAIL } from '../utils/googleMeet';

interface CrisisManagementViewProps {
  incidents: CrisisIncident[];
  onAddIncident: (incident: CrisisIncident) => void;
  onUpdateIncident: (incident: CrisisIncident) => void;
  onDeleteIncident: (id: string) => void;
  currentUser: AppUser;
}

const EMPTY_FORM: Omit<CrisisIncident, 'id'> = {
  sender: '',
  systemAffected: '',
  startTime: '',
  closureTime: '',
  impact: '',
  description: '',
  rootCause: '',
  owner: '',
  status: 'Open',
  closedBy: '',
  notes: '',
};

const getSeverityAccent = (sender: string) => {
  const lower = (sender || '').toLowerCase();
  if (lower.includes('severity 1') || lower.includes('red') || lower.includes('critical')) {
    return {
      bar: 'bg-rose-500',
      text: 'text-rose-700 dark:text-rose-300',
      dot: 'bg-rose-500',
      border: 'border-rose-200 dark:border-rose-500/35',
    };
  }
  if (lower.includes('severity 2') || lower.includes('orange')) {
    return {
      bar: 'bg-orange-500',
      text: 'text-orange-700 dark:text-orange-300',
      dot: 'bg-orange-500',
      border: 'border-orange-200 dark:border-orange-500/35',
    };
  }
  if (lower.includes('severity 3') || lower.includes('yellow')) {
    return {
      bar: 'bg-amber-500',
      text: 'text-amber-700 dark:text-amber-300',
      dot: 'bg-amber-500',
      border: 'border-amber-200 dark:border-amber-500/35',
    };
  }
  if (lower.includes('green')) {
    return {
      bar: 'bg-emerald-500',
      text: 'text-emerald-700 dark:text-emerald-300',
      dot: 'bg-emerald-500',
      border: 'border-emerald-200 dark:border-emerald-500/35',
    };
  }
  return {
    bar: 'bg-sky-600',
    text: 'text-sky-700 dark:text-sky-300',
    dot: 'bg-sky-500',
    border: 'border-sky-200 dark:border-[#00B4C7]/30',
  };
};

const getStatusStyle = (status: string) => {
  const lower = (status || '').trim().toLowerCase();
  if (lower === 'closed' || lower === 'resolved') {
    return {
      dot: 'bg-emerald-500',
      text: 'text-emerald-700 dark:text-emerald-300',
      surface: 'bg-emerald-50 border-emerald-200 dark:bg-emerald-950/50 dark:border-emerald-500/30',
    };
  }
  if (lower === 'monitoring') {
    return {
      dot: 'bg-sky-500',
      text: 'text-sky-700 dark:text-sky-300',
      surface: 'bg-sky-50 border-sky-200 dark:bg-sky-950/50 dark:border-sky-500/30',
    };
  }
  if (lower === 'investigating' || lower === 'in progress') {
    return {
      dot: 'bg-amber-500',
      text: 'text-amber-700 dark:text-amber-300',
      surface: 'bg-amber-50 border-amber-200 dark:bg-amber-950/50 dark:border-amber-500/30',
    };
  }
  return {
    dot: 'bg-rose-500',
    text: 'text-rose-700 dark:text-rose-300',
    surface: 'bg-rose-50 border-rose-200 dark:bg-rose-950/50 dark:border-rose-500/30',
  };
};

export const CrisisManagementView: React.FC<CrisisManagementViewProps> = ({
  incidents,
  onAddIncident,
  onUpdateIncident,
  onDeleteIncident,
  currentUser,
}) => {
  const { language, direction } = useLanguage();
  const isEn = language === 'en';

  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [systemFilter, setSystemFilter] = useState<string>('ALL');
  const [viewMode, setViewMode] = useState<'cards' | 'table'>('cards');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [showWarRoomView, setShowWarRoomView] = useState(false);
  const [warRoomPreset, setWarRoomPreset] = useState<WarRoomPreset | null>(null);
  const [googleAccessToken, setGoogleAccessToken] = useState<string | null>(null);

  useEffect(() => {
    if (!showWarRoomView) return;
    getGoogleMeetAccessToken().then((t) => setGoogleAccessToken(t)).catch(() => {});
  }, [showWarRoomView]);

  const handleOpenWarRoomForIncident = (inc: CrisisIncident) => {
    const s = String(inc.sender || '').toLowerCase();
    const sev: 'SEV-1' | 'SEV-2' | 'SEV-3' = s.includes('2') ? 'SEV-2' : s.includes('3') ? 'SEV-3' : 'SEV-1';
    setWarRoomPreset({
      sourceType: 'crisis',
      sourceId: inc.id,
      title: `غرفة عمليات: ${inc.systemAffected || inc.id}`,
      severity: sev,
      systemAffected: inc.systemAffected || '',
      impact: inc.impact || inc.description || '',
      owner: inc.owner || '',
      attendees: ['ashraf.elsaqa520@gmail.com'],
    });
    setShowWarRoomView(true);
  };

  // Modal state (Add / Edit / Auto-Extract from Image or Text)
  const [showModal, setShowModal] = useState(false);
  const [editingIncident, setEditingIncident] = useState<CrisisIncident | null>(null);
  const [formData, setFormData] = useState<Omit<CrisisIncident, 'id'>>(EMPTY_FORM);
  const [formError, setFormError] = useState<string | null>(null);

  // Image OCR & Text auto-distributor inside modal
  const [extractMode, setExtractMode] = useState<'image' | 'text'>('image');
  const [isExtractingImage, setIsExtractingImage] = useState(false);
  const [extractSuccessMsg, setExtractSuccessMsg] = useState<string | null>(null);
  const [extractErrorMsg, setExtractErrorMsg] = useState<string | null>(null);
  const [imagePreviewUrl, setImagePreviewUrl] = useState<string | null>(null);
  const [rawPasteText, setRawPasteText] = useState('');
  const [isDragOver, setIsDragOver] = useState(false);
  const [multipleExtracted, setMultipleExtracted] = useState<Array<Omit<CrisisIncident, 'id'>>>([]);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Live clock tick (every 30s) so open incidents show ongoing outage duration
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  useEffect(() => {
    const timer = window.setInterval(() => setNowMs(Date.now()), 30000);
    return () => window.clearInterval(timer);
  }, []);

  // KPI calculations
  const stats = useMemo(() => {
    const total = incidents.length;
    const closedIncidents = incidents.filter((i) => isCrisisClosedStatus(i.status));
    const closed = closedIncidents.length;
    const open = total - closed;
    const uniqueSystems = new Set(
      incidents.map((i) => (i.systemAffected || '').trim()).filter(Boolean)
    );
    const closedDurations = closedIncidents
      .map((i) => computeCrisisDurationMs(i.startTime, i.closureTime))
      .filter((ms): ms is number => ms !== null);
    const avgDowntimeLabel =
      closedDurations.length > 0
        ? formatCrisisDurationMs(
            closedDurations.reduce((sum, ms) => sum + ms, 0) / closedDurations.length,
            isEn
          )
        : null;
    return {
      total,
      closed,
      open,
      systemsCount: uniqueSystems.size,
      systemsList: Array.from(uniqueSystems),
      avgDowntimeLabel,
    };
  }, [incidents, isEn]);

  const statusOptions = useMemo(() => {
    const defaults = ['Open', 'Investigating', 'Monitoring', 'Closed'];
    const dynamic = incidents.map((i) => (i.status || '').trim()).filter(Boolean);
    return Array.from(new Set([...defaults, ...dynamic]));
  }, [incidents]);

  const filteredIncidents = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return incidents.filter((inc) => {
      if (statusFilter !== 'ALL') {
        if ((inc.status || '').trim().toLowerCase() !== statusFilter.toLowerCase()) {
          return false;
        }
      }
      if (systemFilter !== 'ALL') {
        if ((inc.systemAffected || '').trim().toLowerCase() !== systemFilter.toLowerCase()) {
          return false;
        }
      }
      if (!q) return true;
      return (
        (inc.id || '').toLowerCase().includes(q) ||
        (inc.sender || '').toLowerCase().includes(q) ||
        (inc.systemAffected || '').toLowerCase().includes(q) ||
        (inc.impact || '').toLowerCase().includes(q) ||
        (inc.description || '').toLowerCase().includes(q) ||
        (inc.rootCause || '').toLowerCase().includes(q) ||
        (inc.owner || '').toLowerCase().includes(q) ||
        (inc.status || '').toLowerCase().includes(q)
      );
    });
  }, [incidents, searchQuery, statusFilter, systemFilter]);

  const generateNextId = useCallback(() => {
    const year = new Date().getFullYear();
    const existingIds = new Set(incidents.map((i) => i.id));
    let seq = incidents.length + 1;
    let candidate = `CRISIS-${year}-${String(seq).padStart(3, '0')}`;
    while (existingIds.has(candidate)) {
      seq += 1;
      candidate = `CRISIS-${year}-${String(seq).padStart(3, '0')}`;
    }
    return candidate;
  }, [incidents]);

  const resetModalState = () => {
    setFormError(null);
    setExtractErrorMsg(null);
    setExtractSuccessMsg(null);
    setImagePreviewUrl(null);
    setRawPasteText('');
    setMultipleExtracted([]);
    setIsDragOver(false);
  };

  const openNewModal = (initialMode: 'image' | 'text' = 'image') => {
    setEditingIncident(null);
    setFormData({
      ...EMPTY_FORM,
      startTime: formatCurrentCrisisDateTime(),
      closureTime: '',
      status: 'Open',
      closedBy: '',
    });
    setExtractMode(initialMode);
    resetModalState();
    setShowModal(true);
  };

  const openEditModal = (inc: CrisisIncident) => {
    const isClosed = isCrisisClosedStatus(inc.status);
    setEditingIncident(inc);
    setFormData({
      sender: inc.sender || '',
      systemAffected: inc.systemAffected || '',
      startTime: inc.startTime || '',
      closureTime: isClosed ? (inc.closureTime || '') : '',
      impact: inc.impact || '',
      description: inc.description || '',
      rootCause: inc.rootCause || '',
      owner: inc.owner || '',
      status: inc.status || 'Open',
      closedBy: isClosed ? (inc.closedBy || '') : '',
      notes: inc.notes || '',
    });
    setExtractMode('image');
    resetModalState();
    setShowModal(true);
  };

  const readFileAsDataUrl = (file: File): Promise<string> =>
    new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || ''));
      reader.onerror = () => reject(new Error(isEn ? 'Failed to read image file.' : 'تعذر قراءة ملف الصورة.'));
      reader.readAsDataURL(file);
    });

  const handleExtractImageFile = useCallback(
    async (file: File) => {
      if (!file.type.startsWith('image/')) {
        setExtractErrorMsg(isEn ? 'Please choose a valid image file (PNG, JPG, WEBP).' : 'يرجى اختيار ملف صورة صالح (PNG / JPG / WEBP).');
        return;
      }

      setExtractErrorMsg(null);
      setExtractSuccessMsg(null);
      setMultipleExtracted([]);
      setIsExtractingImage(true);

      try {
        const dataUrl = await readFileAsDataUrl(file);
        setImagePreviewUrl(dataUrl);

        const payloadBody = JSON.stringify({
          imageBase64: dataUrl,
          mimeType: file.type || 'image/png',
        });

        let resp: Response | null = null;
        let rawBody = '';
        let result: any = {};
        let rateLimited = false;

        for (let attempt = 0; attempt < 2; attempt++) {
          if (attempt > 0) {
            await new Promise((r) => setTimeout(r, 900));
          }
          try {
            resp = await authFetch('/api/crisis/extract-from-image', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: payloadBody,
            });
            rawBody = await resp.text();
            try {
              result = rawBody ? JSON.parse(rawBody) : {};
            } catch {
              result = {};
            }
            if (isRateLimitResponse(resp, rawBody)) {
              rateLimited = true;
              recordRateLimitHit(resp.headers.get('Retry-After'));
              break;
            }
            if (resp.ok && Array.isArray(result?.incidents)) break;
            if ([404, 405, 501].includes(resp.status)) break;
            if (![502, 503, 504].includes(resp.status)) break;
          } catch {
            // Will seamlessly fall back to local browser OCR below
          }
        }

        let extractedList = Array.isArray(result?.incidents) ? result.incidents : [];

        // Automatic fallback to in-browser OCR engine (handles GitHub Pages 405, unpublished 404, or missing server key)
        if (!resp || !resp.ok || extractedList.length === 0) {
          try {
            const localParsed = await extractCrisisFromImageLocally(dataUrl);
            if (localParsed) {
              extractedList = [localParsed];
            }
          } catch (ocrErr) {
            console.warn('[Crisis OCR Fallback] Error:', ocrErr);
          }
        }

        if (extractedList.length === 0) {
          if (rateLimited) {
            throw new Error(
              result?.error && !/rate\s*exceeded/i.test(result.error)
                ? result.error
                : isEn
                  ? 'Too many requests in a short time. Please wait a few seconds and try again, or paste the text directly.'
                  : 'تم تجاوز حد الطلبات المؤقت، يرجى الانتظار قليلاً والمحاولة مجدداً أو تجربة تبويب "من نص منسوخ".'
            );
          }
          const statusInfo = resp && !resp.ok ? ` (HTTP ${resp.status})` : '';
          throw new Error(
            result?.error ||
              (isEn
                ? `Could not detect crisis fields in this screenshot${statusInfo}. Try pasting the text directly.`
                : `لم يتم العثور على حقول أزمة واضحة داخل الصورة${statusInfo}. يمكنك تجربة تبويب "من نص منسوخ".`)
          );
        }

        const first = extractedList[0];
        const nextStatus = first.status || 'Open';
        const nextIsClosed = isCrisisClosedStatus(nextStatus);
        setFormData((prev) => ({
          ...prev,
          sender: first.sender || '',
          systemAffected: first.systemAffected || '',
          startTime: first.startTime || prev.startTime || formatCurrentCrisisDateTime(),
          closureTime: nextIsClosed ? (first.closureTime || formatCurrentCrisisDateTime()) : '',
          impact: first.impact || '',
          description: first.description || '',
          rootCause: first.rootCause || '',
          owner: first.owner || '',
          status: nextStatus,
          closedBy: nextIsClosed ? (prev.closedBy || currentUser.name) : '',
        }));

        if (extractedList.length > 1) {
          setMultipleExtracted(extractedList);
        }

        setExtractSuccessMsg(
          isEn
            ? `Extracted and distributed ${extractedList.length} incident(s) into all fields accurately. Review and click Save.`
            : `تم قراءة الصورة وتوزيع جميع الحقول (${extractedList.length} حالة) بدقة! يمكنك مراجعتها ثم الضغط على حفظ.`
        );
      } catch (err: any) {
        setExtractErrorMsg(err?.message || (isEn ? 'Failed to extract image.' : 'حدث خطأ أثناء تحليل الصورة.'));
      } finally {
        setIsExtractingImage(false);
      }
    },
    [isEn, currentUser.name]
  );

  // Support Ctrl+V paste of screenshot while modal is open
  useEffect(() => {
    if (!showModal) return;
    const handlePaste = (e: ClipboardEvent) => {
      const items = e.clipboardData?.items;
      if (!items) return;
      for (let i = 0; i < items.length; i++) {
        if (items[i].type.startsWith('image/')) {
          const blob = items[i].getAsFile();
          if (blob) {
            e.preventDefault();
            setExtractMode('image');
            handleExtractImageFile(blob);
            return;
          }
        }
      }
    };
    window.addEventListener('paste', handlePaste);
    return () => window.removeEventListener('paste', handlePaste);
  }, [showModal, handleExtractImageFile]);

  const handleParsePastedText = () => {
    setExtractErrorMsg(null);
    setExtractSuccessMsg(null);
    if (!rawPasteText.trim()) {
      setExtractErrorMsg(isEn ? 'Paste an incident message first.' : 'يرجى لصق نص رسالة الأزمة أولاً.');
      return;
    }
    const parsed = parseCrisisText(rawPasteText);
    const hasAnyValue = Object.values(parsed).some((v) => typeof v === 'string' && v.trim().length > 0);
    if (!hasAnyValue) {
      setExtractErrorMsg(
        isEn
          ? 'Could not recognize standard crisis headers (Sender:, System Affected:, etc.).'
          : 'لم يتم التعرف على الحقول القياسية (Sender:, System Affected:, ...) داخل النص.'
      );
      return;
    }

    const nextStatus = parsed.status || formData.status || 'Open';
    const nextIsClosed = isCrisisClosedStatus(nextStatus);
    setFormData((prev) => ({
      ...prev,
      sender: parsed.sender || prev.sender,
      systemAffected: parsed.systemAffected || prev.systemAffected,
      startTime: parsed.startTime || prev.startTime || formatCurrentCrisisDateTime(),
      closureTime: nextIsClosed ? (parsed.closureTime || prev.closureTime || formatCurrentCrisisDateTime()) : '',
      impact: parsed.impact || prev.impact,
      description: parsed.description || prev.description,
      rootCause: parsed.rootCause || prev.rootCause,
      owner: parsed.owner || prev.owner,
      status: nextStatus,
      closedBy: nextIsClosed ? (prev.closedBy || currentUser.name) : '',
    }));
    setExtractSuccessMsg(
      isEn
        ? 'All crisis fields have been distributed cleanly from the pasted text.'
        : 'تم توزيع جميع الحقول من النص بنجاح! يمكنك مراجعة البيانات والضغط على حفظ.'
    );
  };

  const handleStatusChange = (nextStatus: string) => {
    const nextIsClosed = isCrisisClosedStatus(nextStatus);
    setFormData((prev) => ({
      ...prev,
      status: nextStatus,
      startTime: prev.startTime?.trim() || formatCurrentCrisisDateTime(),
      closureTime: nextIsClosed ? (prev.closureTime?.trim() || formatCurrentCrisisDateTime()) : '',
      closedBy: nextIsClosed ? (prev.closedBy?.trim() || currentUser.name) : '',
    }));
  };

  const handleSaveForm = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (!formData.systemAffected.trim() && !formData.description.trim() && !formData.sender.trim()) {
      setFormError(
        isEn
          ? 'Please enter at least System Affected, Sender, or Description.'
          : 'يرجى إدخال النظام المتأثر أو المرسل أو الوصف على الأقل.'
      );
      return;
    }

    const nowIso = new Date().toISOString();
    const isClosed = isCrisisClosedStatus(formData.status);
    const effectiveStart = formData.startTime?.trim() || formatCurrentCrisisDateTime();
    const effectiveClosure = isClosed ? (formData.closureTime?.trim() || formatCurrentCrisisDateTime()) : '';

    if (isClosed) {
      const startMs = parseCrisisDateTime(effectiveStart);
      const closeMs = parseCrisisDateTime(effectiveClosure);
      if (startMs !== null && closeMs !== null && closeMs < startMs) {
        setFormError(
          isEn
            ? 'Closure Time cannot be earlier than Start Time.'
            : 'وقت الإغلاق لا يمكن أن يكون أسبق من وقت بداية المشكلة.'
        );
        return;
      }
    }

    const normalizedFormData: Omit<CrisisIncident, 'id'> = {
      ...formData,
      startTime: effectiveStart,
      closureTime: effectiveClosure,
      closedBy: isClosed ? (formData.closedBy?.trim() || currentUser.name) : '',
    };

    if (editingIncident) {
      onUpdateIncident({
        ...editingIncident,
        ...normalizedFormData,
        updatedAt: nowIso,
      });
    } else if (multipleExtracted.length > 1) {
      // Save current edited first entry + remaining extracted records
      onAddIncident({
        id: generateNextId(),
        ...normalizedFormData,
        createdAt: nowIso,
        updatedAt: nowIso,
        createdBy: currentUser.name,
      });
      multipleExtracted.slice(1).forEach((item, idx) => {
        const year = new Date().getFullYear();
        const itemIsClosed = isCrisisClosedStatus(item.status);
        onAddIncident({
          id: `CRISIS-${year}-${String(incidents.length + idx + 2).padStart(3, '0')}-${Math.random().toString(36).slice(2, 5).toUpperCase()}`,
          sender: item.sender || '',
          systemAffected: item.systemAffected || '',
          startTime: item.startTime || formatCurrentCrisisDateTime(),
          closureTime: itemIsClosed ? (item.closureTime || formatCurrentCrisisDateTime()) : '',
          impact: item.impact || '',
          description: item.description || '',
          rootCause: item.rootCause || '',
          owner: item.owner || '',
          status: item.status || 'Open',
          closedBy: itemIsClosed ? currentUser.name : '',
          createdAt: nowIso,
          updatedAt: nowIso,
          createdBy: currentUser.name,
        });
      });
    } else {
      onAddIncident({
        id: generateNextId(),
        ...normalizedFormData,
        createdAt: nowIso,
        updatedAt: nowIso,
        createdBy: currentUser.name,
      });
    }

    setShowModal(false);
    resetModalState();
  };

  const handleCopyFormatted = async (inc: CrisisIncident) => {
    const text = formatCrisisIncidentText(inc);
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(inc.id);
      setTimeout(() => setCopiedId((curr) => (curr === inc.id ? null : curr)), 2000);
    } catch {
      // ignore clipboard errors
    }
  };

  const handleQuickToggleStatus = (inc: CrisisIncident) => {
    const currentlyClosed = isCrisisClosedStatus(inc.status);
    onUpdateIncident({
      ...inc,
      status: currentlyClosed ? 'Open' : 'Closed',
      startTime: inc.startTime || formatCurrentCrisisDateTime(),
      closureTime: currentlyClosed ? '' : formatCurrentCrisisDateTime(),
      closedBy: currentlyClosed ? '' : currentUser.name,
      updatedAt: new Date().toISOString(),
    });
  };

  const handleExportExcel = () => {
    const rows = filteredIncidents.map((inc) => {
      const isClosed = isCrisisClosedStatus(inc.status);
      const downtime = isClosed
        ? computeCrisisDuration(inc.startTime, inc.closureTime, isEn) || ''
        : '';
      return {
        ID: inc.id,
        Sender: inc.sender,
        'System Affected': inc.systemAffected,
        'Start Time': inc.startTime,
        'Closure Time': isClosed ? inc.closureTime : '',
        'Downtime Duration': downtime,
        Impact: inc.impact,
        Description: inc.description,
        'Root cause': inc.rootCause,
        Owner: inc.owner,
        Status: inc.status,
        'Closed By': isClosed ? (inc.closedBy || '') : '',
      };
    });
    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Crisis Management');
    XLSX.writeFile(wb, `Crisis_Management_Center_${new Date().toISOString().slice(0, 10)}.xlsx`);
  };

  const handleDirectDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragOver(false);
    const file = e.dataTransfer?.files?.[0];
    if (file && file.type.startsWith('image/')) {
      setEditingIncident(null);
      setFormData({
        ...EMPTY_FORM,
        startTime: formatCurrentCrisisDateTime(),
        closureTime: '',
        status: 'Open',
        closedBy: '',
      });
      setExtractMode('image');
      resetModalState();
      setShowModal(true);
      handleExtractImageFile(file);
    }
  };

  return (
    <div
      dir={direction}
      onDragOver={(e) => {
        e.preventDefault();
        setIsDragOver(true);
      }}
      onDragLeave={() => setIsDragOver(false)}
      onDrop={handleDirectDrop}
      className="space-y-5 animate-fadeIn relative"
    >
      {/* Drag overlay hint */}
      {isDragOver && !showModal && (
        <div className="fixed inset-0 z-50 bg-sky-900/50 dark:bg-slate-950/75 backdrop-blur-sm flex items-center justify-center p-6 pointer-events-none">
          <div className="bg-white dark:bg-[#00243A] border-2 border-dashed border-sky-500 dark:border-[#00B4C7] rounded-3xl p-10 text-center shadow-2xl max-w-md space-y-3">
            <div className="w-14 h-14 mx-auto rounded-2xl bg-sky-100 dark:bg-[#002B43] text-sky-600 dark:text-[#38DFF2] flex items-center justify-center">
              <ImageIcon className="w-7 h-7" />
            </div>
            <h3 className="text-base font-black text-slate-900 dark:text-white">
              {isEn ? 'Drop Crisis Screenshot Here' : 'أفلت صورة إشعار الأزمة هنا'}
            </h3>
            <p className="text-xs text-slate-600 dark:text-slate-300">
              {isEn
                ? 'All fields (Sender, System Affected, Times, Impact, Description, Root cause, Owner, Status) will be extracted automatically.'
                : 'سيتم قراءة الصورة وتوزيع كافة الحقول (Sender, System Affected, Start Time, ...) تلقائياً فور الإفلات.'}
            </p>
          </div>
        </div>
      )}

      {/* Header Banner */}
      <div className="rounded-2xl bg-white dark:bg-[#00243A]/85 border border-sky-200 dark:border-[#00B4C7]/25 shadow-sm p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-start gap-3.5 min-w-0">
          <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-rose-500 to-amber-500 text-white shadow-md shadow-rose-500/25 flex items-center justify-center shrink-0">
            <ShieldAlert className="w-6 h-6" />
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-lg sm:text-xl font-black text-slate-900 dark:text-white tracking-tight">
                Crisis Management Center
              </h1>
              <span className="text-xs font-bold text-sky-700 dark:text-[#38DFF2]">
                · {isEn ? 'Incident & Major Outage Command' : 'مركز إدارة الأزمات والأعطال الكبرى'}
              </span>
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-300 mt-1 leading-relaxed">
              {isEn
                ? 'Track critical system outages, root causes, owners, and auto-extract all incident fields directly from uploaded screenshots.'
                : 'تسجيل ومتابعة الأزمات التشغيلية، الأنظمة المتأثرة، الأسباب الجذرية (Root Cause)، واستخراج الحقول تلقائياً من الصور.'}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => setShowWarRoomView((prev) => !prev)}
            className={`px-4 py-2 rounded-xl text-xs font-black transition flex items-center gap-2 cursor-pointer active:scale-95 ${
              showWarRoomView
                ? 'bg-rose-600 text-white shadow-md shadow-rose-600/25'
                : 'bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-300 dark:bg-rose-950/60 dark:hover:bg-rose-900/60 dark:text-rose-200 dark:border-rose-500/40'
            }`}
          >
            <Radio className="w-4 h-4" />
            <span>{showWarRoomView ? (isEn ? 'Back to Crisis List' : 'العودة لقائمة الأزمات') : (isEn ? 'Auto War-Room' : 'غرفة العمليات التلقائية')}</span>
          </button>

          <button
            type="button"
            onClick={() => openNewModal('image')}
            className="px-4 py-2 rounded-xl bg-sky-50 hover:bg-sky-100 text-sky-800 border border-sky-300 dark:bg-[#002B43] dark:hover:bg-[#003452] dark:text-[#38DFF2] dark:border-[#00B4C7]/40 text-xs font-extrabold transition flex items-center gap-2 cursor-pointer active:scale-95"
          >
            <ImageIcon className="w-4 h-4" />
            <span>{isEn ? 'Auto-Extract from Image' : 'استيراد وتوزيع من صورة'}</span>
          </button>

          <button
            type="button"
            onClick={() => openNewModal('text')}
            className="px-4 py-2 rounded-xl bg-gradient-to-r from-sky-600 to-cyan-600 hover:from-sky-500 hover:to-cyan-500 text-white shadow-sm shadow-sky-600/25 text-xs font-extrabold transition flex items-center gap-2 cursor-pointer active:scale-95"
          >
            <Plus className="w-4 h-4" />
            <span>{isEn ? 'New Crisis Record' : 'تسجيل أزمة جديدة'}</span>
          </button>

          <button
            type="button"
            onClick={handleExportExcel}
            disabled={filteredIncidents.length === 0}
            className="px-3.5 py-2 rounded-xl bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 dark:bg-slate-800/80 dark:hover:bg-slate-800 dark:text-slate-200 dark:border-slate-700 text-xs font-bold transition flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            title={isEn ? 'Export to Excel' : 'تصدير إلى ملف Excel'}
          >
            <Download className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
            <span>Excel</span>
          </button>
        </div>
      </div>

      {showWarRoomView && (
        <WarRoomPanel
          accessToken={googleAccessToken}
          onRequestGoogleSignIn={async () => {
            try {
              const res = await signInWithGoogleMeet(DEFAULT_GOOGLE_MEET_EMAIL);
              if (res?.accessToken) setGoogleAccessToken(res.accessToken);
            } catch {}
          }}
          onUnauthorized={() => setGoogleAccessToken(null)}
          crisisIncidents={incidents}
          initialPreset={warRoomPreset}
          onPresetConsumed={() => setWarRoomPreset(null)}
        />
      )}

      {/* KPI Metrics Row */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="p-4 rounded-2xl bg-white dark:bg-[#00243A]/85 border border-sky-200/90 dark:border-[#00B4C7]/20 shadow-xs flex items-center justify-between">
          <div>
            <p className="text-xs font-bold text-slate-500 dark:text-slate-300">
              {isEn ? 'Total Incidents' : 'إجمالي الأزمات'}
            </p>
            <p className="text-2xl font-black text-slate-900 dark:text-white tabular-nums mt-1">
              {stats.total}
            </p>
          </div>
          <div className="w-10 h-10 rounded-xl bg-sky-100 dark:bg-[#002B43] text-sky-700 dark:text-[#38DFF2] flex items-center justify-center">
            <Activity className="w-5 h-5" />
          </div>
        </div>

        <div className="p-4 rounded-2xl bg-white dark:bg-[#00243A]/85 border border-sky-200/90 dark:border-[#00B4C7]/20 shadow-xs flex items-center justify-between">
          <div>
            <p className="text-xs font-bold text-slate-500 dark:text-slate-300">
              {isEn ? 'Active / Open' : 'أزمات مفتوحة / قيد المتابعة'}
            </p>
            <p className="text-2xl font-black text-rose-600 dark:text-rose-400 tabular-nums mt-1">
              {stats.open}
            </p>
          </div>
          <div className="w-10 h-10 rounded-xl bg-rose-50 dark:bg-rose-950/60 text-rose-600 dark:text-rose-400 flex items-center justify-center">
            <Radio className="w-5 h-5" />
          </div>
        </div>

        <div className="p-4 rounded-2xl bg-white dark:bg-[#00243A]/85 border border-sky-200/90 dark:border-[#00B4C7]/20 shadow-xs flex items-center justify-between">
          <div>
            <p className="text-xs font-bold text-slate-500 dark:text-slate-300">
              {isEn ? 'Closed' : 'أزمات مغلقة'}
            </p>
            <p className="text-2xl font-black text-emerald-600 dark:text-emerald-400 tabular-nums mt-1">
              {stats.closed}
            </p>
            {stats.avgDowntimeLabel && (
              <p className="text-[11px] font-bold text-slate-500 dark:text-slate-300 mt-0.5 tabular-nums">
                {isEn ? `Avg downtime: ${stats.avgDowntimeLabel}` : `متوسط التعطل: ${stats.avgDowntimeLabel}`}
              </p>
            )}
          </div>
          <div className="w-10 h-10 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
            <CheckCircle2 className="w-5 h-5" />
          </div>
        </div>

        <div className="p-4 rounded-2xl bg-white dark:bg-[#00243A]/85 border border-sky-200/90 dark:border-[#00B4C7]/20 shadow-xs flex items-center justify-between">
          <div>
            <p className="text-xs font-bold text-slate-500 dark:text-slate-300">
              {isEn ? 'Systems Affected' : 'الأنظمة المتأثرة'}
            </p>
            <p className="text-2xl font-black text-amber-600 dark:text-amber-400 tabular-nums mt-1">
              {stats.systemsCount}
            </p>
          </div>
          <div className="w-10 h-10 rounded-xl bg-amber-50 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400 flex items-center justify-center">
            <Server className="w-5 h-5" />
          </div>
        </div>
      </div>

      {/* Filters & Search Toolbar */}
      <div className="rounded-2xl bg-white dark:bg-[#00243A]/85 border border-sky-200 dark:border-[#00B4C7]/20 p-3.5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5 flex-1 min-w-[240px]">
          <div className="relative flex-1 min-w-[220px] max-w-md">
            <Search className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={
                isEn
                  ? 'Search system, impact, root cause, owner, sender...'
                  : 'بحث بالنظام، التأثير، السبب الجذري، المالك، أو المرسل...'
              }
              className="w-full bg-slate-50 dark:bg-[#001D2F] border border-slate-200 dark:border-[#00B4C7]/25 rounded-xl pr-9 pl-3 py-2 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-sky-500"
            />
          </div>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="bg-slate-50 dark:bg-[#001D2F] border border-slate-200 dark:border-[#00B4C7]/25 rounded-xl px-3 py-2 text-xs font-bold text-slate-700 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-sky-500 cursor-pointer"
          >
            <option value="ALL">{isEn ? 'All Statuses' : 'جميع الحالات'}</option>
            {statusOptions.map((st) => (
              <option key={st} value={st}>
                {st}
              </option>
            ))}
          </select>

          <select
            value={systemFilter}
            onChange={(e) => setSystemFilter(e.target.value)}
            className="bg-slate-50 dark:bg-[#001D2F] border border-slate-200 dark:border-[#00B4C7]/25 rounded-xl px-3 py-2 text-xs font-bold text-slate-700 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-sky-500 cursor-pointer"
          >
            <option value="ALL">{isEn ? 'All Systems' : 'كل الأنظمة'}</option>
            {stats.systemsList.map((sys) => (
              <option key={sys} value={sys}>
                {sys}
              </option>
            ))}
          </select>
        </div>

        <div className="flex items-center gap-1 p-1 rounded-xl bg-sky-50 dark:bg-[#001D2F] border border-sky-200 dark:border-[#00B4C7]/20">
          <button
            type="button"
            onClick={() => setViewMode('cards')}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 transition cursor-pointer ${
              viewMode === 'cards'
                ? 'bg-sky-600 text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-300 hover:text-sky-700'
            }`}
          >
            <LayoutGrid className="w-3.5 h-3.5" />
            <span>{isEn ? 'Cards' : 'بطاقات تفصيلية'}</span>
          </button>
          <button
            type="button"
            onClick={() => setViewMode('table')}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 transition cursor-pointer ${
              viewMode === 'table'
                ? 'bg-sky-600 text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-300 hover:text-sky-700'
            }`}
          >
            <TableIcon className="w-3.5 h-3.5" />
            <span>{isEn ? 'Table' : 'جدول منظم'}</span>
          </button>
        </div>
      </div>

      {/* Empty State */}
      {filteredIncidents.length === 0 ? (
        <div className="rounded-2xl bg-white dark:bg-[#00243A]/85 border border-sky-200 dark:border-[#00B4C7]/20 p-10 text-center space-y-3">
          <div className="w-12 h-12 rounded-2xl bg-sky-100 dark:bg-[#002B43] text-sky-600 dark:text-[#38DFF2] mx-auto flex items-center justify-center">
            <ShieldAlert className="w-6 h-6" />
          </div>
          <h3 className="text-sm font-black text-slate-900 dark:text-white">
            {isEn ? 'No matching crisis records' : 'لا توجد سجلات أزمات مطابقة'}
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
            {isEn
              ? 'Upload an incident screenshot or add a new Crisis Management record to get started.'
              : 'يمكنك رفع صورة رسالة الأزمة لتوزيع الحقول تلقائياً أو إضافة سجل أزمة جديد يدوياً.'}
          </p>
          <div className="flex justify-center gap-2 pt-1">
            <button
              type="button"
              onClick={() => openNewModal('image')}
              className="px-4 py-2 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-bold transition cursor-pointer"
            >
              {isEn ? 'Upload Screenshot' : 'رفع صورة واستخراج البيانات'}
            </button>
          </div>
        </div>
      ) : viewMode === 'cards' ? (
        /* Structured Incident Cards View */
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {filteredIncidents.map((inc) => {
            const sev = getSeverityAccent(inc.sender);
            const st = getStatusStyle(inc.status);
            const cardIsClosed = isCrisisClosedStatus(inc.status);
            const duration = cardIsClosed
              ? computeCrisisDuration(inc.startTime, inc.closureTime, isEn)
              : null;
            const liveDuration = !cardIsClosed
              ? computeLiveOutageDuration(inc.startTime, nowMs, isEn)
              : null;

            return (
              <div
                key={inc.id}
                className="rounded-2xl bg-white dark:bg-[#00243A]/90 border border-sky-200 dark:border-[#00B4C7]/25 shadow-sm hover:shadow-md transition-all overflow-hidden flex flex-col justify-between"
              >
                {/* Top Severity Accent Strip */}
                <div className={`h-1.5 w-full ${sev.bar}`} />

                <div className="p-4 sm:p-5 space-y-4 flex-1">
                  {/* Card Header: System Affected & Sender + Status */}
                  <div className="flex flex-wrap items-start justify-between gap-2 pb-3 border-b border-slate-100 dark:border-[#00B4C7]/15">
                    <div className="min-w-0 space-y-1">
                      <div className="flex items-center gap-2 text-[11px] font-bold text-slate-500 dark:text-slate-400">
                        <span className="font-mono text-sky-700 dark:text-[#38DFF2]">{inc.id}</span>
                        <span aria-hidden="true">·</span>
                        <span className="flex items-center gap-1">
                          <Server className="w-3.5 h-3.5 text-sky-600 dark:text-[#00B4C7]" />
                          <span className="text-slate-900 dark:text-white font-black text-sm" dir="auto">
                            {inc.systemAffected || '—'}
                          </span>
                        </span>
                      </div>
                      <p className={`text-xs font-extrabold flex items-center gap-1.5 ${sev.text}`} dir="ltr">
                        <span className={`w-2 h-2 rounded-full shrink-0 ${sev.dot}`} />
                        <span>Sender: {inc.sender || '—'}</span>
                      </p>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleQuickToggleStatus(inc)}
                        title={isEn ? 'Click to toggle Open / Closed' : 'انقر لتبديل الحالة بين Open و Closed'}
                        className={`px-3 py-1 rounded-lg border text-xs font-extrabold flex items-center gap-1.5 transition cursor-pointer ${st.surface} ${st.text}`}
                      >
                        <span className={`w-2 h-2 rounded-full ${st.dot}`} />
                        <span>{inc.status || 'Open'}</span>
                      </button>
                    </div>
                  </div>

                  {/* Structured Crisis Fields Grid */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                    <div className="p-2.5 rounded-xl bg-sky-50/70 dark:bg-[#001D2F]/80 border border-sky-100 dark:border-[#00B4C7]/15">
                      <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400 flex items-center gap-1 mb-0.5">
                        <Clock className="w-3 h-3 text-sky-600 dark:text-[#00B4C7]" />
                        Start Time
                      </span>
                      <span className="font-mono font-bold text-slate-900 dark:text-white block" dir="ltr">
                        {inc.startTime || '—'}
                      </span>
                    </div>

                    <div className="p-2.5 rounded-xl bg-sky-50/70 dark:bg-[#001D2F]/80 border border-sky-100 dark:border-[#00B4C7]/15">
                      <div className="flex items-center justify-between mb-0.5">
                        <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400 flex items-center gap-1">
                          <CheckCircle2 className={`w-3 h-3 ${cardIsClosed ? 'text-emerald-600 dark:text-emerald-400' : 'text-slate-400'}`} />
                          Closure Time
                        </span>
                      </div>
                      {cardIsClosed ? (
                        <div className="space-y-0.5">
                          <span className="font-mono font-bold text-slate-900 dark:text-white block" dir="ltr">
                            {inc.closureTime || '—'}
                          </span>
                          {inc.closedBy && (
                            <span className="text-[11px] font-bold text-emerald-700 dark:text-emerald-300 block">
                              {isEn ? `Closed by: ${inc.closedBy}` : `أُغلقت بواسطة: ${inc.closedBy}`}
                            </span>
                          )}
                        </div>
                      ) : (
                        <span className="text-xs font-bold text-slate-400 dark:text-slate-500 block">
                          {isEn ? '— (Still Open)' : '— (مفتوحة الآن)'}
                        </span>
                      )}
                    </div>

                    {/* Dedicated Service Downtime Duration Banner */}
                    {(duration || liveDuration) && (
                      <div
                        className={`sm:col-span-2 px-3 py-2 rounded-xl border flex flex-wrap items-center justify-between gap-2 ${
                          cardIsClosed
                            ? 'bg-emerald-50/85 dark:bg-emerald-950/35 border-emerald-200 dark:border-emerald-500/35'
                            : 'bg-amber-50/85 dark:bg-amber-950/35 border-amber-200 dark:border-amber-500/35'
                        }`}
                      >
                        <span
                          className={`text-[11px] font-bold flex items-center gap-1.5 ${
                            cardIsClosed
                              ? 'text-emerald-800 dark:text-emerald-300'
                              : 'text-amber-800 dark:text-amber-300'
                          }`}
                        >
                          <Clock className="w-3.5 h-3.5 shrink-0" />
                          <span>
                            {cardIsClosed
                              ? isEn
                                ? 'Service Downtime Duration'
                                : 'مدة تعطل الخدمة'
                              : isEn
                              ? 'Ongoing Outage Duration'
                              : 'مدة التعطل المستمرة الآن'}
                          </span>
                        </span>
                        <span
                          className={`text-xs font-black tabular-nums ${
                            cardIsClosed
                              ? 'text-emerald-700 dark:text-emerald-200'
                              : 'text-amber-700 dark:text-amber-200'
                          }`}
                        >
                          {cardIsClosed ? duration : liveDuration}
                        </span>
                      </div>
                    )}

                    <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-[#001D2F]/70 border border-slate-200/80 dark:border-[#00B4C7]/15">
                      <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400 flex items-center gap-1 mb-0.5">
                        <AlertTriangle className="w-3 h-3 text-amber-500" />
                        Impact
                      </span>
                      <span className="font-bold text-slate-900 dark:text-white block" dir="auto">
                        {inc.impact || '—'}
                      </span>
                    </div>

                    <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-[#001D2F]/70 border border-slate-200/80 dark:border-[#00B4C7]/15">
                      <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400 flex items-center gap-1 mb-0.5">
                        <User className="w-3 h-3 text-sky-600 dark:text-[#00B4C7]" />
                        Owner
                      </span>
                      <span className="font-bold text-slate-900 dark:text-white block" dir="auto">
                        {inc.owner || '—'}
                      </span>
                    </div>
                  </div>

                  {/* Description & Root Cause */}
                  <div className="space-y-2.5 text-xs">
                    <div className="p-3 rounded-xl bg-slate-50/90 dark:bg-[#001D2F]/70 border border-slate-200/70 dark:border-[#00B4C7]/15">
                      <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400 flex items-center gap-1 mb-1">
                        <FileText className="w-3 h-3 text-sky-600 dark:text-[#00B4C7]" />
                        Description
                      </span>
                      <p className="text-slate-800 dark:text-slate-100 leading-relaxed font-medium" dir="auto">
                        {inc.description || '—'}
                      </p>
                    </div>

                    <div className="p-3 rounded-xl bg-amber-50/60 dark:bg-amber-950/25 border border-amber-200/70 dark:border-amber-500/20">
                      <span className="text-[11px] font-bold text-amber-800 dark:text-amber-300 flex items-center gap-1 mb-1">
                        <Wrench className="w-3 h-3" />
                        Root cause
                      </span>
                      <p className="text-slate-800 dark:text-slate-100 leading-relaxed font-semibold" dir="auto">
                        {inc.rootCause || '—'}
                      </p>
                    </div>
                  </div>
                </div>

                {/* Card Footer Actions */}
                <div className="px-4 py-2.5 bg-sky-50/60 dark:bg-[#001B2E]/90 border-t border-sky-100 dark:border-[#00B4C7]/15 flex items-center justify-between gap-2 text-xs">
                  <button
                    type="button"
                    onClick={() => handleCopyFormatted(inc)}
                    className="px-3 py-1.5 rounded-lg bg-white hover:bg-sky-100 text-sky-700 border border-sky-200 dark:bg-[#002B43] dark:hover:bg-[#003452] dark:text-[#38DFF2] dark:border-[#00B4C7]/30 font-bold flex items-center gap-1.5 transition cursor-pointer"
                  >
                    {copiedId === inc.id ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-emerald-500" />
                        <span>{isEn ? 'Copied!' : 'تم النسخ'}</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" />
                        <span>{isEn ? 'Copy Report' : 'نسخ التقرير'}</span>
                      </>
                    )}
                  </button>

                  <div className="flex items-center gap-1.5">
                    {!isCrisisClosedStatus(inc.status) && (
                      <button
                        type="button"
                        onClick={() => handleOpenWarRoomForIncident(inc)}
                        className="px-2.5 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white font-black flex items-center gap-1 transition cursor-pointer"
                        title={isEn ? 'Launch Auto War-Room for this crisis' : 'إطلاق غرفة عمليات تلقائية لهذه الأزمة'}
                      >
                        <Radio className="w-3.5 h-3.5" />
                        <span>{isEn ? 'War-Room' : 'غرفة عمليات'}</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => openEditModal(inc)}
                      className="px-2.5 py-1.5 rounded-lg bg-white hover:bg-slate-100 text-slate-700 border border-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 dark:text-slate-200 dark:border-slate-700 font-bold flex items-center gap-1 transition cursor-pointer"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                      <span>{isEn ? 'Edit' : 'تعديل'}</span>
                    </button>

                    {confirmDeleteId === inc.id ? (
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => {
                            onDeleteIncident(inc.id);
                            setConfirmDeleteId(null);
                          }}
                          className="px-2.5 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white font-bold transition cursor-pointer"
                        >
                          {isEn ? 'Confirm' : 'تأكيد الحذف'}
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="px-2 py-1.5 rounded-lg bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200 font-bold cursor-pointer"
                        >
                          {isEn ? 'Cancel' : 'إلغاء'}
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(inc.id)}
                        className="p-1.5 rounded-lg bg-white hover:bg-rose-50 text-rose-600 border border-slate-200 hover:border-rose-200 dark:bg-slate-800 dark:hover:bg-rose-950/60 dark:text-rose-400 dark:border-slate-700 transition cursor-pointer"
                        title={isEn ? 'Delete incident' : 'حذف السجل'}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        /* Structured Table View */
        <div className="rounded-2xl bg-white dark:bg-[#00243A]/90 border border-sky-200 dark:border-[#00B4C7]/25 shadow-sm overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-right text-xs border-collapse">
              <thead>
                <tr className="bg-sky-50/90 dark:bg-[#001B2E] border-b border-sky-200 dark:border-[#00B4C7]/20 text-slate-700 dark:text-slate-200 font-extrabold">
                  <th className="p-3 whitespace-nowrap">Sender</th>
                  <th className="p-3 whitespace-nowrap">System Affected</th>
                  <th className="p-3 whitespace-nowrap">Start Time</th>
                  <th className="p-3 whitespace-nowrap">Closure Time</th>
                  <th className="p-3 whitespace-nowrap">{isEn ? 'Downtime' : 'مدة العطل'}</th>
                  <th className="p-3 whitespace-nowrap">Impact</th>
                  <th className="p-3 min-w-[220px]">Description</th>
                  <th className="p-3 min-w-[180px]">Root cause</th>
                  <th className="p-3 whitespace-nowrap">Owner</th>
                  <th className="p-3 whitespace-nowrap">Status</th>
                  <th className="p-3 whitespace-nowrap">Closed By</th>
                  <th className="p-3 whitespace-nowrap text-center">{isEn ? 'Actions' : 'إجراءات'}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-[#00B4C7]/15">
                {filteredIncidents.map((inc) => {
                  const st = getStatusStyle(inc.status);
                  const rowIsClosed = isCrisisClosedStatus(inc.status);
                  const rowDuration = rowIsClosed
                    ? computeCrisisDuration(inc.startTime, inc.closureTime, isEn)
                    : computeLiveOutageDuration(inc.startTime, nowMs, isEn);
                  return (
                    <tr key={inc.id} className="hover:bg-sky-50/50 dark:hover:bg-[#002B43]/60 transition-colors">
                      <td className="p-3 font-bold text-slate-800 dark:text-slate-100 whitespace-nowrap" dir="ltr">
                        {inc.sender || '—'}
                      </td>
                      <td className="p-3 font-black text-sky-700 dark:text-[#38DFF2] whitespace-nowrap" dir="auto">
                        {inc.systemAffected || '—'}
                      </td>
                      <td className="p-3 font-mono text-slate-700 dark:text-slate-300 whitespace-nowrap" dir="ltr">
                        {inc.startTime || '—'}
                      </td>
                      <td className="p-3 font-mono text-slate-700 dark:text-slate-300 whitespace-nowrap" dir="ltr">
                        {rowIsClosed ? (inc.closureTime || '—') : '—'}
                      </td>
                      <td
                        className={`p-3 font-bold tabular-nums whitespace-nowrap ${
                          rowIsClosed
                            ? 'text-emerald-700 dark:text-emerald-300'
                            : 'text-amber-700 dark:text-amber-300'
                        }`}
                      >
                        {rowDuration ? (rowIsClosed ? rowDuration : `${rowDuration} (${isEn ? 'open' : 'مستمر'})`) : '—'}
                      </td>
                      <td className="p-3 font-semibold text-slate-800 dark:text-slate-200" dir="auto">
                        {inc.impact || '—'}
                      </td>
                      <td className="p-3 text-slate-700 dark:text-slate-200 leading-relaxed" dir="auto">
                        {inc.description || '—'}
                      </td>
                      <td className="p-3 text-slate-700 dark:text-slate-200 leading-relaxed" dir="auto">
                        {inc.rootCause || '—'}
                      </td>
                      <td className="p-3 font-bold text-slate-900 dark:text-white whitespace-nowrap" dir="auto">
                        {inc.owner || '—'}
                      </td>
                      <td className="p-3 whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => handleQuickToggleStatus(inc)}
                          className={`px-2.5 py-1 rounded-lg border text-[11px] font-extrabold inline-flex items-center gap-1.5 cursor-pointer ${st.surface} ${st.text}`}
                        >
                          <span className={`w-1.5 h-1.5 rounded-full ${st.dot}`} />
                          <span>{inc.status || 'Open'}</span>
                        </button>
                      </td>
                      <td className="p-3 font-bold text-emerald-700 dark:text-emerald-300 whitespace-nowrap" dir="auto">
                        {rowIsClosed ? (inc.closedBy || '—') : '—'}
                      </td>
                      <td className="p-3 whitespace-nowrap">
                        <div className="flex items-center justify-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleCopyFormatted(inc)}
                            className="p-1.5 rounded-lg hover:bg-sky-100 dark:hover:bg-[#003452] text-sky-600 dark:text-[#38DFF2] cursor-pointer"
                            title={isEn ? 'Copy Report' : 'نسخ التقرير'}
                          >
                            {copiedId === inc.id ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
                          </button>
                          <button
                            type="button"
                            onClick={() => openEditModal(inc)}
                            className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 cursor-pointer"
                            title={isEn ? 'Edit' : 'تعديل'}
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeleteIncident(inc.id)}
                            className="p-1.5 rounded-lg hover:bg-rose-50 dark:hover:bg-rose-950/60 text-rose-600 dark:text-rose-400 cursor-pointer"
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
        </div>
      )}

      {/* Add / Edit / Auto-Extract Modal */}
      {showModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 dark:bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4 overflow-y-auto">
          <div className="bg-white dark:bg-[#00243A] border border-sky-200 dark:border-[#00B4C7]/35 w-full max-w-3xl rounded-3xl shadow-2xl overflow-hidden my-auto animate-fadeIn">
            {/* Modal Header */}
            <div className="px-5 py-4 bg-gradient-to-r from-sky-600 to-cyan-600 dark:from-[#002B43] dark:to-[#001D2F] text-white flex items-center justify-between gap-3 border-b border-sky-500/30 dark:border-[#00B4C7]/25">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-white/15 flex items-center justify-center">
                  <ShieldAlert className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="text-sm sm:text-base font-black">
                    {editingIncident
                      ? isEn
                        ? `Edit Crisis Record (${editingIncident.id})`
                        : `تعديل سجل الأزمة (${editingIncident.id})`
                      : isEn
                      ? 'Add Crisis Record & Auto-Distribute Fields'
                      : 'إضافة أزمة جديدة وتوزيع البيانات تلقائياً'}
                  </h2>
                  <p className="text-[11px] text-sky-100 dark:text-slate-300">
                    {isEn
                      ? 'Upload a screenshot (or Ctrl+V paste) or paste raw text to populate all fields automatically.'
                      : 'ارفع صورة الرسالة (أو الصقها بـ Ctrl+V) أو الصق النص ليتم توزيع كل حقل في مكانه فوراً.'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowModal(false)}
                className="w-8 h-8 rounded-xl bg-white/15 hover:bg-white/25 flex items-center justify-center transition cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-5 max-h-[82vh] overflow-y-auto">
              {/* Smart Auto-Distributor Section (Image OCR or Raw Text Paste) */}
              {!editingIncident && (
                <div className="rounded-2xl bg-sky-50/70 dark:bg-[#001B2E]/90 border border-sky-200 dark:border-[#00B4C7]/25 p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-xs font-extrabold text-sky-800 dark:text-[#38DFF2]">
                      <Sparkles className="w-4 h-4" />
                      <span>
                        {isEn
                          ? 'Auto-Fill & Distribute from Screenshot or Text'
                          : 'الموزع الذكي: استخراج وتوزيع الحقول تلقائياً'}
                      </span>
                    </div>

                    <div className="flex items-center gap-1 p-1 rounded-xl bg-white dark:bg-[#00243A] border border-sky-200 dark:border-[#00B4C7]/25">
                      <button
                        type="button"
                        onClick={() => setExtractMode('image')}
                        className={`px-3 py-1 rounded-lg text-xs font-bold flex items-center gap-1.5 transition cursor-pointer ${
                          extractMode === 'image'
                            ? 'bg-sky-600 text-white'
                            : 'text-slate-600 dark:text-slate-300 hover:text-sky-700'
                        }`}
                      >
                        <ImageIcon className="w-3.5 h-3.5" />
                        <span>{isEn ? 'From Screenshot' : 'من صورة (Screenshot)'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setExtractMode('text')}
                        className={`px-3 py-1 rounded-lg text-xs font-bold flex items-center gap-1.5 transition cursor-pointer ${
                          extractMode === 'text'
                            ? 'bg-sky-600 text-white'
                            : 'text-slate-600 dark:text-slate-300 hover:text-sky-700'
                        }`}
                      >
                        <ClipboardPaste className="w-3.5 h-3.5" />
                        <span>{isEn ? 'From Text' : 'من نص منسوخ'}</span>
                      </button>
                    </div>
                  </div>

                  {extractMode === 'image' ? (
                    <div className="space-y-3">
                      <input
                        ref={fileInputRef}
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          if (file) handleExtractImageFile(file);
                          e.target.value = '';
                        }}
                      />

                      <div
                        onClick={() => fileInputRef.current?.click()}
                        onDragOver={(e) => {
                          e.preventDefault();
                          e.stopPropagation();
                        }}
                        onDrop={(e) => {
                          e.preventDefault();
                          e.stopPropagation();
                          const f = e.dataTransfer?.files?.[0];
                          if (f) handleExtractImageFile(f);
                        }}
                        className="rounded-xl border-2 border-dashed border-sky-300 dark:border-[#00B4C7]/45 bg-white dark:bg-[#00243A]/60 hover:bg-sky-50 dark:hover:bg-[#002B43]/70 p-4 text-center cursor-pointer transition flex flex-col sm:flex-row items-center justify-center gap-4"
                      >
                        {imagePreviewUrl ? (
                          <img
                            src={imagePreviewUrl}
                            alt="Crisis preview"
                            className="max-h-24 rounded-lg border border-sky-200 dark:border-[#00B4C7]/30 object-contain shrink-0"
                          />
                        ) : (
                          <div className="w-11 h-11 rounded-xl bg-sky-100 dark:bg-[#002B43] text-sky-600 dark:text-[#38DFF2] flex items-center justify-center shrink-0">
                            {isExtractingImage ? (
                              <Loader2 className="w-5 h-5 animate-spin" />
                            ) : (
                              <UploadCloud className="w-5 h-5" />
                            )}
                          </div>
                        )}
                        <div className="text-right space-y-1">
                          <p className="text-xs font-extrabold text-slate-900 dark:text-white">
                            {isExtractingImage
                              ? isEn
                                ? 'Reading screenshot & distributing all fields...'
                                : 'جاري قراءة الصورة وتوزيع البيانات في الحقول...'
                              : isEn
                              ? 'Click to upload, drag & drop, or press Ctrl+V to paste screenshot'
                              : 'اضغط لاختيار صورة، اسحبها هنا، أو الصقها مباشرة بـ Ctrl+V'}
                          </p>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400">
                            {isEn
                              ? 'Supports WhatsApp / Teams crisis alerts (Sender, System Affected, Times, Impact, Description, Root cause, Owner, Status)'
                              : 'يدعم لقطات شاشة رسائل الأزمات ويوزع الحقول التسعة بالكامل بدقة.'}
                          </p>
                        </div>
                      </div>
                    </div>
                  ) : (
                    <div className="space-y-2">
                      <textarea
                        rows={4}
                        dir="ltr"
                        value={rawPasteText}
                        onChange={(e) => setRawPasteText(e.target.value)}
                        placeholder={`Sender: Tech-IM \\ Severity 3 Yellow \\ Green.\nSystem Affected: E-Payment.\nStart Time: 10/12/2026 03:10 AM.\nClosure Time: 10/12/2026 03:40 AM.\nImpact: Middle Egypt Electricity Prepaid.\nDescription: Customers are facing issues while trying to recharge their Electricity cards.\nRoot cause: Due to an issue from biller side.\nOwner: Sahl.\nStatus: Closed.`}
                        className="w-full rounded-xl bg-white dark:bg-[#00243A] border border-sky-200 dark:border-[#00B4C7]/30 p-3 text-xs font-mono text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-sky-500"
                      />
                      <div className="flex justify-end">
                        <button
                          type="button"
                          onClick={handleParsePastedText}
                          className="px-4 py-1.5 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-bold transition cursor-pointer flex items-center gap-1.5"
                        >
                          <Sparkles className="w-3.5 h-3.5" />
                          <span>{isEn ? 'Distribute Text Fields Now' : 'توزيع النص في الحقول الآن'}</span>
                        </button>
                      </div>
                    </div>
                  )}

                  {extractErrorMsg && (
                    <div className="p-2.5 rounded-xl bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-500/35 text-rose-700 dark:text-rose-300 text-xs font-bold">
                      {extractErrorMsg}
                    </div>
                  )}
                  {extractSuccessMsg && (
                    <div className="p-2.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-500/35 text-emerald-700 dark:text-emerald-300 text-xs font-bold flex items-center gap-2">
                      <CheckCircle2 className="w-4 h-4 shrink-0" />
                      <span>{extractSuccessMsg}</span>
                    </div>
                  )}
                </div>
              )}

              {/* Structured Form Inputs */}
              <form onSubmit={handleSaveForm} className="space-y-4">
                {formError && (
                  <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-500/35 text-rose-700 dark:text-rose-300 text-xs font-bold">
                    {formError}
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 text-xs">
                  <div>
                    <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1">
                      Sender
                    </label>
                    <input
                      type="text"
                      dir="auto"
                      value={formData.sender}
                      onChange={(e) => setFormData({ ...formData, sender: e.target.value })}
                      placeholder="Tech-IM \ Severity 3 Yellow \ Green."
                      className="w-full rounded-xl bg-slate-50 dark:bg-[#001D2F] border border-slate-200 dark:border-[#00B4C7]/25 px-3 py-2 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-sky-500"
                    />
                  </div>

                  <div>
                    <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1">
                      System Affected
                    </label>
                    <input
                      type="text"
                      dir="auto"
                      value={formData.systemAffected}
                      onChange={(e) => setFormData({ ...formData, systemAffected: e.target.value })}
                      placeholder="E-Payment"
                      className="w-full rounded-xl bg-slate-50 dark:bg-[#001D2F] border border-slate-200 dark:border-[#00B4C7]/25 px-3 py-2 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-sky-500"
                    />
                  </div>

                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label className="font-bold text-slate-700 dark:text-slate-200">
                        Start Time
                      </label>
                      <button
                        type="button"
                        onClick={() => {
                          setFormData({ ...formData, startTime: formatCurrentCrisisDateTime() });
                        }}
                        className="text-[10px] font-bold text-sky-600 dark:text-[#38DFF2] hover:underline cursor-pointer"
                      >
                        {isEn ? 'Set Now' : 'الآن'}
                      </button>
                    </div>
                    <input
                      type="datetime-local"
                      dir="ltr"
                      value={toDateTimeLocalInput(formData.startTime)}
                      onChange={(e) => {
                        setFormData({ ...formData, startTime: fromDateTimeLocalInput(e.target.value) });
                      }}
                      onClick={(e) => {
                        try {
                          (e.currentTarget as HTMLInputElement & { showPicker?: () => void }).showPicker?.();
                        } catch {}
                      }}
                      className="w-full rounded-xl bg-slate-50 dark:bg-[#001D2F] border border-slate-200 dark:border-[#00B4C7]/25 px-3 py-2 font-mono text-slate-900 dark:text-white [color-scheme:light] dark:[color-scheme:dark] cursor-pointer focus:outline-none focus:ring-2 focus:ring-sky-500"
                    />
                  </div>

                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label className="font-bold text-slate-700 dark:text-slate-200">
                        Closure Time
                      </label>
                      {isCrisisClosedStatus(formData.status) ? (
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              setFormData({
                                ...formData,
                                closureTime: formatCurrentCrisisDateTime(),
                                closedBy: formData.closedBy?.trim() || currentUser.name,
                              });
                            }}
                            className="text-[10px] font-bold text-sky-600 dark:text-[#38DFF2] hover:underline cursor-pointer"
                          >
                            {isEn ? 'Set Now' : 'الآن'}
                          </button>
                        </div>
                      ) : (
                        <span className="text-[10px] font-semibold text-slate-400 dark:text-slate-400">
                          {isEn ? 'Auto-set when Closed' : 'يُسجل تلقائياً عند Closed'}
                        </span>
                      )}
                    </div>
                    <input
                      type="datetime-local"
                      dir="ltr"
                      disabled={!isCrisisClosedStatus(formData.status)}
                      value={isCrisisClosedStatus(formData.status) ? toDateTimeLocalInput(formData.closureTime) : ''}
                      onChange={(e) => {
                        setFormData({ ...formData, closureTime: fromDateTimeLocalInput(e.target.value) });
                      }}
                      onClick={(e) => {
                        if (!isCrisisClosedStatus(formData.status)) return;
                        try {
                          (e.currentTarget as HTMLInputElement & { showPicker?: () => void }).showPicker?.();
                        } catch {}
                      }}
                      className={`w-full rounded-xl border px-3 py-2 font-mono [color-scheme:light] dark:[color-scheme:dark] focus:outline-none ${
                        isCrisisClosedStatus(formData.status)
                          ? 'bg-slate-50 dark:bg-[#001D2F] border-slate-200 dark:border-[#00B4C7]/25 text-slate-900 dark:text-white cursor-pointer focus:ring-2 focus:ring-sky-500'
                          : 'bg-slate-100/80 dark:bg-[#001624] border-slate-200/70 dark:border-slate-700/60 text-slate-400 dark:text-slate-500 cursor-not-allowed opacity-70'
                      }`}
                    />
                  </div>

                  <div>
                    <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1">
                      Impact
                    </label>
                    <input
                      type="text"
                      dir="auto"
                      value={formData.impact}
                      onChange={(e) => setFormData({ ...formData, impact: e.target.value })}
                      placeholder="Middle Egypt Electricity Prepaid."
                      className="w-full rounded-xl bg-slate-50 dark:bg-[#001D2F] border border-slate-200 dark:border-[#00B4C7]/25 px-3 py-2 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-sky-500"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-2.5">
                    <div>
                      <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1">
                        Owner
                      </label>
                      <input
                        type="text"
                        dir="auto"
                        value={formData.owner}
                        onChange={(e) => setFormData({ ...formData, owner: e.target.value })}
                        placeholder="Sahl"
                        className="w-full rounded-xl bg-slate-50 dark:bg-[#001D2F] border border-slate-200 dark:border-[#00B4C7]/25 px-3 py-2 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-sky-500"
                      />
                    </div>

                    <div>
                      <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1">
                        Status
                      </label>
                      <select
                        dir="ltr"
                        value={formData.status}
                        onChange={(e) => handleStatusChange(e.target.value)}
                        className="w-full rounded-xl bg-slate-50 dark:bg-[#001D2F] border border-slate-200 dark:border-[#00B4C7]/25 px-3 py-2 font-bold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-sky-500 cursor-pointer"
                      >
                        <option value="Open">Open</option>
                        <option value="Investigating">Investigating</option>
                        <option value="Monitoring">Monitoring</option>
                        <option value="Closed">Closed</option>
                        {!['Open', 'Investigating', 'Monitoring', 'Closed'].includes(formData.status) && formData.status && (
                          <option value={formData.status}>{formData.status}</option>
                        )}
                      </select>
                    </div>
                  </div>

                  {isCrisisClosedStatus(formData.status) && (() => {
                    const modalDuration = computeCrisisDuration(formData.startTime, formData.closureTime, isEn);
                    const startMs = parseCrisisDateTime(formData.startTime);
                    const closeMs = parseCrisisDateTime(formData.closureTime);
                    const isReversed = startMs !== null && closeMs !== null && closeMs < startMs;
                    return (
                      <div
                        className={`sm:col-span-2 p-3 rounded-xl border flex flex-wrap items-center justify-between gap-2 ${
                          isReversed
                            ? 'bg-rose-50/85 dark:bg-rose-950/35 border-rose-200 dark:border-rose-500/35'
                            : 'bg-emerald-50/80 dark:bg-emerald-950/35 border-emerald-200 dark:border-emerald-500/30'
                        }`}
                      >
                        <div className="flex flex-wrap items-center gap-2 text-xs font-bold text-emerald-800 dark:text-emerald-300">
                          <CheckCircle2 className={`w-4 h-4 shrink-0 ${isReversed ? 'text-rose-500' : ''}`} />
                          <span className={isReversed ? 'text-rose-700 dark:text-rose-300' : ''}>
                            {isReversed
                              ? isEn
                                ? 'Closure Time is earlier than Start Time'
                                : 'وقت الإغلاق أسبق من وقت بداية المشكلة'
                              : isEn
                              ? 'Closed By:'
                              : 'تم إغلاق الأزمة بواسطة:'}
                          </span>
                          {!isReversed && (
                            <span className="font-black text-slate-900 dark:text-white">
                              {formData.closedBy || currentUser.name}
                            </span>
                          )}
                        </div>
                        <div className="flex flex-wrap items-center gap-3 text-[11px] font-bold">
                          {modalDuration && !isReversed && (
                            <span className="text-emerald-800 dark:text-emerald-200 tabular-nums flex items-center gap-1">
                              <Clock className="w-3.5 h-3.5" />
                              <span>
                                {isEn ? `Downtime: ${modalDuration}` : `مدة تعطل الخدمة: ${modalDuration}`}
                              </span>
                            </span>
                          )}
                          <span className="font-mono text-emerald-700 dark:text-emerald-300" dir="ltr">
                            {formData.closureTime}
                          </span>
                        </div>
                      </div>
                    );
                  })()}
                </div>

                <div className="space-y-3 text-xs">
                  <div>
                    <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1">
                      Description
                    </label>
                    <textarea
                      rows={2}
                      dir="auto"
                      value={formData.description}
                      onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                      placeholder="Customers are facing issues while trying to recharge their Electricity cards."
                      className="w-full rounded-xl bg-slate-50 dark:bg-[#001D2F] border border-slate-200 dark:border-[#00B4C7]/25 px-3 py-2 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-sky-500"
                    />
                  </div>

                  <div>
                    <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1">
                      Root cause
                    </label>
                    <textarea
                      rows={2}
                      dir="auto"
                      value={formData.rootCause}
                      onChange={(e) => setFormData({ ...formData, rootCause: e.target.value })}
                      placeholder="Due to an issue from biller side."
                      className="w-full rounded-xl bg-slate-50 dark:bg-[#001D2F] border border-slate-200 dark:border-[#00B4C7]/25 px-3 py-2 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-sky-500"
                    />
                  </div>
                </div>

                <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100 dark:border-[#00B4C7]/15">
                  <button
                    type="button"
                    onClick={() => setShowModal(false)}
                    className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold transition cursor-pointer"
                  >
                    {isEn ? 'Cancel' : 'إلغاء'}
                  </button>
                  <button
                    type="submit"
                    disabled={isExtractingImage}
                    className="px-5 py-2 rounded-xl bg-gradient-to-r from-sky-600 to-cyan-600 hover:from-sky-500 hover:to-cyan-500 text-white text-xs font-extrabold shadow-sm transition cursor-pointer disabled:opacity-60"
                  >
                    {editingIncident
                      ? isEn
                        ? 'Save Changes'
                        : 'حفظ التعديلات'
                      : isEn
                      ? 'Save Crisis Record'
                      : 'حفظ وإضافة للسجل'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

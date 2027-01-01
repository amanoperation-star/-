import React, { useState, useEffect } from 'react';
import { showToast } from '../utils/toast';
import { 
  X, 
  Printer, 
  Clock, 
  Play, 
  Pause, 
  Star, 
  Send, 
  Paperclip, 
  Tag as TagIcon, 
  CheckCircle2, 
  MessageSquare, 
  History,
  FileText,
  User,
  GitMerge,
  ArrowLeft,
  ExternalLink,
  Phone,
  Globe,
  Building,
  Mail,
  Sparkles,
  Link2,
  Video,
  Server,
  Plus,
  Save,
  Compass,
  ShieldAlert
} from 'lucide-react';
import { Issue, AppUser } from '../types';
import { formatSecondsToHMS, isTicketSlaBreached, getRemainingTimeFormatted, generateExternalTicketRef, calculateEffectiveWorkTime } from '../utils/sla';
import { PriorityBadge, StatusBadge } from './Badges';
import { CircularSlaGauge } from './CircularSlaGauge';
import { collisionManager, useTicketCollision } from '../utils/collisionDetector';
import { CollisionAlertBanner } from './CollisionAlertBanner';
import { WhatsAppChatModal } from './WhatsAppChatModal';
import { uploadAttachmentToSupabaseStorage } from '../utils/cloudSyncLog';
import { SmartKbSuggestionsPanel } from './SmartKbSuggestionsPanel';

interface DetailsModalProps {
  isOpen: boolean;
  onClose: () => void;
  issue: Issue | null;
  currentUser: AppUser;
  cannedResponses: string[];
  onToggleTimer: (issue: Issue) => void;
  onStartTimer?: (issue: Issue) => void;
  onPauseTimer?: (issue: Issue) => void;
  onUpdateCsat: (issueId: string, rating: number) => void;
  onAddComment: (issueId: string, commentText: string, attachment?: { name: string; url: string }) => void;
  onOpenCustomerProfile?: (clientName: string) => void;
  onOpenMergeModal?: (ticketId: string) => void;
  onNavigateToTicket?: (ticketId: string) => void;
  onUpdatePhone?: (issueId: string, phone: string) => void;
  onUpdateIssue?: (issueId: string, updates: Partial<Issue>) => void;
  issues?: Issue[];
  onLaunchGoogleMeet?: (preset: {
    linkedType: 'issue';
    linkedRefId: string;
    linkedLabel: string;
    suggestedTitle: string;
  }) => void;
}

export const DetailsModal: React.FC<DetailsModalProps> = ({
  isOpen,
  onClose,
  issue,
  currentUser,
  cannedResponses,
  onToggleTimer,
  onStartTimer,
  onPauseTimer,
  onUpdateCsat,
  onAddComment,
  onOpenCustomerProfile,
  onOpenMergeModal,
  onNavigateToTicket,
  onUpdatePhone,
  onUpdateIssue,
  issues = [],
  onLaunchGoogleMeet,
}) => {
  const [commentInput, setCommentInput] = useState('');
  const [tempCommentAttachment, setTempCommentAttachment] = useState<{ name: string; url: string } | undefined>(undefined);
  const [showWhatsAppModal, setShowWhatsAppModal] = useState(false);
  const [copiedRef, setCopiedRef] = useState(false);
  const [showVendorNoteInput, setShowVendorNoteInput] = useState(false);
  const [vendorNoteText, setVendorNoteText] = useState('');

  // Structured Operational Tracking fields (Service/System, Next Step, RC Owner, Department, Root Cause, Last Action)
  const [serviceSystemInput, setServiceSystemInput] = useState('');
  const [nextStepInput, setNextStepInput] = useState('');
  const [rcOwnerInput, setRcOwnerInput] = useState('');
  const [rcDepartmentInput, setRcDepartmentInput] = useState('');
  const [rootCauseInput, setRootCauseInput] = useState('');
  const [lastActionInput, setLastActionInput] = useState('');
  const [actionNotesInput, setActionNotesInput] = useState('');
  const [showActionUpdateBox, setShowActionUpdateBox] = useState(true);
  const [savingMeta, setSavingMeta] = useState(false);

  // Hydrate structured fields from direct props OR latest matching timeline entries (so they persist across Supabase sync with zero SQL migrations)
  useEffect(() => {
    if (!isOpen || !issue) return;
    const tl = Array.isArray(issue.timeline) ? issue.timeline : [];
    const findLatestMeta = (prefix: string) => {
      for (let idx = 0; idx < tl.length; idx += 1) {
        const ev = tl[idx];
        if (ev?.title === prefix && ev.details) {
          return ev.details === 'غير محدد' ? '' : ev.details;
        }
      }
      return '';
    };
    setServiceSystemInput(issue.serviceSystem || findLatestMeta('تحديد الخدمة / النظام') || '');
    setNextStepInput(issue.nextStep || findLatestMeta('تحديث الخطوة القادمة') || '');
    setRcOwnerInput(
      issue.rcOwner ||
        findLatestMeta('الإدارة المسؤولة (RC Owner)') ||
        findLatestMeta('مسؤول السبب الجذري (RC Owner)') ||
        ''
    );
    setRcDepartmentInput(issue.rcDepartment || findLatestMeta('القسم (Department)') || '');
    setRootCauseInput(issue.rootCause || findLatestMeta('السبب الجذري (Root Cause)') || '');
    setLastActionInput('');
    setActionNotesInput('');
  }, [isOpen, issue?.id, issue?.serviceSystem, issue?.nextStep, issue?.rcOwner, issue?.rcDepartment, issue?.rootCause]);

  // Collision detection hook
  const { otherViewers, hasCollision } = useTicketCollision(issue?.id, currentUser);

  // Notify team presence/collision that current user opened this ticket
  useEffect(() => {
    if (isOpen && issue) {
      collisionManager.notifyFocus(issue.id, issue.isWorkingNow ? 'working' : 'viewing', currentUser);
      return () => {
        collisionManager.notifyBlur(issue.id, currentUser);
 };
 }
 }, [isOpen, issue?.id, issue?.isWorkingNow, currentUser]);

  // Live 1-second stopwatch ticker to update elapsed time synchronously in real-time
  const [, setTimerTick] = useState(0);
  useEffect(() => {
    if (!isOpen || !issue?.isWorkingNow) return;
    const interval = setInterval(() => {
      setTimerTick((t) => (t + 1) % 1000000);
 }, 1000);
    return () => clearInterval(interval);
 }, [isOpen, issue?.isWorkingNow, issue?.timerStartedAt]);

  // Automatically guarantee timer starts as soon as ticket details modal opens
  useEffect(() => {
    if (isOpen && issue && issue.status !== 'Resolved' && issue.status !== 'Closed') {
      if (!issue.isWorkingNow) {
        if (onStartTimer) {
          onStartTimer(issue);
 } else {
          onToggleTimer(issue);
 }
 }
 }
 }, [isOpen, issue?.id]);

  if (!isOpen || !issue) return null;

  const isBreached = isTicketSlaBreached(issue.createdAt, issue.dueDate, issue.status);
  const remaining = getRemainingTimeFormatted(issue.dueDate, issue.status);

  const slaPercentage = (() => {
    if (issue.status === 'Resolved' || issue.status === 'Closed') {
      return isBreached ? 0 : 100;
 }
    try {
      const createdTime = new Date(issue.createdAt).getTime();
      const dueTime = new Date(issue.dueDate).getTime();
      const nowTime = Date.now();
      const totalAllowed = dueTime - createdTime;
      if (totalAllowed <= 0) return 0;
      const remainingTime = dueTime - nowTime;
      const pct = Math.round((remainingTime / totalAllowed) * 100);
      return Math.max(0, Math.min(100, pct));
 } catch {
      return 100;
 }
 })();

  const handlePrint = () => {
    window.print();
 };

  const handleSendComment = (e: React.FormEvent) => {
    e.preventDefault();
    if (!commentInput.trim() && !tempCommentAttachment) return;

    onAddComment(issue.id, commentInput.trim(), tempCommentAttachment);
    setCommentInput('');
    setTempCommentAttachment(undefined);
 };

  const handleSaveTrackingFields = () => {
    if (!onUpdateIssue) return;
    const cleanService = serviceSystemInput.trim();
    const cleanNext = nextStepInput.trim();
    const cleanRcOwner = rcOwnerInput.trim();
    const cleanRcDept = rcDepartmentInput.trim();
    const cleanRootCause = rootCauseInput.trim();
    const nowLabel = new Date().toLocaleString('ar-EG');
    const prevTimeline = Array.isArray(issue.timeline) ? issue.timeline : [];
    const newEvents: any[] = [];

    const findLatestMeta = (prefix: string) => {
      for (let idx = 0; idx < prevTimeline.length; idx += 1) {
        const ev = prevTimeline[idx];
        if (ev?.title === prefix && ev.details) {
          return ev.details === 'غير محدد' ? '' : ev.details;
        }
      }
      return '';
    };
    const prevService = issue.serviceSystem ?? findLatestMeta('تحديد الخدمة / النظام');
    const prevNext = issue.nextStep ?? findLatestMeta('تحديث الخطوة القادمة');
    const prevRcOwner =
      issue.rcOwner ??
      (findLatestMeta('الإدارة المسؤولة (RC Owner)') ||
        findLatestMeta('مسؤول السبب الجذري (RC Owner)'));
    const prevRcDept = issue.rcDepartment ?? findLatestMeta('القسم (Department)');
    const prevRootCause = issue.rootCause ?? findLatestMeta('السبب الجذري (Root Cause)');

    if (cleanService !== prevService) {
      newEvents.push({
        id: `ev-srv-${Date.now()}`,
        time: nowLabel,
        actor: currentUser.name,
        title: 'تحديد الخدمة / النظام',
        details: cleanService || 'غير محدد',
        type: 'status',
      });
    }
    if (cleanNext !== prevNext) {
      newEvents.push({
        id: `ev-nxt-${Date.now() + 1}`,
        time: nowLabel,
        actor: currentUser.name,
        title: 'تحديث الخطوة القادمة',
        details: cleanNext || 'غير محدد',
        type: 'status',
      });
    }
    if (cleanRcOwner !== prevRcOwner) {
      newEvents.push({
        id: `ev-rco-${Date.now() + 2}`,
        time: nowLabel,
        actor: currentUser.name,
        title: 'الإدارة المسؤولة (RC Owner)',
        details: cleanRcOwner || 'غير محدد',
        type: 'assign',
      });
    }
    if (cleanRcDept !== prevRcDept) {
      newEvents.push({
        id: `ev-rcd-${Date.now() + 3}`,
        time: nowLabel,
        actor: currentUser.name,
        title: 'القسم (Department)',
        details: cleanRcDept || 'غير محدد',
        type: 'status',
      });
    }
    if (cleanRootCause !== prevRootCause) {
      newEvents.push({
        id: `ev-rc-${Date.now() + 4}`,
        time: nowLabel,
        actor: currentUser.name,
        title: 'السبب الجذري (Root Cause)',
        details: cleanRootCause || 'غير محدد',
        type: 'status',
      });
    }

    setSavingMeta(true);
    onUpdateIssue(issue.id, {
      serviceSystem: cleanService || undefined,
      nextStep: cleanNext || undefined,
      rcOwner: cleanRcOwner || undefined,
      rcDepartment: cleanRcDept || undefined,
      rootCause: cleanRootCause || undefined,
      timeline: newEvents.length > 0 ? [...newEvents, ...prevTimeline] : prevTimeline,
    });
    setTimeout(() => setSavingMeta(false), 300);
    showToast('تم حفظ بيانات الخدمة والخطوة والسبب الجذري وتوثيقها في السجل.', 'success');
  };

  const handleSaveActionUpdate = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanAction = lastActionInput.trim();
    const cleanNotes = actionNotesInput.trim();
    if (!cleanAction && !cleanNotes) {
      showToast('اكتب آخر إجراء تم تنفيذه أو ملاحظات المتابعة أولاً.', 'info');
      return;
    }

    const nowIso = new Date().toISOString();
    const nowLabel = new Date().toLocaleString('ar-EG');
    const prevTimeline = Array.isArray(issue.timeline) ? issue.timeline : [];
    const prevComments = Array.isArray(issue.comments) ? issue.comments : [];

    const commentText = cleanAction && cleanNotes
      ? `📌 آخر إجراء: ${cleanAction}\n📝 ملاحظات: ${cleanNotes}`
      : cleanAction
      ? `📌 آخر إجراء: ${cleanAction}`
      : cleanNotes;

    if (onUpdateIssue) {
      const actionEvent = {
        id: `ev-act-${Date.now()}`,
        time: nowLabel,
        actor: currentUser.name,
        title: cleanAction ? `آخر إجراء: ${cleanAction}` : 'تحديث وملاحظات متابعة',
        details: cleanNotes || cleanAction,
        type: 'comment' as const,
      };
      const newComment = {
        id: `c-${Date.now()}`,
        user: currentUser.name,
        text: commentText,
        time: nowIso,
      };
      onUpdateIssue(issue.id, {
        serviceSystem: serviceSystemInput.trim() || undefined,
        nextStep: nextStepInput.trim() || undefined,
        rcOwner: rcOwnerInput.trim() || undefined,
        rcDepartment: rcDepartmentInput.trim() || undefined,
        rootCause: rootCauseInput.trim() || undefined,
        lastAction: cleanAction || issue.lastAction,
        lastActionAt: nowIso,
        comments: [...prevComments, newComment],
        timeline: [actionEvent, ...prevTimeline],
      });
    } else {
      onAddComment(issue.id, commentText);
    }

    setLastActionInput('');
    setActionNotesInput('');
    showToast('تم توثيق الإجراء والملاحظات في سجل التذكرة بنجاح.', 'success');
  };

  const handleCopyTicketLink = () => {
    try {
      const url = `${window.location.origin}${window.location.pathname}?ticket=${encodeURIComponent(issue.id)}`;
      navigator.clipboard.writeText(url);
      showToast('تم نسخ رابط التذكرة بنجاح', 'success');
    } catch {
      showToast('تعذر نسخ الرابط، يرجى المحاولة مرة أخرى', 'warning');
    }
  };

  const handleCommentFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.size > 5 * 1024 * 1024) {
      showToast('الحد الأقصى للمرفق هو 5 ميجابايت!', 'warning');
      return;
    }

    const uploaded = await uploadAttachmentToSupabaseStorage(file, 'comments');
    if (uploaded) {
      setTempCommentAttachment({ name: file.name, url: uploaded.url });
      showToast('تم رفع المرفق سحابياً بنجاح', 'success');
      return;
    }

    if (file.size > 2 * 1024 * 1024) {
      showToast('التخزين السحابي غير متاح حالياً؛ الحد الأقصى للحفظ المحلي 2 ميجابايت', 'warning');
      return;
    }

    const reader = new FileReader();
    reader.onload = (event) => {
      setTempCommentAttachment({
        name: file.name,
        url: event.target?.result as string,
      });
    };
    reader.readAsDataURL(file);
  };

  const handleCopyVendorRef = () => {
    if (issue?.externalOwnerDetails?.externalTicketId) {
      navigator.clipboard.writeText(issue.externalOwnerDetails.externalTicketId);
      setCopiedRef(true);
      setTimeout(() => setCopiedRef(false), 2000);
 }
 };

  const handleSendVendorNote = (e: React.FormEvent) => {
    e.preventDefault();
    if (!vendorNoteText.trim() || !issue) return;
    const vendorName = issue.externalOwnerDetails?.name || issue.owner;
    const company = issue.externalOwnerDetails?.company ? ` (${issue.externalOwnerDetails.company})` : '';
    const formattedText = `[إفادة وتحديث من الطرف الخارجي - ${vendorName}${company}]:\n${vendorNoteText.trim()}`;
    onAddComment(issue.id, formattedText);
    setVendorNoteText('');
    setShowVendorNoteInput(false);
 };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 dark:bg-slate-950/80 backdrop-blur-md flex items-center justify-center p-3 sm:p-5 overflow-y-auto">
      <div 
        id="printable-report"
        className="bg-white/90 dark:bg-slate-900/85 backdrop-blur-xl border border-slate-200/60 dark:border-slate-700/60 w-full max-w-3xl rounded-2xl shadow-[0_25px_60px_rgba(0,0,0,0.35)] overflow-hidden my-auto flex flex-col max-h-[92vh]"
      >
        {/* Modal Top Bar */}
        <div className="relative p-4 sm:p-5 bg-gradient-to-r from-slate-950 via-slate-900 to-indigo-950 text-white border-b border-slate-800 flex flex-wrap justify-between items-center gap-3 overflow-hidden shrink-0 shadow-md select-none">
          {/* Subtle Ambient Decorative Glow */}
          <div className="absolute top-0 right-0 w-64 h-full bg-gradient-to-l from-indigo-500/20 via-purple-500/10 to-transparent pointer-events-none" />
          <div className="relative z-10 flex items-center gap-3">
            <span className="font-mono text-xs font-black bg-indigo-600 px-2.5 py-1.5 rounded-xl text-white shadow-md border border-indigo-400/30 shrink-0">
              {issue.id}
            </span>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="font-extrabold text-base text-white tracking-tight">{issue.client}</h3>
                {onOpenCustomerProfile && (
                  <button
                    onClick={() => onOpenCustomerProfile(issue.client)}
                    className="px-2 py-0.5 text-indigo-200 hover:text-white bg-indigo-500/20 hover:bg-indigo-500/35 rounded-lg text-[10px] font-bold transition flex items-center gap-1 border border-indigo-400/40 shadow-xs cursor-pointer"
                    title="فتح بطاقة العميل الشاملة 360°"
                  >
                    <User className="w-3 h-3 text-indigo-300 shrink-0" />
                    <span>ملف العميل 360°</span>
                  </button>
                )}
              </div>
              <div className="flex items-center gap-2 mt-1 flex-wrap">
                <span className="text-[10px] text-amber-300 font-bold flex items-center gap-1 bg-amber-500/20 px-2 py-0.5 rounded-md border border-amber-500/30">
                  <TagIcon className="w-2.5 h-2.5 text-amber-300 shrink-0" />
                  <span>{issue.tag || 'عام'}</span>
                </span>
                <span className="text-[10px] text-slate-300 font-medium">• {issue.type}</span>
                {issue.clientPhone && (
                  <span className="text-[10px] text-emerald-300 font-mono font-bold flex items-center gap-1 bg-emerald-500/20 px-2 py-0.5 rounded-md border border-emerald-500/30">
                    <Phone className="w-2.5 h-2.5 text-emerald-400 shrink-0" />
                    <span dir="ltr">{issue.clientPhone}</span>
                  </span>
                )}
                {(() => {
                  const tl = Array.isArray(issue.timeline) ? issue.timeline : [];
                  const createEv = tl.find((ev) => ev?.type === 'create' && ev?.actor?.trim());
                  const oldestActor = tl.length > 0 ? tl[tl.length - 1]?.actor?.trim() : '';
                  const openedBy =
                    createEv?.actor?.trim() ||
                    (issue.submittedByClient ? issue.client : '') ||
                    oldestActor ||
                    '';
                  if (!openedBy) return null;
                  return (
                    <span className="text-[10px] text-sky-200 font-semibold flex items-center gap-1">
                      <span aria-hidden="true" className="text-slate-400">·</span>
                      <User className="w-2.5 h-2.5 text-sky-300 shrink-0" />
                      <span>فُتحت بواسطة:</span>
                      <strong className="text-white font-bold">{openedBy}</strong>
                    </span>
                  );
                })()}
              </div>
            </div>
          </div>

          <div className="relative z-10 flex items-center gap-2 flex-wrap shrink-0 ms-auto">
            {/* 1-Click WhatsApp Chat Button */}
            <button
              onClick={() => setShowWhatsAppModal(true)}
              className="bg-emerald-600 hover:bg-emerald-500 text-white px-3 py-1.5 rounded-xl text-xs font-bold transition flex items-center gap-1.5 shadow-md active:scale-95 border border-emerald-400/30 cursor-pointer"
              title="مراسلة العميل مباشرة عبر واتساب بضغطة زر واحدة (1-Click WhatsApp)"
            >
              <MessageSquare className="w-4 h-4 fill-white/20 shrink-0" />
              <span>واتساب</span>
            </button>
            {onLaunchGoogleMeet && (
              <button
                type="button"
                onClick={() => {
                  onLaunchGoogleMeet({
                    linkedType: 'issue',
                    linkedRefId: issue.id,
                    linkedLabel: `${issue.id} — ${issue.client || issue.tag}`,
                    suggestedTitle: `متابعة التذكرة ${issue.id} (${issue.client || issue.tag})`,
                  });
                  onClose();
                }}
                className="bg-teal-600 hover:bg-teal-500 text-white px-3 py-1.5 rounded-xl text-xs font-bold transition flex items-center gap-1.5 shadow-md active:scale-95 border border-teal-400/30 cursor-pointer"
                title="إنشاء أو فتح غرفة Google Meet مرتبطة بهذه التذكرة"
              >
                <Video className="w-4 h-4 shrink-0" />
                <span className="hidden sm:inline">Google Meet</span>
              </button>
            )}
            {onOpenMergeModal && issue.status !== 'Closed' && !issue.mergedIntoTicketId && (
              <button
                onClick={() => onOpenMergeModal(issue.id)}
                className="bg-amber-500/30 hover:bg-amber-500/50 border border-amber-400/50 text-amber-100 px-2.5 py-1.5 rounded-xl text-xs font-bold transition flex items-center gap-1.5 shadow-md cursor-pointer"
                title="دمج هذه التذكرة مع بلاغ آخر مكرر"
              >
                <GitMerge className="w-4 h-4 text-amber-300 shrink-0" />
                <span className="hidden sm:inline">دمج التذكرة</span>
              </button>
            )}
            <button
              onClick={handleCopyTicketLink}
              className="bg-indigo-600/80 hover:bg-indigo-500 text-white px-2.5 py-1.5 rounded-xl text-xs font-bold transition flex items-center gap-1.5 border border-indigo-400/40 shadow-md cursor-pointer"
              title="نسخ رابط مباشر لهذه التذكرة للمشاركة"
            >
              <Link2 className="w-4 h-4 text-indigo-100 shrink-0" />
              <span className="hidden sm:inline">نسخ الرابط</span>
            </button>
            <button
              onClick={handlePrint}
              className="bg-slate-800 hover:bg-slate-700 text-white px-3 py-1.5 rounded-xl text-xs font-bold transition flex items-center gap-1.5 border border-slate-600 shadow-md cursor-pointer"
              title="طباعة التقرير أو تصديره إلى PDF"
            >
              <Printer className="w-4 h-4 text-slate-200 shrink-0" />
              <span>طباعة / PDF</span>
            </button>
            <button
              onClick={onClose}
              className="w-9 h-9 rounded-xl bg-slate-800 hover:bg-rose-600 active:scale-95 text-white flex items-center justify-center transition border border-slate-600 shrink-0 cursor-pointer shadow-md"
              title="إغلاق النافذة"
            >
              <X className="w-5 h-5 stroke-[2.5]" />
            </button>
          </div>
        </div>

        {/* Modal Scrollable Body */}
        <div className="p-5 overflow-y-auto space-y-5 text-xs">
          
          {/* Ticket Collision Detection Alert Banner */}
          {hasCollision && (
            <CollisionAlertBanner viewers={otherViewers} />
          )}

          {/* Merged Into Secondary Banner */}
          {issue.mergedIntoTicketId && (
            <div className="p-3 bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-800 rounded-2xl flex flex-wrap items-center justify-between gap-3 text-amber-900 dark:text-amber-200">
              <div className="flex items-center gap-2">
                <GitMerge className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0" />
                <div>
                  <span className="font-bold text-xs block">
تم دمج هذا البلاغ في التذكرة الأساسية: {issue.mergedIntoTicketId}
                  </span>
                  <span className="text-[11px] text-amber-700 dark:text-amber-300">
                    تم إغلاق هذه التذكرة كنسخة مدمجة، وتُنقل كافة الإجراءات للتذكرة الرئيسية.
                  </span>
                </div>
              </div>
              {onNavigateToTicket && (
                <button
                  onClick={() => onNavigateToTicket(issue.mergedIntoTicketId!)}
                  className="px-3 py-1.5 bg-amber-600 hover:bg-amber-500 text-white rounded-xl font-bold text-xs flex items-center gap-1 shadow-xs transition"
                >
                  <span>فتح التذكرة الأساسية {issue.mergedIntoTicketId}</span>
                  <ArrowLeft className="w-3.5 h-3.5 rtl:rotate-0" />
                </button>
              )}
            </div>
          )}

          {/* Primary Ticket Showing Merged Sub-Tickets */}
          {issue.mergedTicketIds && issue.mergedTicketIds.length > 0 && (
            <div className="p-3.5 bg-indigo-50/70 dark:bg-indigo-950/40 border border-indigo-200 dark:border-indigo-800 rounded-2xl space-y-2 text-indigo-900 dark:text-indigo-200">
              <div className="flex items-center gap-2">
                <GitMerge className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                <span className="font-bold text-xs">
                  التذاكر المدمجة في هذا البلاغ ({issue.mergedTicketIds.length} تذكرة تابعة):
                </span>
              </div>
              <div className="flex flex-wrap gap-2">
                {issue.mergedTicketIds.map((subId) => (
                  <button
                    key={subId}
                    onClick={() => onNavigateToTicket && onNavigateToTicket(subId)}
                    className="px-2.5 py-1 rounded-lg bg-white dark:bg-slate-900 border border-indigo-300 dark:border-indigo-700 text-indigo-700 dark:text-indigo-300 font-mono font-bold text-xs flex items-center gap-1 hover:bg-indigo-100 dark:hover:bg-slate-800 transition shadow-xs"
                    title={`عرض التذكرة المدمجة ${subId}`}
                  >
                    <span>{subId}</span>
                    <ExternalLink className="w-3 h-3" />
                  </button>
                ))}
              </div>
            </div>
          )}
          {/* Active Work Timer Widget */}
          <div className="bg-slate-50 dark:bg-slate-950/80 border border-slate-200 dark:border-slate-800 p-4 rounded-2xl flex flex-wrap items-center justify-between gap-3 shadow-inner">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-indigo-100 dark:bg-indigo-600/20 border border-indigo-200 dark:border-indigo-500/30 text-indigo-600 dark:text-indigo-400 flex items-center justify-center">
                <Clock className="w-5 h-5" />
              </div>
              <div>
                <span className="text-[10px] text-slate-500 dark:text-slate-400 font-bold block">
                  ⏱ عداد وقت العمل الفعلي للتذكرة (Stopwatch):
                </span>
                <div className="flex items-center gap-2 mt-0.5">
                  <span className="font-mono text-xl font-black text-emerald-600 dark:text-emerald-400">
                    {formatSecondsToHMS(calculateEffectiveWorkTime(issue))}
                  </span>
                  {issue.isWorkingNow ? (
                    <span className="text-[10px] text-emerald-700 dark:text-emerald-300 font-bold bg-emerald-100 dark:bg-emerald-950/60 px-2.5 py-0.5 rounded-full border border-emerald-300 dark:border-emerald-800 flex items-center gap-1.5">
                      <span className="w-2 h-2 rounded-full bg-emerald-500"></span>
                      <span>
                        {issue.activeWorker && issue.activeWorker !== currentUser.name
                          ? `يعمل بواسطة: ${issue.activeWorker}`
                          : 'العداد يعمل لحظياً'}
                      </span>
                    </span>
                  ) : (
                    <span className="text-[10px] text-slate-600 dark:text-slate-400 bg-slate-200 dark:bg-slate-800 px-2.5 py-0.5 rounded-full font-bold">
                      متوقف مؤقتاً
                    </span>
                  )}
                </div>
              </div>
            </div>

            {issue.status !== 'Resolved' && issue.status !== 'Closed' && (
              <button
                onClick={() => onToggleTimer(issue)}
                className={`px-4 py-2 rounded-xl font-bold transition flex items-center gap-1.5 shadow ${
                  issue.isWorkingNow
                    ? 'bg-rose-600 hover:bg-rose-500 text-white'
                    : 'bg-emerald-600 hover:bg-emerald-500 text-white'
 }`}
              >
                {issue.isWorkingNow ? (
                  <>
                    <Pause className="w-3.5 h-3.5" />
                    <span>إيقاف مؤقت للعداد</span>
                  </>
                ) : (
                  <>
                    <Play className="w-3.5 h-3.5" />
                    <span>استئناف تشغيل العداد</span>
                  </>
                )}
              </button>
            )}
          </div>

          {/* Metadata Cards */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 bg-slate-50 dark:bg-slate-800/80 p-3.5 rounded-2xl border border-slate-200 dark:border-slate-700/80 items-center">
            <div>
              <span className="text-[10px] text-slate-500 dark:text-slate-400 block font-semibold mb-1">الأولوية</span>
              <div>
                <PriorityBadge priority={issue.priority} size="sm" />
              </div>
            </div>
            <div>
              <span className="text-[10px] text-slate-500 dark:text-slate-400 block font-semibold mb-1">الحالة الحالية</span>
              <div>
                <StatusBadge status={issue.status} size="sm" />
              </div>
            </div>
            <div>
              <span className="text-[10px] text-slate-500 dark:text-slate-400 block font-semibold">المسؤول المباشر</span>
              <div className="flex items-center gap-1.5 flex-wrap mt-0.5">
                <span className={`font-bold text-xs ${issue.isExternalOwner ? 'text-purple-700 dark:text-purple-300' : 'text-amber-700 dark:text-amber-400'}`}>
                  {issue.owner}
                </span>
                {issue.isExternalOwner && (
                  <span className="px-1.5 py-0.2 rounded-md text-[9px] font-bold bg-purple-100 dark:bg-purple-950/70 text-purple-700 dark:text-purple-300 border border-purple-200 dark:border-purple-800 flex items-center gap-1">
                    <Globe className="w-2.5 h-2.5" />
                    <span>خارجي</span>
                  </span>
                )}
              </div>
            </div>
            <div className="flex items-center gap-2 justify-between">
              <div>
                <span className="text-[10px] text-slate-500 dark:text-slate-400 block font-semibold">موعد استحقاق الـ SLA</span>
                <span className={`font-mono font-bold text-xs ${isBreached ? 'text-rose-600 dark:text-rose-400' : 'text-slate-700 dark:text-slate-200'}`}>
                  {remaining.text}
                </span>
              </div>
              <div className="shrink-0 scale-90 -my-3">
                <CircularSlaGauge
                  percentage={slaPercentage}
                  size={52}
                  strokeWidth={5}
                  isBreached={isBreached}
                  pulse={isBreached || slaPercentage < 30}
                  showText={false}
                />
              </div>
            </div>
          </div>

          {/* External Owner Dedicated Partner Card */}
          {issue.isExternalOwner && (
            <div className="bg-gradient-to-r from-purple-50 via-slate-50 to-indigo-50/60 dark:from-purple-950/40 dark:via-slate-900/60 dark:to-indigo-950/40 border border-purple-300/80 dark:border-purple-800/80 p-4 rounded-2xl space-y-3 shadow-sm">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-purple-200/80 dark:border-purple-800/60 pb-2.5">
                <div className="flex items-center gap-2.5">
                  <div className="p-2.5 rounded-xl bg-purple-100 dark:bg-purple-900/60 text-purple-700 dark:text-purple-300 shadow-xs">
                    <Globe className="w-5 h-5" />
                  </div>
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-black text-sm text-purple-950 dark:text-purple-100">
                        {issue.externalOwnerDetails?.name || issue.owner}
                      </span>
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-purple-200 dark:bg-purple-900/80 text-purple-800 dark:text-purple-200 border border-purple-300 dark:border-purple-700">
                        {issue.externalOwnerDetails?.role || 'مورد / شريك خارجي'}
                      </span>
                    </div>
                    {issue.externalOwnerDetails?.company && (
                      <p className="text-xs text-slate-600 dark:text-slate-300 font-bold mt-0.5 flex items-center gap-1">
                        <Building className="w-3 h-3 text-purple-600 dark:text-purple-400" />
                        <span>الجهة الخارجية: {issue.externalOwnerDetails.company}</span>
                      </p>
                    )}
                  </div>
                </div>

                {/* External Ticket Reference ID */}
                {issue.externalOwnerDetails?.externalTicketId ? (
                  <div className="bg-white dark:bg-slate-900 px-3 py-1.5 rounded-xl border border-purple-300 dark:border-purple-700/80 text-right shadow-2xs flex items-center gap-2">
                    <div>
                      <span className="text-[10px] text-slate-500 dark:text-slate-400 block font-medium">رقم البلاغ لدى المورد:</span>
                      <span className="font-mono font-black text-xs text-purple-700 dark:text-purple-300">
                        #{issue.externalOwnerDetails.externalTicketId}
                      </span>
                    </div>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={handleCopyVendorRef}
                        className="px-2 py-1 rounded-lg bg-purple-100 dark:bg-purple-900/60 hover:bg-purple-200 dark:hover:bg-purple-800 text-purple-700 dark:text-purple-300 transition text-[10px] font-bold cursor-pointer"
                        title="نسخ رقم البلاغ"
                      >
                        {copiedRef ? 'تم النسخ' : 'نسخ'}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          if (onUpdateIssue && issue) {
                            const newRef = generateExternalTicketRef(issue.externalOwnerDetails?.company, issue.externalOwnerDetails?.name, issues);
                            onUpdateIssue(issue.id, {
                              externalOwnerDetails: {
                                ...issue.externalOwnerDetails,
                                name: issue.externalOwnerDetails?.name || issue.owner,
                                externalTicketId: newRef,
 },
 });
 }
 }}
                        className="p-1 rounded-lg hover:bg-purple-100 dark:hover:bg-purple-900/60 text-purple-600 dark:text-purple-400 transition cursor-pointer"
                        title="توليد رقم جديد تلقائيًا"
                      >
                        <Sparkles className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      if (onUpdateIssue && issue) {
                        const newRef = generateExternalTicketRef(issue.externalOwnerDetails?.company, issue.externalOwnerDetails?.name, issues);
                        onUpdateIssue(issue.id, {
                          externalOwnerDetails: {
                            ...issue.externalOwnerDetails,
                            name: issue.externalOwnerDetails?.name || issue.owner,
                            externalTicketId: newRef,
 },
 });
 }
 }}
                    className="px-3 py-1.5 rounded-xl bg-purple-100 hover:bg-purple-200 dark:bg-purple-900/60 dark:hover:bg-purple-800 text-purple-800 dark:text-purple-200 text-xs font-bold transition flex items-center gap-1.5 cursor-pointer shadow-2xs"
                    title="توليد وتثبيت رقم البلاغ لدى الطرف الخارجي تلقائياً"
                  >
                    <Sparkles className="w-3.5 h-3.5 text-purple-600 dark:text-purple-400" />
                    <span>توليد رقم البلاغ تلقائياً</span>
                  </button>
                )}
              </div>

              {/* Contact Actions for External Owner */}
              <div className="flex flex-wrap items-center justify-between gap-3 text-xs pt-0.5">
                <div className="flex flex-wrap items-center gap-4 text-slate-700 dark:text-slate-300">
                  {issue.externalOwnerDetails?.phone && (
                    <div className="flex items-center gap-1.5">
                      <Phone className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                      <span className="font-mono font-bold" dir="ltr">{issue.externalOwnerDetails.phone}</span>
                    </div>
                  )}
                  {issue.externalOwnerDetails?.email && (
                    <div className="flex items-center gap-1.5">
                      <Mail className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
                      <span className="font-mono text-slate-600 dark:text-slate-300">{issue.externalOwnerDetails.email}</span>
                    </div>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setShowVendorNoteInput(!showVendorNoteInput)}
                    className="px-3 py-1.5 bg-purple-100 hover:bg-purple-200 dark:bg-purple-900/50 dark:hover:bg-purple-900 text-purple-800 dark:text-purple-200 rounded-xl text-xs font-bold transition flex items-center gap-1.5 border border-purple-200 dark:border-purple-800"
                    title="تسجيل إفادة أو تحديث وارد من الطرف الخارجي بالتذكرة"
                  >
                    <span>تسجيل رد الطرف الخارجي</span>
                  </button>

                  {issue.externalOwnerDetails?.phone && (
                    <a
                      href={`https://wa.me/${issue.externalOwnerDetails.phone.replace(/[^0-9]/g, '')}?text=${encodeURIComponent(`السلام عليكم، بخصوص البلاغ رقم ${issue.id} لدى شركتكم الموقرة.`)}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-bold transition flex items-center gap-1.5 shadow-xs"
                      title="مراسلة واتساب فورية مع المسؤول الخارجي"
                    >
                      <MessageSquare className="w-3.5 h-3.5" />
                      <span>واتساب المسؤول</span>
                    </a>
                  )}
                  {issue.externalOwnerDetails?.email && (
                    <a
                      href={`mailto:${issue.externalOwnerDetails.email}?subject=${encodeURIComponent(`متابعة تذكرة: ${issue.id} - ${issue.client}`)}`}
                      className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 rounded-xl text-xs font-bold transition flex items-center gap-1.5"
                    >
                      <Mail className="w-3.5 h-3.5" />
                      <span>إيميل</span>
                    </a>
                  )}
                </div>
              </div>

              {/* Vendor Note Quick Form */}
              {showVendorNoteInput && (
                <form onSubmit={handleSendVendorNote} className="p-3 bg-white dark:bg-slate-900 border border-purple-300 dark:border-purple-700 rounded-xl space-y-2 animate-fadeIn">
                  <label className="block text-[11px] font-bold text-purple-900 dark:text-purple-300">
                    تسجيل إفادة أو رد استلمته من الطرف الخارجي ({issue.externalOwnerDetails?.name || issue.owner}):
                  </label>
                  <textarea
                    rows={2}
                    value={vendorNoteText}
                    onChange={(e) => setVendorNoteText(e.target.value)}
                    placeholder="مثال: تم التواصل هاتفياً مع المهندس وأفاد بأنه جارٍ حل المشكلة وسيقوم بالإغلاق خلال ساعتين..."
                    className="w-full p-2.5 bg-slate-50 dark:bg-slate-800 border border-purple-200 dark:border-purple-800 rounded-lg text-xs font-medium text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-purple-500"
                  />
                  <div className="flex items-center justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setShowVendorNoteInput(false)}
                      className="px-2.5 py-1 text-xs text-slate-500 hover:text-slate-700 dark:text-slate-400"
                    >
                      إلغاء
                    </button>
                    <button
                      type="submit"
                      disabled={!vendorNoteText.trim()}
                      className="px-3 py-1 bg-purple-600 hover:bg-purple-500 disabled:opacity-50 text-white rounded-lg text-xs font-bold transition"
                    >
                      حفظ الإفادة في التايم لاين والمحادثة
                    </button>
                  </div>
                </form>
              )}

              {issue.externalOwnerDetails?.notes && (
                <div className="p-2.5 bg-white/70 dark:bg-slate-900/70 border border-purple-200/60 dark:border-purple-900/60 rounded-xl text-[11px] text-slate-600 dark:text-slate-300">
                  <span className="font-bold text-purple-900 dark:text-purple-300 block mb-0.5">تعليمات وملاحظات المتابعة:</span>
                  <span>{issue.externalOwnerDetails.notes}</span>
                </div>
              )}
            </div>
          )}

          {/* Description & Attachment */}
          <div className="space-y-1.5">
            <h4 className="font-bold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
              <FileText className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
              <span>تفاصيل وفحوى المشكلة:</span>
            </h4>
            <div className="bg-slate-50 dark:bg-slate-800/60 p-3.5 rounded-2xl border border-slate-200 dark:border-slate-700/60 text-slate-800 dark:text-slate-200 leading-relaxed font-medium">
              {issue.desc}
            </div>

            {issue.attachment && (
              <div className="mt-2">
                <a
                  href={issue.attachment.url}
                  download={issue.attachment.name}
                  className="inline-flex items-center gap-2 px-3 py-1.5 bg-indigo-50 dark:bg-indigo-950/60 hover:bg-indigo-100 dark:hover:bg-indigo-950 border border-indigo-200 dark:border-indigo-800 text-indigo-700 dark:text-indigo-300 rounded-xl font-bold transition"
                >
                  <Paperclip className="w-3.5 h-3.5" />
                  <span>تحميل المرفق: {issue.attachment.name}</span>
                </a>
              </div>
            )}
          </div>

          {/* Resolution Reason & Root Cause (when ticket is resolved / closed) */}
          {(issue.resolutionReason || rootCauseInput || issue.status === 'Resolved' || issue.status === 'Closed') && (
            <div className="bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800/50 p-3.5 rounded-2xl space-y-2.5">
              {issue.resolutionReason && (
                <div className="space-y-1">
                  <span className="text-[10px] font-bold text-emerald-700 dark:text-emerald-400 flex items-center gap-1">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>سبب الحل والإجراء المعتمد:</span>
                  </span>
                  <p className="text-slate-800 dark:text-slate-200 font-semibold">{issue.resolutionReason}</p>
                </div>
              )}

              {(() => {
                const resolvedActor =
                  (issue.closedBy || '').trim() ||
                  (issue.timeline || []).find(
                    (ev) => ev?.type === 'resolve' || (ev?.title || '').includes('حل وإغلاق')
                  )?.actor ||
                  '';
                if (!resolvedActor && issue.status !== 'Resolved' && issue.status !== 'Closed') return null;
                return (
                  <div className="flex flex-wrap items-center gap-2 text-[11px] text-emerald-800 dark:text-emerald-300">
                    <span className="font-bold">أُغلقت بواسطة (Closed By):</span>
                    <span className="font-black text-slate-900 dark:text-white">{resolvedActor || '—'}</span>
                    {issue.resolvedAt && (
                      <span className="text-[10px] text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                        ({new Date(issue.resolvedAt).toLocaleString('ar-EG')})
                      </span>
                    )}
                  </div>
                );
              })()}

              <div className="pt-2 border-t border-emerald-200/70 dark:border-emerald-800/40 space-y-1.5">
                <label className="text-[11px] font-bold text-amber-800 dark:text-amber-300 flex items-center gap-1.5">
                  <ShieldAlert className="w-3.5 h-3.5 text-[#F36B32]" />
                  <span>السبب الجذري (Root Cause)</span>
                </label>
                {onUpdateIssue ? (
                  <div className="flex flex-col sm:flex-row gap-2">
                    <input
                      type="text"
                      value={rootCauseInput}
                      onChange={(e) => setRootCauseInput(e.target.value)}
                      placeholder="السبب الجذري عند إغلاق التذكرة..."
                      dir="auto"
                      className="flex-1 bg-white dark:bg-[#031728] border border-amber-300/80 dark:border-[#F36B32]/35 rounded-xl px-3 py-1.5 text-xs font-semibold text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#F36B32]/40"
                    />
                    <button
                      type="button"
                      onClick={handleSaveTrackingFields}
                      disabled={savingMeta}
                      className="px-3 py-1.5 rounded-xl bg-[#F36B32] hover:bg-[#e05b24] text-white text-[11px] font-bold transition cursor-pointer shrink-0"
                    >
                      حفظ السبب الجذري
                    </button>
                  </div>
                ) : (
                  <p className="text-slate-800 dark:text-slate-200 font-semibold">{rootCauseInput || '—'}</p>
                )}
              </div>
            </div>
          )}

          {/* Structured Operational Tracking: Service/System + Next Step */}
          <div className="rounded-2xl bg-gradient-to-br from-slate-50 to-sky-50/50 dark:from-[#062b44] dark:to-[#072438] border border-sky-200/80 dark:border-sky-500/30 p-4 space-y-3 shadow-xs">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="text-[11px] font-black text-slate-700 dark:text-sky-100 flex items-center gap-1.5">
                  <Server className="w-3.5 h-3.5 text-sky-600 dark:text-cyan-400" />
                  <span>الخدمة / النظام (Issue Service / System)</span>
                </label>
                <input
                  type="text"
                  value={serviceSystemInput}
                  onChange={(e) => setServiceSystemInput(e.target.value)}
                  placeholder="مثال: Core Banking API Gateway"
                  className="w-full bg-white dark:bg-[#041d2f] border border-slate-300 dark:border-sky-500/30 rounded-xl px-3 py-2 text-xs font-semibold text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-sky-500/40"
                />
              </div>

              <div className="space-y-1">
                <label className="text-[11px] font-black text-slate-700 dark:text-sky-100 flex items-center gap-1.5">
                  <Compass className="w-3.5 h-3.5 text-sky-600 dark:text-cyan-400" />
                  <span>الخطوة القادمة (Next Step)</span>
                </label>
                <input
                  type="text"
                  value={nextStepInput}
                  onChange={(e) => setNextStepInput(e.target.value)}
                  placeholder="مثال: متابعة نسبة الأخطاء وقت الذروة والتحقق من الـ Load Balancer"
                  className="w-full bg-white dark:bg-[#041d2f] border border-slate-300 dark:border-sky-500/30 rounded-xl px-3 py-2 text-xs font-semibold text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-sky-500/40"
                />
              </div>

              <div className="space-y-1">
                <label className="text-[11px] font-black text-slate-700 dark:text-sky-100 flex items-center gap-1.5">
                  <Building className="w-3.5 h-3.5 text-[#F36B32]" />
                  <span>الإدارة المسؤولة (RC Owner)</span>
                </label>
                <input
                  type="text"
                  value={rcOwnerInput}
                  onChange={(e) => setRcOwnerInput(e.target.value)}
                  placeholder="مثال: الإدارة الهندسية / البنية التحتية / المزود الخارجي"
                  dir="auto"
                  className="w-full bg-white dark:bg-[#041d2f] border border-slate-300 dark:border-sky-500/30 rounded-xl px-3 py-2 text-xs font-semibold text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#F36B32]/40"
                />
              </div>

              <div className="space-y-1">
                <label className="text-[11px] font-black text-slate-700 dark:text-sky-100 flex items-center gap-1.5">
                  <Building className="w-3.5 h-3.5 text-[#00B5C5]" />
                  <span>Department</span>
                </label>
                <input
                  type="text"
                  value={rcDepartmentInput}
                  onChange={(e) => setRcDepartmentInput(e.target.value)}
                  placeholder="مثال: Backend / Network / Biller"
                  dir="auto"
                  className="w-full bg-white dark:bg-[#041d2f] border border-slate-300 dark:border-sky-500/30 rounded-xl px-3 py-2 text-xs font-semibold text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#00B5C5]/40"
                />
              </div>
            </div>

            {onUpdateIssue && (
              <div className="flex items-center justify-between gap-2 pt-1">
                <span className="text-[10px] text-slate-500 dark:text-sky-200/70">
                  {issue.lastAction ? `آخر إجراء مسجل: ${issue.lastAction}` : 'حدّث بيانات التتبع، الإدارة المسؤولة (RC Owner)، والقسم لتوضيح مسار التذكرة للفريق'}
                </span>
                <button
                  type="button"
                  onClick={handleSaveTrackingFields}
                  disabled={savingMeta}
                  className="px-3 py-1.5 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-[11px] font-bold flex items-center gap-1.5 transition cursor-pointer disabled:opacity-60 shrink-0"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>حفظ بيانات التتبع</span>
                </button>
              </div>
            )}
          </div>

          {/* Add New Action Update & Notes Documentation Card */}
          <div className="rounded-2xl bg-white dark:bg-[#052338] border border-indigo-200/80 dark:border-sky-500/30 p-4 space-y-3 shadow-xs">
            <button
              type="button"
              onClick={() => setShowActionUpdateBox((v) => !v)}
              className="w-full flex items-center justify-between text-xs font-black text-indigo-700 dark:text-sky-300 cursor-pointer"
            >
              <span className="flex items-center gap-1.5">
                <Plus className="w-4 h-4" />
                <span>إضافة تحديث جديد وتوثيق الإجراء الحالي</span>
              </span>
              <span className="text-[10px] font-semibold text-slate-400">
                {showActionUpdateBox ? 'إخفاء' : 'فتح'}
              </span>
            </button>

            {showActionUpdateBox && (
              <form onSubmit={handleSaveActionUpdate} className="space-y-3 pt-1">
                <div className="space-y-1">
                  <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-200">
                    آخر إجراء (Last Action Update):
                  </label>
                  <input
                    type="text"
                    value={lastActionInput}
                    onChange={(e) => setLastActionInput(e.target.value)}
                    placeholder="اكتب الإجراء الأخير الذي تم تنفيذه..."
                    className="w-full bg-slate-50 dark:bg-[#041d2f] border border-slate-300 dark:border-sky-500/30 rounded-xl px-3 py-2 text-xs font-medium text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-sky-500/40"
                  />
                </div>

                <div className="space-y-1">
                  <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-200">
                    ملاحظات إضافية (Notes / Comments):
                  </label>
                  <textarea
                    rows={2}
                    value={actionNotesInput}
                    onChange={(e) => setActionNotesInput(e.target.value)}
                    placeholder="ملاحظات تفصيلية أو مراجع للمتابعة..."
                    className="w-full bg-slate-50 dark:bg-[#041d2f] border border-slate-300 dark:border-sky-500/30 rounded-xl px-3 py-2 text-xs font-medium text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-sky-500/40 resize-y"
                  />
                </div>

                <div className="flex items-center justify-end">
                  <button
                    type="submit"
                    className="px-4 py-2 rounded-xl bg-gradient-to-l from-sky-600 to-indigo-600 hover:from-sky-500 hover:to-indigo-500 text-white text-xs font-bold flex items-center gap-1.5 shadow-sm transition cursor-pointer"
                  >
                    <Send className="w-3.5 h-3.5" />
                    <span>توثيق وحفظ التحديث</span>
                  </button>
                </div>
              </form>
            )}
          </div>

          {/* Full History Timeline */}
          <div className="bg-slate-50 dark:bg-[#052338] p-4 rounded-2xl border border-slate-200 dark:border-sky-500/25 space-y-3">
            <div className="flex justify-between items-center gap-2">
              <h4 className="font-black text-slate-900 dark:text-white flex items-center gap-1.5 text-xs sm:text-sm">
                <History className="w-4 h-4 text-cyan-600 dark:text-cyan-400" />
                <span>سجل الإجراءات الكامل (History Timeline)</span>
              </h4>
              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-sky-100 text-sky-700 dark:bg-sky-500/15 dark:text-cyan-300 border border-sky-200 dark:border-sky-500/30 tabular-nums">
                {(issue.timeline || []).length} إجراء
              </span>
            </div>

            <div className="space-y-2 border-r-2 border-cyan-500/40 pr-3.5 max-h-52 overflow-y-auto">
              {(issue.timeline || []).map((ev) => (
                <div
                  key={ev.id}
                  className="bg-white dark:bg-[#041d2f] p-2.5 rounded-xl border border-slate-200 dark:border-sky-500/20 space-y-0.5 shadow-2xs"
                >
                  <div className="flex justify-between items-center text-[10px]">
                    <span className="font-bold text-sky-700 dark:text-cyan-400">{ev.actor}</span>
                    <span className="text-slate-400 font-mono">{ev.time}</span>
                  </div>
                  <p className="font-bold text-slate-900 dark:text-white text-xs">{ev.title}</p>
                  <p className="text-[11px] text-slate-600 dark:text-slate-300 whitespace-pre-wrap">{ev.details}</p>
                </div>
              ))}
            </div>
          </div>

          {/* CSAT Customer Satisfaction Rating */}
          <div className="bg-gradient-to-r from-amber-50 via-white to-white dark:from-amber-500/15 dark:via-slate-800 dark:to-slate-800 p-3.5 rounded-2xl border border-amber-200 dark:border-amber-500/30 flex items-center justify-between shadow-2xs">
            <div>
              <span className="font-bold text-amber-800 dark:text-amber-300 block text-xs">⭐ تقييم رضا العميل (CSAT)</span>
              <span className="text-[10px] text-slate-500 dark:text-slate-400">انقر على النجوم لتسجيل تقييم جودة الخدمة</span>
            </div>
            <div className="flex items-center gap-1">
              {[1, 2, 3, 4, 5].map((star) => (
                <button
                  key={star}
                  onClick={() => onUpdateCsat(issue.id, star)}
                  className="p-1 hover:scale-125 transition"
                  title={`تقييم ${star} من 5`}
                >
                  <Star
                    className={`w-5 h-5 ${
                      star <= (issue.csat || 5)
                        ? 'fill-amber-400 text-amber-500 dark:text-amber-400'
                        : 'text-slate-300 dark:text-slate-600'
 }`}
                  />
                </button>
              ))}
              <span className="text-amber-600 dark:text-amber-400 font-mono font-bold mr-1">
                ({issue.csat || 5}/5)
              </span>
            </div>
          </div>

          {/* Comments & Discussion */}
          <div className="space-y-3 pt-2 border-t border-slate-200 dark:border-slate-800">
            <h4 className="font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
              <MessageSquare className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
              <span>التعليقات والملاحظات الداخلية ({issue.comments?.length || 0})</span>
            </h4>

            {/* Comment List */}
            <div className="space-y-4 max-h-[280px] overflow-y-auto p-4 bg-slate-100 dark:bg-slate-950/80 rounded-2xl border border-slate-200 dark:border-slate-800/80">
              {issue.comments?.length === 0 ? (
                <p className="text-slate-400 text-center py-8 text-xs font-semibold">لا توجد تعليقات حتى الآن في هذه المحادثة</p>
              ) : (
                issue.comments?.map((c) => {
                  const isClient = 
                    c.user === issue.client || 
                    c.user === 'العميل' || 
                    c.user === 'Customer' || 
                    c.user.toLowerCase().includes('client') ||
                    (issue.clientEmail && c.user === issue.clientEmail);
                  const isMe = c.user === currentUser.name;

                    return (
                      <div
                        key={c.id}
                        className={`flex flex-col ${isClient ? 'items-start' : 'items-end'} mb-2`}
                      >
                        <div
                          className={`p-3.5 max-w-[82%] rounded-2xl shadow-sm text-xs font-medium leading-relaxed transition-all duration-150 ${
                            isClient
                              ? 'bg-emerald-100/80 dark:bg-emerald-950/40 text-slate-900 dark:text-slate-100 rounded-tr-none border border-emerald-200/60 dark:border-emerald-800/40'
                              : isMe
                              ? 'bg-indigo-600 text-white rounded-tl-none border border-indigo-500/20 shadow-indigo-500/10'
                              : 'bg-slate-50 dark:bg-slate-800/90 text-slate-900 dark:text-slate-100 rounded-tl-none border border-slate-200/80 dark:border-slate-700/60'
 }`}
                        >
                          <div className="flex items-center justify-between gap-4 mb-1 text-[9px] opacity-75 font-bold">
                            <span className={isClient ? 'text-emerald-700 dark:text-emerald-400 font-black' : isMe ? 'text-indigo-200 font-black' : 'text-slate-500 dark:text-slate-400 font-black'}>
                              {isClient ? '' : ''} {c.user} {isClient ? '(العميل)' : '(الدعم الفني)'}
                            </span>
                            <span className="font-mono">{c.time}</span>
                          </div>
                          <p className="whitespace-pre-wrap text-xs font-semibold">{c.text}</p>
                          {c.attachment && (
                            <div className="mt-2.5 pt-1.5 border-t border-slate-200/20 dark:border-slate-700/80">
                              <a
                                href={c.attachment.url}
                                download={c.attachment.name}
                                className={`text-[10px] flex items-center gap-1 font-bold ${
                                  isMe ? 'text-indigo-200 hover:text-white' : 'text-indigo-600 dark:text-indigo-400 hover:underline'
 }`}
                              >
                                <Paperclip className="w-3 h-3" />
                                <span>{c.attachment.name}</span>
                              </a>
                            </div>
                          )}
                        </div>
                      </div>
                    );
 })
              )}
            </div>

            {/* Collaborative Typing Indicator */}
            {(() => {
              const otherViewersTyping = otherViewers.filter(v => v.userName !== currentUser.name);
              const isTeammateWorking = issue.isWorkingNow && issue.activeWorker && issue.activeWorker !== currentUser.name;
              
              if (otherViewersTyping.length > 0 || isTeammateWorking) {
                const typistName = otherViewersTyping.length > 0 ? otherViewersTyping[0].userName : issue.activeWorker;
                return (
                  <div className="flex items-center gap-2 px-3 py-2 bg-indigo-50/40 dark:bg-indigo-950/15 rounded-xl text-[11px] text-indigo-600 dark:text-indigo-400 font-bold border border-indigo-100/50 dark:border-indigo-950/30 w-fit">
                    <span className="flex gap-1 items-center">
                      <span className="w-1.5 h-1.5 rounded-full bg-indigo-500 animate-[bounce_1.4s_infinite_0s]"></span>
                      <span className="w-1.5 h-1.5 rounded-full bg-indigo-500 animate-[bounce_1.4s_infinite_0.2s]"></span>
                      <span className="w-1.5 h-1.5 rounded-full bg-indigo-500 animate-[bounce_1.4s_infinite_0.4s]"></span>
                    </span>
                    <span>الزميل {typistName} يكتب رداً الآن...</span>
                  </div>
                );
 }
              return null;
 })()}

            {/* Smart KB Suggestions from Past Resolved Tickets & Canned Replies */}
            {issue.status !== 'Resolved' && issue.status !== 'Closed' && (
              <SmartKbSuggestionsPanel
                queryText={`${issue.desc || ''} ${issue.tag || ''}`}
                category={issue.type}
                serviceSystem={serviceSystemInput || issue.serviceSystem}
                issues={issues}
                cannedResponses={cannedResponses}
                excludeIssueId={issue.id}
                mode="details"
                onApplySolutionText={(text) => setCommentInput(text)}
                onOpenTicket={
                  onNavigateToTicket
                    ? (ticketId) => {
                        onClose();
                        onNavigateToTicket(ticketId);
                      }
                    : undefined
                }
              />
            )}

            {/* Add Comment Input */}
            <form onSubmit={handleSendComment} className="space-y-2">
              <div className="flex gap-2">
                {/* Canned response select */}
                <select
                  onChange={(e) => {
                    if (e.target.value) {
                      setCommentInput(e.target.value);
                      e.target.value = '';
 }
 }}
                  className="bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 rounded-xl px-2.5 py-2 text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-indigo-500 max-w-[140px]"
                >
                  <option value="">رد سريع...</option>
                  {cannedResponses.map((res, i) => (
                    <option key={i} value={res}>
                      {res.length > 35 ? res.substring(0, 35) + '...' : res}
                    </option>
                  ))}
                </select>

                <input
                  type="text"
                  value={commentInput}
                  onChange={(e) => setCommentInput(e.target.value)}
                  placeholder="أضف تعليقاً أو إجراءً متخذاً على التذكرة..."
                  className="flex-1 bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white rounded-xl px-3 py-2 text-xs font-medium focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />

                <button
                  type="submit"
                  className="px-4 py-2 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl font-bold transition flex items-center gap-1 shadow-md shadow-indigo-600/20"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>إرسال</span>
                </button>
              </div>

              {/* Comment file input */}
              <div className="flex items-center gap-2">
                <label className="text-[10px] text-slate-500 dark:text-slate-400 hover:text-indigo-600 dark:hover:text-indigo-400 cursor-pointer flex items-center gap-1 font-medium">
                  <Paperclip className="w-3 h-3" />
                  <span>إرفاق ملف في التعليق</span>
                  <input
                    type="file"
                    onChange={handleCommentFile}
                    className="hidden"
                    accept="image/*,.pdf"
                  />
                </label>
                {tempCommentAttachment && (
                  <span className="text-[10px] text-emerald-600 dark:text-emerald-400 font-bold">
مرفق: {tempCommentAttachment.name}
                  </span>
                )}
              </div>
            </form>
          </div>
        </div>
      </div>

      {/* 1-Click WhatsApp Chat Direct Modal */}
      <WhatsAppChatModal
        isOpen={showWhatsAppModal}
        onClose={() => setShowWhatsAppModal(false)}
        issue={issue}
        currentUser={currentUser}
        onUpdatePhone={onUpdatePhone}
      />
    </div>
  );
};

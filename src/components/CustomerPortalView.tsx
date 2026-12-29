import React, { useState, useEffect } from 'react';
import { 
  Search, 
  Clock, 
  CheckCircle2, 
  AlertTriangle, 
  ShieldCheck, 
  ExternalLink, 
  MessageSquare, 
  Send, 
  FileText, 
  Calendar, 
  User, 
  Phone, 
  Mail, 
  Tag, 
  Star, 
  RefreshCw, 
  ChevronRight,
  ChevronDown,
  BookOpen,
  Globe, 
  HelpCircle,
  CheckCircle,
  XCircle,
  AlertCircle
} from 'lucide-react';
import { Issue, AppUser } from '../types';
import { isTicketSlaBreached, getRemainingTimeFormatted, formatArabicDate, calculateDueDate } from '../utils/sla';
import { PriorityBadge } from './Badges';

interface CustomerPortalViewProps {
  issues: Issue[];
  initialTicketId?: string | null;
  publicMode?: boolean;
  onSelectTicket?: (ticketId: string) => void;
  onUpdateIssue?: (issueId: string, updates: Partial<Issue>) => void;
  onAddComment?: (issueId: string, commentText: string, attachment?: { name: string; url: string }) => void;
  currentUser?: AppUser;
  onOpenNewTicketModal: () => void;
}

const FAQ_CATEGORIES = ['الكل', 'الدفع الإلكتروني', 'التذاكر والمتابعة'] as const;

const FAQ_ITEMS: { id: string; category: Exclude<(typeof FAQ_CATEGORIES)[number], 'الكل'>; question: string; answer: string }[] = [
  {
    id: 'faq-1',
    category: 'التذاكر والمتابعة',
    question: 'كيف أتابع حالة بلاغي لحظة بلحظة؟',
    answer: 'أدخل رقم البلاغ (مثال: INC-1001) أو رقم الهاتف أو اسم العميل في شريط البحث أعلاه، ثم انقر على التذكرة للاطلاع على الحالة، المسؤول، عداد اتفاقية مستوى الخدمة (SLA)، وسجل التحديثات.',
  },
  {
    id: 'faq-2',
    category: 'التذاكر والمتابعة',
    question: 'هل يمكنني مشاركة رابط مباشر لتذكرة محددة مع زميلي أو العميل؟',
    answer: 'نعم، افتح تفاصيل التذكرة واضغط على زر "نسخ الرابط" في الشريط العلوي لنسخ رابط مباشر يفتح نفس التذكرة تلقائياً عند مشاركته.',
  },
  {
    id: 'faq-3',
    category: 'الدفع الإلكتروني',
    question: 'ماذا أفعل عند تأخر تسوية أو فشل عملية دفع إلكتروني؟',
    answer: 'يرجى تسجيل بلاغ مع إرفاق رقم العملية (Reference / RRN) وتاريخها واسم التاجر، ليتم تحويله مباشرة لفريق الدفع الإلكتروني والقبول ومطابقته مع البوابة أو البنك.',
  },
  {
    id: 'faq-4',
    category: 'الدفع الإلكتروني',
    question: 'ما هي المدة المعتادة لحل بلاغات بوابات الدفع وأجهزة POS؟',
    answer: 'تُصنف بلاغات التوقف الكلي كحالة حرجة (Critical) وتُعالج فوراً وفق أولوية قصوى، بينما تُعالج الاستفسارات وطلبات التسوية خلال نافذة العمل المعتمدة حسب مستوى الأولوية.',
  },
  {
    id: 'faq-8',
    category: 'التذاكر والمتابعة',
    question: 'كيف أقيم جودة الخدمة بعد إغلاق البلاغ؟',
    answer: 'بعد تحول حالة التذكرة إلى "منجز" أو "مغلق"، يظهر قسم تقييم رضا العملاء (CSAT) داخل تفاصيل التذكرة حيث يمكنك اختيار التقييم من 1 إلى 5 نجوم وإضافة ملاحظتك.',
  },
];

export const CustomerPortalView: React.FC<CustomerPortalViewProps> = ({
  issues,
  initialTicketId,
  publicMode = false,
  onSelectTicket,
  onUpdateIssue,
  onAddComment,
  currentUser,
  onOpenNewTicketModal,
}) => {
  const [searchTerm, setSearchTerm] = useState(initialTicketId || '');
  const [selectedTicketId, setSelectedTicketId] = useState<string | null>(initialTicketId || null);
  const [clientCommentInput, setClientCommentInput] = useState('');
  const [selectedRating, setSelectedRating] = useState<number>(5);
  const [ratingComment, setRatingComment] = useState('');
  const [filterStatus, setFilterStatus] = useState<string>('All');
  const [faqQuery, setFaqQuery] = useState('');
  const [faqCategory, setFaqCategory] = useState<(typeof FAQ_CATEGORIES)[number]>('الكل');
  const [openFaqId, setOpenFaqId] = useState<string | null>('faq-1');
  const [publicLookupTickets, setPublicLookupTickets] = useState<Issue[]>([]);
  const [isSearchingPublic, setIsSearchingPublic] = useState(false);
  const [isSubmittingPublicAction, setIsSubmittingPublicAction] = useState(false);
  const [publicPortalNotice, setPublicPortalNotice] = useState<{ type: 'error' | 'success'; text: string } | null>(null);

  useEffect(() => {
    if (!initialTicketId) return;
    setSearchTerm(initialTicketId);
    const matched = issues.find((i) => i.id.toLowerCase() === initialTicketId.toLowerCase());
    if (matched) {
      setSelectedTicketId(matched.id);
    } else {
      setSelectedTicketId(initialTicketId);
    }
  }, [initialTicketId, issues]);

  useEffect(() => {
    if (!publicMode) return;
    const trimmed = searchTerm.trim();
    if (trimmed.length < 3) {
      setPublicLookupTickets([]);
      setIsSearchingPublic(false);
      return;
    }

    let cancelled = false;
    setIsSearchingPublic(true);
    const timer = window.setTimeout(async () => {
      try {
        const res = await fetch(
          `/api/public/customer-tickets/lookup?q=${encodeURIComponent(trimmed)}&status=${encodeURIComponent(filterStatus)}`
        );
        if (!res.ok) {
          if (!cancelled) setIsSearchingPublic(false);
          return;
        }
        const data = await res.json().catch(() => null);
        if (!cancelled && data && Array.isArray(data.tickets)) {
          setPublicLookupTickets(data.tickets as Issue[]);
          if (initialTicketId) {
            const matched = (data.tickets as Issue[]).find(
              (t) => t.id.toLowerCase() === initialTicketId.toLowerCase()
            );
            if (matched) setSelectedTicketId(matched.id);
          }
        }
      } catch {
      } finally {
        if (!cancelled) setIsSearchingPublic(false);
      }
    }, 280);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [publicMode, searchTerm, filterStatus, initialTicketId]);

  const filteredFaqs = FAQ_ITEMS.filter((item) => {
    const matchCat = faqCategory === 'الكل' || item.category === faqCategory;
    if (!matchCat) return false;
    if (!faqQuery.trim()) return true;
    const q = faqQuery.toLowerCase();
    return item.question.toLowerCase().includes(q) || item.answer.toLowerCase().includes(q) || item.category.toLowerCase().includes(q);
  });

  // Merge newly submitted session tickets with server lookup tickets when in publicMode
  const combinedSourceIssues: Issue[] = React.useMemo(() => {
    if (!publicMode) return issues;
    const map = new Map<string, Issue>();
    for (const t of publicLookupTickets) {
      if (t?.id) map.set(t.id, t);
    }
    for (const t of issues) {
      if (t?.id && !map.has(t.id)) map.set(t.id, t);
    }
    return Array.from(map.values());
  }, [publicMode, issues, publicLookupTickets]);

  // Find matching tickets by search term (Ticket ID, Phone, Client name, Email)
  const filteredIssues = combinedSourceIssues.filter((i) => {
    if (publicMode) {
      if (filterStatus === 'Open' && (i.status === 'Resolved' || i.status === 'Closed')) return false;
      if (filterStatus === 'Resolved' && i.status !== 'Resolved' && i.status !== 'Closed') return false;
      if (!searchTerm.trim()) return issues.some((localT) => localT.id === i.id);
    }
    if (!searchTerm.trim()) return true;
    const term = searchTerm.toLowerCase();
    const matchesId = i.id.toLowerCase().includes(term);
    const matchesClient = i.client.toLowerCase().includes(term);
    const matchesPhone = i.clientPhone && i.clientPhone.toLowerCase().includes(term);
    const matchesDesc = i.desc && i.desc.toLowerCase().includes(term);
    const matchesExt = i.externalOwnerDetails?.externalTicketId?.toLowerCase().includes(term);
    return matchesId || matchesClient || matchesPhone || matchesDesc || matchesExt;
  });

  const selectedTicket = combinedSourceIssues.find((i) => i.id === selectedTicketId);

  const applyPublicTicketUpdate = (updatedTicket: Issue) => {
    setPublicLookupTickets((prev) => {
      const exists = prev.some((t) => t.id === updatedTicket.id);
      return exists ? prev.map((t) => (t.id === updatedTicket.id ? updatedTicket : t)) : [updatedTicket, ...prev];
    });
    if (onUpdateIssue) {
      onUpdateIssue(updatedTicket.id, updatedTicket);
    }
  };

  const handleSendComment = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanText = clientCommentInput.trim();
    if (!cleanText || !selectedTicketId) return;

    if (publicMode) {
      setIsSubmittingPublicAction(true);
      setPublicPortalNotice(null);
      try {
        const res = await fetch(`/api/public/customer-tickets/${encodeURIComponent(selectedTicketId)}/comment`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ text: cleanText }),
        });
        const data = await res.json().catch(() => null);
        if (res.ok && data?.ticket) {
          applyPublicTicketUpdate(data.ticket as Issue);
          setClientCommentInput('');
          setPublicPortalNotice({ type: 'success', text: 'تم إرسال تعليقك بنجاح وسيتم إشعار فريق الدعم فوراً.' });
        } else {
          setPublicPortalNotice({ type: 'error', text: data?.error || 'تعذر إرسال التعليق، يرجى المحاولة مجدداً.' });
        }
      } catch {
        setPublicPortalNotice({ type: 'error', text: 'تعذر الاتصال بالخادم، يرجى المحاولة مجدداً.' });
      } finally {
        setIsSubmittingPublicAction(false);
      }
      return;
    }

    if (onAddComment) {
      onAddComment(selectedTicketId, cleanText);
      setClientCommentInput('');
    }
  };

  const handleRateCsat = async (ticketId: string) => {
    if (publicMode) {
      setIsSubmittingPublicAction(true);
      setPublicPortalNotice(null);
      try {
        const res = await fetch(`/api/public/customer-tickets/${encodeURIComponent(ticketId)}/csat`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ csat: selectedRating, clientNotes: ratingComment }),
        });
        const data = await res.json().catch(() => null);
        if (res.ok && data?.ticket) {
          applyPublicTicketUpdate(data.ticket as Issue);
          setPublicPortalNotice({ type: 'success', text: 'شكراً لك! تم تسجيل تقييمك بنجاح.' });
        } else {
          setPublicPortalNotice({ type: 'error', text: data?.error || 'تعذر تسجيل التقييم، يرجى المحاولة مجدداً.' });
        }
      } catch {
        setPublicPortalNotice({ type: 'error', text: 'تعذر الاتصال بالخادم، يرجى المحاولة مجدداً.' });
      } finally {
        setIsSubmittingPublicAction(false);
      }
      return;
    }

    if (onUpdateIssue) {
      onUpdateIssue(ticketId, {
        csat: selectedRating,
        clientNotes: ratingComment,
      });
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 py-8 space-y-8 animate-fadeIn" dir="rtl">
      {/* Hero Banner */}
      <div className="relative overflow-hidden bg-gradient-to-br from-indigo-900 via-slate-900 to-indigo-950 text-white rounded-3xl p-8 sm:p-12 shadow-2xl border border-indigo-500/20">
        <div className="absolute top-0 left-0 w-96 h-96 bg-indigo-500/10 rounded-full blur-3xl pointer-events-none"></div>
        <div className="absolute bottom-0 right-0 w-80 h-80 bg-purple-500/10 rounded-full blur-3xl pointer-events-none"></div>

        <div className="relative z-10 max-w-3xl space-y-4">
          <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-indigo-500/20 border border-indigo-400/30 text-indigo-300 text-xs font-bold">
            <Globe className="w-4 h-4" />
            <span>بوابة تتبع خدمات العملاء (Customer Service Portal)</span>
          </div>

          <h1 className="text-3xl sm:text-4xl font-black tracking-tight text-white leading-tight">
            متابعة حالة طلباتك وبلاغاتك لحظة بلحظة ⏱️
          </h1>

          <p className="text-sm sm:text-base text-indigo-200/90 leading-relaxed">
            أدخل رقم البلاغ أو رقم الهاتف الخاص بك للاطلاع الفوري على حالة التنفيذ، نسبة إنجاز اتفاقية مستوى الخدمة (SLA)، وسجل المتابعة مع فريق الدعم الفني.
          </p>

          {/* Search Box */}
          <div className="pt-2 flex flex-col sm:flex-row gap-3">
            <div className="relative flex-1">
              <span className="absolute right-4 top-1/2 -translate-y-1/2 text-slate-400">
                <Search className="w-5 h-5" />
              </span>
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="ابحث برقم البلاغ (مثال: INC-1001) أو رقم الهاتف أو اسم العميل..."
                className="w-full bg-white/10 dark:bg-slate-900/80 border border-white/20 rounded-2xl pr-12 pl-4 py-3.5 text-white placeholder-slate-400 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-400 backdrop-blur-md shadow-inner"
              />
            </div>
            <button
              type="button"
              onClick={onOpenNewTicketModal}
              className="px-5 py-3.5 bg-indigo-500 hover:bg-indigo-400 text-white font-bold text-sm rounded-2xl shadow-lg shadow-indigo-900/40 transition cursor-pointer whitespace-nowrap"
            >
              + تسجيل بلاغ جديد
            </button>
          </div>
        </div>
      </div>

      {publicPortalNotice && (
        <div
          className={`px-4 py-3 rounded-2xl text-xs font-bold border ${
            publicPortalNotice.type === 'success'
              ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
              : 'bg-rose-500/10 border-rose-500/30 text-rose-300'
          }`}
        >
          {publicPortalNotice.text}
        </div>
      )}

      {/* Main Content Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        {/* Left Column / Ticket List */}
        <div className="lg:col-span-1 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-bold text-base text-slate-900 dark:text-white flex items-center gap-2">
              <FileText className="w-5 h-5 text-indigo-600 dark:text-indigo-400" />
              <span>البلاغات المتاحة للمتابعة ({filteredIssues.length})</span>
            </h2>
            <div className="flex gap-1 bg-slate-200 dark:bg-slate-800 p-1 rounded-xl text-xs">
              {['All', 'Open', 'Resolved'].map((st) => (
                <button
                  key={st}
                  onClick={() => setFilterStatus(st)}
                  className={`px-3 py-1 rounded-lg font-bold transition ${
                    filterStatus === st 
                      ? 'bg-white dark:bg-slate-700 text-indigo-600 dark:text-indigo-300 shadow-xs' 
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
                  }`}
                >
                  {st === 'All' ? 'الكل' : st === 'Open' ? 'نشطة' : 'منجزة'}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-3 max-h-[600px] overflow-y-auto pr-1">
            {isSearchingPublic ? (
              <div className="text-center py-12 bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 p-6 space-y-3">
                <RefreshCw className="w-8 h-8 text-indigo-500 animate-spin mx-auto" />
                <p className="font-bold text-slate-700 dark:text-slate-300 text-sm">جارٍ البحث عن البلاغ...</p>
              </div>
            ) : filteredIssues.length === 0 ? (
              <div className="text-center py-12 bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 p-6 space-y-3">
                <HelpCircle className="w-12 h-12 text-slate-400 mx-auto" />
                <p className="font-bold text-slate-700 dark:text-slate-300 text-sm">
                  {publicMode && searchTerm.trim().length < 3
                    ? 'أدخل رقم البلاغ أو رقم الهاتف للبحث'
                    : 'لا توجد بلاغات مطابقة للبحث'}
                </p>
                <p className="text-xs text-slate-500">
                  {publicMode && searchTerm.trim().length < 3
                    ? 'اكتب 3 أحرف على الأقل مثل رقم البلاغ (INC-1001) أو اسم العميل أو رقم الهاتف.'
                    : 'جرب البحث برقم البلاغ INC أو رقم هاتف العميل.'}
                </p>
              </div>
            ) : (
              filteredIssues
                .filter((i) => {
                  if (filterStatus === 'Open') return i.status !== 'Resolved' && i.status !== 'Closed';
                  if (filterStatus === 'Resolved') return i.status === 'Resolved' || i.status === 'Closed';
                  return true;
                })
                .map((ticket) => {
                  const isSelected = selectedTicketId === ticket.id;
                  const breached = isTicketSlaBreached(ticket.createdAt, ticket.dueDate, ticket.status, ticket.slaPaused);
                  const isResolved = ticket.status === 'Resolved' || ticket.status === 'Closed';

                  return (
                    <div
                      key={ticket.id}
                      onClick={() => setSelectedTicketId(ticket.id)}
                      className={`p-4 rounded-2xl border transition cursor-pointer space-y-3 text-right ${
                        isSelected
                          ? 'bg-indigo-50/80 dark:bg-indigo-950/40 border-indigo-500 dark:border-indigo-500 shadow-md ring-2 ring-indigo-400/20'
                          : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 hover:border-indigo-300 dark:hover:border-indigo-700 shadow-2xs'
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-mono font-black text-xs px-2.5 py-1 rounded-lg bg-indigo-100 dark:bg-indigo-900/50 text-indigo-700 dark:text-indigo-300">
                          {ticket.id}
                        </span>
                        <span className={`text-[11px] font-bold px-2 py-0.5 rounded-full ${
                          isResolved 
                            ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300' 
                            : breached 
                            ? 'bg-rose-100 text-rose-700 dark:bg-rose-950 dark:text-rose-300' 
                            : 'bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-300'
                        }`}>
                          {isResolved ? 'منجز ✅' : breached ? 'متأخر 🔴' : 'قيد المعالجة ⏱️'}
                        </span>
                      </div>

                      <div>
                        <h3 className="font-bold text-slate-900 dark:text-white text-xs line-clamp-1">
                          {ticket.client}
                        </h3>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 flex items-center gap-1">
                          <Tag className="w-3 h-3" />
                          <span>{ticket.tag || 'بلاغ دعم'}</span>
                        </p>
                      </div>

                      <div className="flex items-center justify-between pt-2 border-t border-slate-100 dark:border-slate-800 text-[11px] text-slate-500">
                        <span>{ticket.type || 'عام'}</span>
                        <PriorityBadge priority={ticket.priority} size="sm" />
                      </div>
                    </div>
                  );
                })
            )}
          </div>
        </div>

        {/* Right Column / Ticket Details & Timeline */}
        <div className="lg:col-span-2 space-y-6">
          {!selectedTicket ? (
            <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 p-12 text-center space-y-4 shadow-sm">
              <div className="w-16 h-16 rounded-3xl bg-indigo-50 dark:bg-indigo-950/50 text-indigo-600 dark:text-indigo-400 flex items-center justify-center mx-auto">
                <FileText className="w-8 h-8" />
              </div>
              <h3 className="font-bold text-lg text-slate-900 dark:text-white">اختر تذكرة لعرض التفاصيل الكاملة</h3>
              <p className="text-xs text-slate-500 max-w-md mx-auto leading-relaxed">
                انقر على أي بلاغ من القائمة الجانبية أو ابحث برقم البلاغ لمتابعة حالة التنفيذ، عداد الـ SLA، والتواصل مع فريق الدعم.
              </p>
            </div>
          ) : (
            <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 p-6 sm:p-8 space-y-6 shadow-sm">
              {/* Header Info */}
              <div className="flex flex-wrap items-center justify-between gap-4 pb-6 border-b border-slate-100 dark:border-slate-800">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="font-mono font-black text-sm px-3 py-1 rounded-xl bg-indigo-100 dark:bg-indigo-900/50 text-indigo-700 dark:text-indigo-300">
                      {selectedTicket.id}
                    </span>
                    {selectedTicket.externalOwnerDetails?.externalTicketId && (
                      <span className="font-mono text-xs px-2.5 py-1 rounded-xl bg-purple-100 dark:bg-purple-900/50 text-purple-700 dark:text-purple-300">
                        مرجع خارجي: {selectedTicket.externalOwnerDetails.externalTicketId}
                      </span>
                    )}
                  </div>
                  <h2 className="text-lg sm:text-xl font-black text-slate-900 dark:text-white mt-1">
                    {selectedTicket.client} - {selectedTicket.tag}
                  </h2>
                </div>

                {!publicMode && (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => onSelectTicket && onSelectTicket(selectedTicket.id)}
                      className="px-4 py-2 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 rounded-xl text-xs font-bold transition flex items-center gap-1.5 cursor-pointer"
                    >
                      <span>عرض التفاصيل الكاملة</span>
                      <ExternalLink className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}
              </div>

              {/* Status & SLA Grid */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-800 space-y-1">
                  <span className="text-[11px] font-bold text-slate-500">حالة البلاغ</span>
                  <p className="font-black text-sm text-slate-900 dark:text-white flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-full bg-emerald-500"></span>
                    <span>{selectedTicket.status}</span>
                  </p>
                </div>

                <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-800 space-y-1">
                  <span className="text-[11px] font-bold text-slate-500">المسؤول عن التنفيذ</span>
                  <p className="font-black text-sm text-slate-900 dark:text-white">
                    {selectedTicket.owner || 'غير مسند'}
                  </p>
                </div>

                <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-800 space-y-1">
                  <span className="text-[11px] font-bold text-slate-500">الموعد المستهدف (SLA)</span>
                  <p className="font-mono font-bold text-xs text-indigo-600 dark:text-indigo-400">
                    {formatArabicDate(selectedTicket.dueDate || calculateDueDate(selectedTicket.createdAt, selectedTicket.priority))}
                  </p>
                </div>
              </div>

              {/* Description */}
              {selectedTicket.desc && (
                <div className="p-4 rounded-2xl bg-indigo-50/50 dark:bg-indigo-950/20 border border-indigo-100 dark:border-indigo-900/30 space-y-1">
                  <span className="text-xs font-bold text-indigo-700 dark:text-indigo-300 block">تفاصيل البلاغ والمشكلة:</span>
                  <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
                    {selectedTicket.desc}
                  </p>
                </div>
              )}

              {/* CSAT Rating Section if Resolved */}
              {(selectedTicket.status === 'Resolved' || selectedTicket.status === 'Closed') && (
                <div className="p-6 rounded-2xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800/60 space-y-4">
                  <div className="flex items-center gap-2 text-emerald-800 dark:text-emerald-300 font-bold text-sm">
                    <Star className="w-5 h-5 fill-emerald-500 text-emerald-500" />
                    <span>تقييم جودة الخدمة (CSAT)</span>
                  </div>
                  {selectedTicket.csat && selectedTicket.csat > 0 ? (
                    <div className="space-y-2">
                      <div className="flex items-center gap-1">
                        {[1, 2, 3, 4, 5].map((s) => (
                          <Star
                            key={s}
                            className={`w-5 h-5 ${
                              s <= selectedTicket.csat
                                ? 'fill-amber-400 text-amber-400'
                                : 'text-slate-300 dark:text-slate-700'
 }`}
                          />
                        ))}
                        <span className="font-bold text-xs mr-2 text-emerald-700 dark:text-emerald-300">
                          ({selectedTicket.csat} / 5 نجوم)
                        </span>
                      </div>
                      {selectedTicket.clientNotes && (
                        <p className="text-xs text-slate-600 dark:text-slate-400 italic">
 "{selectedTicket.clientNotes}"
                        </p>
                      )}
                    </div>
                  ) : (
                    <div className="space-y-3">
                      <p className="text-xs text-slate-600 dark:text-slate-400">
                        تم إنجاز طلبك بنجاح! نود معرفة رأيك في جودة الخدمة المقدمة:
                      </p>
                      <div className="flex items-center gap-2">
                        {[1, 2, 3, 4, 5].map((s) => (
                          <button
                            key={s}
                            type="button"
                            onClick={() => setSelectedRating(s)}
                            className={`p-2 rounded-xl transition cursor-pointer ${
                              s <= selectedRating
                                ? 'bg-amber-100 dark:bg-amber-900/60 text-amber-600 scale-110'
                                : 'bg-white dark:bg-slate-800 text-slate-400'
 }`}
                          >
                            <Star className={`w-5 h-5 ${s <= selectedRating ? 'fill-amber-400' : ''}`} />
                          </button>
                        ))}
                      </div>
                      <div className="flex gap-2">
                        <input
                          type="text"
                          value={ratingComment}
                          onChange={(e) => setRatingComment(e.target.value)}
                          placeholder="أضف تعليقاً أو ملاحظة على الخدمة (اختياري)..."
                          className="flex-1 bg-white dark:bg-slate-900 border border-emerald-300 dark:border-emerald-700 rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-white"
                        />
                        <button
                          type="button"
                          disabled={isSubmittingPublicAction}
                          onClick={() => handleRateCsat(selectedTicket.id)}
                          className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white rounded-xl text-xs font-bold transition shadow-sm cursor-pointer"
                        >
                          إرسال التقييم 🌟
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Timeline & Chat History */}
              <div className="space-y-4 pt-4 border-t border-slate-100 dark:border-slate-800">
                <h3 className="font-bold text-sm text-slate-900 dark:text-white flex items-center gap-2">
                  <Clock className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                  <span>سجل المتابعة والتطورات</span>
                </h3>

                <div className="space-y-3 max-h-72 overflow-y-auto pr-2">
                  {selectedTicket.timeline && selectedTicket.timeline.length > 0 ? (
                    selectedTicket.timeline.map((item, idx) => (
                      <div key={item.id || idx} className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-800/80 space-y-1 text-right">
                        <div className="flex items-center justify-between">
                          <span className="font-bold text-xs text-indigo-600 dark:text-indigo-400">
                            {item.title}
                          </span>
                          <span className="font-mono text-[10px] text-slate-400">
                            {formatArabicDate(item.time)}
                          </span>
                        </div>
                        {item.details && (
                          <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
                            {item.details}
                          </p>
                        )}
                        <span className="text-[10px] text-slate-400 block pt-1">
                          بواسطة: {item.actor}
                        </span>
                      </div>
                    ))
                  ) : (
                    <p className="text-xs text-slate-400 text-center py-4">لا توجد سجلات مسجلة بعد.</p>
                  )}
                </div>

                {/* Add Reply Form for Client */}
                {selectedTicket.status !== 'Resolved' && selectedTicket.status !== 'Closed' && (
                  <form onSubmit={handleSendComment} className="flex gap-2 pt-2">
                    <input
                      type="text"
                      value={clientCommentInput}
                      onChange={(e) => setClientCommentInput(e.target.value)}
                      placeholder="أضف تعليقاً أو استفساراً لفريق الدعم الفني..."
                      className="flex-1 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-4 py-2.5 text-xs text-slate-900 dark:text-white focus:ring-2 focus:ring-indigo-500"
                    />
                    <button
                      type="submit"
                      disabled={!clientCommentInput.trim() || isSubmittingPublicAction}
                      className="px-5 py-2.5 bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white rounded-xl text-xs font-bold transition flex items-center gap-1.5 shadow-sm cursor-pointer"
                    >
                      <span>إرسال</span>
                      <Send className="w-3.5 h-3.5 rtl:rotate-180" />
                    </button>
                  </form>
                )}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Knowledge Base / FAQ Section */}
      <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 p-6 sm:p-8 shadow-sm space-y-6">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-100 dark:border-slate-800 pb-5">
          <div className="space-y-1">
            <h2 className="text-lg sm:text-xl font-black text-slate-900 dark:text-white flex items-center gap-2">
              <BookOpen className="w-5 h-5 text-indigo-600 dark:text-indigo-400" />
              <span>قاعدة المعرفة والأسئلة الشائعة</span>
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              إجابات سريعة لأكثر الاستفسارات شيوعاً حول متابعة البلاغات، الدفع الإلكتروني، واتفاقيات مستوى الخدمة.
            </p>
          </div>
          <div className="relative w-full md:w-80">
            <Search className="w-4 h-4 text-slate-400 absolute right-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={faqQuery}
              onChange={(e) => setFaqQuery(e.target.value)}
              placeholder="ابحث في الأسئلة الشائعة..."
              className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl pr-10 pl-3 py-2 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          {FAQ_CATEGORIES.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setFaqCategory(cat)}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition cursor-pointer ${
                faqCategory === cat
                  ? 'bg-indigo-600 text-white shadow-sm'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>

        {filteredFaqs.length === 0 ? (
          <div className="text-center py-8 text-xs text-slate-500 dark:text-slate-400">
            لا توجد أسئلة مطابقة لبحثك. يمكنك فتح بلاغ جديد ليتواصل معك فريق الدعم مباشرة.
          </div>
        ) : (
          <div className="space-y-2.5">
            {filteredFaqs.map((faq) => {
              const isOpen = openFaqId === faq.id;
              return (
                <div
                  key={faq.id}
                  className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-800/40 overflow-hidden transition"
                >
                  <button
                    type="button"
                    onClick={() => setOpenFaqId(isOpen ? null : faq.id)}
                    className="w-full px-4 py-3.5 flex items-center justify-between gap-3 text-right cursor-pointer hover:bg-slate-100/70 dark:hover:bg-slate-800/70 transition"
                  >
                    <div className="flex items-center gap-2.5 flex-wrap">
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-indigo-100 dark:bg-indigo-950 text-indigo-700 dark:text-indigo-300">
                        {faq.category}
                      </span>
                      <span className="font-bold text-xs sm:text-sm text-slate-900 dark:text-white">
                        {faq.question}
                      </span>
                    </div>
                    <ChevronDown
                      className={`w-4 h-4 text-slate-400 shrink-0 transition-transform ${isOpen ? 'rotate-180 text-indigo-500' : ''}`}
                    />
                  </button>
                  {isOpen && (
                    <div className="px-4 pb-4 pt-1 text-xs text-slate-600 dark:text-slate-300 leading-relaxed border-t border-slate-200/70 dark:border-slate-700/60">
                      {faq.answer}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};

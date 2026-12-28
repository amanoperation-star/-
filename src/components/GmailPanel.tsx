import React, { useCallback, useEffect, useState } from 'react';
import {
  Mail,
  Search,
  RefreshCw,
  Send,
  Reply,
  Ticket,
  Loader2,
  AlertCircle,
  CheckCircle2,
  X,
  Inbox,
  Plus,
} from 'lucide-react';
import {
  GmailMessageSummary,
  GoogleMeetUnauthorizedError,
  listGmailMessages,
  sendGmailMessage,
} from '../utils/googleMeet';
import { useLanguage } from '../context/LanguageContext';
import { ConfirmActionModal } from './ConfirmActionModal';

export interface EmailToTicketPreset {
  client: string;
  clientEmail: string;
  desc: string;
}

interface GmailPanelProps {
  accessToken: string;
  onUnauthorized: (message?: string) => void;
  onCreateTicketFromEmail?: (preset: EmailToTicketPreset) => void;
}

const formatEmailDate = (ms: number, isEn: boolean): string => {
  const d = new Date(ms);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString(isEn ? 'en-US' : 'ar-EG', {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
};

export const GmailPanel: React.FC<GmailPanelProps> = ({
  accessToken,
  onUnauthorized,
  onCreateTicketFromEmail,
}) => {
  const { language } = useLanguage();
  const isEn = language === 'en';

  const [messages, setMessages] = useState<GmailMessageSummary[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [searchQuery, setSearchQuery] = useState('');

  // Compose / Reply modal state
  const [isComposeOpen, setIsComposeOpen] = useState(false);
  const [composeTo, setComposeTo] = useState('');
  const [composeSubject, setComposeSubject] = useState('');
  const [composeBody, setComposeBody] = useState('');
  const [composeThreadId, setComposeThreadId] = useState<string | undefined>(undefined);
  const [isSending, setIsSending] = useState(false);

  const [confirmState, setConfirmState] = useState<{
    title: string;
    message: string;
    confirmLabel: string;
    action: () => Promise<void>;
  } | null>(null);

  const loadMessages = useCallback(
    async (query?: string) => {
      setIsLoading(true);
      setError(null);
      try {
        const list = await listGmailMessages(accessToken, {
          maxResults: 20,
          q: query,
        });
        setMessages(list);
        setSelectedId((prev) => {
          if (prev && list.some((m) => m.id === prev)) return prev;
          return list[0]?.id || null;
        });
      } catch (err: any) {
        if (err instanceof GoogleMeetUnauthorizedError) {
          onUnauthorized(err.message);
          return;
        }
        setError(
          err?.message || (isEn ? 'Failed to load Gmail messages.' : 'تعذر تحميل رسائل Gmail.')
        );
      } finally {
        setIsLoading(false);
      }
    },
    [accessToken, isEn, onUnauthorized]
  );

  useEffect(() => {
    void loadMessages();
  }, [loadMessages]);

  const selectedMessage = messages.find((m) => m.id === selectedId) || null;

  const openCompose = (replyTo?: GmailMessageSummary) => {
    setFeedback(null);
    if (replyTo) {
      setComposeTo(replyTo.fromEmail || '');
      const cleanSubject = replyTo.subject.replace(/^(re:\s*)+/i, '');
      setComposeSubject(`Re: ${cleanSubject}`);
      setComposeBody(
        `\n\n--- ${replyTo.fromName} ---\n${(replyTo.bodyText || replyTo.snippet).slice(0, 600)}`
      );
      setComposeThreadId(replyTo.threadId);
    } else {
      setComposeTo('');
      setComposeSubject('');
      setComposeBody('');
      setComposeThreadId(undefined);
    }
    setIsComposeOpen(true);
  };

  const handleRequestSend = (e: React.FormEvent) => {
    e.preventDefault();
    const to = composeTo.trim();
    const subject = composeSubject.trim();
    const body = composeBody.trim();

    if (!to || !to.includes('@')) {
      setFeedback({
        type: 'error',
        text: isEn ? 'Please enter a valid recipient email.' : 'يرجى إدخال بريد إلكتروني صحيح للمستلم.',
      });
      return;
    }

    // Sending email on behalf of the user ALWAYS requires explicit confirmation
    setConfirmState({
      title: isEn ? 'Confirm Send Email' : 'تأكيد إرسال البريد',
      message: isEn
        ? `Send this email to ${to} with subject "${subject || '(No Subject)'}"?`
        : `هل تريد إرسال هذه الرسالة إلى ${to} بعنوان "${subject || '(بدون عنوان)'}"؟`,
      confirmLabel: isEn ? 'Send Email' : 'إرسال الآن',
      action: async () => {
        setIsSending(true);
        setFeedback(null);
        try {
          await sendGmailMessage(accessToken, {
            to,
            subject,
            body,
            threadId: composeThreadId,
          });
          setFeedback({
            type: 'success',
            text: isEn ? 'Email sent via Gmail successfully.' : 'تم إرسال الرسالة بنجاح عبر Gmail.',
          });
          setIsComposeOpen(false);
          setComposeTo('');
          setComposeSubject('');
          setComposeBody('');
          setComposeThreadId(undefined);
        } catch (err: any) {
          if (err instanceof GoogleMeetUnauthorizedError) {
            onUnauthorized(err.message);
            return;
          }
          setFeedback({
            type: 'error',
            text: err?.message || (isEn ? 'Failed to send email.' : 'تعذر إرسال الرسالة.'),
          });
        } finally {
          setIsSending(false);
        }
      },
    });
  };

  const handleConvertToTicket = (msg: GmailMessageSummary) => {
    if (!onCreateTicketFromEmail) return;
    const snippetBody = (msg.bodyText || msg.snippet || '').slice(0, 1500);
    onCreateTicketFromEmail({
      client: msg.fromName || msg.fromEmail || 'عميل عبر Gmail',
      clientEmail: msg.fromEmail || '',
      desc: `${msg.subject}\n\n${snippetBody}`.trim(),
    });
  };

  return (
    <div className="space-y-5">
      {/* Toolbar */}
      <div className="rounded-2xl bg-white dark:bg-[#06324E]/90 border border-sky-200 dark:border-[#38BDF8]/30 p-4 shadow-sm flex flex-col md:flex-row gap-3 items-stretch md:items-center justify-between">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void loadMessages(searchQuery);
          }}
          className="flex-1 flex items-center gap-2"
        >
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute start-3.5 top-2.5" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={
                isEn
                  ? 'Search Gmail (e.g. from:support, invoice, urgent)...'
                  : 'بحث في Gmail (اسم المرسل، عنوان الرسالة، أو كلمة مفتاحية)...'
              }
              className="w-full ps-10 pe-3 py-2 rounded-xl bg-slate-50 dark:bg-[#00243A]/80 border border-slate-200 dark:border-[#38BDF8]/25 text-xs font-semibold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-rose-500"
            />
          </div>
          <button
            type="submit"
            disabled={isLoading}
            className="px-3.5 py-2 rounded-xl bg-sky-50 hover:bg-sky-100 text-sky-700 border border-sky-200 dark:bg-[#0A4A72] dark:hover:bg-[#0E5A88] dark:text-cyan-200 dark:border-[#38BDF8]/30 text-xs font-bold cursor-pointer disabled:opacity-60"
          >
            {isEn ? 'Search' : 'بحث'}
          </button>
        </form>

        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            onClick={() => void loadMessages(searchQuery)}
            disabled={isLoading}
            className="px-3.5 py-2 rounded-xl bg-slate-50 hover:bg-slate-100 text-slate-700 border border-slate-200 dark:bg-[#00243A]/80 dark:hover:bg-[#0A4A72] dark:text-sky-100 dark:border-[#38BDF8]/25 text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
            <span>{isEn ? 'Refresh' : 'تحديث'}</span>
          </button>
          <button
            type="button"
            onClick={() => openCompose()}
            className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-black flex items-center gap-1.5 shadow-sm cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>{isEn ? 'Compose Email' : 'رسالة جديدة'}</span>
          </button>
        </div>
      </div>

      {/* Feedback Banner */}
      {feedback && (
        <div
          className={`px-4 py-3 rounded-2xl border text-xs font-bold flex items-center justify-between gap-2 ${
            feedback.type === 'error'
              ? 'bg-rose-50 dark:bg-rose-950/40 border-rose-200 dark:border-rose-500/35 text-rose-700 dark:text-rose-300'
              : 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-500/35 text-emerald-700 dark:text-emerald-300'
          }`}
        >
          <div className="flex items-center gap-2">
            {feedback.type === 'error' ? (
              <AlertCircle className="w-4 h-4 shrink-0" />
            ) : (
              <CheckCircle2 className="w-4 h-4 shrink-0" />
            )}
            <span>{feedback.text}</span>
          </div>
          <button type="button" onClick={() => setFeedback(null)} className="cursor-pointer opacity-70 hover:opacity-100">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Error State with Retry */}
      {error && (
        <div className="p-4 rounded-2xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-500/35 text-xs font-bold text-rose-700 dark:text-rose-300 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
          <button
            type="button"
            onClick={() => void loadMessages(searchQuery)}
            className="px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white cursor-pointer"
          >
            {isEn ? 'Retry' : 'إعادة المحاولة'}
          </button>
        </div>
      )}

      {/* Inbox Split View */}
      {isLoading ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <div className="lg:col-span-5 space-y-2">
            {[1, 2, 3, 4, 5].map((i) => (
              <div
                key={i}
                className="h-20 rounded-2xl bg-slate-100 dark:bg-[#06324E]/60 border border-slate-200 dark:border-[#38BDF8]/15 animate-pulse"
              />
            ))}
          </div>
          <div className="lg:col-span-7 h-96 rounded-2xl bg-slate-100 dark:bg-[#06324E]/60 border border-slate-200 dark:border-[#38BDF8]/15 animate-pulse" />
        </div>
      ) : messages.length === 0 ? (
        <div className="rounded-3xl bg-white dark:bg-[#06324E]/80 border border-slate-200 dark:border-[#38BDF8]/25 p-10 text-center space-y-3">
          <Inbox className="w-10 h-10 mx-auto text-rose-500/70" />
          <p className="text-sm font-black text-slate-800 dark:text-white">
            {isEn ? 'No emails matched your search' : 'لا توجد رسائل مطابقة'}
          </p>
          <p className="text-xs text-slate-500 dark:text-sky-100/70">
            {isEn
              ? 'Try clearing the search query or compose a new email.'
              : 'جرّب مسح البحث أو إرسال رسالة جديدة.'}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          {/* Messages List */}
          <div className="lg:col-span-5 space-y-2 max-h-[600px] overflow-y-auto pe-1">
            {messages.map((msg) => {
              const isSelected = msg.id === selectedMessage?.id;
              return (
                <button
                  key={msg.id}
                  type="button"
                  onClick={() => setSelectedId(msg.id)}
                  className={`w-full text-start p-3.5 rounded-2xl border transition cursor-pointer space-y-1 ${
                    isSelected
                      ? 'bg-sky-50 border-sky-400 dark:bg-[#0A4A72] dark:border-cyan-400 shadow-sm'
                      : 'bg-white hover:bg-slate-50 border-slate-200 dark:bg-[#06324E]/85 dark:hover:bg-[#0A4A72]/60 dark:border-[#38BDF8]/20'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-black text-slate-900 dark:text-white truncate flex items-center gap-1.5">
                      {msg.isUnread && (
                        <span className="w-2 h-2 rounded-full bg-rose-500 shrink-0" />
                      )}
                      <span className="truncate">{msg.fromName}</span>
                    </span>
                    <span className="text-[10px] font-semibold text-slate-400 dark:text-sky-200/70 shrink-0">
                      {formatEmailDate(msg.internalDateMs, isEn)}
                    </span>
                  </div>
                  <div className="text-xs font-bold text-slate-800 dark:text-sky-100 truncate">
                    {msg.subject}
                  </div>
                  <p className="text-[11px] text-slate-500 dark:text-sky-100/70 line-clamp-2">
                    {msg.snippet}
                  </p>
                </button>
              );
            })}
          </div>

          {/* Message Reader (plain-text only, zero raw HTML injection) */}
          <div className="lg:col-span-7">
            {selectedMessage && (
              <div className="rounded-3xl bg-white dark:bg-[#06324E]/90 border border-slate-200 dark:border-[#38BDF8]/25 p-5 shadow-sm space-y-4">
                <div className="space-y-2 pb-4 border-b border-slate-150 dark:border-[#38BDF8]/20">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <h3 className="text-base font-black text-slate-900 dark:text-white leading-snug">
                      {selectedMessage.subject}
                    </h3>
                    <div className="flex items-center gap-2 flex-wrap">
                      {onCreateTicketFromEmail && (
                        <button
                          type="button"
                          onClick={() => handleConvertToTicket(selectedMessage)}
                          className="px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer shadow-xs"
                        >
                          <Ticket className="w-3.5 h-3.5" />
                          <span>{isEn ? 'Convert to Ticket' : 'تحويل لتذكرة'}</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => openCompose(selectedMessage)}
                        className="px-3 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                      >
                        <Reply className="w-3.5 h-3.5" />
                        <span>{isEn ? 'Reply' : 'رد'}</span>
                      </button>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-sky-200/80">
                    <div>
                      <span className="font-bold text-slate-700 dark:text-white">
                        {selectedMessage.fromName}
                      </span>{' '}
                      {selectedMessage.fromEmail && (
                        <span dir="ltr" className="font-mono text-[11px]">
                          &lt;{selectedMessage.fromEmail}&gt;
                        </span>
                      )}
                    </div>
                    <span className="text-[11px]">
                      {formatEmailDate(selectedMessage.internalDateMs, isEn)}
                    </span>
                  </div>
                </div>

                <div className="text-xs sm:text-[13px] text-slate-700 dark:text-sky-50/90 leading-relaxed whitespace-pre-wrap break-words max-h-[420px] overflow-y-auto">
                  {selectedMessage.bodyText || selectedMessage.snippet || (isEn ? '(Empty message)' : '(رسالة فارغة)')}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Compose / Reply Modal */}
      {isComposeOpen && (
        <div
          className="fixed inset-0 z-[90] bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => !isSending && setIsComposeOpen(false)}
        >
          <form
            onSubmit={handleRequestSend}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg rounded-3xl bg-white dark:bg-[#06324E] border border-slate-200 dark:border-[#38BDF8]/30 shadow-2xl overflow-hidden"
          >
            <div className="px-5 py-4 border-b border-slate-200 dark:border-[#38BDF8]/20 flex items-center justify-between bg-slate-50 dark:bg-[#00243A]/70">
              <h3 className="text-sm font-black text-slate-900 dark:text-white flex items-center gap-2">
                <Mail className="w-4 h-4 text-rose-500" />
                <span>
                  {composeThreadId
                    ? isEn
                      ? 'Reply via Gmail'
                      : 'رد عبر Gmail'
                    : isEn
                    ? 'New Email via Gmail'
                    : 'رسالة جديدة عبر Gmail'}
                </span>
              </h3>
              <button
                type="button"
                onClick={() => setIsComposeOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-3.5">
              <div>
                <label className="block text-[11px] font-bold text-slate-700 dark:text-sky-100 mb-1">
                  {isEn ? 'To *' : 'إلى *'}
                </label>
                <input
                  type="email"
                  dir="ltr"
                  required
                  value={composeTo}
                  onChange={(e) => setComposeTo(e.target.value)}
                  placeholder="recipient@example.com"
                  className="w-full px-3.5 py-2 rounded-xl bg-slate-50 dark:bg-[#00243A] border border-slate-200 dark:border-[#38BDF8]/25 text-xs font-semibold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-rose-500"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-700 dark:text-sky-100 mb-1">
                  {isEn ? 'Subject *' : 'الموضوع *'}
                </label>
                <input
                  type="text"
                  required
                  value={composeSubject}
                  onChange={(e) => setComposeSubject(e.target.value)}
                  placeholder={isEn ? 'Email subject...' : 'موضوع الرسالة...'}
                  className="w-full px-3.5 py-2 rounded-xl bg-slate-50 dark:bg-[#00243A] border border-slate-200 dark:border-[#38BDF8]/25 text-xs font-semibold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-rose-500"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-700 dark:text-sky-100 mb-1">
                  {isEn ? 'Message *' : 'نص الرسالة *'}
                </label>
                <textarea
                  rows={7}
                  required
                  value={composeBody}
                  onChange={(e) => setComposeBody(e.target.value)}
                  placeholder={isEn ? 'Write your message here...' : 'اكتب رسالتك هنا...'}
                  className="w-full px-3.5 py-2 rounded-xl bg-slate-50 dark:bg-[#00243A] border border-slate-200 dark:border-[#38BDF8]/25 text-xs font-semibold text-slate-900 dark:text-white resize-none focus:outline-none focus:ring-2 focus:ring-rose-500"
                />
              </div>
            </div>

            <div className="px-5 py-3.5 border-t border-slate-200 dark:border-[#38BDF8]/20 bg-slate-50 dark:bg-[#00243A]/70 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setIsComposeOpen(false)}
                disabled={isSending}
                className="px-4 py-2 rounded-xl bg-slate-200/80 hover:bg-slate-300 text-slate-800 dark:bg-slate-800 dark:hover:bg-slate-700 dark:text-slate-200 text-xs font-bold cursor-pointer"
              >
                {isEn ? 'Cancel' : 'إلغاء'}
              </button>
              <button
                type="submit"
                disabled={isSending}
                className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-black flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
              >
                {isSending ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
                <span>{isEn ? 'Send' : 'إرسال'}</span>
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Mandatory confirmation modal before sending any email */}
      <ConfirmActionModal
        isOpen={Boolean(confirmState)}
        title={confirmState?.title || ''}
        message={confirmState?.message || ''}
        confirmLabel={confirmState?.confirmLabel}
        tone="warning"
        onCancel={() => setConfirmState(null)}
        onConfirm={() => {
          const action = confirmState?.action;
          setConfirmState(null);
          if (action) void action();
        }}
      />
    </div>
  );
};

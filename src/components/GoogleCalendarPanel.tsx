import React, { useCallback, useEffect, useState } from 'react';
import {
  Calendar,
  Plus,
  RefreshCw,
  Search,
  Video,
  ExternalLink,
  Trash2,
  Edit3,
  Users,
  Clock,
  MapPin,
  Loader2,
  AlertCircle,
  CheckCircle2,
  X,
} from 'lucide-react';
import { CabBusinessActivity, CrisisIncident } from '../types';
import {
  GoogleCalendarEvent,
  GoogleMeetUnauthorizedError,
  createCalendarEvent,
  deleteCalendarEvent,
  getCalendarEventMeetLink,
  isSafeCalendarUrl,
  listCalendarEvents,
  updateCalendarEvent,
} from '../utils/googleMeet';
import { useLanguage } from '../context/LanguageContext';
import { ConfirmActionModal } from './ConfirmActionModal';

interface GoogleCalendarPanelProps {
  accessToken: string;
  onUnauthorized: (message?: string) => void;
  cabActivities?: CabBusinessActivity[];
  crisisIncidents?: CrisisIncident[];
}

const pad2 = (n: number) => String(n).padStart(2, '0');

const toLocalDateInput = (d: Date) =>
  `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;

const toLocalTimeInput = (d: Date) => `${pad2(d.getHours())}:${pad2(d.getMinutes())}`;

const formatEventRange = (event: GoogleCalendarEvent, isEn: boolean): string => {
  const startRaw = event.start?.dateTime || event.start?.date;
  const endRaw = event.end?.dateTime || event.end?.date;
  if (!startRaw) return '—';

  if (event.start?.date && !event.start?.dateTime) {
    return `${startRaw} (${isEn ? 'All day' : 'طوال اليوم'})`;
  }

  const start = new Date(startRaw);
  const end = endRaw ? new Date(endRaw) : null;
  if (Number.isNaN(start.getTime())) return startRaw;

  const locale = isEn ? 'en-US' : 'ar-EG';
  const datePart = start.toLocaleDateString(locale, {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  });
  const startTime = start.toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' });
  const endTime =
    end && !Number.isNaN(end.getTime())
      ? end.toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' })
      : '';
  return endTime ? `${datePart} • ${startTime} – ${endTime}` : `${datePart} • ${startTime}`;
};

export const GoogleCalendarPanel: React.FC<GoogleCalendarPanelProps> = ({
  accessToken,
  onUnauthorized,
  cabActivities = [],
  crisisIncidents = [],
}) => {
  const { language } = useLanguage();
  const isEn = language === 'en';

  const [events, setEvents] = useState<GoogleCalendarEvent[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [searchQuery, setSearchQuery] = useState('');

  // Form modal state (Create or Edit)
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingEvent, setEditingEvent] = useState<GoogleCalendarEvent | null>(null);
  const [summary, setSummary] = useState('');
  const [description, setDescription] = useState('');
  const [location, setLocation] = useState('');
  const [dateStr, setDateStr] = useState(() => toLocalDateInput(new Date()));
  const [startTimeStr, setStartTimeStr] = useState('10:00');
  const [endTimeStr, setEndTimeStr] = useState('11:00');
  const [attendeesStr, setAttendeesStr] = useState('');
  const [addGoogleMeet, setAddGoogleMeet] = useState(true);
  const [isSaving, setIsSaving] = useState(false);

  const [confirmState, setConfirmState] = useState<{
    title: string;
    message: string;
    confirmLabel: string;
    tone: 'danger' | 'warning';
    action: () => Promise<void>;
  } | null>(null);

  const loadEvents = useCallback(
    async (query?: string) => {
      setIsLoading(true);
      setError(null);
      try {
        const items = await listCalendarEvents(accessToken, {
          maxResults: 30,
          q: query,
        });
        setEvents(items);
      } catch (err: any) {
        if (err instanceof GoogleMeetUnauthorizedError) {
          onUnauthorized(err.message);
          return;
        }
        setError(
          err?.message ||
            (isEn ? 'Failed to load Google Calendar events.' : 'تعذر تحميل أحداث Google Calendar.')
        );
      } finally {
        setIsLoading(false);
      }
    },
    [accessToken, isEn, onUnauthorized]
  );

  useEffect(() => {
    void loadEvents();
  }, [loadEvents]);

  const resetForm = () => {
    const now = new Date();
    const start = new Date(now.getTime() + 60 * 60 * 1000);
    start.setMinutes(0, 0, 0);
    const end = new Date(start.getTime() + 60 * 60 * 1000);

    setEditingEvent(null);
    setSummary('');
    setDescription('');
    setLocation('');
    setDateStr(toLocalDateInput(start));
    setStartTimeStr(toLocalTimeInput(start));
    setEndTimeStr(toLocalTimeInput(end));
    setAttendeesStr('');
    setAddGoogleMeet(true);
  };

  const openCreateForm = (preset?: { title: string; description?: string }) => {
    resetForm();
    if (preset) {
      setSummary(preset.title);
      if (preset.description) setDescription(preset.description);
    }
    setIsFormOpen(true);
  };

  const openEditForm = (event: GoogleCalendarEvent) => {
    setEditingEvent(event);
    setSummary(event.summary || '');
    setDescription(event.description || '');
    setLocation(event.location || '');
    const start = event.start?.dateTime ? new Date(event.start.dateTime) : new Date();
    const end = event.end?.dateTime
      ? new Date(event.end.dateTime)
      : new Date(start.getTime() + 60 * 60 * 1000);
    if (!Number.isNaN(start.getTime())) {
      setDateStr(toLocalDateInput(start));
      setStartTimeStr(toLocalTimeInput(start));
    }
    if (!Number.isNaN(end.getTime())) {
      setEndTimeStr(toLocalTimeInput(end));
    }
    setAttendeesStr(
      (event.attendees || [])
        .map((a) => a.email || '')
        .filter(Boolean)
        .join(', ')
    );
    setAddGoogleMeet(false);
    setIsFormOpen(true);
  };

  const buildPayload = () => {
    const startDate = new Date(`${dateStr}T${startTimeStr}:00`);
    const endDate = new Date(`${dateStr}T${endTimeStr}:00`);
    if (Number.isNaN(startDate.getTime()) || Number.isNaN(endDate.getTime())) {
      throw new Error(isEn ? 'Please select a valid date and time.' : 'يرجى تحديد تاريخ ووقت صحيحين.');
    }
    if (endDate <= startDate) {
      throw new Error(
        isEn
          ? 'End time must be after start time.'
          : 'يجب أن يكون وقت النهاية بعد وقت البداية.'
      );
    }
    const attendees = attendeesStr
      .split(/[,;\n]+/)
      .map((s) => s.trim())
      .filter((s) => s.includes('@'));

    return {
      summary: summary.trim(),
      description: description.trim(),
      location: location.trim(),
      startDateTime: startDate.toISOString(),
      endDateTime: endDate.toISOString(),
      attendees,
      addGoogleMeet,
    };
  };

  const handleSubmitForm = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    if (!summary.trim()) {
      setFeedback({
        type: 'error',
        text: isEn ? 'Event title is required.' : 'يرجى كتابة عنوان الحدث.',
      });
      return;
    }

    let payload;
    try {
      payload = buildPayload();
    } catch (err: any) {
      setFeedback({ type: 'error', text: err.message });
      return;
    }

    // Modifying an existing Google Calendar event requires explicit user confirmation
    if (editingEvent) {
      const targetId = editingEvent.id;
      const oldTitle = editingEvent.summary || '';
      setConfirmState({
        title: isEn ? 'Confirm Event Update' : 'تأكيد تعديل الحدث',
        message: isEn
          ? `Save changes to "${oldTitle || payload.summary}" on your Google Calendar?`
          : `هل تريد حفظ التعديلات على حدث "${oldTitle || payload.summary}" في Google Calendar؟`,
        confirmLabel: isEn ? 'Save Changes' : 'حفظ التعديل',
        tone: 'warning',
        action: async () => {
          setIsSaving(true);
          try {
            await updateCalendarEvent(accessToken, targetId, payload);
            setFeedback({
              type: 'success',
              text: isEn ? 'Event updated successfully.' : 'تم تحديث الحدث بنجاح على Google Calendar.',
            });
            setIsFormOpen(false);
            await loadEvents(searchQuery);
          } catch (err: any) {
            if (err instanceof GoogleMeetUnauthorizedError) {
              onUnauthorized(err.message);
              return;
            }
            setFeedback({
              type: 'error',
              text: err?.message || (isEn ? 'Failed to update event.' : 'تعذر تعديل الحدث.'),
            });
          } finally {
            setIsSaving(false);
          }
        },
      });
      return;
    }

    setIsSaving(true);
    try {
      const created = await createCalendarEvent(accessToken, payload);
      const meetLink = getCalendarEventMeetLink(created);
      setFeedback({
        type: 'success',
        text: meetLink
          ? isEn
            ? 'Event created with a Google Meet link.'
            : 'تم إنشاء الحدث بنجاح مع رابط Google Meet تلقائي.'
          : isEn
          ? 'Event created on Google Calendar.'
          : 'تم إضافة الحدث بنجاح إلى Google Calendar.',
      });
      setIsFormOpen(false);
      await loadEvents(searchQuery);
    } catch (err: any) {
      if (err instanceof GoogleMeetUnauthorizedError) {
        onUnauthorized(err.message);
        return;
      }
      setFeedback({
        type: 'error',
        text: err?.message || (isEn ? 'Failed to create event.' : 'تعذر إنشاء الحدث.'),
      });
    } finally {
      setIsSaving(false);
    }
  };

  const requestDeleteEvent = (event: GoogleCalendarEvent) => {
    setConfirmState({
      title: isEn ? 'Delete Calendar Event' : 'حذف حدث من التقويم',
      message: isEn
        ? `Permanently delete "${event.summary || 'Untitled event'}" from your Google Calendar?`
        : `هل أنت متأكد من حذف حدث "${event.summary || 'بدون عنوان'}" نهائياً من Google Calendar؟`,
      confirmLabel: isEn ? 'Delete Event' : 'حذف الحدث',
      tone: 'danger',
      action: async () => {
        try {
          await deleteCalendarEvent(accessToken, event.id);
          setEvents((prev) => prev.filter((item) => item.id !== event.id));
          setFeedback({
            type: 'success',
            text: isEn ? 'Event deleted.' : 'تم حذف الحدث من التقويم.',
          });
        } catch (err: any) {
          if (err instanceof GoogleMeetUnauthorizedError) {
            onUnauthorized(err.message);
            return;
          }
          setFeedback({
            type: 'error',
            text: err?.message || (isEn ? 'Failed to delete event.' : 'تعذر حذف الحدث.'),
          });
        }
      },
    });
  };

  return (
    <div className="space-y-5">
      {/* Toolbar */}
      <div className="rounded-2xl bg-white dark:bg-[#06324E]/90 border border-sky-200 dark:border-[#38BDF8]/30 p-4 shadow-sm flex flex-col md:flex-row gap-3 items-stretch md:items-center justify-between">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void loadEvents(searchQuery);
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
                  ? 'Search upcoming events on Google Calendar...'
                  : 'بحث في أحداث Google Calendar القادمة...'
              }
              className="w-full ps-10 pe-3 py-2 rounded-xl bg-slate-50 dark:bg-[#00243A]/80 border border-slate-200 dark:border-[#38BDF8]/25 text-xs font-semibold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-sky-500"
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
            onClick={() => void loadEvents(searchQuery)}
            disabled={isLoading}
            className="px-3.5 py-2 rounded-xl bg-slate-50 hover:bg-slate-100 text-slate-700 border border-slate-200 dark:bg-[#00243A]/80 dark:hover:bg-[#0A4A72] dark:text-sky-100 dark:border-[#38BDF8]/25 text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
            <span>{isEn ? 'Refresh' : 'تحديث'}</span>
          </button>
          <button
            type="button"
            onClick={() => openCreateForm()}
            className="px-4 py-2 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-black flex items-center gap-1.5 shadow-sm cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>{isEn ? 'New Event' : 'جدولة اجتماع جديد'}</span>
          </button>
        </div>
      </div>

      {/* Quick Presets from CAB / Crisis */}
      {(cabActivities.length > 0 || crisisIncidents.length > 0) && (
        <div className="flex flex-wrap items-center gap-2 text-[11px]">
          <span className="font-bold text-slate-500 dark:text-sky-200/70">
            {isEn ? 'Quick schedule from:' : 'جدولة سريعة من:'}
          </span>
          {cabActivities.slice(0, 2).map((cab) => (
            <button
              key={cab.id}
              type="button"
              onClick={() =>
                openCreateForm({
                  title: `CAB Review: ${cab.activityName || cab.id}`,
                  description: `نشاط CAB: ${cab.activityName || cab.id}\nالنطاق: ${cab.scope || '—'}`,
                })
              }
              className="px-2.5 py-1 rounded-lg bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 dark:bg-indigo-950/50 dark:text-indigo-200 dark:border-indigo-500/35 font-bold cursor-pointer truncate max-w-[240px]"
            >
              + CAB: {cab.activityName || cab.id}
            </button>
          ))}
          {crisisIncidents.slice(0, 2).map((crisis) => (
            <button
              key={crisis.id}
              type="button"
              onClick={() =>
                openCreateForm({
                  title: `War Room: ${crisis.systemAffected || crisis.id}`,
                  description: `أزمة: ${crisis.systemAffected || '—'}\nالأثر: ${crisis.impact || '—'}`,
                })
              }
              className="px-2.5 py-1 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 dark:bg-rose-950/50 dark:text-rose-200 dark:border-rose-500/35 font-bold cursor-pointer truncate max-w-[240px]"
            >
              + أزمة: {crisis.systemAffected || crisis.id}
            </button>
          ))}
        </div>
      )}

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
            onClick={() => void loadEvents(searchQuery)}
            className="px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white cursor-pointer"
          >
            {isEn ? 'Retry' : 'إعادة المحاولة'}
          </button>
        </div>
      )}

      {/* Events List */}
      {isLoading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <div
              key={i}
              className="h-36 rounded-2xl bg-slate-100 dark:bg-[#06324E]/60 border border-slate-200 dark:border-[#38BDF8]/15 animate-pulse"
            />
          ))}
        </div>
      ) : events.length === 0 ? (
        <div className="rounded-3xl bg-white dark:bg-[#06324E]/80 border border-slate-200 dark:border-[#38BDF8]/25 p-10 text-center space-y-3">
          <Calendar className="w-10 h-10 mx-auto text-sky-500/70" />
          <p className="text-sm font-black text-slate-800 dark:text-white">
            {isEn ? 'No upcoming events found' : 'لا توجد أحداث قادمة حالياً'}
          </p>
          <p className="text-xs text-slate-500 dark:text-sky-100/70">
            {isEn
              ? 'Schedule a new CAB review, crisis war room, or team meeting with a Google Meet link.'
              : 'يمكنك جدولة اجتماع CAB أو غرفة طوارئ جديدة وإضافة رابط Google Meet تلقائياً.'}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {events.map((ev) => {
            const meetLink = getCalendarEventMeetLink(ev);
            const hasSafeCalLink = isSafeCalendarUrl(ev.htmlLink);
            return (
              <div
                key={ev.id}
                className="rounded-2xl bg-white dark:bg-[#06324E]/90 border border-slate-200 dark:border-[#38BDF8]/25 p-4 shadow-sm hover:border-sky-400/60 transition flex flex-col justify-between gap-3"
              >
                <div className="space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="text-sm font-black text-slate-900 dark:text-white leading-snug">
                      {ev.summary || (isEn ? '(Untitled Event)' : '(حدث بدون عنوان)')}
                    </h3>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => openEditForm(ev)}
                        className="p-1.5 rounded-lg text-slate-500 hover:text-sky-600 hover:bg-sky-50 dark:text-sky-200/70 dark:hover:bg-[#0A4A72] cursor-pointer"
                        title={isEn ? 'Edit event' : 'تعديل الحدث'}
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => requestDeleteEvent(ev)}
                        className="p-1.5 rounded-lg text-slate-500 hover:text-rose-600 hover:bg-rose-50 dark:text-sky-200/70 dark:hover:bg-rose-950/60 cursor-pointer"
                        title={isEn ? 'Delete event' : 'حذف الحدث'}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 text-[11px] font-bold text-sky-700 dark:text-cyan-300">
                    <Clock className="w-3.5 h-3.5 shrink-0" />
                    <span>{formatEventRange(ev, isEn)}</span>
                  </div>

                  {ev.location && (
                    <div className="flex items-center gap-1.5 text-[11px] text-slate-600 dark:text-sky-100/75">
                      <MapPin className="w-3.5 h-3.5 shrink-0" />
                      <span className="truncate">{ev.location}</span>
                    </div>
                  )}

                  {ev.description && (
                    <p className="text-[11px] text-slate-600 dark:text-sky-100/75 line-clamp-2 whitespace-pre-line">
                      {ev.description}
                    </p>
                  )}

                  {ev.attendees && ev.attendees.length > 0 && (
                    <div className="flex items-center gap-1.5 text-[11px] text-slate-500 dark:text-sky-200/70">
                      <Users className="w-3.5 h-3.5 shrink-0" />
                      <span className="truncate" dir="ltr">
                        {ev.attendees
                          .map((a) => a.email)
                          .filter(Boolean)
                          .slice(0, 3)
                          .join(', ')}
                        {ev.attendees.length > 3 ? ` +${ev.attendees.length - 3}` : ''}
                      </span>
                    </div>
                  )}
                </div>

                <div className="flex items-center gap-2 pt-2 border-t border-slate-100 dark:border-[#38BDF8]/15 flex-wrap">
                  {meetLink && (
                    <a
                      href={meetLink}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-bold flex items-center gap-1.5 transition"
                    >
                      <Video className="w-3.5 h-3.5" />
                      <span>{isEn ? 'Join Meet' : 'دخول Google Meet'}</span>
                    </a>
                  )}
                  {hasSafeCalLink && ev.htmlLink && (
                    <a
                      href={ev.htmlLink}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 dark:bg-[#00243A] dark:hover:bg-[#0A4A72] dark:text-sky-100 text-[11px] font-bold flex items-center gap-1.5 transition"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                      <span>{isEn ? 'Open in Calendar' : 'فتح في التقويم'}</span>
                    </a>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Create / Edit Event Modal */}
      {isFormOpen && (
        <div
          className="fixed inset-0 z-[90] bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => !isSaving && setIsFormOpen(false)}
        >
          <form
            onSubmit={handleSubmitForm}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg rounded-3xl bg-white dark:bg-[#06324E] border border-slate-200 dark:border-[#38BDF8]/30 shadow-2xl overflow-hidden"
          >
            <div className="px-5 py-4 border-b border-slate-200 dark:border-[#38BDF8]/20 flex items-center justify-between bg-slate-50 dark:bg-[#00243A]/70">
              <h3 className="text-sm font-black text-slate-900 dark:text-white flex items-center gap-2">
                <Calendar className="w-4 h-4 text-sky-500" />
                <span>
                  {editingEvent
                    ? isEn
                      ? 'Edit Calendar Event'
                      : 'تعديل حدث في التقويم'
                    : isEn
                    ? 'Schedule New Event'
                    : 'جدولة اجتماع جديد'}
                </span>
              </h3>
              <button
                type="button"
                onClick={() => setIsFormOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-3.5 max-h-[75vh] overflow-y-auto">
              <div>
                <label className="block text-[11px] font-bold text-slate-700 dark:text-sky-100 mb-1">
                  {isEn ? 'Event Title *' : 'عنوان الاجتماع / الحدث *'}
                </label>
                <input
                  type="text"
                  required
                  value={summary}
                  onChange={(e) => setSummary(e.target.value)}
                  placeholder={isEn ? 'e.g. Weekly CAB Review' : 'مثال: اجتماع مراجعة التغييرات CAB'}
                  className="w-full px-3.5 py-2 rounded-xl bg-slate-50 dark:bg-[#00243A] border border-slate-200 dark:border-[#38BDF8]/25 text-xs font-semibold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-sky-500"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 dark:text-sky-100 mb-1">
                    {isEn ? 'Date' : 'التاريخ'}
                  </label>
                  <input
                    type="date"
                    required
                    value={dateStr}
                    onChange={(e) => setDateStr(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#00243A] border border-slate-200 dark:border-[#38BDF8]/25 text-xs font-semibold text-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 dark:text-sky-100 mb-1">
                    {isEn ? 'Start' : 'من الساعة'}
                  </label>
                  <input
                    type="time"
                    required
                    value={startTimeStr}
                    onChange={(e) => setStartTimeStr(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#00243A] border border-slate-200 dark:border-[#38BDF8]/25 text-xs font-semibold text-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 dark:text-sky-100 mb-1">
                    {isEn ? 'End' : 'إلى الساعة'}
                  </label>
                  <input
                    type="time"
                    required
                    value={endTimeStr}
                    onChange={(e) => setEndTimeStr(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#00243A] border border-slate-200 dark:border-[#38BDF8]/25 text-xs font-semibold text-slate-900 dark:text-white"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-700 dark:text-sky-100 mb-1">
                  {isEn ? 'Attendees (emails separated by comma)' : 'المدعوون (إيميلات مفصولة بفاصلة)'}
                </label>
                <input
                  type="text"
                  dir="ltr"
                  value={attendeesStr}
                  onChange={(e) => setAttendeesStr(e.target.value)}
                  placeholder="team1@aman.eg, team2@aman.eg"
                  className="w-full px-3.5 py-2 rounded-xl bg-slate-50 dark:bg-[#00243A] border border-slate-200 dark:border-[#38BDF8]/25 text-xs font-semibold text-slate-900 dark:text-white"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-700 dark:text-sky-100 mb-1">
                  {isEn ? 'Location (optional)' : 'المكان (اختياري)'}
                </label>
                <input
                  type="text"
                  value={location}
                  onChange={(e) => setLocation(e.target.value)}
                  placeholder={isEn ? 'Meeting room or Online' : 'قاعة الاجتماعات أو أونلاين'}
                  className="w-full px-3.5 py-2 rounded-xl bg-slate-50 dark:bg-[#00243A] border border-slate-200 dark:border-[#38BDF8]/25 text-xs font-semibold text-slate-900 dark:text-white"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-700 dark:text-sky-100 mb-1">
                  {isEn ? 'Description / Agenda' : 'الوصف / جدول الأعمال'}
                </label>
                <textarea
                  rows={3}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder={isEn ? 'Event notes or ticket references...' : 'تفاصيل الاجتماع أو أرقام التذاكر المرتبطة...'}
                  className="w-full px-3.5 py-2 rounded-xl bg-slate-50 dark:bg-[#00243A] border border-slate-200 dark:border-[#38BDF8]/25 text-xs font-semibold text-slate-900 dark:text-white resize-none"
                />
              </div>

              {!editingEvent && (
                <label className="flex items-center gap-2.5 p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/35 border border-emerald-200 dark:border-emerald-500/30 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={addGoogleMeet}
                    onChange={(e) => setAddGoogleMeet(e.target.checked)}
                    className="w-4 h-4 accent-emerald-600 rounded"
                  />
                  <Video className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                  <span className="text-xs font-bold text-emerald-800 dark:text-emerald-200">
                    {isEn
                      ? 'Automatically generate and attach a Google Meet link'
                      : 'إنشاء وإرفاق رابط Google Meet تلقائياً'}
                  </span>
                </label>
              )}
            </div>

            <div className="px-5 py-3.5 border-t border-slate-200 dark:border-[#38BDF8]/20 bg-slate-50 dark:bg-[#00243A]/70 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setIsFormOpen(false)}
                disabled={isSaving}
                className="px-4 py-2 rounded-xl bg-slate-200/80 hover:bg-slate-300 text-slate-800 dark:bg-slate-800 dark:hover:bg-slate-700 dark:text-slate-200 text-xs font-bold cursor-pointer"
              >
                {isEn ? 'Cancel' : 'إلغاء'}
              </button>
              <button
                type="submit"
                disabled={isSaving}
                className="px-4 py-2 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-black flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
              >
                {isSaving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>
                  {editingEvent
                    ? isEn
                      ? 'Update Event'
                      : 'حفظ التعديلات'
                    : isEn
                    ? 'Create Event'
                    : 'إنشاء الحدث'}
                </span>
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Mandatory confirmation modal for Calendar updates and deletes */}
      <ConfirmActionModal
        isOpen={Boolean(confirmState)}
        title={confirmState?.title || ''}
        message={confirmState?.message || ''}
        confirmLabel={confirmState?.confirmLabel}
        tone={confirmState?.tone || 'danger'}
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

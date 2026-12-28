import React, { useEffect, useRef, useState } from 'react';
import {
  Mic,
  Square,
  Sparkles,
  Copy,
  Check,
  Download,
  Trash2,
  Loader2,
  AlertCircle,
  FileText,
  CheckCircle2,
  ListChecks,
  HelpCircle,
  Upload,
  Clock,
} from 'lucide-react';
import { authFetch } from '../utils/authSession';
import { useLanguage } from '../context/LanguageContext';
import { ConfirmActionModal } from './ConfirmActionModal';

export interface StructuredMeetingMinutes {
  title: string;
  executiveSummary: string;
  keyPoints: string[];
  decisions: string[];
  actionItems: Array<{
    task: string;
    owner: string;
    dueHint: string;
    priority: string;
  }>;
  openQuestions: string[];
}

export interface SavedMeetingNote {
  id: string;
  createdAt: string;
  rawNotes: string;
  minutes: StructuredMeetingMinutes;
}

const ARCHIVE_KEY = 'ENTERPRISE_MEETING_NOTES_ARCHIVE_V1';

const formatDuration = (sec: number) => {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
};

const formatMinutesAsMarkdown = (note: SavedMeetingNote, isEn: boolean): string => {
  const m = note.minutes;
  const dateStr = new Date(note.createdAt).toLocaleString(isEn ? 'en-US' : 'ar-EG');
  const lines: string[] = [
    `# ${m.title}`,
    `${isEn ? 'Date' : 'التاريخ'}: ${dateStr}`,
    '',
    `## ${isEn ? 'Executive Summary' : 'الملخص التنفيذي'}`,
    m.executiveSummary,
    '',
  ];
  if (m.keyPoints.length > 0) {
    lines.push(`## ${isEn ? 'Key Discussion Points' : 'أهم النقاط التي نوقشت'}`);
    m.keyPoints.forEach((p, idx) => lines.push(`${idx + 1}. ${p}`));
    lines.push('');
  }
  if (m.decisions.length > 0) {
    lines.push(`## ${isEn ? 'Decisions' : 'القرارات المعتمدة'}`);
    m.decisions.forEach((d) => lines.push(`- ${d}`));
    lines.push('');
  }
  if (m.actionItems.length > 0) {
    lines.push(`## ${isEn ? 'Action Items' : 'المهام والتكليفات'}`);
    m.actionItems.forEach((a) => {
      const due = a.dueHint ? ` | ${a.dueHint}` : '';
      lines.push(`- [ ] ${a.task} — **${a.owner}** (${a.priority}${due})`);
    });
    lines.push('');
  }
  if (m.openQuestions.length > 0) {
    lines.push(`## ${isEn ? 'Open Questions & Risks' : 'الأسئلة المفتوحة والمخاطر'}`);
    m.openQuestions.forEach((q) => lines.push(`- ${q}`));
  }
  return lines.join('\n');
};

const blobToBase64 = (blob: Blob): Promise<string> =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const res = String(reader.result || '');
      const base64 = res.includes(',') ? res.split(',')[1] : res;
      resolve(base64);
    };
    reader.onerror = reject;
    reader.readAsDataURL(blob);
  });

export const MeetingNotesPanel: React.FC = () => {
  const { language } = useLanguage();
  const isEn = language === 'en';

  const [meetingTitle, setMeetingTitle] = useState('');
  const [rawNotes, setRawNotes] = useState('');
  const [activeNote, setActiveNote] = useState<SavedMeetingNote | null>(null);
  const [archive, setArchive] = useState<SavedMeetingNote[]>(() => {
    try {
      const saved = localStorage.getItem(ARCHIVE_KEY);
      const parsed = saved ? JSON.parse(saved) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  });

  // Audio recording states
  const [isRecording, setIsRecording] = useState(false);
  const [recordSeconds, setRecordSeconds] = useState(0);
  const [isTranscribing, setIsTranscribing] = useState(false);
  const [isOrganizing, setIsOrganizing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [pendingDeleteId, setPendingDeleteId] = useState<string | null>(null);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<number | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current) window.clearInterval(timerRef.current);
      if (mediaStreamRef.current) {
        mediaStreamRef.current.getTracks().forEach((t) => t.stop());
      }
    };
  }, []);

  const persistArchive = (next: SavedMeetingNote[]) => {
    setArchive(next);
    try {
      localStorage.setItem(ARCHIVE_KEY, JSON.stringify(next.slice(0, 50)));
    } catch {}
  };

  const transcribeBlob = async (blob: Blob, mimeType: string) => {
    setIsTranscribing(true);
    setError(null);
    try {
      if (blob.size > 14 * 1024 * 1024) {
        throw new Error(
          isEn
            ? 'Audio file is too large (max ~14 MB).'
            : 'حجم الملف الصوتي كبير جداً (الحد الأقصى حوالي 14 ميجابايت).'
        );
      }
      const audioBase64 = await blobToBase64(blob);
      const resp = await authFetch('/api/ai/meeting-notes/transcribe', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ audioBase64, mimeType }),
      });
      const data = await resp.json().catch(() => ({}));
      if (!resp.ok || data.status !== 'ok') {
        throw new Error(
          data.error ||
            (isEn ? 'Failed to transcribe meeting audio.' : 'تعذر تفريغ التسجيل الصوتي.')
        );
      }
      const transcript = String(data.transcript || '').trim();
      if (!transcript) {
        throw new Error(
          isEn ? 'No clear speech was detected in the recording.' : 'لم يتم اكتشاف كلام واضح في التسجيل.'
        );
      }
      setRawNotes((prev) => (prev.trim() ? `${prev.trim()}\n\n${transcript}` : transcript));
    } catch (err: any) {
      setError(err?.message || (isEn ? 'Transcription error.' : 'حدث خطأ أثناء تفريغ الصوت.'));
    } finally {
      setIsTranscribing(false);
    }
  };

  const startRecording = async () => {
    setError(null);
    if (!navigator.mediaDevices?.getUserMedia) {
      setError(
        isEn
          ? 'Your browser does not support microphone recording.'
          : 'المتصفح الحالي لا يدعم تسجيل الصوت من الميكروفون.'
      );
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      mediaStreamRef.current = stream;
      chunksRef.current = [];

      const preferredMime = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
        ? 'audio/webm;codecs=opus'
        : MediaRecorder.isTypeSupported('audio/webm')
        ? 'audio/webm'
        : '';

      const recorder = preferredMime
        ? new MediaRecorder(stream, { mimeType: preferredMime })
        : new MediaRecorder(stream);

      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) chunksRef.current.push(ev.data);
      };

      recorder.onstop = () => {
        const mime = recorder.mimeType || 'audio/webm';
        const blob = new Blob(chunksRef.current, { type: mime });
        stream.getTracks().forEach((t) => t.stop());
        mediaStreamRef.current = null;
        if (blob.size > 0) {
          void transcribeBlob(blob, mime);
        }
      };

      mediaRecorderRef.current = recorder;
      recorder.start(1000);
      setIsRecording(true);
      setRecordSeconds(0);
      timerRef.current = window.setInterval(() => {
        setRecordSeconds((s) => s + 1);
      }, 1000);
    } catch (err: any) {
      setError(
        err?.message ||
          (isEn
            ? 'Microphone permission denied. Please allow mic access.'
            : 'تم رفض صلاحية الميكروفون. يرجى السماح بالوصول للميكروفون والمحاولة مرة أخرى.')
      );
    }
  };

  const stopRecording = () => {
    if (timerRef.current) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    setIsRecording(false);
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
    }
  };

  const handleUploadAudio = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    void transcribeBlob(file, file.type || 'audio/mpeg');
  };

  const handleOrganizeNotes = async () => {
    setError(null);
    if (!rawNotes.trim() || rawNotes.trim().length < 5) {
      setError(
        isEn
          ? 'Please record audio or type/paste meeting notes first.'
          : 'يرجى تسجيل الصوت أو كتابة/لصق ملاحظات الاجتماع أولاً.'
      );
      return;
    }
    setIsOrganizing(true);
    try {
      const resp = await authFetch('/api/ai/meeting-notes/organize', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          rawNotes: rawNotes.trim(),
          meetingTitle: meetingTitle.trim(),
          language: isEn ? 'en' : 'ar',
        }),
      });
      const data = await resp.json().catch(() => ({}));
      if (!resp.ok || data.status !== 'ok' || !data.minutes) {
        throw new Error(
          data.error ||
            (isEn ? 'Failed to organize meeting notes.' : 'تعذر تنظيم ملاحظات الاجتماع.')
        );
      }

      const newNote: SavedMeetingNote = {
        id: `mn-${Date.now()}`,
        createdAt: new Date().toISOString(),
        rawNotes: rawNotes.trim(),
        minutes: data.minutes,
      };
      setActiveNote(newNote);
      persistArchive([newNote, ...archive]);
    } catch (err: any) {
      setError(err?.message || (isEn ? 'Organization failed.' : 'حدث خطأ أثناء تنظيم الملاحظات.'));
    } finally {
      setIsOrganizing(false);
    }
  };

  const handleCopy = async (note: SavedMeetingNote) => {
    try {
      await navigator.clipboard.writeText(formatMinutesAsMarkdown(note, isEn));
      setCopiedId(note.id);
      window.setTimeout(() => setCopiedId((prev) => (prev === note.id ? null : prev)), 2000);
    } catch {}
  };

  const handleDownload = (note: SavedMeetingNote) => {
    const md = formatMinutesAsMarkdown(note, isEn);
    const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `meeting-notes-${new Date(note.createdAt).toISOString().slice(0, 10)}.md`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const priorityBadge = (p: string) => {
    const key = (p || '').toLowerCase();
    if (key.includes('high') || key.includes('عال')) {
      return 'bg-rose-100 text-rose-700 border-rose-200 dark:bg-rose-950/60 dark:text-rose-300 dark:border-rose-500/35';
    }
    if (key.includes('low') || key.includes('منخفض')) {
      return 'bg-slate-100 text-slate-600 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700';
    }
    return 'bg-amber-100 text-amber-800 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-500/35';
  };

  return (
    <div className="space-y-5">
      {/* Capture & AI Organizer Card */}
      <div className="rounded-3xl bg-white dark:bg-[#06324E]/90 border border-indigo-200 dark:border-indigo-400/30 p-5 sm:p-6 shadow-sm space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-black text-slate-900 dark:text-white flex items-center gap-2">
              <Sparkles className="w-5 h-5 text-indigo-500" />
              <span>
                {isEn
                  ? 'Smart Meeting Notes Companion'
                  : 'مساعد ملاحظات الاجتماعات الذكي'}
              </span>
            </h3>
            <p className="text-xs text-slate-500 dark:text-sky-100/75 mt-0.5">
              {isEn
                ? 'Record live meeting audio, upload a recording, or paste rough notes — then turn them into clean structured minutes with decisions and action items.'
                : 'سجّل صوت الاجتماع مباشرةً أو ارفع تسجيلاً أو اكتب/الصق ملاحظاتك العشوائية، وسيقوم الذكاء الاصطناعي بتنظيمها في نقاط وقرارات ومهام واضحة بأسماء المسؤولين.'}
            </p>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            {isRecording ? (
              <button
                type="button"
                onClick={stopRecording}
                className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-black flex items-center gap-2 shadow-md cursor-pointer animate-pulse"
              >
                <Square className="w-3.5 h-3.5 fill-white" />
                <span>
                  {isEn ? 'Stop & Transcribe' : 'إيقاف وتفريغ الصوت'} ({formatDuration(recordSeconds)})
                </span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => void startRecording()}
                disabled={isTranscribing}
                className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-black flex items-center gap-2 shadow-sm cursor-pointer disabled:opacity-60"
              >
                <Mic className="w-4 h-4" />
                <span>{isEn ? 'Record Meeting' : 'تسجيل الاجتماع الآن'}</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={isRecording || isTranscribing}
              className="px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 border border-slate-200 dark:bg-[#00243A] dark:hover:bg-[#0A4A72] dark:text-sky-100 dark:border-[#38BDF8]/25 text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
            >
              <Upload className="w-3.5 h-3.5" />
              <span>{isEn ? 'Upload Audio' : 'رفع تسجيل صوتي'}</span>
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept="audio/*"
              onChange={handleUploadAudio}
              className="hidden"
            />
          </div>
        </div>

        {isTranscribing && (
          <div className="p-3 rounded-xl bg-sky-50 dark:bg-sky-950/40 border border-sky-200 dark:border-sky-500/35 text-xs font-bold text-sky-800 dark:text-sky-200 flex items-center gap-2">
            <Loader2 className="w-4 h-4 animate-spin shrink-0" />
            <span>
              {isEn
                ? 'Transcribing meeting audio into text...'
                : 'جاري تفريغ التسجيل الصوتي وتحويله إلى نص...'}
            </span>
          </div>
        )}

        {error && (
          <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-500/35 text-xs font-bold text-rose-700 dark:text-rose-300 flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <div className="space-y-3">
          <input
            type="text"
            value={meetingTitle}
            onChange={(e) => setMeetingTitle(e.target.value)}
            placeholder={
              isEn
                ? 'Meeting title (optional, e.g. Weekly CAB Sync)'
                : 'عنوان الاجتماع (اختياري — مثال: اجتماع متابعة تذاكر الدفع الأسبوعي)'
            }
            className="w-full px-3.5 py-2 rounded-xl bg-slate-50 dark:bg-[#00243A]/80 border border-slate-200 dark:border-[#38BDF8]/25 text-xs font-semibold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
          />

          <textarea
            rows={6}
            value={rawNotes}
            onChange={(e) => setRawNotes(e.target.value)}
            placeholder={
              isEn
                ? 'Live transcript appears here after recording, or paste/type your raw meeting notes...'
                : 'يظهر هنا تفريغ الصوت تلقائياً بعد إيقاف التسجيل، أو يمكنك كتابة ولصق أي ملاحظات سريعة أثناء الاجتماع...'
            }
            className="w-full px-3.5 py-3 rounded-2xl bg-slate-50 dark:bg-[#00243A]/80 border border-slate-200 dark:border-[#38BDF8]/25 text-xs sm:text-[13px] font-medium text-slate-900 dark:text-white leading-relaxed focus:outline-none focus:ring-2 focus:ring-indigo-500 resize-y"
          />

          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-[11px] text-slate-400 dark:text-sky-200/70">
              {rawNotes.length > 0
                ? isEn
                  ? `${rawNotes.length.toLocaleString()} characters`
                  : `${rawNotes.length.toLocaleString()} حرف`
                : isEn
                ? 'Ready to record or type'
                : 'جاهز للتسجيل أو الكتابة'}
            </span>
            <button
              type="button"
              onClick={() => void handleOrganizeNotes()}
              disabled={isOrganizing || isTranscribing || !rawNotes.trim()}
              className="px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-black flex items-center gap-2 shadow-md shadow-indigo-600/25 cursor-pointer disabled:opacity-60"
            >
              {isOrganizing ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Sparkles className="w-4 h-4" />
              )}
              <span>
                {isOrganizing
                  ? isEn
                    ? 'Organizing Notes...'
                    : 'جاري ترتيب وتنظيم الملاحظات...'
                  : isEn
                  ? 'Organize Meeting Minutes'
                  : 'تنظيم الملاحظات في محضر مرتب'}
              </span>
            </button>
          </div>
        </div>
      </div>

      {/* Structured Minutes Result + Saved Archive */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Saved Archive Sidebar */}
        <div className="lg:col-span-4 rounded-3xl bg-white dark:bg-[#06324E]/85 border border-slate-200 dark:border-[#38BDF8]/25 p-4 space-y-3 shadow-sm">
          <div className="flex items-center justify-between">
            <h4 className="text-xs font-black text-slate-900 dark:text-white flex items-center gap-1.5">
              <FileText className="w-4 h-4 text-indigo-500" />
              <span>{isEn ? 'Saved Meeting Notes' : 'أرشيف ملاحظات الاجتماعات'}</span>
            </h4>
            <span className="text-[11px] font-bold text-slate-400">{archive.length}</span>
          </div>

          {archive.length === 0 ? (
            <div className="py-8 text-center text-xs text-slate-400 dark:text-sky-200/60">
              {isEn
                ? 'No meeting notes saved yet.'
                : 'لا توجد محاضر محفوظة بعد. سجّل أو اكتب ملاحظات أول اجتماع لك!'}
            </div>
          ) : (
            <div className="space-y-2 max-h-[520px] overflow-y-auto pe-1">
              {archive.map((item) => {
                const isSelected = activeNote?.id === item.id;
                return (
                  <div
                    key={item.id}
                    onClick={() => setActiveNote(item)}
                    className={`p-3 rounded-2xl border cursor-pointer transition space-y-1 ${
                      isSelected
                        ? 'bg-indigo-50 border-indigo-400 dark:bg-indigo-950/60 dark:border-indigo-400'
                        : 'bg-slate-50 hover:bg-slate-100 border-slate-200 dark:bg-[#00243A]/70 dark:hover:bg-[#0A4A72]/60 dark:border-[#38BDF8]/20'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="text-xs font-black text-slate-900 dark:text-white line-clamp-1">
                        {item.minutes.title}
                      </div>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setPendingDeleteId(item.id);
                        }}
                        className="p-1 rounded-lg text-slate-400 hover:text-rose-600 cursor-pointer shrink-0"
                        title={isEn ? 'Delete note' : 'حذف المحضر'}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <div className="flex items-center gap-1.5 text-[10px] text-slate-500 dark:text-sky-200/70">
                      <Clock className="w-3 h-3" />
                      <span>
                        {new Date(item.createdAt).toLocaleString(isEn ? 'en-US' : 'ar-EG', {
                          month: 'short',
                          day: 'numeric',
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Active Structured Minutes View */}
        <div className="lg:col-span-8">
          {!activeNote ? (
            <div className="rounded-3xl bg-white dark:bg-[#06324E]/80 border border-slate-200 dark:border-[#38BDF8]/25 p-10 text-center space-y-2 h-full flex flex-col items-center justify-center">
              <ListChecks className="w-10 h-10 text-indigo-400/70" />
              <p className="text-sm font-black text-slate-800 dark:text-white">
                {isEn ? 'Your structured minutes will appear here' : 'سيظهر هنا محضر الاجتماع مرتباً ومنظماً'}
              </p>
              <p className="text-xs text-slate-500 dark:text-sky-100/70 max-w-md">
                {isEn
                  ? 'Click "Organize Meeting Minutes" above or select a saved note from the archive.'
                  : 'اضغط على "تنظيم الملاحظات في محضر مرتب" بالأعلى، أو اختر محضراً سابقاً من الأرشيف.'}
              </p>
            </div>
          ) : (
            <div className="rounded-3xl bg-white dark:bg-[#06324E]/90 border border-slate-200 dark:border-[#38BDF8]/25 p-5 sm:p-6 shadow-sm space-y-5">
              <div className="flex flex-wrap items-start justify-between gap-3 pb-4 border-b border-slate-200 dark:border-[#38BDF8]/20">
                <div>
                  <h3 className="text-lg font-black text-slate-900 dark:text-white">
                    {activeNote.minutes.title}
                  </h3>
                  <p className="text-[11px] text-slate-500 dark:text-sky-200/75 mt-0.5">
                    {new Date(activeNote.createdAt).toLocaleString(isEn ? 'en-US' : 'ar-EG', {
                      dateStyle: 'medium',
                      timeStyle: 'short',
                    })}
                  </p>
                </div>
                <div className="flex items-center gap-2 flex-wrap">
                  <button
                    type="button"
                    onClick={() => void handleCopy(activeNote)}
                    className="px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 dark:bg-[#00243A] dark:hover:bg-[#0A4A72] dark:text-sky-100 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                  >
                    {copiedId === activeNote.id ? (
                      <Check className="w-3.5 h-3.5 text-emerald-500" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                    <span>{copiedId === activeNote.id ? (isEn ? 'Copied' : 'تم النسخ') : isEn ? 'Copy' : 'نسخ'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDownload(activeNote)}
                    className="px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>{isEn ? 'Download .md' : 'تحميل الملف'}</span>
                  </button>
                </div>
              </div>

              {/* Executive Summary */}
              <div className="p-4 rounded-2xl bg-indigo-50/70 dark:bg-indigo-950/35 border border-indigo-200 dark:border-indigo-500/30 space-y-1">
                <h4 className="text-xs font-black text-indigo-800 dark:text-indigo-200">
                  {isEn ? 'Executive Summary' : 'الملخص التنفيذي'}
                </h4>
                <p className="text-xs sm:text-[13px] text-slate-700 dark:text-sky-50/90 leading-relaxed">
                  {activeNote.minutes.executiveSummary}
                </p>
              </div>

              {/* Key Points */}
              {activeNote.minutes.keyPoints.length > 0 && (
                <div className="space-y-2">
                  <h4 className="text-xs font-black text-slate-900 dark:text-white flex items-center gap-1.5">
                    <FileText className="w-4 h-4 text-sky-500" />
                    <span>{isEn ? 'Key Discussion Points' : 'أهم النقاط التي نوقشت'}</span>
                  </h4>
                  <ul className="space-y-1.5 text-xs text-slate-700 dark:text-sky-100/85 list-disc list-inside">
                    {activeNote.minutes.keyPoints.map((pt, idx) => (
                      <li key={idx} className="leading-relaxed">
                        {pt}
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {/* Decisions */}
              {activeNote.minutes.decisions.length > 0 && (
                <div className="space-y-2">
                  <h4 className="text-xs font-black text-emerald-700 dark:text-emerald-300 flex items-center gap-1.5">
                    <CheckCircle2 className="w-4 h-4" />
                    <span>{isEn ? 'Agreed Decisions' : 'القرارات المعتمدة'}</span>
                  </h4>
                  <div className="space-y-1.5">
                    {activeNote.minutes.decisions.map((dec, idx) => (
                      <div
                        key={idx}
                        className="p-2.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/35 border border-emerald-200 dark:border-emerald-500/30 text-xs font-semibold text-emerald-900 dark:text-emerald-100"
                      >
                        {dec}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Action Items */}
              {activeNote.minutes.actionItems.length > 0 && (
                <div className="space-y-2">
                  <h4 className="text-xs font-black text-slate-900 dark:text-white flex items-center gap-1.5">
                    <ListChecks className="w-4 h-4 text-indigo-500" />
                    <span>{isEn ? 'Action Items & Owners' : 'المهام والتكليفات'}</span>
                  </h4>
                  <div className="overflow-x-auto rounded-2xl border border-slate-200 dark:border-[#38BDF8]/20">
                    <table className="w-full text-xs text-start">
                      <thead className="bg-slate-50 dark:bg-[#00243A] text-slate-600 dark:text-sky-200">
                        <tr>
                          <th className="p-2.5 text-start font-black">{isEn ? 'Task' : 'المهمة'}</th>
                          <th className="p-2.5 text-start font-black">{isEn ? 'Owner' : 'المسؤول'}</th>
                          <th className="p-2.5 text-start font-black">{isEn ? 'Due' : 'الموعد'}</th>
                          <th className="p-2.5 text-start font-black">{isEn ? 'Priority' : 'الأولوية'}</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-150 dark:divide-[#38BDF8]/15">
                        {activeNote.minutes.actionItems.map((item, idx) => (
                          <tr key={idx}>
                            <td className="p-2.5 font-semibold text-slate-900 dark:text-white">
                              {item.task}
                            </td>
                            <td className="p-2.5 text-slate-600 dark:text-sky-100/85">
                              {item.owner}
                            </td>
                            <td className="p-2.5 text-slate-500 dark:text-sky-200/75">
                              {item.dueHint || '—'}
                            </td>
                            <td className="p-2.5">
                              <span
                                className={`px-2 py-0.5 rounded-md border text-[10px] font-black ${priorityBadge(
                                  item.priority
                                )}`}
                              >
                                {item.priority}
                              </span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {/* Open Questions */}
              {activeNote.minutes.openQuestions.length > 0 && (
                <div className="space-y-2">
                  <h4 className="text-xs font-black text-amber-700 dark:text-amber-300 flex items-center gap-1.5">
                    <HelpCircle className="w-4 h-4" />
                    <span>{isEn ? 'Open Questions & Risks' : 'أسئلة مفتوحة ومخاطر للمتابعة'}</span>
                  </h4>
                  <ul className="space-y-1.5 text-xs text-slate-700 dark:text-sky-100/85 list-disc list-inside">
                    {activeNote.minutes.openQuestions.map((q, idx) => (
                      <li key={idx}>{q}</li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      <ConfirmActionModal
        isOpen={Boolean(pendingDeleteId)}
        tone="danger"
        title={isEn ? 'Delete Meeting Note?' : 'حذف محضر الاجتماع؟'}
        message={
          isEn
            ? 'Remove this meeting note permanently from your saved archive?'
            : 'هل تريد حذف هذا المحضر نهائياً من أرشيف ملاحظات الاجتماعات؟'
        }
        confirmLabel={isEn ? 'Delete' : 'حذف'}
        onCancel={() => setPendingDeleteId(null)}
        onConfirm={() => {
          if (pendingDeleteId) {
            const next = archive.filter((n) => n.id !== pendingDeleteId);
            persistArchive(next);
            if (activeNote?.id === pendingDeleteId) setActiveNote(null);
          }
          setPendingDeleteId(null);
        }}
      />
    </div>
  );
};

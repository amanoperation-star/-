import React, { useMemo, useState } from 'react';
import {
  Sparkles,
  CheckCircle2,
  Clock,
  PauseCircle,
  CalendarClock,
  Plus,
  Copy,
  Check,
  ChevronRight,
  ChevronLeft,
  Pencil,
  Trash2,
  X,
  UserRound,
  Link2,
  RotateCcw,
  ArrowRightLeft,
  Bell,
  BellRing,
  Download,
  Users,
} from 'lucide-react';
import * as XLSX from 'xlsx';
import {
  AppUser,
  Issue,
  PersonalTask,
  PersonalTaskBucket,
  PersonalTaskPriority,
} from '../types';
import { useLanguage } from '../context/LanguageContext';

interface MyDailyTasksViewProps {
  tasks: PersonalTask[];
  currentUser: AppUser;
  issues?: Issue[];
  onAddTask: (task: PersonalTask) => void;
  onUpdateTask: (task: PersonalTask) => void;
  onDeleteTask: (id: string) => void;
  onBulkAddTasks: (tasks: PersonalTask[]) => void;
}

export const getLocalDateKey = (date = new Date()): string => {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
};

export const toLocalDateTimeInput = (date = new Date()): string => {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  const hh = String(date.getHours()).padStart(2, '0');
  const mm = String(date.getMinutes()).padStart(2, '0');
  return `${y}-${m}-${d}T${hh}:${mm}`;
};

export const getTomorrowAtDateTime = (hour: number, minute = 0): string => {
  const dt = new Date();
  dt.setDate(dt.getDate() + 1);
  dt.setHours(hour, minute, 0, 0);
  return toLocalDateTimeInput(dt);
};

export const getHoursFromNowDateTime = (hours: number): string => {
  const dt = new Date(Date.now() + hours * 60 * 60 * 1000);
  dt.setSeconds(0, 0);
  return toLocalDateTimeInput(dt);
};

export const parseLocalDateTime = (dateTimeStr?: string): Date | null => {
  if (!dateTimeStr) return null;
  const trimmed = dateTimeStr.trim();
  if (!trimmed) return null;
  // Support YYYY-MM-DDTHH:mm as local time
  const match = trimmed.match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/);
  if (match) {
    const [, y, m, d, hh, mm] = match;
    return new Date(Number(y), Number(m) - 1, Number(d), Number(hh), Number(mm), 0, 0);
 }
  const fallback = new Date(trimmed);
  return isNaN(fallback.getTime()) ? null : fallback;
};

export const formatReminderDateTime = (dateTimeStr: string | undefined, isEn: boolean): string => {
  const dt = parseLocalDateTime(dateTimeStr);
  if (!dt) return dateTimeStr || '';
  try {
    return new Intl.DateTimeFormat(isEn ? 'en-GB' : 'ar-EG', {
      day: 'numeric',
      month: 'short',
      hour: 'numeric',
      minute: '2-digit',
      hour12: true,
 }).format(dt);
 } catch {
    return dateTimeStr || '';
 }
};

const shiftDateKey = (dateKey: string, deltaDays: number): string => {
  const [y, m, d] = dateKey.split('-').map(Number);
  const dt = new Date(y, (m || 1) - 1, d || 1);
  dt.setDate(dt.getDate() + deltaDays);
  return getLocalDateKey(dt);
};

const formatDisplayDate = (dateKey: string, isEn: boolean): string => {
  const [y, m, d] = dateKey.split('-').map(Number);
  const dt = new Date(y, (m || 1) - 1, d || 1);
  try {
    return new Intl.DateTimeFormat(isEn ? 'en-GB' : 'ar-EG', {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      year: 'numeric',
 }).format(dt);
 } catch {
    return dateKey;
 }
};

const generateTaskId = (): string => {
  const rand = Math.random().toString(36).slice(2, 7);
  return `PT-${Date.now().toString(36)}-${rand}`;
};

interface BucketMeta {
  id: PersonalTaskBucket;
  num: string;
  arTitle: string;
  enTitle: string;
  arShort: string;
  enShort: string;
  arPlaceholder: string;
  enPlaceholder: string;
  arEmpty: string;
  enEmpty: string;
  icon: React.FC<{ className?: string }>;
  cardAccent: string;
  headerBg: string;
  iconWrap: string;
  countText: string;
  dotColor: string;
  addBtn: string;
}

const NEW_BUCKET: BucketMeta = {
  id: 'new',
  num: '★',
  arTitle: 'New Tasks',
  enTitle: 'New Tasks',
  arShort: 'New',
  enShort: 'New',
  arPlaceholder: 'أضف مهمة جديدة هنا واضغط Enter — وتقدر تغير تصنيفها آخر اليوم...',
  enPlaceholder: 'Add a new task and press Enter — reclassify it at end of day...',
  arEmpty: 'مفيش مهام New حالياً. أي مهمة تضيفها هنا بتبدأ كـ New وتنقلها آخر اليوم.',
  enEmpty: 'No new tasks yet. Anything you add starts as New and can be moved at end of day.',
  icon: Sparkles,
  cardAccent: 'border-cyan-300/90 dark:border-cyan-400/38',
  headerBg: 'bg-cyan-50/85 dark:bg-[#0A4E78]/65 border-b border-cyan-200/80 dark:border-cyan-400/24',
  iconWrap: 'bg-cyan-100 text-cyan-700 dark:bg-cyan-400/20 dark:text-cyan-300',
  countText: 'text-cyan-700 dark:text-cyan-300',
  dotColor: 'bg-cyan-500',
  addBtn: 'bg-cyan-600 hover:bg-cyan-700 text-white',
};

const EOD_BUCKETS: BucketMeta[] = [
  {
    id: 'done_today',
    num: '1',
    arTitle: 'Done Today',
    enTitle: 'Done Today',
    arShort: 'Done',
    enShort: 'Done',
    arPlaceholder: 'اكتب مهمة أنجزتها واضغط Enter...',
    enPlaceholder: 'Add a completed task and press Enter...',
    arEmpty: 'لسه مفيش مهام Done النهارده.',
    enEmpty: 'No tasks marked Done for this day yet.',
    icon: CheckCircle2,
    cardAccent: 'border-emerald-200/90 dark:border-emerald-400/30',
    headerBg: 'bg-emerald-50/70 dark:bg-emerald-950/35 border-b border-emerald-200/70 dark:border-emerald-400/20',
    iconWrap: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300',
    countText: 'text-emerald-700 dark:text-emerald-300',
    dotColor: 'bg-emerald-500',
    addBtn: 'bg-emerald-600 hover:bg-emerald-700 text-white',
 },
  {
    id: 'remaining',
    num: '2',
    arTitle: 'Pending',
    enTitle: 'Pending',
    arShort: 'Pending',
    enShort: 'Pending',
    arPlaceholder: 'اكتب مهمة لسه متبقية واضغط Enter...',
    enPlaceholder: 'Add a pending task and press Enter...',
    arEmpty: 'مفيش مهام Pending عليك في اليوم ده.',
    enEmpty: 'No pending tasks for this day.',
    icon: Clock,
    cardAccent: 'border-sky-200/90 dark:border-[#38BDF8]/36',
    headerBg: 'bg-sky-50/80 dark:bg-[#0B4B73]/55 border-b border-sky-200/70 dark:border-[#38BDF8]/22',
    iconWrap: 'bg-sky-100 text-sky-700 dark:bg-sky-400/20 dark:text-sky-300',
    countText: 'text-sky-700 dark:text-sky-300',
    dotColor: 'bg-sky-500',
    addBtn: 'bg-sky-600 hover:bg-sky-700 text-white',
 },
  {
    id: 'blocked',
    num: '3',
    arTitle: 'On Hold',
    enTitle: 'On Hold',
    arShort: 'On Hold',
    enShort: 'On Hold',
    arPlaceholder: 'اكتب المهمة المتوقفة / On Hold واضغط Enter...',
    enPlaceholder: 'Add an on-hold task and press Enter...',
    arEmpty: 'مفيش مهام On Hold أو مستنية رد حالياً.',
    enEmpty: 'Nothing is on hold or waiting on anyone.',
    icon: PauseCircle,
    cardAccent: 'border-amber-200/90 dark:border-amber-400/32',
    headerBg: 'bg-amber-50/75 dark:bg-amber-950/32 border-b border-amber-200/70 dark:border-amber-400/22',
    iconWrap: 'bg-amber-100 text-amber-700 dark:bg-amber-500/20 dark:text-amber-300',
    countText: 'text-amber-700 dark:text-amber-300',
    dotColor: 'bg-amber-500',
    addBtn: 'bg-amber-600 hover:bg-amber-700 text-white',
 },
  {
    id: 'followup_tomorrow',
    num: '4',
    arTitle: 'Follow-up Tomorrow',
    enTitle: 'Follow-up Tomorrow',
    arShort: 'Follow-up',
    enShort: 'Follow-up',
    arPlaceholder: 'اكتب نقطة الـ Follow-up وحدد وقت المنبه...',
    enPlaceholder: 'Add a follow-up item and pick alarm time...',
    arEmpty: 'مفيش نقاط Follow-up مجدولة لبكرة.',
    enEmpty: 'No follow-ups scheduled for tomorrow.',
    icon: CalendarClock,
    cardAccent: 'border-indigo-200/90 dark:border-indigo-400/32',
    headerBg: 'bg-indigo-50/75 dark:bg-indigo-950/35 border-b border-indigo-200/70 dark:border-indigo-400/22',
    iconWrap: 'bg-indigo-100 text-indigo-700 dark:bg-indigo-500/20 dark:text-indigo-300',
    countText: 'text-indigo-700 dark:text-indigo-300',
    dotColor: 'bg-indigo-500',
    addBtn: 'bg-indigo-600 hover:bg-indigo-700 text-white',
 },
];

const ALL_BUCKETS: BucketMeta[] = [NEW_BUCKET, ...EOD_BUCKETS];

const PRIORITY_META: Record<
  PersonalTaskPriority,
  { ar: string; en: string; dot: string; text: string }
> = {
  High: {
    ar: 'High',
    en: 'High',
    dot: 'bg-rose-500',
    text: 'text-rose-700 dark:text-rose-300',
 },
  Normal: {
    ar: 'Normal',
    en: 'Normal',
    dot: 'bg-sky-500',
    text: 'text-slate-600 dark:text-slate-300',
 },
  Low: {
    ar: 'Low',
    en: 'Low',
    dot: 'bg-slate-400',
    text: 'text-slate-500 dark:text-slate-400',
 },
};

export const MyDailyTasksView: React.FC<MyDailyTasksViewProps> = ({
  tasks,
  currentUser,
  issues = [],
  onAddTask,
  onUpdateTask,
  onDeleteTask,
  onBulkAddTasks,
}) => {
  const { language, direction } = useLanguage();
  const isEn = language === 'en';
  const todayKey = getLocalDateKey();

  const [selectedDate, setSelectedDate] = useState<string>(todayKey);
  const [quickTitles, setQuickTitles] = useState<Record<PersonalTaskBucket, string>>({
    new: '',
    done_today: '',
    remaining: '',
    blocked: '',
    followup_tomorrow: '',
 });
  const [quickWaitingOn, setQuickWaitingOn] = useState('');
  const [quickFollowUpDateTime, setQuickFollowUpDateTime] = useState<string>(() =>
    getTomorrowAtDateTime(10, 0)
  );
  const [quickFollowUpNote, setQuickFollowUpNote] = useState('');
  const [copiedSummary, setCopiedSummary] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [carriedOverMsg, setCarriedOverMsg] = useState<string | null>(null);
  const [browserNotifState, setBrowserNotifState] = useState<NotificationPermission | 'unsupported'>(() => {
    if (typeof window === 'undefined' || !('Notification' in window)) return 'unsupported';
    return Notification.permission;
 });
  const canViewTeamOverview = currentUser.role === 'Admin' || currentUser.role === 'Supervisor';
  const [viewMode, setViewMode] = useState<'my' | 'team'>('my');

  // Modal state for creating or editing full task details
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingTask, setEditingTask] = useState<PersonalTask | null>(null);
  const [formTitle, setFormTitle] = useState('');
  const [formBucket, setFormBucket] = useState<PersonalTaskBucket>('new');
  const [formPriority, setFormPriority] = useState<PersonalTaskPriority>('Normal');
  const [formNotes, setFormNotes] = useState('');
  const [formWaitingOn, setFormWaitingOn] = useState('');
  const [formFollowUpAt, setFormFollowUpAt] = useState('');
  const [formFollowUpDateTime, setFormFollowUpDateTime] = useState('');
  const [formLinkedTicketId, setFormLinkedTicketId] = useState('');
  const [formError, setFormError] = useState('');

  // Strictly personal tasks belonging to the currently logged-in employee
  const myAllTasks = useMemo(
    () => tasks.filter((t) => t.userId === currentUser.id),
    [tasks, currentUser.id]
  );

  const dayTasks = useMemo(
    () =>
      myAllTasks
        .filter((t) => t.dateKey === selectedDate)
        .sort((a, b) => {
          const pRank: Record<PersonalTaskPriority, number> = { High: 0, Normal: 1, Low: 2 };
          if (pRank[a.priority] !== pRank[b.priority]) {
            return pRank[a.priority] - pRank[b.priority];
 }
          return (b.updatedAt || b.createdAt).localeCompare(a.updatedAt || a.createdAt);
 }),
    [myAllTasks, selectedDate]
  );

  const grouped = useMemo(() => {
    const map: Record<PersonalTaskBucket, PersonalTask[]> = {
      new: [],
      done_today: [],
      remaining: [],
      blocked: [],
      followup_tomorrow: [],
 };
    for (const task of dayTasks) {
      if (map[task.bucket]) {
        map[task.bucket].push(task);
 } else {
        map.new.push(task);
 }
 }
    return map;
 }, [dayTasks]);

  const totalCount = dayTasks.length;
  const doneCount = grouped.done_today.length;
  const completionPct = totalCount > 0 ? Math.round((doneCount / totalCount) * 100) : 0;

  // Find unfinished tasks from the most recent previous date for optional carry-over
  const carryOverCandidate = useMemo(() => {
    const previousDates = Array.from(
      new Set<string>(myAllTasks.filter((t) => t.dateKey < selectedDate).map((t) => t.dateKey))
    ).sort((a, b) => b.localeCompare(a));

    const existingTitleSet = new Set(dayTasks.map((t) => t.title.trim().toLowerCase()));

    for (const prevDate of previousDates) {
      const pending = myAllTasks.filter(
        (t) =>
          t.dateKey === prevDate &&
          t.bucket !== 'done_today' &&
          !existingTitleSet.has(t.title.trim().toLowerCase())
      );
      if (pending.length > 0) {
        return { dateKey: prevDate, tasks: pending };
 }
 }
    return null;
 }, [myAllTasks, selectedDate, dayTasks]);

  const handleRequestBrowserNotif = async () => {
    if (typeof window === 'undefined' || !('Notification' in window)) return;
    try {
      const res = await Notification.requestPermission();
      setBrowserNotifState(res);
 } catch {}
 };

  const openCreateModal = (bucket: PersonalTaskBucket = 'new') => {
    setEditingTask(null);
    setFormTitle('');
    setFormBucket(bucket);
    setFormPriority('Normal');
    setFormNotes('');
    setFormWaitingOn('');
    setFormFollowUpAt('');
    setFormFollowUpDateTime(bucket === 'followup_tomorrow' ? getTomorrowAtDateTime(10, 0) : '');
    setFormLinkedTicketId('');
    setFormError('');
    setIsModalOpen(true);
 };

  const openEditModal = (task: PersonalTask) => {
    setEditingTask(task);
    setFormTitle(task.title);
    setFormBucket(task.bucket);
    setFormPriority(task.priority || 'Normal');
    setFormNotes(task.notes || '');
    setFormWaitingOn(task.waitingOn || '');
    setFormFollowUpAt(task.followUpAt || '');
    setFormFollowUpDateTime(task.followUpDateTime || '');
    setFormLinkedTicketId(task.linkedTicketId || '');
    setFormError('');
    setIsModalOpen(true);
 };

  const handleQuickAdd = (bucket: PersonalTaskBucket, e: React.FormEvent) => {
    e.preventDefault();
    const title = (quickTitles[bucket] || '').trim();
    if (!title) return;
    const nowIso = new Date().toISOString();
    const dtValue = bucket === 'followup_tomorrow' ? quickFollowUpDateTime.trim() || undefined : undefined;
    const followSummary =
      bucket === 'followup_tomorrow'
        ? quickFollowUpNote.trim() || (dtValue ? formatReminderDateTime(dtValue, isEn) : undefined)
        : undefined;

    const newTask: PersonalTask = {
      id: generateTaskId(),
      userId: currentUser.id,
      userName: currentUser.name,
      dateKey: selectedDate,
      bucket,
      title,
      priority: 'Normal',
      waitingOn: bucket === 'blocked' ? quickWaitingOn.trim() || undefined : undefined,
      followUpAt: followSummary,
      followUpDateTime: dtValue,
      reminderTriggeredAt: undefined,
      reminderDismissed: false,
      completedAt: bucket === 'done_today' ? nowIso : undefined,
      createdAt: nowIso,
      updatedAt: nowIso,
 };
    onAddTask(newTask);
    setQuickTitles((prev) => ({ ...prev, [bucket]: '' }));
    if (bucket === 'blocked') setQuickWaitingOn('');
    if (bucket === 'followup_tomorrow') {
      setQuickFollowUpNote('');
      setQuickFollowUpDateTime(getTomorrowAtDateTime(10, 0));
 }
 };

  const handleSaveModal = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanTitle = formTitle.trim();
    if (!cleanTitle) {
      setFormError(isEn ? 'Please enter a task title.' : 'يرجى كتابة عنوان المهمة.');
      return;
 }
    const nowIso = new Date().toISOString();
    const dtClean = formBucket !== 'done_today' ? formFollowUpDateTime.trim() || undefined : undefined;
    const followLabel =
      formFollowUpAt.trim() || (dtClean ? formatReminderDateTime(dtClean, isEn) : undefined);

    if (editingTask) {
      const reminderChanged = (editingTask.followUpDateTime || '') !== (dtClean || '');
      const updated: PersonalTask = {
        ...editingTask,
        title: cleanTitle,
        bucket: formBucket,
        priority: formPriority,
        notes: formNotes.trim() || undefined,
        waitingOn: formBucket === 'blocked' ? formWaitingOn.trim() || undefined : undefined,
        followUpAt: dtClean || formBucket === 'followup_tomorrow' ? followLabel : undefined,
        followUpDateTime: dtClean,
        reminderTriggeredAt: reminderChanged ? undefined : editingTask.reminderTriggeredAt,
        reminderDismissed:
          formBucket === 'done_today'
            ? true
            : reminderChanged
            ? false
            : editingTask.reminderDismissed,
        linkedTicketId: formLinkedTicketId.trim() || undefined,
        completedAt: formBucket === 'done_today' ? editingTask.completedAt || nowIso : undefined,
        updatedAt: nowIso,
 };
      onUpdateTask(updated);
 } else {
      const created: PersonalTask = {
        id: generateTaskId(),
        userId: currentUser.id,
        userName: currentUser.name,
        dateKey: selectedDate,
        bucket: formBucket,
        title: cleanTitle,
        priority: formPriority,
        notes: formNotes.trim() || undefined,
        waitingOn: formBucket === 'blocked' ? formWaitingOn.trim() || undefined : undefined,
        followUpAt: dtClean || formBucket === 'followup_tomorrow' ? followLabel : undefined,
        followUpDateTime: dtClean,
        reminderTriggeredAt: undefined,
        reminderDismissed: false,
        linkedTicketId: formLinkedTicketId.trim() || undefined,
        completedAt: formBucket === 'done_today' ? nowIso : undefined,
        createdAt: nowIso,
        updatedAt: nowIso,
 };
      onAddTask(created);
 }
    setIsModalOpen(false);
 };

  const handleMoveBucket = (task: PersonalTask, target: PersonalTaskBucket) => {
    if (task.bucket === target) return;
    const nowIso = new Date().toISOString();
    onUpdateTask({
      ...task,
      bucket: target,
      followUpDateTime:
        target === 'followup_tomorrow' && !task.followUpDateTime
          ? getTomorrowAtDateTime(10, 0)
          : task.followUpDateTime,
      followUpAt:
        target === 'followup_tomorrow' && !task.followUpDateTime && !task.followUpAt
          ? formatReminderDateTime(getTomorrowAtDateTime(10, 0), isEn)
          : task.followUpAt,
      reminderDismissed: target === 'done_today' ? true : task.reminderDismissed,
      completedAt: target === 'done_today' ? nowIso : undefined,
      updatedAt: nowIso,
 });
 };

  const handleCarryOver = () => {
    if (!carryOverCandidate) return;
    const nowIso = new Date().toISOString();
    const cloned: PersonalTask[] = carryOverCandidate.tasks.map((t) => ({
      ...t,
      id: generateTaskId(),
      dateKey: selectedDate,
      bucket: t.bucket === 'followup_tomorrow' ? 'remaining' : t.bucket,
      completedAt: undefined,
      createdAt: nowIso,
      updatedAt: nowIso,
 }));
    onBulkAddTasks(cloned);
    setCarriedOverMsg(
      isEn
        ? `Carried over ${cloned.length} task(s) from ${carryOverCandidate.dateKey}`
        : `تم ترحيل ${cloned.length} مهمة من يوم ${carryOverCandidate.dateKey}`
    );
    setTimeout(() => setCarriedOverMsg(null), 3500);
 };

  const handleCopySummary = async () => {
    const header = isEn
      ? `Daily Update — ${currentUser.name} (${selectedDate})`
      : `تقرير المهام اليومية — ${currentUser.name} (${selectedDate})`;

    const lines: string[] = [header, ''];
    for (const meta of EOD_BUCKETS) {
      const items = grouped[meta.id];
      const heading = isEn ? `${meta.num}. ${meta.enTitle}` : `${meta.num}. ${meta.arTitle}`;
      lines.push(`${heading}:`);
      if (items.length === 0) {
        lines.push(isEn ? '- None' : '- لا يوجد');
 } else {
        for (const item of items) {
          let line = `- ${item.title}`;
          if (item.bucket === 'blocked' && item.waitingOn) {
            line += isEn ? ` (Waiting on: ${item.waitingOn})` : ` (مستني: ${item.waitingOn})`;
 }
          if (item.followUpDateTime) {
            line += ` (${formatReminderDateTime(item.followUpDateTime, isEn)})`;
 } else if (item.bucket === 'followup_tomorrow' && item.followUpAt) {
            line += ` (${item.followUpAt})`;
 }
          if (item.linkedTicketId) {
            line += ` [#${item.linkedTicketId}]`;
 }
          lines.push(line);
 }
 }
      lines.push('');
 }
    if (grouped.new.length > 0) {
      lines.push('New (Unclassified):');
      for (const item of grouped.new) {
        lines.push(`- ${item.title}`);
 }
 }
    const text = lines.join('\n').trim();

    try {
      await navigator.clipboard.writeText(text);
 } catch {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      try {
        document.execCommand('copy');
 } catch {}
      document.body.removeChild(ta);
 }
    setCopiedSummary(true);
    setTimeout(() => setCopiedSummary(false), 2500);
 };

  const bucketLabelEn: Record<PersonalTaskBucket, string> = {
    new: 'New',
    done_today: 'Done',
    remaining: 'Pending',
    blocked: 'On Hold',
    followup_tomorrow: 'Follow-up',
  };

  // Export current user's tasks for selectedDate to Excel (.xlsx)
  const handleExportMyExcel = () => {
    const rows = dayTasks.map((t) => ({
      Date: t.dateKey,
      Employee: t.userName || currentUser.name,
      Status: bucketLabelEn[t.bucket] || t.bucket,
      Priority: t.priority || 'Normal',
      Title: t.title,
      'Waiting On': t.waitingOn || '',
      'Follow-up Reminder': t.followUpDateTime
        ? formatReminderDateTime(t.followUpDateTime, true)
        : t.followUpAt || '',
      'Linked Ticket': t.linkedTicketId ? `#${t.linkedTicketId}` : '',
      Notes: t.notes || '',
    }));
    const ws = XLSX.utils.json_to_sheet(
      rows.length > 0
        ? rows
        : [{ Date: selectedDate, Employee: currentUser.name, Status: '', Priority: '', Title: 'No tasks for this day' }]
    );
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'My Tasks');
    XLSX.writeFile(wb, `my-daily-tasks-${selectedDate}.xlsx`);
  };

  // Team Overview aggregation for Admin / Supervisor on selectedDate
  const teamOverviewRows = useMemo(() => {
    if (!canViewTeamOverview) return [];
    const byUser = new Map<
      string,
      {
        userId: string;
        userName: string;
        newCount: number;
        doneCount: number;
        pendingCount: number;
        onHoldCount: number;
        followUpCount: number;
        total: number;
      }
    >();
    tasks
      .filter((t) => t.dateKey === selectedDate)
      .forEach((t) => {
        const existing = byUser.get(t.userId) || {
          userId: t.userId,
          userName: t.userName || t.userId,
          newCount: 0,
          doneCount: 0,
          pendingCount: 0,
          onHoldCount: 0,
          followUpCount: 0,
          total: 0,
        };
        if (t.bucket === 'new') existing.newCount += 1;
        else if (t.bucket === 'done_today') existing.doneCount += 1;
        else if (t.bucket === 'remaining') existing.pendingCount += 1;
        else if (t.bucket === 'blocked') existing.onHoldCount += 1;
        else if (t.bucket === 'followup_tomorrow') existing.followUpCount += 1;
        existing.total += 1;
        byUser.set(t.userId, existing);
      });
    return Array.from(byUser.values())
      .map((r) => ({
        ...r,
        completionPct: r.total > 0 ? Math.round((r.doneCount / r.total) * 100) : 0,
      }))
      .sort((a, b) => b.total - a.total || a.userName.localeCompare(b.userName));
  }, [tasks, selectedDate, canViewTeamOverview]);

  const handleExportTeamExcel = () => {
    const summaryRows = teamOverviewRows.map((r) => ({
      Date: selectedDate,
      Employee: r.userName,
      New: r.newCount,
      Done: r.doneCount,
      Pending: r.pendingCount,
      'On Hold': r.onHoldCount,
      'Follow-up': r.followUpCount,
      Total: r.total,
      'Completion %': `${r.completionPct}%`,
    }));
    const detailRows = tasks
      .filter((t) => t.dateKey === selectedDate)
      .map((t) => ({
        Date: t.dateKey,
        Employee: t.userName || t.userId,
        Status: bucketLabelEn[t.bucket] || t.bucket,
        Priority: t.priority || 'Normal',
        Title: t.title,
        'Waiting On': t.waitingOn || '',
        'Follow-up Reminder': t.followUpDateTime
          ? formatReminderDateTime(t.followUpDateTime, true)
          : t.followUpAt || '',
        'Linked Ticket': t.linkedTicketId ? `#${t.linkedTicketId}` : '',
        Notes: t.notes || '',
      }));
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(
      wb,
      XLSX.utils.json_to_sheet(
        summaryRows.length > 0 ? summaryRows : [{ Date: selectedDate, Employee: 'No team activity' }]
      ),
      'Team Summary'
    );
    XLSX.utils.book_append_sheet(
      wb,
      XLSX.utils.json_to_sheet(
        detailRows.length > 0 ? detailRows : [{ Date: selectedDate, Employee: '', Title: 'No tasks' }]
      ),
      'All Tasks'
    );
    XLSX.writeFile(wb, `team-daily-tasks-${selectedDate}.xlsx`);
  };

  const recentIssues = useMemo(() => issues.slice(0, 60), [issues]);

  const renderTaskCard = (task: PersonalTask, currentBucket: PersonalTaskBucket) => {
    const pMeta = PRIORITY_META[task.priority || 'Normal'];
    const isDeleting = confirmDeleteId === task.id;
    const otherBuckets = ALL_BUCKETS.filter((b) => b.id !== currentBucket);
    const reminderDate = parseLocalDateTime(task.followUpDateTime);
    const isReminderOverdue =
      Boolean(reminderDate) &&
      !task.reminderDismissed &&
      task.bucket !== 'done_today' &&
      (reminderDate?.getTime() || 0) <= Date.now();

    return (
      <article
        key={task.id}
        className={`rounded-xl bg-slate-50/80 dark:bg-[#06324E]/80 border p-3 space-y-2 transition ${
          isReminderOverdue
            ? 'border-rose-400 dark:border-rose-400/70 ring-1 ring-rose-300/60 dark:ring-rose-500/30'
            : 'border-slate-200/80 dark:border-[#38BDF8]/22 hover:border-sky-300 dark:hover:border-[#38BDF8]/42'
 }`}
      >
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0 flex-1 space-y-1">
            <div className="flex items-center gap-2 flex-wrap">
              <span
                className={`w-2 h-2 rounded-full shrink-0 ${pMeta.dot}`}
                title={isEn ? pMeta.en : pMeta.ar}
              />
              <h3
                className={`text-xs sm:text-[13px] font-bold leading-snug break-words ${
                  task.bucket === 'done_today'
                    ? 'text-slate-600 dark:text-emerald-100/85 line-through decoration-emerald-500/70'
                    : 'text-slate-900 dark:text-white'
 }`}
              >
                {task.title}
              </h3>
            </div>

            {task.notes && (
              <p className="text-[11px] text-slate-600 dark:text-sky-100/75 leading-relaxed whitespace-pre-line break-words">
                {task.notes}
              </p>
            )}

            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px]">
              {task.priority === 'High' && (
                <span className={`font-bold ${pMeta.text}`}>
                  {isEn ? pMeta.en : pMeta.ar}
                </span>
              )}
              {task.bucket === 'blocked' && task.waitingOn && (
                <span className="inline-flex items-center gap-1 font-bold text-amber-700 dark:text-amber-300">
                  <UserRound className="w-3 h-3" />
                  <span>
                    {isEn ? `Waiting on: ${task.waitingOn}` : `مستني: ${task.waitingOn}`}
                  </span>
                </span>
              )}
              {task.followUpDateTime && (
                <span
                  className={`inline-flex items-center gap-1 font-bold tabular-nums ${
                    isReminderOverdue
                      ? 'text-rose-600 dark:text-rose-300'
                      : task.reminderDismissed || task.bucket === 'done_today'
                      ? 'text-slate-500 dark:text-slate-400'
                      : 'text-indigo-700 dark:text-indigo-300'
 }`}
                >
                  {isReminderOverdue ? (
                    <BellRing className="w-3 h-3" />
                  ) : (
                    <Bell className="w-3 h-3" />
                  )}
                  <span>
                    {isEn ? 'Alarm: ' : 'منبه: '}
                    {formatReminderDateTime(task.followUpDateTime, isEn)}
                  </span>
                </span>
              )}
              {!task.followUpDateTime && task.bucket === 'followup_tomorrow' && task.followUpAt && (
                <span className="inline-flex items-center gap-1 font-bold text-indigo-700 dark:text-indigo-300 tabular-nums">
                  <CalendarClock className="w-3 h-3" />
                  <span>{task.followUpAt}</span>
                </span>
              )}
              {task.linkedTicketId && (
                <span className="inline-flex items-center gap-1 font-mono font-bold text-sky-700 dark:text-sky-300">
                  <Link2 className="w-3 h-3" />
                  <span>#{task.linkedTicketId}</span>
                </span>
              )}
            </div>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            {!isDeleting ? (
              <>
                <button
                  type="button"
                  onClick={() => openEditModal(task)}
                  className="p-1.5 rounded-lg text-slate-500 hover:text-sky-700 hover:bg-sky-100/80 dark:text-sky-200/70 dark:hover:text-white dark:hover:bg-[#0E5683] transition cursor-pointer"
                  title={isEn ? 'Edit task' : 'تعديل المهمة'}
                >
                  <Pencil className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmDeleteId(task.id)}
                  className="p-1.5 rounded-lg text-slate-500 hover:text-rose-600 hover:bg-rose-50 dark:text-sky-200/70 dark:hover:text-rose-300 dark:hover:bg-rose-500/18 transition cursor-pointer"
                  title={isEn ? 'Delete task' : 'حذف المهمة'}
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </>
            ) : (
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => {
                    onDeleteTask(task.id);
                    setConfirmDeleteId(null);
 }}
                  className="px-2 py-1 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-[10px] font-bold cursor-pointer"
                >
                  {isEn ? 'Confirm' : 'تأكيد'}
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmDeleteId(null)}
                  className="px-2 py-1 rounded-lg bg-slate-200 hover:bg-slate-300 text-slate-700 dark:bg-[#0C4568] dark:text-sky-100 text-[10px] font-bold cursor-pointer"
                >
                  {isEn ? 'Cancel' : 'إلغاء'}
                </button>
              </div>
            )}
          </div>
        </div>

        {/* One-Click Reclassify / Move Actions */}
        <div className="pt-2 border-t border-slate-200/60 dark:border-white/8 flex flex-wrap items-center gap-1.5">
          <span className="inline-flex items-center gap-1 text-[10px] font-bold text-slate-400 dark:text-sky-200/50 ml-1">
            <ArrowRightLeft className="w-3 h-3" />
            Move to:
          </span>
          {otherBuckets.map((target) => (
            <button
              key={target.id}
              type="button"
              onClick={() => handleMoveBucket(task, target.id)}
              className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-white hover:bg-sky-50 text-slate-600 hover:text-sky-800 border border-slate-200 dark:bg-[#0A466B] dark:hover:bg-[#115E8D] dark:text-sky-100/90 dark:border-[#38BDF8]/25 transition cursor-pointer"
            >
              {isEn ? target.enShort : target.arShort}
            </button>
          ))}
        </div>
      </article>
    );
 };

  return (
    <div className="space-y-5" dir={direction}>
      {/* Header & Controls Bar */}
      <div className="rounded-2xl bg-white/95 dark:bg-[#083F62]/88 border border-sky-200 dark:border-[#38BDF8]/34 shadow-[0_10px_30px_-14px_rgba(14,165,233,0.2)] dark:shadow-[0_14px_34px_-12px_rgba(14,165,233,0.26),inset_0_1px_0_rgba(186,230,253,0.16)] p-5 backdrop-blur-xl">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1">
            <h1 className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white tracking-tight">
              {isEn ? 'My Daily Tasks' : 'مهامي اليومية'}
            </h1>
            <p className="text-xs sm:text-sm text-slate-600 dark:text-sky-100/80">
              {isEn
                ? `Personal workspace for ${currentUser.name} — ${formatDisplayDate(selectedDate, true)}`
                : `مساحة العمل الشخصية للموظف ${currentUser.name} — ${formatDisplayDate(selectedDate, false)}`}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Date Switcher */}
            <div className="flex items-center gap-1 rounded-xl bg-sky-50/90 dark:bg-[#0A4E78]/85 border border-sky-200 dark:border-[#38BDF8]/32 p-1">
              <button
                type="button"
                onClick={() => setSelectedDate((d) => shiftDateKey(d, isEn ? -1 : 1))}
                className="w-7 h-7 rounded-lg flex items-center justify-center text-slate-700 hover:bg-white dark:text-sky-100 dark:hover:bg-[#0E6091] transition cursor-pointer"
                title={isEn ? 'Previous day' : 'اليوم التالي'}
              >
                <ChevronRight className="w-4 h-4" />
              </button>
              <input
                type="date"
                value={selectedDate}
                onChange={(e) => {
                  if (e.target.value) setSelectedDate(e.target.value);
 }}
                className="bg-transparent text-xs font-bold text-slate-800 dark:text-white px-1.5 py-1 focus:outline-none tabular-nums cursor-pointer"
              />
              <button
                type="button"
                onClick={() => setSelectedDate((d) => shiftDateKey(d, isEn ? 1 : -1))}
                className="w-7 h-7 rounded-lg flex items-center justify-center text-slate-700 hover:bg-white dark:text-sky-100 dark:hover:bg-[#0E6091] transition cursor-pointer"
                title={isEn ? 'Next day' : 'اليوم السابق'}
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              {selectedDate !== todayKey && (
                <button
                  type="button"
                  onClick={() => setSelectedDate(todayKey)}
                  className="px-2 py-1 rounded-lg text-[11px] font-bold bg-sky-600 text-white hover:bg-sky-700 transition cursor-pointer"
                >
                  {isEn ? 'Today' : 'اليوم'}
                </button>
              )}
            </div>

            {browserNotifState === 'default' && (
              <button
                type="button"
                onClick={handleRequestBrowserNotif}
                className="flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold bg-indigo-50 hover:bg-indigo-100 text-indigo-800 border border-indigo-300 dark:bg-indigo-500/18 dark:hover:bg-indigo-500/28 dark:text-indigo-200 dark:border-indigo-400/35 transition cursor-pointer whitespace-nowrap"
              >
                <Bell className="w-3.5 h-3.5" />
                <span>{isEn ? 'Enable Alerts' : 'تفعيل تنبيهات المتصفح'}</span>
              </button>
            )}

            {carryOverCandidate && (
              <button
                type="button"
                onClick={handleCarryOver}
                className="flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-300 dark:bg-amber-500/18 dark:hover:bg-amber-500/28 dark:text-amber-200 dark:border-amber-400/35 transition cursor-pointer whitespace-nowrap"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>
                  {isEn
                    ? `Carry over (${carryOverCandidate.tasks.length})`
                    : `ترحيل المتبقي (${carryOverCandidate.tasks.length})`}
                </span>
              </button>
            )}

            {canViewTeamOverview && (
              <div className="flex items-center rounded-xl bg-sky-50/90 dark:bg-[#0A4E78]/85 border border-sky-200 dark:border-[#38BDF8]/32 p-1">
                <button
                  type="button"
                  onClick={() => setViewMode('my')}
                  className={`px-2.5 py-1 rounded-lg text-xs font-bold transition cursor-pointer ${
                    viewMode === 'my'
                      ? 'bg-sky-600 text-white shadow-xs'
                      : 'text-slate-600 dark:text-sky-100 hover:bg-white/60 dark:hover:bg-[#0E6091]'
                  }`}
                >
                  {isEn ? 'My Tasks' : 'مهامي'}
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode('team')}
                  className={`px-2.5 py-1 rounded-lg text-xs font-bold transition flex items-center gap-1 cursor-pointer ${
                    viewMode === 'team'
                      ? 'bg-sky-600 text-white shadow-xs'
                      : 'text-slate-600 dark:text-sky-100 hover:bg-white/60 dark:hover:bg-[#0E6091]'
                  }`}
                >
                  <Users className="w-3.5 h-3.5" />
                  <span>{isEn ? 'Team Overview' : 'نظرة عامة للفريق'}</span>
                </button>
              </div>
            )}

            <button
              type="button"
              onClick={viewMode === 'team' && canViewTeamOverview ? handleExportTeamExcel : handleExportMyExcel}
              className="flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-300 dark:bg-emerald-500/18 dark:hover:bg-emerald-500/28 dark:text-emerald-200 dark:border-emerald-400/35 transition cursor-pointer whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              <span>{isEn ? 'Export Excel' : 'تصدير Excel'}</span>
            </button>

            <button
              type="button"
              onClick={handleCopySummary}
              className="flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold bg-white hover:bg-sky-50 text-slate-800 border border-sky-300 dark:bg-[#0A4E78]/90 dark:hover:bg-[#0E6091] dark:text-white dark:border-[#38BDF8]/36 transition cursor-pointer whitespace-nowrap"
            >
              {copiedSummary ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-300" />
                  <span className="text-emerald-700 dark:text-emerald-300">
                    {isEn ? 'Report Copied' : 'تم النسخ'}
                  </span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5 text-sky-600 dark:text-sky-300" />
                  <span>{isEn ? 'Copy Daily Report' : 'نسخ تقرير اليوم'}</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={() => openCreateModal('new')}
              className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold bg-sky-600 hover:bg-sky-700 dark:bg-gradient-to-r dark:from-[#00B4C7] dark:to-[#0866FF] text-white shadow-sm transition cursor-pointer active:scale-95 whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              <span>{isEn ? 'New Task' : 'مهمة جديدة'}</span>
            </button>
          </div>
        </div>

        {carriedOverMsg && (
          <div className="mt-3 px-3 py-2 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-400/30 text-xs font-bold text-emerald-800 dark:text-emerald-200">
            {carriedOverMsg}
          </div>
        )}

        {/* Quiet Summary Bar & Progress */}
        <div className="mt-5 pt-4 border-t border-sky-100 dark:border-[#38BDF8]/22 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5 items-center">
          {ALL_BUCKETS.map((meta) => {
            const count = grouped[meta.id].length;
            return (
              <div
                key={meta.id}
                className="flex items-center justify-between px-3 py-2 rounded-xl bg-sky-50/70 dark:bg-[#06324E]/80 border border-sky-100 dark:border-[#38BDF8]/20"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <span className={`w-2 h-2 rounded-full shrink-0 ${meta.dotColor}`} />
                  <span className="text-xs font-bold text-slate-700 dark:text-sky-100/90 truncate">
                    {isEn ? meta.enShort : meta.arShort}
                  </span>
                </div>
                <span className={`text-base font-black tabular-nums ${meta.countText}`}>
                  {count}
                </span>
              </div>
            );
 })}

          <div className="col-span-2 sm:col-span-3 lg:col-span-1 px-3 py-2 rounded-xl bg-sky-50/70 dark:bg-[#06324E]/80 border border-sky-100 dark:border-[#38BDF8]/20">
            <div className="flex items-center justify-between text-[11px] font-bold text-slate-600 dark:text-sky-100/80 mb-1.5">
              <span>Completion</span>
              <span className="tabular-nums text-emerald-700 dark:text-emerald-300 font-black">
                {completionPct}%
              </span>
            </div>
            <div className="w-full h-2 rounded-full bg-slate-200/80 dark:bg-[#0C4568] overflow-hidden">
              <div
                className="h-full rounded-full bg-emerald-500 transition-all duration-300"
                style={{ width: `${completionPct}%` }}
              />
            </div>
          </div>
        </div>
      </div>

      {/* Team Overview Table (Admin / Supervisor) */}
      {canViewTeamOverview && viewMode === 'team' ? (
        <section className="rounded-2xl bg-white/95 dark:bg-[#083F62]/88 border border-sky-200 dark:border-[#38BDF8]/34 shadow-sm overflow-hidden backdrop-blur-xl">
          <div className="px-5 py-3.5 border-b border-sky-100 dark:border-[#38BDF8]/22 flex flex-wrap items-center justify-between gap-2 bg-sky-50/70 dark:bg-[#06324E]/60">
            <div className="flex items-center gap-2">
              <Users className="w-4 h-4 text-sky-600 dark:text-sky-300" />
              <h2 className="text-sm font-black text-slate-900 dark:text-white">
                {isEn
                  ? `Team Daily Tasks Overview — ${selectedDate}`
                  : `ملخص مهام الفريق ليوم ${selectedDate}`}
              </h2>
            </div>
            <button
              type="button"
              onClick={handleExportTeamExcel}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold bg-emerald-600 hover:bg-emerald-500 text-white transition cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>{isEn ? 'Export Team Excel' : 'تصدير شيت الفريق'}</span>
            </button>
          </div>
          {teamOverviewRows.length === 0 ? (
            <div className="p-8 text-center text-xs font-semibold text-slate-500 dark:text-sky-200/70">
              {isEn ? 'No employee tasks logged for this date.' : 'لا توجد مهام مسجلة للموظفين في هذا اليوم.'}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead className="bg-slate-50 dark:bg-[#06324E]/90 text-slate-600 dark:text-sky-200 font-bold border-b border-slate-200 dark:border-[#38BDF8]/22">
                  <tr>
                    <th className="p-3 text-start">{isEn ? 'Employee' : 'الموظف'}</th>
                    <th className="p-3 text-center">{isEn ? 'New' : 'جديد'}</th>
                    <th className="p-3 text-center">{isEn ? 'Done' : 'منجز'}</th>
                    <th className="p-3 text-center">{isEn ? 'Pending' : 'متبقي'}</th>
                    <th className="p-3 text-center">{isEn ? 'On Hold' : 'معلّق'}</th>
                    <th className="p-3 text-center">{isEn ? 'Follow-up' : 'متابعة'}</th>
                    <th className="p-3 text-center">{isEn ? 'Total' : 'الإجمالي'}</th>
                    <th className="p-3 text-center">{isEn ? 'Completion %' : 'نسبة الإنجاز'}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-white/8">
                  {teamOverviewRows.map((row) => (
                    <tr key={row.userId} className="hover:bg-sky-50/50 dark:hover:bg-[#0A4E78]/40">
                      <td className="p-3 font-bold text-slate-900 dark:text-white">{row.userName}</td>
                      <td className="p-3 text-center font-bold tabular-nums text-cyan-700 dark:text-cyan-300">{row.newCount}</td>
                      <td className="p-3 text-center font-bold tabular-nums text-emerald-700 dark:text-emerald-300">{row.doneCount}</td>
                      <td className="p-3 text-center font-bold tabular-nums text-sky-700 dark:text-sky-300">{row.pendingCount}</td>
                      <td className="p-3 text-center font-bold tabular-nums text-amber-700 dark:text-amber-300">{row.onHoldCount}</td>
                      <td className="p-3 text-center font-bold tabular-nums text-indigo-700 dark:text-indigo-300">{row.followUpCount}</td>
                      <td className="p-3 text-center font-black tabular-nums text-slate-900 dark:text-white">{row.total}</td>
                      <td className="p-3 text-center">
                        <span className="inline-flex items-center gap-2">
                          <span className="w-16 h-1.5 rounded-full bg-slate-200 dark:bg-[#0C4568] overflow-hidden">
                            <span className="block h-full bg-emerald-500" style={{ width: `${row.completionPct}%` }} />
                          </span>
                          <span className="font-bold tabular-nums text-emerald-700 dark:text-emerald-300">{row.completionPct}%</span>
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      ) : (
      <>
      {/* Default Intake Section: New Tasks (reclassified at end of day) */}
      <section className={`rounded-2xl bg-white/95 dark:bg-[#083F62]/88 border ${NEW_BUCKET.cardAccent} shadow-[0_8px_24px_-12px_rgba(14,165,233,0.18)] dark:shadow-[0_12px_28px_-12px_rgba(0,0,0,0.35),inset_0_1px_0_rgba(186,230,253,0.12)] overflow-hidden backdrop-blur-xl`}>
        <div className={`px-4 py-3 flex items-center justify-between gap-3 ${NEW_BUCKET.headerBg}`}>
          <div className="flex items-center gap-2.5 min-w-0">
            <div className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${NEW_BUCKET.iconWrap}`}>
              <Sparkles className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm font-black text-slate-900 dark:text-white truncate">
                {isEn ? NEW_BUCKET.enTitle : NEW_BUCKET.arTitle}
              </h2>
              <p className="text-[11px] text-slate-600 dark:text-sky-100/70">
                {isEn
                  ? 'Start tasks here and classify them at end of day into Done, Pending, On Hold, or Follow-up.'
                  : 'سجّل مهامك الجديدة هنا، وفي آخر اليوم انقلها إلى: Done / Pending / On Hold / Follow-up.'}
              </p>
            </div>
          </div>
          <span className={`text-sm font-black tabular-nums px-2 py-0.5 rounded-lg bg-white/80 dark:bg-[#06324E]/80 border border-slate-200/70 dark:border-white/10 ${NEW_BUCKET.countText}`}>
            {grouped.new.length}
          </span>
        </div>

        <form
          onSubmit={(e) => handleQuickAdd('new', e)}
          className="p-3 border-b border-slate-100 dark:border-[#38BDF8]/16 bg-slate-50/50 dark:bg-[#06324E]/45 flex items-center gap-2"
        >
          <input
            type="text"
            value={quickTitles.new}
            onChange={(e) => setQuickTitles((prev) => ({ ...prev, new: e.target.value }))}
            placeholder={isEn ? NEW_BUCKET.enPlaceholder : NEW_BUCKET.arPlaceholder}
            className="flex-1 min-w-0 px-3 py-2 rounded-xl bg-white dark:bg-[#073756] border border-cyan-200 dark:border-cyan-400/30 text-xs font-medium text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-sky-200/50 focus:outline-none focus:ring-2 focus:ring-cyan-400/60"
          />
          <button
            type="submit"
            disabled={!quickTitles.new.trim()}
            className={`px-4 py-2 rounded-xl text-xs font-bold transition cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed shrink-0 ${NEW_BUCKET.addBtn}`}
          >
            Add as New
          </button>
        </form>

        <div className="p-3">
          {grouped.new.length === 0 ? (
            <p className="py-4 text-center text-xs font-medium text-slate-500 dark:text-sky-200/60">
              {isEn ? NEW_BUCKET.enEmpty : NEW_BUCKET.arEmpty}
            </p>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 max-h-[320px] overflow-y-auto">
              {grouped.new.map((task) => renderTaskCard(task, 'new'))}
            </div>
          )}
        </div>
      </section>

      {/* 4 Core End-of-Day Check-In Buckets (2x2 Grid) */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {EOD_BUCKETS.map((meta) => {
          const Icon = meta.icon;
          const items = grouped[meta.id];

          return (
            <section
              key={meta.id}
              className={`rounded-2xl bg-white/95 dark:bg-[#083F62]/88 border ${meta.cardAccent} shadow-[0_8px_24px_-12px_rgba(14,165,233,0.18)] dark:shadow-[0_12px_28px_-12px_rgba(0,0,0,0.35),inset_0_1px_0_rgba(186,230,253,0.12)] flex flex-col overflow-hidden backdrop-blur-xl`}
            >
              {/* Card Header */}
              <div className={`px-4 py-3 flex items-center justify-between gap-3 ${meta.headerBg}`}>
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${meta.iconWrap}`}>
                    <Icon className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <h2 className="text-sm font-black text-slate-900 dark:text-white truncate">
                      {meta.num}. {isEn ? meta.enTitle : meta.arTitle}
                    </h2>
                  </div>
                </div>
                <span className={`text-sm font-black tabular-nums px-2 py-0.5 rounded-lg bg-white/80 dark:bg-[#06324E]/80 border border-slate-200/70 dark:border-white/10 ${meta.countText}`}>
                  {items.length}
                </span>
              </div>

              {/* Inline Quick Add Form */}
              <form
                onSubmit={(e) => handleQuickAdd(meta.id, e)}
                className="p-3 border-b border-slate-100 dark:border-[#38BDF8]/16 bg-slate-50/50 dark:bg-[#06324E]/45 space-y-2"
              >
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={quickTitles[meta.id]}
                    onChange={(e) =>
                      setQuickTitles((prev) => ({ ...prev, [meta.id]: e.target.value }))
 }
                    placeholder={isEn ? meta.enPlaceholder : meta.arPlaceholder}
                    className="flex-1 min-w-0 px-3 py-2 rounded-xl bg-white dark:bg-[#073756] border border-sky-200 dark:border-[#38BDF8]/30 text-xs font-medium text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-sky-200/50 focus:outline-none focus:ring-2 focus:ring-sky-400/60"
                  />
                  <button
                    type="submit"
                    disabled={!quickTitles[meta.id].trim()}
                    className={`px-3 py-2 rounded-xl text-xs font-bold transition cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed shrink-0 ${meta.addBtn}`}
                  >
                    {isEn ? 'Add' : 'إضافة'}
                  </button>
                </div>

                {meta.id === 'blocked' && (
                  <input
                    type="text"
                    value={quickWaitingOn}
                    onChange={(e) => setQuickWaitingOn(e.target.value)}
                    placeholder={
                      isEn
                        ? 'Waiting on who / which team? (optional)'
                        : 'مستني مين أو أي جهة؟ (اختياري)'
 }
                    className="w-full px-3 py-1.5 rounded-lg bg-white dark:bg-[#073756] border border-amber-200/80 dark:border-amber-400/25 text-[11px] font-medium text-slate-800 dark:text-amber-100 placeholder:text-slate-400 dark:placeholder:text-amber-200/45 focus:outline-none focus:ring-2 focus:ring-amber-400/50"
                  />
                )}

                {meta.id === 'followup_tomorrow' && (
                  <div className="space-y-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <label className="inline-flex items-center gap-1.5 text-[11px] font-bold text-indigo-700 dark:text-indigo-300 shrink-0">
                        <Bell className="w-3.5 h-3.5" />
                        <span>{isEn ? 'Alarm:' : 'موعد التنبيه:'}</span>
                      </label>
                      <input
                        type="datetime-local"
                        value={quickFollowUpDateTime}
                        onChange={(e) => setQuickFollowUpDateTime(e.target.value)}
                        className="flex-1 min-w-[180px] px-2.5 py-1.5 rounded-lg bg-white dark:bg-[#073756] border border-indigo-200/90 dark:border-indigo-400/30 text-[11px] font-bold text-slate-800 dark:text-indigo-100 tabular-nums focus:outline-none focus:ring-2 focus:ring-indigo-400/50"
                      />
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setQuickFollowUpDateTime(getTomorrowAtDateTime(10, 0))}
                        className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 dark:bg-indigo-500/18 dark:hover:bg-indigo-500/30 dark:text-indigo-200 dark:border-indigo-400/30 cursor-pointer"
                      >
                        {isEn ? 'Tomorrow 10:00 AM' : 'بكرة 10:00 ص'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setQuickFollowUpDateTime(getTomorrowAtDateTime(12, 0))}
                        className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 dark:bg-indigo-500/18 dark:hover:bg-indigo-500/30 dark:text-indigo-200 dark:border-indigo-400/30 cursor-pointer"
                      >
                        {isEn ? 'Tomorrow 12:00 PM' : 'بكرة 12:00 م'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setQuickFollowUpDateTime(getHoursFromNowDateTime(1))}
                        className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 dark:bg-indigo-500/18 dark:hover:bg-indigo-500/30 dark:text-indigo-200 dark:border-indigo-400/30 cursor-pointer"
                      >
                        {isEn ? 'In 1 hour' : 'بعد ساعة'}
                      </button>
                      <input
                        type="text"
                        value={quickFollowUpNote}
                        onChange={(e) => setQuickFollowUpNote(e.target.value)}
                        placeholder={isEn ? 'Short note...' : 'ملاحظة قصيرة...'}
                        className="flex-1 min-w-[110px] px-2.5 py-1 rounded-md bg-white dark:bg-[#073756] border border-indigo-200/70 dark:border-indigo-400/20 text-[10px] text-slate-800 dark:text-indigo-100 placeholder:text-slate-400 dark:placeholder:text-indigo-200/45 focus:outline-none"
                      />
                    </div>
                  </div>
                )}
              </form>

              {/* Task List */}
              <div className="p-3 space-y-2 flex-1 min-h-[160px] max-h-[420px] overflow-y-auto">
                {items.length === 0 ? (
                  <div className="h-full min-h-[120px] flex flex-col items-center justify-center text-center px-4">
                    <p className="text-xs font-medium text-slate-500 dark:text-sky-200/60">
                      {isEn ? meta.enEmpty : meta.arEmpty}
                    </p>
                  </div>
                ) : (
                  items.map((task) => renderTaskCard(task, meta.id))
                )}
              </div>
            </section>
          );
        })}
      </div>
      </>
      )}

      {/* Create / Edit Task Modal */}
      {isModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-sm"
          onClick={() => setIsModalOpen(false)}
        >
          <div
            className="w-full max-w-lg rounded-2xl bg-white dark:bg-[#073A5B] border border-sky-200 dark:border-[#38BDF8]/36 shadow-2xl overflow-hidden max-h-[92vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
            dir={direction}
          >
            <div className="px-5 py-4 flex items-center justify-between border-b border-sky-100 dark:border-[#38BDF8]/24 bg-sky-50/70 dark:bg-[#06324E]">
              <h2 className="text-sm sm:text-base font-black text-slate-900 dark:text-white">
                {editingTask
                  ? isEn
                    ? 'Edit Personal Task'
                    : 'تعديل المهمة الشخصية'
                  : isEn
                  ? 'Add Personal Task'
                  : 'إضافة مهمة شخصية جديدة'}
              </h2>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="w-7 h-7 rounded-lg flex items-center justify-center text-slate-500 hover:text-slate-800 hover:bg-white dark:text-sky-200 dark:hover:text-white dark:hover:bg-[#0E5683] transition cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveModal} className="p-5 space-y-4">
              {formError && (
                <div className="px-3 py-2 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-400/35 text-xs font-bold text-rose-700 dark:text-rose-200">
                  {formError}
                </div>
              )}

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-sky-100 mb-1.5">
                  {isEn ? 'Task Title' : 'عنوان المهمة'}
                </label>
                <input
                  type="text"
                  value={formTitle}
                  onChange={(e) => setFormTitle(e.target.value)}
                  placeholder={isEn ? 'What needs to be done?' : 'ما هي المهمة؟'}
                  className="w-full px-3 py-2 rounded-xl bg-white dark:bg-[#06324E] border border-sky-200 dark:border-[#38BDF8]/32 text-xs sm:text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-sky-400/60"
                  autoFocus
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-sky-100 mb-1.5">
                    {isEn ? 'Classification' : 'التصنيف'}
                  </label>
                  <select
                    value={formBucket}
                    onChange={(e) => {
                      const next = e.target.value as PersonalTaskBucket;
                      setFormBucket(next);
                      if (next === 'followup_tomorrow' && !formFollowUpDateTime) {
                        setFormFollowUpDateTime(getTomorrowAtDateTime(10, 0));
 }
 }}
                    className="w-full px-3 py-2 rounded-xl bg-white dark:bg-[#06324E] border border-sky-200 dark:border-[#38BDF8]/32 text-xs font-bold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-sky-400/60"
                  >
                    {ALL_BUCKETS.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.num}. {isEn ? b.enTitle : b.arTitle}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-sky-100 mb-1.5">
                    {isEn ? 'Priority' : 'الأولوية'}
                  </label>
                  <select
                    value={formPriority}
                    onChange={(e) => setFormPriority(e.target.value as PersonalTaskPriority)}
                    className="w-full px-3 py-2 rounded-xl bg-white dark:bg-[#06324E] border border-sky-200 dark:border-[#38BDF8]/32 text-xs font-bold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-sky-400/60"
                  >
                    <option value="High">High</option>
                    <option value="Normal">Normal</option>
                    <option value="Low">Low</option>
                  </select>
                </div>
              </div>

              {formBucket === 'blocked' && (
                <div>
                  <label className="block text-xs font-bold text-amber-700 dark:text-amber-300 mb-1.5">
                    {isEn ? 'Waiting On (Person / Team)' : 'مستني مين أو أي جهة؟'}
                  </label>
                  <input
                    type="text"
                    value={formWaitingOn}
                    onChange={(e) => setFormWaitingOn(e.target.value)}
                    placeholder={isEn ? 'e.g., Network Team / Ahmed' : 'مثال: فريق الشبكات / أحمد'}
                    className="w-full px-3 py-2 rounded-xl bg-white dark:bg-[#06324E] border border-amber-300 dark:border-amber-400/35 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-amber-400/50"
                  />
                </div>
              )}

              {formBucket !== 'done_today' && (
                <div className="p-3 rounded-xl bg-indigo-50/70 dark:bg-indigo-950/35 border border-indigo-200/80 dark:border-indigo-400/28 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <label className="inline-flex items-center gap-1.5 text-xs font-bold text-indigo-800 dark:text-indigo-200">
                      <Bell className="w-3.5 h-3.5" />
                      <span>
                        {formBucket === 'followup_tomorrow'
                          ? isEn
                            ? 'Follow-up Date & Time (Alarm)'
                            : 'تاريخ ووقت التنبيه (Alarm)'
                          : isEn
                          ? 'Optional Reminder Date & Time'
                          : 'ضبط منبه تذكير بالوقت والتاريخ (اختياري)'}
                      </span>
                    </label>
                    {formFollowUpDateTime && (
                      <button
                        type="button"
                        onClick={() => setFormFollowUpDateTime('')}
                        className="text-[10px] font-bold text-rose-600 dark:text-rose-300 hover:underline cursor-pointer"
                      >
                        {isEn ? 'Clear' : 'مسح الوقت'}
                      </button>
                    )}
                  </div>
                  <input
                    type="datetime-local"
                    value={formFollowUpDateTime}
                    onChange={(e) => setFormFollowUpDateTime(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-white dark:bg-[#06324E] border border-indigo-300 dark:border-indigo-400/35 text-xs font-bold text-slate-900 dark:text-white tabular-nums focus:outline-none focus:ring-2 focus:ring-indigo-400/50"
                  />
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setFormFollowUpDateTime(getTomorrowAtDateTime(10, 0))}
                      className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-white hover:bg-indigo-100 text-indigo-700 border border-indigo-200 dark:bg-indigo-500/20 dark:text-indigo-200 dark:border-indigo-400/30 cursor-pointer"
                    >
                      {isEn ? 'Tomorrow 10:00 AM' : 'بكرة 10:00 ص'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setFormFollowUpDateTime(getTomorrowAtDateTime(12, 0))}
                      className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-white hover:bg-indigo-100 text-indigo-700 border border-indigo-200 dark:bg-indigo-500/20 dark:text-indigo-200 dark:border-indigo-400/30 cursor-pointer"
                    >
                      {isEn ? 'Tomorrow 12:00 PM' : 'بكرة 12:00 م'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setFormFollowUpDateTime(getHoursFromNowDateTime(1))}
                      className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-white hover:bg-indigo-100 text-indigo-700 border border-indigo-200 dark:bg-indigo-500/20 dark:text-indigo-200 dark:border-indigo-400/30 cursor-pointer"
                    >
                      {isEn ? 'In 1 hour' : 'بعد ساعة'}
                    </button>
                  </div>
                  {formBucket === 'followup_tomorrow' && (
                    <input
                      type="text"
                      value={formFollowUpAt}
                      onChange={(e) => setFormFollowUpAt(e.target.value)}
                      placeholder={
                        isEn
                          ? 'Optional follow-up note (e.g., call client back)'
                          : 'ملاحظة للمتابعة (مثال: أكلم العميل أو أراجع الفريق)'
 }
                      className="w-full px-3 py-1.5 rounded-lg bg-white dark:bg-[#06324E] border border-indigo-200 dark:border-indigo-400/25 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-400/50"
                    />
                  )}
                </div>
              )}

              {recentIssues.length > 0 && (
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-sky-100 mb-1.5">
                    {isEn ? 'Link to Ticket (optional)' : 'ربط بتذكرة (اختياري)'}
                  </label>
                  <select
                    value={formLinkedTicketId}
                    onChange={(e) => setFormLinkedTicketId(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-white dark:bg-[#06324E] border border-sky-200 dark:border-[#38BDF8]/32 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-sky-400/60"
                  >
                    <option value="">{isEn ? '— None —' : '— بدون ربط —'}</option>
                    {recentIssues.map((issue) => (
                      <option key={issue.id} value={issue.id}>
                        #{issue.id} — {issue.client || issue.type} ({(issue.desc || '').slice(0, 40)})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-sky-100 mb-1.5">
                  {isEn ? 'Notes (optional)' : 'ملاحظات إضافية (اختياري)'}
                </label>
                <textarea
                  value={formNotes}
                  onChange={(e) => setFormNotes(e.target.value)}
                  rows={3}
                  placeholder={isEn ? 'Any extra details...' : 'أي تفاصيل أو خطوات إضافية...'}
                  className="w-full px-3 py-2 rounded-xl bg-white dark:bg-[#06324E] border border-sky-200 dark:border-[#38BDF8]/32 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-sky-400/60 resize-none"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2 rounded-xl text-xs font-bold bg-slate-100 hover:bg-slate-200 text-slate-700 dark:bg-[#0A4E78] dark:hover:bg-[#0E6091] dark:text-sky-100 transition cursor-pointer"
                >
                  {isEn ? 'Cancel' : 'إلغاء'}
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl text-xs font-bold bg-sky-600 hover:bg-sky-700 dark:bg-gradient-to-r dark:from-[#00B4C7] dark:to-[#0866FF] text-white transition cursor-pointer"
                >
                  {editingTask
                    ? isEn
                      ? 'Save Changes'
                      : 'حفظ التعديلات'
                    : isEn
                    ? 'Add Task'
                    : 'إضافة المهمة'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

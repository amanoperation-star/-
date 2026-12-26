import React from 'react';
import { BellRing, CheckCircle2, Clock, ExternalLink, X } from 'lucide-react';
import { PersonalTask } from '../types';
import { formatReminderDateTime } from './MyDailyTasksView';
import { useLanguage } from '../context/LanguageContext';

interface TaskReminderAlarmModalProps {
  tasks: PersonalTask[];
  onDismiss: (task: PersonalTask) => void;
  onSnooze: (task: PersonalTask, minutes: number) => void;
  onComplete: (task: PersonalTask) => void;
  onOpenMyTasks: () => void;
}

export const TaskReminderAlarmModal: React.FC<TaskReminderAlarmModalProps> = ({
  tasks,
  onDismiss,
  onSnooze,
  onComplete,
  onOpenMyTasks,
}) => {
  const { language, direction } = useLanguage();
  const isEn = language === 'en';

  if (!tasks || tasks.length === 0) return null;

  return (
    <div
      className="fixed top-2.5 left-1/2 -translate-x-1/2 z-[95] w-[calc(100%-1.5rem)] max-w-3xl flex flex-col gap-1.5 pointer-events-none"
      dir={direction}
      role="alert"
      aria-live="assertive"
    >
      {tasks.slice(0, 2).map((task) => (
        <div
          key={task.id}
          className="pointer-events-auto flex flex-wrap sm:flex-nowrap items-center justify-between gap-2 px-3 py-2 rounded-xl bg-indigo-600/95 dark:bg-[#073A5B]/95 border border-indigo-300/70 dark:border-cyan-300/60 text-white shadow-[0_10px_28px_-8px_rgba(79,70,229,0.5)] backdrop-blur-xl"
        >
          <div className="flex items-center gap-2 min-w-0 flex-1">
            <BellRing className="w-4 h-4 shrink-0 text-amber-300 animate-pulse" />
            <span className="text-xs font-black truncate" title={task.title}>
              {task.title}
            </span>
            {task.followUpDateTime && (
              <span className="hidden md:inline-flex items-center gap-1 text-[11px] font-bold text-indigo-100/90 dark:text-cyan-200 tabular-nums shrink-0">
                <Clock className="w-3 h-3" />
                {formatReminderDateTime(task.followUpDateTime, isEn)}
              </span>
            )}
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => onComplete(task)}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-500 hover:bg-emerald-600 text-white text-[11px] font-bold transition cursor-pointer whitespace-nowrap"
            >
              <CheckCircle2 className="w-3 h-3" />
              <span>Done</span>
            </button>
            <button
              type="button"
              onClick={() => onSnooze(task, 15)}
              className="px-2.5 py-1 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 text-[11px] font-bold transition cursor-pointer whitespace-nowrap"
            >
              Snooze 15m
            </button>
            <button
              type="button"
              onClick={() => {
                onOpenMyTasks();
                onDismiss(task);
              }}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white/18 hover:bg-white/28 text-white text-[11px] font-bold transition cursor-pointer whitespace-nowrap"
            >
              <ExternalLink className="w-3 h-3" />
              <span>Open</span>
            </button>
            <button
              type="button"
              onClick={() => onDismiss(task)}
              className="p-1 rounded-lg bg-white/10 hover:bg-white/22 text-white/90 transition cursor-pointer shrink-0"
              title={isEn ? 'Dismiss' : 'إغلاق'}
              aria-label="إغلاق"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      ))}
      {tasks.length > 2 && (
        <div className="pointer-events-auto self-center px-2.5 py-0.5 rounded-lg bg-slate-900/80 text-white text-[10px] font-bold">
          +{tasks.length - 2} {isEn ? 'more due alarms' : 'تنبيهات أخرى مستحقة'}
        </div>
      )}
    </div>
  );
};

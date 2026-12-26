import React from 'react';
import { Users, AlertTriangle, Eye, Edit3, Clock } from 'lucide-react';
import { TicketViewer } from '../utils/collisionDetector';

interface CollisionAlertBannerProps {
  viewers: TicketViewer[];
  compact?: boolean;
}

export const CollisionAlertBanner: React.FC<CollisionAlertBannerProps> = ({
  viewers,
  compact = false,
}) => {
  if (!viewers || viewers.length === 0) return null;

  const primary = viewers[0];
  const otherCount = viewers.length - 1;

  const getActionLabel = (action: 'viewing' | 'editing' | 'working') => {
    switch (action) {
      case 'editing':
        return { text: 'يعدّل البيانات الآن', icon: <Edit3 className="w-3 h-3 text-amber-500 shrink-0" />, color: 'text-amber-700 dark:text-amber-300' };
      case 'working':
        return { text: 'يعمل على العداد والحل', icon: <Clock className="w-3 h-3 text-rose-500 shrink-0" />, color: 'text-rose-700 dark:text-rose-300' };
      case 'viewing':
      default:
        return { text: 'يقرأ التذكرة حالياً', icon: <Eye className="w-3 h-3 text-sky-500 shrink-0" />, color: 'text-sky-700 dark:text-sky-300' };
    }
  };

  const actionInfo = getActionLabel(primary.action);

  if (compact) {
    return (
      <div className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-lg bg-amber-500/10 dark:bg-amber-500/15 border border-amber-300/70 dark:border-amber-500/40 text-amber-800 dark:text-amber-200 text-[11px] font-semibold">
        <span className="w-1.5 h-1.5 rounded-full bg-amber-500 shrink-0" />
        <span className="w-4 h-4 rounded-full bg-amber-600 text-white flex items-center justify-center text-[9px] font-bold shrink-0">
          {primary.userAvatar || primary.userName.slice(0, 1)}
        </span>
        <span className="truncate">
          {primary.userName} {actionInfo.text}
          {otherCount > 0 ? ` (+${otherCount})` : ''}
        </span>
      </div>
    );
  }

  return (
    <div className="flex flex-wrap items-center justify-between gap-2.5 px-3.5 py-2.5 rounded-xl bg-amber-50/90 dark:bg-amber-950/35 border border-amber-300/80 dark:border-amber-500/35 text-xs">
      <div className="flex items-center gap-2.5 min-w-0 flex-1">
        <div className="w-7 h-7 rounded-lg bg-amber-500/15 dark:bg-amber-500/20 text-amber-600 dark:text-amber-300 flex items-center justify-center shrink-0">
          <AlertTriangle className="w-3.5 h-3.5" />
        </div>

        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 min-w-0">
          <span className="font-bold text-amber-900 dark:text-amber-200 shrink-0">
            تنبيه منع تضارب العمل:
          </span>
          <span className="text-slate-700 dark:text-slate-200 text-[11px] sm:text-xs">
            <strong className="font-bold text-amber-800 dark:text-amber-200">{primary.userName}</strong>
            {primary.userRole ? <span className="text-slate-500 dark:text-slate-400"> ({primary.userRole})</span> : null}
          </span>
          <span className={`inline-flex items-center gap-1 font-semibold text-[11px] ${actionInfo.color}`}>
            {actionInfo.icon}
            {actionInfo.text}
          </span>
          {otherCount > 0 && (
            <span className="text-[11px] text-slate-600 dark:text-slate-300">
              (+{otherCount} زملاء)
            </span>
          )}
        </div>
      </div>

      {/* Compact Avatars cluster */}
      <div className="flex items-center gap-2 shrink-0">
        <div className="flex -space-x-1.5 rtl:space-x-reverse overflow-hidden">
          {viewers.slice(0, 3).map((v, idx) => (
            <div
              key={v.userId + idx}
              className="h-6 w-6 rounded-full ring-2 ring-white dark:ring-slate-900 bg-amber-600 text-white text-[10px] font-bold flex items-center justify-center"
              title={`${v.userName} (${v.userRole})`}
            >
              {v.userAvatar || v.userName.slice(0, 1)}
            </div>
          ))}
        </div>
        <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-amber-700 dark:text-amber-300 bg-amber-100/80 dark:bg-amber-900/40 px-2 py-0.5 rounded-md border border-amber-300/60 dark:border-amber-700/60">
          <Users className="w-3 h-3" />
          نشط الآن
        </span>
      </div>
    </div>
  );
};

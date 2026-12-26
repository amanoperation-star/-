import React, { useEffect, useState } from 'react';
import { CheckCircle2, AlertTriangle, Info, XCircle, X } from 'lucide-react';
import { ToastItem, ToastType, dismissToast, subscribeToasts } from '../utils/toast';

const STYLE_MAP: Record<ToastType, { wrap: string; icon: React.FC<{ className?: string }>; iconColor: string }> = {
  success: {
    wrap: 'bg-white/95 dark:bg-[#073A5B]/95 border-emerald-400/80 dark:border-emerald-400/55 text-slate-900 dark:text-white',
    icon: CheckCircle2,
    iconColor: 'text-emerald-600 dark:text-emerald-300',
  },
  warning: {
    wrap: 'bg-white/95 dark:bg-[#073A5B]/95 border-amber-400/80 dark:border-amber-400/55 text-slate-900 dark:text-white',
    icon: AlertTriangle,
    iconColor: 'text-amber-600 dark:text-amber-300',
  },
  error: {
    wrap: 'bg-white/95 dark:bg-[#073A5B]/95 border-rose-400/80 dark:border-rose-400/55 text-slate-900 dark:text-white',
    icon: XCircle,
    iconColor: 'text-rose-600 dark:text-rose-300',
  },
  info: {
    wrap: 'bg-white/95 dark:bg-[#073A5B]/95 border-sky-400/80 dark:border-sky-400/55 text-slate-900 dark:text-white',
    icon: Info,
    iconColor: 'text-sky-600 dark:text-sky-300',
  },
};

export const ToastHost: React.FC = () => {
  const [items, setItems] = useState<ToastItem[]>([]);

  useEffect(() => subscribeToasts(setItems), []);

  if (items.length === 0) return null;

  return (
    <div
      className="fixed bottom-4 left-1/2 -translate-x-1/2 z-[120] w-[calc(100%-2rem)] max-w-xl flex flex-col gap-2 pointer-events-none"
      dir="rtl"
      role="status"
      aria-live="polite"
    >
      {items.map((item) => {
        const cfg = STYLE_MAP[item.type];
        const Icon = cfg.icon;
        return (
          <div
            key={item.id}
            className={`pointer-events-auto flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl border shadow-[0_12px_30px_-10px_rgba(2,132,199,0.28)] backdrop-blur-xl ${cfg.wrap}`}
          >
            <Icon className={`w-4 h-4 shrink-0 ${cfg.iconColor}`} />
            <p className="text-xs font-bold leading-snug flex-1 whitespace-pre-line break-words">
              {item.message}
            </p>
            <button
              type="button"
              onClick={() => dismissToast(item.id)}
              className="p-1 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 dark:hover:text-white dark:hover:bg-white/10 transition cursor-pointer shrink-0"
              aria-label="إغلاق"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        );
      })}
    </div>
  );
};

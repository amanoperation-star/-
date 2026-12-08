import React from 'react';
import { 
  ListTodo, 
  Clock, 
  CheckCircle2, 
  Radio, 
  AlertTriangle,
  ArrowLeft
} from 'lucide-react';
import { WelcomeHeroBanner } from './WelcomeHeroBanner';
import { Issue, AppUser, GeneralSettings } from '../types';
import { useLanguage } from '../context/LanguageContext';

interface HomeViewProps {
  currentUser: AppUser;
  issues: Issue[];
  generalSettings?: GeneralSettings;
  breachedCount: number;
  onNavigateToIssues: () => void;
  onNavigateToSla: () => void;
  onNavigateToCustomer?: () => void;
  onNavigateToAdmin?: () => void;
  onSelectTicket?: (issue: Issue) => void;
  onOpenNewTicketModal?: () => void;
  onlineCount?: number;
}

export const HomeView: React.FC<HomeViewProps> = ({
  currentUser,
  issues = [],
  generalSettings,
  breachedCount = 0,
  onNavigateToIssues,
  onNavigateToSla,
  onlineCount = 1,
}) => {
  const { language, direction } = useLanguage();
  const isEn = language === 'en';

  const activeIssues = issues.filter(
    (i) => i.status !== 'Resolved' && i.status !== 'Closed'
  );
  const resolvedIssues = issues.filter(
    (i) => i.status === 'Resolved' || i.status === 'Closed'
  );

  const slaCompliance = issues.length > 0 
    ? Math.round(((issues.length - breachedCount) / issues.length) * 100) 
    : 100;

  return (
    <div className="space-y-6" dir={direction}>
      {/* 1. Professional Welcome Hero Banner */}
      <WelcomeHeroBanner
        currentUser={currentUser}
        onOpenIssues={onNavigateToIssues}
        generalSettings={generalSettings}
        activeTicketsCount={activeIssues.length}
        breachedCount={breachedCount}
      />

      {/* 2. Quick System Pulse KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Active Tickets Card */}
        <div 
          onClick={onNavigateToIssues}
          className="p-4 rounded-2xl bg-white dark:bg-[#00243A]/82 dark:backdrop-blur-xl border border-slate-200 dark:border-[#00B4C7]/22 shadow-sm hover:shadow-md hover:border-[#00B4C7]/60 dark:hover:border-[#00B4C7]/55 transition-all cursor-pointer group"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-500 dark:text-slate-300">
              {isEn ? 'Active Tickets' : 'التذاكر النشطة'}
            </span>
            <div className="w-9 h-9 rounded-xl bg-sky-50 dark:bg-[#002B43] text-[#0866FF] dark:text-[#38DFF2] border border-transparent dark:border-[#00B4C7]/30 flex items-center justify-center group-hover:scale-110 transition-transform">
              <ListTodo className="w-5 h-5" />
            </div>
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="text-2xl font-black tabular-nums text-slate-900 dark:text-white">{activeIssues.length}</span>
            <span className="text-xs text-[#0866FF] dark:text-[#38DFF2] font-bold">
              {isEn ? 'In Progress' : 'قيد المتابعة'}
            </span>
          </div>
          <p className="text-[11px] text-slate-400 mt-1 flex items-center gap-1 group-hover:text-[#00B4C7] transition-colors">
            <span>{isEn ? 'Click to view tickets log' : 'انقر للانتقال إلى سجل التذاكر'}</span>
            <ArrowLeft className={`w-3 h-3 ${isEn ? 'rotate-180' : ''}`} />
          </p>
        </div>

        {/* SLA Compliance Card */}
        <div 
          onClick={onNavigateToSla}
          className="p-4 rounded-2xl bg-white dark:bg-[#00243A]/82 dark:backdrop-blur-xl border border-slate-200 dark:border-[#00B4C7]/22 shadow-sm hover:shadow-md hover:border-amber-500/50 dark:hover:border-amber-400/55 transition-all cursor-pointer group"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-500 dark:text-slate-300">
              {isEn ? 'SLA Compliance' : 'التزام SLA'}
            </span>
            <div className="w-9 h-9 rounded-xl bg-amber-50 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400 border border-transparent dark:border-amber-500/30 flex items-center justify-center group-hover:scale-110 transition-transform">
              <Clock className="w-5 h-5" />
            </div>
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="text-2xl font-black tabular-nums text-slate-900 dark:text-white">{slaCompliance}%</span>
            {breachedCount > 0 ? (
              <span className="text-xs text-rose-500 font-bold flex items-center gap-0.5">
                <AlertTriangle className="w-3 h-3" /> {breachedCount} {isEn ? 'Breached' : 'متأخرة'}
              </span>
            ) : (
              <span className="text-xs text-emerald-500 font-bold">{isEn ? 'Optimal' : 'ممتاز'}</span>
            )}
          </div>
          <p className="text-[11px] text-slate-400 mt-1 flex items-center gap-1 group-hover:text-amber-400 transition-colors">
            <span>{isEn ? 'Monitor deadlines & alerts' : 'مراقبة المواعيد والإنذارات'}</span>
            <ArrowLeft className={`w-3 h-3 ${isEn ? 'rotate-180' : ''}`} />
          </p>
        </div>

        {/* Resolved Tickets Card */}
        <div 
          onClick={onNavigateToIssues}
          className="p-4 rounded-2xl bg-white dark:bg-[#00243A]/82 dark:backdrop-blur-xl border border-slate-200 dark:border-[#00B4C7]/22 shadow-sm hover:shadow-md hover:border-emerald-500/50 dark:hover:border-emerald-400/55 transition-all cursor-pointer group"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-500 dark:text-slate-300">
              {isEn ? 'Resolved Tickets' : 'التذاكر المنجزة'}
            </span>
            <div className="w-9 h-9 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 border border-transparent dark:border-emerald-500/30 flex items-center justify-center group-hover:scale-110 transition-transform">
              <CheckCircle2 className="w-5 h-5" />
            </div>
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="text-2xl font-black tabular-nums text-slate-900 dark:text-white">{resolvedIssues.length}</span>
            <span className="text-xs text-emerald-600 dark:text-emerald-400 font-bold">
              {isEn ? 'Successfully Solved' : 'تم حلها بنجاح'}
            </span>
          </div>
          <p className="text-[11px] text-slate-400 mt-1">
            {isEn ? 'Closed & archived tickets record' : 'سجل التذاكر المغلقة والمؤرشفة'}
          </p>
        </div>

        {/* Live Cloud Presence Card */}
        <div className="p-4 rounded-2xl bg-white dark:bg-[#00243A]/82 dark:backdrop-blur-xl border border-slate-200 dark:border-[#00B4C7]/22 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-500 dark:text-slate-300">
              {isEn ? 'Cloud Sync' : 'المزامنة السحابية'}
            </span>
            <div className="w-9 h-9 rounded-xl bg-cyan-50 dark:bg-[#002B43] text-[#00B4C7] dark:text-[#38DFF2] border border-transparent dark:border-[#00B4C7]/30 flex items-center justify-center">
              <Radio className="w-5 h-5" />
            </div>
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="text-2xl font-black text-emerald-500 flex items-center gap-1.5">
              {isEn ? 'Online' : 'متصل'}
            </span>
            <span className="text-xs text-slate-400 font-bold tabular-nums">
              ({onlineCount} {isEn ? 'users' : 'مستخدم'})
            </span>
          </div>
          <p className="text-[11px] text-slate-400 mt-1">
            {isEn ? 'Real-time second-by-second sync' : 'مزامنة فورية لحظية على مدار الساعة'}
          </p>
        </div>
      </div>
    </div>
  );
};

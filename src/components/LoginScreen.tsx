import React, { useState, useRef, useEffect } from 'react';
import { 
  Lock, 
  User, 
  Eye, 
  EyeOff, 
  LogIn, 
  ShieldCheck, 
  AlertCircle,
  KeyRound,
  Headset,
  Briefcase,
  Cpu,
  LifeBuoy,
  Sparkles,
  Users,
  Globe,
  ChevronDown,
  Check
} from 'lucide-react';
import { AppUser, GeneralSettings } from '../types';
import { useLanguage } from '../context/LanguageContext';

interface LoginScreenProps {
  users: AppUser[];
  generalSettings: GeneralSettings;
  onLogin: (user: AppUser) => void;
  onOpenCustomerPortal?: () => void;
}

const BRAND_ICONS: Record<string, React.FC<{ className?: string }>> = {
  Headset,
  ShieldCheck,
  Briefcase,
  Cpu,
  LifeBuoy,
  Sparkles,
};

export const LoginScreen: React.FC<LoginScreenProps> = ({
  users,
  generalSettings,
  onLogin,
  onOpenCustomerPortal,
}) => {
  const { language, direction, setLanguage, t } = useLanguage();
  const isEn = language === 'en';

  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [showLangDropdown, setShowLangDropdown] = useState(false);

  const langMenuRef = useRef<HTMLDivElement>(null);

  // Close language menu on outside click
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (langMenuRef.current && !langMenuRef.current.contains(e.target as Node)) {
        setShowLangDropdown(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const LogoIcon = BRAND_ICONS[generalSettings.appLogoIcon] || Headset;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage('');

    const cleanIdentifier = identifier.trim().toLowerCase();
    const cleanPassword = password.trim();

    if (!cleanIdentifier) {
      setErrorMessage(isEn ? 'Please enter your username or email.' : 'يرجى إدخال اسم المستخدم أو البريد الإلكتروني.');
      return;
    }

    if (!cleanPassword) {
      setErrorMessage(isEn ? 'Please enter your password.' : 'يرجى إدخال كلمة المرور.');
      return;
    }

    setIsLoading(true);

    setTimeout(() => {
      // Find matching user by username or email
      const matchedUser = users.find(
        (u) =>
          u.username.toLowerCase() === cleanIdentifier ||
          u.email.toLowerCase() === cleanIdentifier
      );

      if (!matchedUser) {
        setErrorMessage(
          isEn
            ? 'Username or email is not registered in the system.'
            : 'اسم المستخدم أو البريد الإلكتروني غير مسجل بالمنظومة.'
        );
        setIsLoading(false);
        return;
      }

      // Check password (default to '123' if not yet defined on older accounts)
      const userPassword = matchedUser.password || (matchedUser.role === 'Admin' ? 'admin' : '123');

      if (userPassword !== cleanPassword) {
        setErrorMessage(
          isEn
            ? 'Incorrect password, please verify and try again.'
            : 'كلمة المرور غير صحيحة، يرجى التحقق وإعادة المحاولة.'
        );
        setIsLoading(false);
        return;
      }

      // Successful login
      setIsLoading(false);
      onLogin(matchedUser);
    }, 300);
  };

  const handleSelectQuickUser = (u: AppUser) => {
    setIdentifier(u.username);
    setPassword('');
    setErrorMessage('');
    const passInput = document.getElementById('login-password-input');
    if (passInput) {
      passInput.focus();
    }
  };

  return (
    <div 
      className={`min-h-screen bg-gradient-to-br from-slate-900 via-indigo-950 to-slate-950 text-slate-100 flex flex-col justify-center items-center p-4 selection:bg-indigo-500 selection:text-white relative overflow-hidden ${
        isEn ? "font-['Plus_Jakarta_Sans',sans-serif]" : "font-['Cairo',sans-serif]"
      }`}
      dir={direction}
    >
      {/* Decorative Background Glows */}
      <div className="absolute top-1/4 -right-20 w-96 h-96 bg-indigo-600/15 rounded-full blur-3xl pointer-events-none"></div>
      <div className="absolute bottom-1/4 -left-20 w-96 h-96 bg-emerald-600/10 rounded-full blur-3xl pointer-events-none"></div>

      <div className="w-full max-w-md relative z-10 space-y-4">
        {/* Top Floating Control: System Status & Language Switcher with Flag */}
        <div className="flex items-center justify-between px-1 z-30">
          <div className="flex items-center gap-2 text-xs text-slate-400 font-medium">
            <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse"></span>
            <span>{isEn ? 'System Online' : 'المنظومة متصلة'}</span>
          </div>

          {/* Language Switcher: Flag + Language Name */}
          <div className="relative" ref={langMenuRef}>
            <div className="bg-slate-900/90 border border-slate-700/80 hover:border-slate-600 rounded-xl p-0.5 flex items-center transition shadow-lg backdrop-blur-md">
              <button
                type="button"
                onClick={() => setShowLangDropdown(!showLangDropdown)}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold text-slate-200 hover:text-white hover:bg-slate-800 transition cursor-pointer whitespace-nowrap"
                title={isEn ? 'Switch Language to Arabic (التبديل إلى العربية)' : 'تبديل اللغة إلى الإنجليزية (Switch to English)'}
              >
                <span className="text-base leading-none" role="img" aria-label="Flag">
                  {isEn ? '🇬🇧' : '🇸🇦'}
                </span>
                <span className="text-xs font-bold">
                  {isEn ? 'English' : 'العربية'}
                </span>
                <ChevronDown className={`w-3 h-3 text-slate-400 transition-transform ${showLangDropdown ? 'rotate-180 text-emerald-400' : ''}`} />
              </button>
            </div>

            {/* Language Dropdown Popover */}
            {showLangDropdown && (
              <div 
                className={`absolute top-full mt-2 w-44 bg-slate-900/98 border border-slate-700 rounded-2xl shadow-2xl p-1.5 z-50 text-xs space-y-1 backdrop-blur-xl ${
                  direction === 'rtl' ? 'left-0' : 'right-0'
                }`}
              >
                <div className="px-2.5 py-1.5 text-[10px] font-bold text-slate-400 border-b border-slate-800 flex items-center justify-between">
                  <span>{isEn ? 'Select Language:' : 'اختر لغة المنظومة:'}</span>
                  <span className="text-[9px] text-slate-500 font-mono">i18n</span>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setLanguage('ar');
                    setShowLangDropdown(false);
                  }}
                  className={`w-full px-3 py-2 rounded-xl font-bold flex items-center justify-between transition cursor-pointer ${
                    language === 'ar'
                      ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                      : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                  }`}
                >
                  <div className="flex items-center gap-2.5">
                    <span className="text-base leading-none">🇸🇦</span>
                    <span>العربية</span>
                  </div>
                  {language === 'ar' && <span className="w-1.5 h-1.5 rounded-full bg-emerald-400"></span>}
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setLanguage('en');
                    setShowLangDropdown(false);
                  }}
                  className={`w-full px-3 py-2 rounded-xl font-bold flex items-center justify-between transition cursor-pointer ${
                    language === 'en'
                      ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                      : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                  }`}
                >
                  <div className="flex items-center gap-2.5">
                    <span className="text-base leading-none">🇬🇧</span>
                    <span>English</span>
                  </div>
                  {language === 'en' && <span className="w-1.5 h-1.5 rounded-full bg-emerald-400"></span>}
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Brand Header */}
        <div className="text-center space-y-2">
          <div className="inline-flex items-center justify-center p-3.5 rounded-3xl bg-gradient-to-tr from-indigo-600 to-emerald-500 text-white shadow-xl shadow-indigo-600/25 ring-4 ring-indigo-500/20 mb-2">
            <LogoIcon className="w-9 h-9" />
          </div>
          
          <div className="flex items-center justify-center gap-2">
            <h1 className="text-2xl font-black tracking-tight text-white">
              {isEn ? (generalSettings.appName || 'Enterprise Issue Tracker & Helpdesk') : (generalSettings.appName || 'منظومة تتبع وإدارة المشاكل')}
            </h1>
            {generalSettings.showBadge && generalSettings.appBadge && (
              <span className="bg-indigo-500/20 text-indigo-300 border border-indigo-500/30 text-[10px] font-black px-2 py-0.5 rounded-full">
                {generalSettings.appBadge}
              </span>
            )}
          </div>

          {generalSettings.showSubtitle && (
            <p className="text-xs text-slate-400 font-medium">
              {isEn ? 'Staff & Technical Support Login' : (generalSettings.appSubtitle || 'تسجيل الدخول للموظفين وفرق الدعم الفني')}
            </p>
          )}
        </div>

        {/* Login Box */}
        <div className="bg-white/10 dark:bg-slate-900/80 backdrop-blur-xl border border-white/10 dark:border-slate-800 rounded-3xl p-6 sm:p-8 shadow-2xl space-y-5">
          <div className="border-b border-white/10 dark:border-slate-800 pb-3">
            <h2 className="text-base font-bold text-white flex items-center justify-between">
              <span>{isEn ? 'System Sign In 🔐' : 'تسجيل الدخول إلى النظام 🔐'}</span>
              <span className="text-[11px] font-normal text-slate-400">{isEn ? 'Staff Portal' : 'بوابة الموظفين'}</span>
            </h2>
          </div>

          {/* Customer Portal Button on Login Screen */}
          {onOpenCustomerPortal && (
            <button
              type="button"
              onClick={onOpenCustomerPortal}
              className="w-full py-3 bg-gradient-to-r from-purple-600 via-indigo-600 to-blue-600 hover:from-purple-500 hover:to-blue-500 text-white rounded-2xl font-black text-xs sm:text-sm shadow-lg shadow-purple-600/30 flex items-center justify-center gap-2 transition active:scale-[0.98] border border-purple-400/30 cursor-pointer"
            >
              <Globe className="w-4 h-4" />
              <span>{isEn ? '🌐 Customer Portal & Ticket Tracking (No Login)' : '🌐 بوابة العملاء وتتبع البلاغات (بدون تسجيل دخول)'}</span>
            </button>
          )}

          {errorMessage && (
            <div className="p-3 rounded-2xl bg-rose-500/15 border border-rose-500/30 text-rose-300 text-xs font-bold flex items-center gap-2 animate-fadeIn">
              <AlertCircle className="w-4 h-4 shrink-0 text-rose-400" />
              <span>{errorMessage}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            {/* Username / Email */}
            <div>
              <label className="block text-xs font-bold text-slate-300 mb-1.5">
                {isEn ? 'Username or Email' : 'اسم المستخدم أو البريد الإلكتروني'}
              </label>
              <div className="relative">
                <input
                  type="text"
                  required
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  placeholder={isEn ? 'admin or user@company.com' : 'admin أو user@company.com'}
                  className={`w-full bg-slate-950/60 border border-slate-700/80 rounded-2xl px-4 py-3 text-white font-medium placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 text-xs transition ${
                    isEn ? 'pl-10 text-left' : 'pr-4 pl-10 text-right'
                  }`}
                />
                <User className={`w-4 h-4 text-slate-400 absolute top-1/2 -translate-y-1/2 pointer-events-none ${
                  isEn ? 'right-3.5' : 'left-3.5'
                }`} />
              </div>
            </div>

            {/* Password */}
            <div>
              <div className="flex justify-between items-center mb-1.5">
                <label className="block text-xs font-bold text-slate-300">
                  {isEn ? 'Password' : 'كلمة المرور'}
                </label>
                <span className="text-[10px] text-slate-400">
                  {isEn ? 'Assigned by Supervisor' : 'المحددة بواسطة المشرف'}
                </span>
              </div>
              <div className="relative">
                <input
                  id="login-password-input"
                  type={showPassword ? 'text' : 'password'}
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={isEn ? 'Enter your password' : 'أدخل كلمة المرور'}
                  className={`w-full bg-slate-950/60 border border-slate-700/80 rounded-2xl px-4 py-3 text-white font-mono placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 text-xs transition ${
                    isEn ? 'pr-10 text-left' : 'pl-10 text-right'
                  }`}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className={`absolute top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-200 transition ${
                    isEn ? 'right-3.5' : 'left-3.5'
                  }`}
                  title={showPassword ? (isEn ? 'Hide password' : 'إخفاء كلمة المرور') : (isEn ? 'Show password' : 'إظهار كلمة المرور')}
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            {/* Submit Button */}
            <button
              type="submit"
              disabled={isLoading}
              className="w-full py-3 px-4 bg-gradient-to-r from-indigo-600 to-indigo-500 hover:from-indigo-500 hover:to-indigo-400 text-white font-bold rounded-2xl transition duration-150 shadow-lg shadow-indigo-600/30 flex items-center justify-center gap-2 text-xs cursor-pointer active:scale-[0.99] disabled:opacity-50"
            >
              <LogIn className="w-4 h-4" />
              <span>{isLoading ? (isEn ? 'Verifying...' : 'جارِ التحقق...') : (isEn ? 'Sign In to System' : 'دخول المنظومة')}</span>
            </button>
          </form>

          {/* Quick-fill selection for registered team members */}
          <div className="pt-2 border-t border-white/10 dark:border-slate-800 space-y-2">
            <div className="flex items-center justify-between text-[11px] text-slate-400 font-bold">
              <span className="flex items-center gap-1">
                <Users className="w-3.5 h-3.5 text-indigo-400" />
                <span>{isEn ? 'Registered Team Accounts:' : 'حسابات أعضاء الفريق المسجلة:'}</span>
              </span>
              <span className="text-[10px] text-indigo-400 font-normal">
                {isEn ? 'Password required 🔒' : 'يلزم كتابة كلمة المرور 🔒'}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-1.5 max-h-36 overflow-y-auto pr-0.5 custom-scrollbar">
              {users.map((u) => {
                return (
                  <button
                    key={u.id}
                    type="button"
                    onClick={() => handleSelectQuickUser(u)}
                    className="p-2 rounded-xl bg-slate-800/60 hover:bg-slate-800 border border-slate-700/60 hover:border-indigo-500/50 transition flex items-center gap-2 text-[11px] group cursor-pointer text-start"
                    title={isEn ? `Click to autofill @${u.username}` : `انقر لملء اسم المستخدم @${u.username}`}
                  >
                    <span className="w-6 h-6 rounded-lg bg-indigo-600 text-white font-bold flex items-center justify-center text-[10px] shrink-0">
                      {u.avatar}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="font-bold text-slate-200 truncate group-hover:text-indigo-300">{u.name}</p>
                      <p className="text-[9px] text-slate-400 truncate font-mono">@{u.username} • {u.role}</p>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Admin Note */}
          <div className="p-3 rounded-2xl bg-indigo-950/40 border border-indigo-800/40 text-[11px] text-indigo-200/90 space-y-1">
            <div className="flex items-center gap-1.5 font-bold text-indigo-300">
              <KeyRound className="w-3.5 h-3.5 text-indigo-400" />
              <span>{isEn ? 'Admin & Security Notice:' : 'ملاحظة الإدارة والأمان:'}</span>
            </div>
            <p className="text-[10px] leading-relaxed text-slate-300">
              {isEn 
                ? 'Supervisors can specify or update passwords when adding employees or via the Accounts tab in the Admin panel.' 
                : 'يمكن للمسؤول تحديد أو تغيير كلمة مرور أي موظف عند إضافته أو من خلال تبويب إدارة الحسابات في لوحة الإدارة.'}
            </p>
          </div>
        </div>

        {/* Footer */}
        <div className="text-center text-[11px] text-slate-500">
          {generalSettings.companyName || (isEn ? 'Enterprise Ticket Management' : 'منظومة إدارة التذاكر المؤسسية')} • {isEn ? 'Role-based access control secured by password' : 'نظام صلاحيات محمي بكلمة مرور'}
        </div>
      </div>
    </div>
  );
};

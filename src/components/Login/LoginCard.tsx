import React from 'react';
import {
  User,
  Lock,
  Eye,
  EyeOff,
  ArrowRight,
  ArrowLeft,
  AlertCircle,
  CheckCircle2,
  WifiOff,
  Loader2,
  Info,
  TicketCheck,
} from 'lucide-react';
import { AmanToolLogo } from '../AmanToolLogo';
import { MicrosoftLoginButton } from './MicrosoftLoginButton';

export type LoginNotice = {
  type: 'error' | 'connection' | 'success' | 'info';
  text: string;
};

interface LoginCardProps {
  systemName: string;
  isEn: boolean;
  direction: 'rtl' | 'ltr';
  identifier: string;
  onIdentifierChange: (value: string) => void;
  password: string;
  onPasswordChange: (value: string) => void;
  showPassword: boolean;
  onToggleShowPassword: () => void;
  rememberMe: boolean;
  onRememberMeChange: (checked: boolean) => void;
  isLoading: boolean;
  isMsLoading: boolean;
  notice: LoginNotice | null;
  onSubmit: (e: React.FormEvent) => void;
  onMicrosoftSignIn: () => void;
  onForgotPassword: () => void;
  onContactAdmin: () => void;
  onOpenCustomerPortal?: () => void;
}

export const LoginCard: React.FC<LoginCardProps> = ({
  systemName,
  isEn,
  direction,
  identifier,
  onIdentifierChange,
  password,
  onPasswordChange,
  showPassword,
  onToggleShowPassword,
  rememberMe,
  onRememberMeChange,
  isLoading,
  isMsLoading,
  notice,
  onSubmit,
  onMicrosoftSignIn,
  onForgotPassword,
  onContactAdmin,
  onOpenCustomerPortal,
}) => {
  return (
    <section
      dir={direction}
      aria-label={isEn ? 'Sign in form' : 'نموذج تسجيل الدخول'}
      className="order-1 lg:order-2 lg:col-span-5 flex flex-col items-center lg:items-end tool-fade-up tool-fade-delay-1"
    >
      <div className="w-full max-w-[436px] bg-white rounded-[28px] shadow-[0_28px_64px_-12px_rgba(0,22,48,0.68),0_0_42px_rgba(0,213,229,0.22)] ring-1 ring-[#69E8F0]/35 px-6 py-4 sm:px-8 sm:py-5 text-[#07365A] relative overflow-hidden">
        {/* Top-Right Sweeping Turquoise-Cyan Corner Accent matching reference card */}
        <svg
          aria-hidden="true"
          viewBox="0 0 180 180"
          className="pointer-events-none absolute top-0 right-0 w-28 h-28 sm:w-32 sm:h-32"
        >
          <defs>
            <linearGradient id="amanLoginCardCorner" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#00B5C5" />
              <stop offset="55%" stopColor="#00D5E5" />
              <stop offset="100%" stopColor="#69E8F0" />
            </linearGradient>
          </defs>
          <path
            d="M22,0 L180,0 L180,158 C142,88 100,40 22,0 Z"
            fill="url(#amanLoginCardCorner)"
            opacity="0.92"
          />
          <path
            d="M72,0 L180,0 L180,112 C148,58 118,28 72,0 Z"
            fill="#008AB8"
            opacity="0.28"
          />
        </svg>

        {/* Corporate AMAN TOOL Logo (Corporate Blue + Orange Accent + Turquoise TOOL Badge) */}
        <div className="flex items-center justify-center mb-2 relative z-10">
          <AmanToolLogo systemName={systemName} variant="light" size="md" />
        </div>

        {/* Login Title + Thin Cyan Underline */}
        <div className="text-center mb-3 relative z-10">
          <h2 className="text-lg sm:text-[21px] font-black text-[#07365A] tracking-tight">
            {isEn ? 'Sign in to your account' : 'تسجيل الدخول إلى حسابك'}
          </h2>
          <div
            aria-hidden="true"
            className="mx-auto mt-2 h-[2px] w-48 max-w-[82%] rounded-full"
            style={{
              background:
                'linear-gradient(90deg, transparent 0%, #00D5E5 50%, transparent 100%)',
            }}
          />
        </div>

        {/* Validation / Server Feedback Banner */}
        {notice && (
          <div
            role="alert"
            className={`mb-4 px-3.5 py-2.5 rounded-xl border text-xs sm:text-[13px] font-semibold flex items-start gap-2.5 leading-relaxed relative z-10 ${
              notice.type === 'success'
                ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                : notice.type === 'connection'
                ? 'bg-amber-50 border-amber-200 text-amber-800'
                : notice.type === 'info'
                ? 'bg-sky-50 border-sky-200 text-[#003B64]'
                : 'bg-rose-50 border-rose-200 text-rose-700'
            }`}
          >
            {notice.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600 mt-0.5" />
            ) : notice.type === 'connection' ? (
              <WifiOff className="w-4 h-4 shrink-0 text-amber-600 mt-0.5" />
            ) : notice.type === 'info' ? (
              <Info className="w-4 h-4 shrink-0 text-[#00518A] mt-0.5" />
            ) : (
              <AlertCircle className="w-4 h-4 shrink-0 text-rose-600 mt-0.5" />
            )}
            <span>{notice.text}</span>
          </div>
        )}

        {/* Authentication Form */}
        <form onSubmit={onSubmit} noValidate className="space-y-2.5 relative z-10">
          {/* Username Field */}
          <div>
            <label htmlFor="tool-login-identifier" className="sr-only">
              {isEn ? 'Username or Email Address' : 'اسم المستخدم أو البريد الإلكتروني'}
            </label>
            <div className="flex items-center rounded-xl border border-[#D4E1EE] bg-[#F5F8FC] focus-within:bg-white focus-within:border-[#00B5C5] focus-within:ring-4 focus-within:ring-[#00D5E5]/18 transition-all duration-150 overflow-hidden">
              <div
                className={`px-3 py-2.5 text-[#00518A] border-[#D4E1EE] flex items-center justify-center shrink-0 ${
                  isEn ? 'border-r' : 'border-l'
                }`}
              >
                <User className="w-4 h-4" />
              </div>
              <input
                id="tool-login-identifier"
                type="text"
                dir={identifier ? 'ltr' : direction}
                autoComplete="username"
                value={identifier}
                onChange={(e) => onIdentifierChange(e.target.value)}
                placeholder={isEn ? 'Username or Email Address' : 'اسم المستخدم أو البريد الإلكتروني'}
                className={`w-full bg-transparent px-3 py-2.5 text-sm text-[#07365A] placeholder:text-[#07365A]/45 placeholder:font-medium focus:outline-none font-semibold ${
                  isEn ? 'text-left' : 'text-right'
                }`}
              />
            </div>
          </div>

          {/* Password Field */}
          <div>
            <label htmlFor="tool-login-password" className="sr-only">
              {isEn ? 'Password' : 'كلمة المرور'}
            </label>
            <div className="flex items-center rounded-xl border border-[#D4E1EE] bg-[#F5F8FC] focus-within:bg-white focus-within:border-[#00B5C5] focus-within:ring-4 focus-within:ring-[#00D5E5]/18 transition-all duration-150 overflow-hidden">
              <div
                className={`px-3 py-2.5 text-[#00518A] border-[#D4E1EE] flex items-center justify-center shrink-0 ${
                  isEn ? 'border-r' : 'border-l'
                }`}
              >
                <Lock className="w-4 h-4" />
              </div>
              <input
                id="tool-login-password"
                type={showPassword ? 'text' : 'password'}
                dir={password ? 'ltr' : direction}
                autoComplete="current-password"
                value={password}
                onChange={(e) => onPasswordChange(e.target.value)}
                placeholder={isEn ? 'Password' : 'كلمة المرور'}
                className={`w-full bg-transparent px-3 py-2.5 text-sm text-[#07365A] placeholder:text-[#07365A]/45 placeholder:font-medium focus:outline-none font-bold ${
                  isEn ? 'text-left' : 'text-right'
                }`}
              />
              <button
                type="button"
                onClick={onToggleShowPassword}
                aria-label={
                  showPassword
                    ? isEn
                      ? 'Hide password'
                      : 'إخفاء كلمة المرور'
                    : isEn
                    ? 'Show password'
                    : 'إظهار كلمة المرور'
                }
                className="px-3 py-2.5 text-[#07365A]/75 hover:text-[#00518A] transition-colors cursor-pointer focus-visible:outline-none focus-visible:text-[#00B5C5] shrink-0"
              >
                {showPassword ? (
                  <EyeOff className="w-4 h-4" />
                ) : (
                  <Eye className="w-4 h-4" />
                )}
              </button>
            </div>
          </div>

          {/* Remember Me & Forgot Password Row */}
          <div className="flex items-center justify-between pt-0.5 text-xs sm:text-[13px]">
            <label className="inline-flex items-center gap-2 cursor-pointer select-none text-[#07365A] font-semibold">
              <input
                type="checkbox"
                checked={rememberMe}
                onChange={(e) => onRememberMeChange(e.target.checked)}
                className="w-4 h-4 rounded border-[#B8CDE0] text-[#00518A] focus:ring-[#00B5C5] accent-[#0066CC] cursor-pointer"
              />
              <span>{isEn ? 'Remember me' : 'تذكرني'}</span>
            </label>

            <button
              type="button"
              onClick={onForgotPassword}
              className="font-bold text-[#0066CC] hover:text-[#003B64] hover:underline underline-offset-4 transition-colors cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00B5C5]/40 rounded"
            >
              {isEn ? 'Forgot password?' : 'نسيت كلمة المرور؟'}
            </button>
          </div>

          {/* Main Login Button (Turquoise -> Corporate Blue Gradient) */}
          <button
            type="submit"
            disabled={isLoading || isMsLoading}
            className="w-full min-h-[44px] py-2.5 px-5 rounded-xl text-white font-bold text-sm sm:text-[15px] shadow-[0_12px_26px_-6px_rgba(0,118,214,0.52)] hover:shadow-[0_16px_34px_-6px_rgba(0,81,138,0.62)] hover:-translate-y-0.5 active:translate-y-0 active:scale-[0.99] transition-all duration-150 flex items-center justify-center gap-2 cursor-pointer disabled:opacity-65 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00D5E5] mt-0.5"
            style={{
              background:
                'linear-gradient(90deg, #00D5E5 0%, #00B5C5 28%, #0077C8 72%, #00518A 100%)',
            }}
          >
            {isLoading ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>{isEn ? 'Signing In...' : 'جارٍ تسجيل الدخول...'}</span>
              </>
            ) : (
              <>
                <span>{isEn ? 'Sign In' : 'تسجيل الدخول'}</span>
                {isEn ? (
                  <ArrowRight className="w-4 h-4 shrink-0" />
                ) : (
                  <ArrowLeft className="w-4 h-4 shrink-0" />
                )}
              </>
            )}
          </button>
        </form>

        {/* Horizontal Divider with "أو" */}
        <div className="relative my-2.5 flex items-center justify-center z-10">
          <div className="w-full h-px bg-[#DCE7F2]" />
          <span className="px-3.5 bg-white text-xs font-bold text-[#07365A]/75 shrink-0">
            {isEn ? 'or' : 'أو'}
          </span>
          <div className="w-full h-px bg-[#DCE7F2]" />
        </div>

        {/* Microsoft SSO Button */}
        <MicrosoftLoginButton
          onClick={onMicrosoftSignIn}
          disabled={isLoading}
          isLoading={isMsLoading}
          isEn={isEn}
        />

        {/* Contact System Administrator Section */}
        <div className="mt-3 text-center text-xs sm:text-[13px] text-[#07365A] font-medium relative z-10">
          <span>{isEn ? "Don't have an account?" : 'ليس لديك حساب؟'} </span>
          <button
            type="button"
            onClick={onContactAdmin}
            className="font-bold text-[#0066CC] hover:text-[#003B64] hover:underline underline-offset-4 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00B5C5]/40 rounded"
          >
            {isEn ? 'Contact System Admin' : 'التواصل مع مسؤول النظام'}
          </button>
        </div>

        {/* Dedicated Public Customer Portal & Ticket Tracking Entry */}
        {onOpenCustomerPortal && (
          <div className="mt-3 pt-3 border-t border-[#E2ECF5] relative z-10">
            <button
              type="button"
              onClick={onOpenCustomerPortal}
              className="group w-full py-2.5 px-3.5 rounded-xl bg-[#EEF8FC] hover:bg-[#E0F3FA] border border-[#BAE3F0] hover:border-[#00B5C5] text-[#07365A] transition-all duration-150 flex items-center justify-between gap-2.5 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00B5C5]/50"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-9 h-9 rounded-lg bg-[#00518A] group-hover:bg-[#003B64] text-white flex items-center justify-center shrink-0 transition-colors shadow-xs">
                  <TicketCheck className="w-4.5 h-4.5 text-[#69E8F0]" />
                </div>
                <div className={`min-w-0 ${isEn ? 'text-left' : 'text-right'}`}>
                  <p className="text-xs sm:text-[13px] font-extrabold text-[#003B64] leading-tight truncate">
                    {isEn ? 'Customer Portal & Ticket Tracking' : 'بوابة العملاء ومتابعة التذاكر'}
                  </p>
                  <p className="text-[11px] font-semibold text-[#07365A]/75 leading-snug mt-0.5 truncate">
                    {isEn
                      ? 'Submit a new ticket or track your request without sign-in'
                      : 'تقديم بلاغ جديد أو متابعة تذكرتك بدون تسجيل دخول'}
                  </p>
                </div>
              </div>
              {isEn ? (
                <ArrowRight className="w-4 h-4 text-[#0077C8] group-hover:translate-x-0.5 transition-transform shrink-0" />
              ) : (
                <ArrowLeft className="w-4 h-4 text-[#0077C8] group-hover:-translate-x-0.5 transition-transform shrink-0" />
              )}
            </button>
          </div>
        )}
      </div>
    </section>
  );
};

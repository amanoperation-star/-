import React, { useState, useRef, useEffect } from 'react';
import {
  User,
  Lock,
  Eye,
  EyeOff,
  ArrowRight,
  ArrowLeft,
  ChevronDown,
  ShieldCheck,
  TrendingUp,
  Clock,
  ClipboardCheck,
  AlertCircle,
  CheckCircle2,
  WifiOff,
  Loader2,
  Check,
  X,
  Mail,
  Send,
  Info,
} from 'lucide-react';
import { AppUser, GeneralSettings } from '../types';
import { useLanguage } from '../context/LanguageContext';
import { verifyPassword, getDefaultPasswordForRole } from '../utils/password';
import {
  setSessionToken,
  recordRateLimitHit,
  isRateLimitResponse,
} from '../utils/authSession';
import {
  supabase,
  isSupabaseUrlReachable,
  isSupabaseNetworkError,
  markSupabaseUrlUnreachable,
} from '../utils/supabaseClient';
import { ToolLogoMark } from './ToolLogoMark';
import { SystemShowcase3DBox } from './SystemShowcase3DBox';
import toolBgImage from '../assets/tool-bg.jpg';

interface LoginScreenProps {
  users: AppUser[];
  generalSettings: GeneralSettings;
  onLogin: (user: AppUser, rememberMe?: boolean) => void;
  onOpenCustomerPortal?: () => void;
}

const STORAGE_REMEMBER_FLAG = 'ENTERPRISE_ISSUE_TRACKER_PRO_V9_REMEMBER_ME';
const STORAGE_REMEMBER_ID = 'ENTERPRISE_ISSUE_TRACKER_PRO_V9_REMEMBERED_IDENTIFIER';

/**
 * St George's Cross Flag (England) — Clean Vector
 */
const EnglandFlagSvg: React.FC<{ className?: string }> = ({ className = 'w-5 h-3.5' }) => (
  <svg viewBox="0 0 24 16" className={`${className} rounded-[3px] shadow-xs shrink-0`} aria-hidden="true">
    <rect width="24" height="16" fill="#FFFFFF" />
    <rect x="10" y="0" width="4" height="16" fill="#CE1124" />
    <rect x="0" y="6" width="24" height="4" fill="#CE1124" />
  </svg>
);

/**
 * Saudi Arabia Flag — Clean Vector
 */
const SaudiFlagSvg: React.FC<{ className?: string }> = ({ className = 'w-5 h-3.5' }) => (
  <svg viewBox="0 0 24 16" className={`${className} rounded-[3px] shadow-xs shrink-0`} aria-hidden="true">
    <rect width="24" height="16" fill="#006C35" />
    <path
      d="M6.2 6.2H17.8M7.5 4.6H10.5M12.2 4.6H16.5M8.5 7.6H15.5"
      stroke="#FFFFFF"
      strokeWidth="1.05"
      strokeLinecap="round"
    />
    <path
      d="M7 11.2H16.6L17.6 10.4"
      stroke="#FFFFFF"
      strokeWidth="1.2"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);

/**
 * Official 4-Color Microsoft Square Emblem
 */
const MicrosoftLogoSvg: React.FC<{ className?: string }> = ({ className = 'w-4.5 h-4.5' }) => (
  <svg viewBox="0 0 21 21" className={className} aria-hidden="true">
    <rect x="1" y="1" width="9" height="9" fill="#F25022" />
    <rect x="11" y="1" width="9" height="9" fill="#7FBA00" />
    <rect x="1" y="11" width="9" height="9" fill="#00A4EF" />
    <rect x="11" y="11" width="9" height="9" fill="#FFB900" />
  </svg>
);

type BannerNotice = {
  type: 'error' | 'connection' | 'success' | 'info';
  text: string;
};

export const LoginScreen: React.FC<LoginScreenProps> = ({
  users,
  generalSettings,
  onLogin,
  onOpenCustomerPortal,
}) => {
  const { language, direction, setLanguage } = useLanguage();
  const isEn = language === 'en';
  const systemName = (generalSettings?.appName || 'TOOL').trim() || 'TOOL';

  const [identifier, setIdentifier] = useState<string>(() => {
    try {
      const remembered = localStorage.getItem(STORAGE_REMEMBER_FLAG) === 'true';
      if (remembered) {
        return localStorage.getItem(STORAGE_REMEMBER_ID) || '';
      }
    } catch {}
    return '';
  });
  const [password, setPassword] = useState('');
  const [rememberMe, setRememberMe] = useState<boolean>(() => {
    try {
      return localStorage.getItem(STORAGE_REMEMBER_FLAG) === 'true';
    } catch {}
    return false;
  });
  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [isMsLoading, setIsMsLoading] = useState(false);
  const [notice, setNotice] = useState<BannerNotice | null>(null);
  const [showLangDropdown, setShowLangDropdown] = useState(false);

  // Modals for Forgot Password & Contact Administrator
  const [showForgotModal, setShowForgotModal] = useState(false);
  const [forgotIdentifier, setForgotIdentifier] = useState('');
  const [forgotSubmitting, setForgotSubmitting] = useState(false);
  const [forgotFeedback, setForgotFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [showContactAdminModal, setShowContactAdminModal] = useState(false);

  const langMenuRef = useRef<HTMLDivElement>(null);

  // Close language menu on outside click or Escape key
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (langMenuRef.current && !langMenuRef.current.contains(e.target as Node)) {
        setShowLangDropdown(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setShowLangDropdown(false);
        setShowForgotModal(false);
        setShowContactAdminModal(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, []);

  // Listen for Microsoft Entra ID OAuth popup callback messages
  useEffect(() => {
    const handleMsMessage = (event: MessageEvent) => {
      if (event.origin !== window.location.origin) return;
      const data = event.data;
      if (!data || typeof data !== 'object') return;

      if (data.type === 'TOOL_MICROSOFT_AUTH_SUCCESS' && data.user) {
        if (typeof data.token === 'string' && data.token.trim()) {
          setSessionToken(data.token);
        }
        setIsMsLoading(false);
        setNotice({
          type: 'success',
          text: isEn
            ? 'Microsoft authentication succeeded. Entering workspace...'
            : 'تم التحقق عبر Microsoft بنجاح، جارٍ الدخول إلى المنظومة...',
        });
        setTimeout(() => onLogin(data.user as AppUser, rememberMe), 420);
      } else if (data.type === 'TOOL_MICROSOFT_AUTH_ERROR') {
        setIsMsLoading(false);
        setNotice({
          type: 'error',
          text: data.error || (isEn ? 'Microsoft sign-in could not be completed.' : 'تعذر إتمام تسجيل الدخول عبر Microsoft.'),
        });
      }
    };

    window.addEventListener('message', handleMsMessage);
    return () => window.removeEventListener('message', handleMsMessage);
  }, [isEn, onLogin, rememberMe]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setNotice(null);

    const cleanIdentifier = identifier.trim();
    const cleanPassword = password.trim();

    if (!cleanIdentifier && !cleanPassword) {
      setNotice({
        type: 'error',
        text: isEn
          ? 'Please enter your username/email and password.'
          : 'يرجى إدخال اسم المستخدم أو البريد الإلكتروني وكلمة المرور.',
      });
      return;
    }

    if (!cleanIdentifier) {
      setNotice({
        type: 'error',
        text: isEn
          ? 'Please enter your username or email address.'
          : 'يرجى إدخال اسم المستخدم أو البريد الإلكتروني.',
      });
      return;
    }

    if (!cleanPassword) {
      setNotice({
        type: 'error',
        text: isEn ? 'Please enter your password.' : 'يرجى إدخال كلمة المرور.',
      });
      return;
    }

    setIsLoading(true);

    const authenticateLocally = async () => {
      const lowerId = cleanIdentifier.toLowerCase();
      const matchedUser = users.find(
        (u) =>
          u.username.trim().toLowerCase() === lowerId ||
          u.email.trim().toLowerCase() === lowerId
      );

      if (!matchedUser) {
        setNotice({
          type: 'error',
          text: isEn
            ? 'Incorrect username or email address. Please verify and try again.'
            : 'اسم المستخدم أو البريد الإلكتروني غير صحيح، يرجى التحقق والمحاولة مرة أخرى.',
        });
        setIsLoading(false);
        return;
      }

      const passwordOk = await verifyPassword(cleanPassword, matchedUser.password, matchedUser.role);
      if (!passwordOk) {
        setNotice({
          type: 'error',
          text: isEn
            ? 'Incorrect password. Please verify and try again.'
            : 'كلمة المرور غير صحيحة، يرجى التحقق والمحاولة مرة أخرى.',
        });
        setIsLoading(false);
        return;
      }

      setNotice({
        type: 'success',
        text: isEn
          ? 'Signed in successfully. Redirecting to workspace...'
          : 'تم تسجيل الدخول بنجاح، جارٍ التوجيه إلى لوحة العمل...',
      });
      setTimeout(() => {
        setIsLoading(false);
        onLogin(matchedUser, rememberMe);
      }, 420);
    };

    try {
      const response = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          identifier: cleanIdentifier,
          password: cleanPassword,
        }),
      });

      if (response.status === 429) {
        recordRateLimitHit(response.headers.get('Retry-After'));
        setNotice({
          type: 'connection',
          text: isEn
            ? 'Too many requests in a short time. Please wait a few seconds and try again.'
            : 'تم إرسال عدة طلبات متتالية، يرجى الانتظار قليلاً ثم المحاولة مجدداً.',
        });
        setIsLoading(false);
        return;
      }

      if (response.status >= 500) {
        setNotice({
          type: 'connection',
          text: isEn
            ? 'Unable to reach the authentication server. Please check your connection and try again.'
            : 'تعذر الاتصال بخادم المصادقة، يرجى التحقق من الاتصال والمحاولة مرة أخرى.',
        });
        setIsLoading(false);
        return;
      }

      const contentType = response.headers.get('content-type') || '';
      const data = contentType.includes('application/json')
        ? await response.json().catch(() => null)
        : null;

      if (response.ok && data?.status === 'ok' && data.user) {
        if (typeof data.token === 'string' && data.token.trim()) {
          setSessionToken(data.token);
        }
        setNotice({
          type: 'success',
          text: isEn
            ? 'Signed in successfully. Redirecting to workspace...'
            : 'تم تسجيل الدخول بنجاح، جارٍ التوجيه إلى لوحة العمل...',
        });
        setTimeout(() => {
          setIsLoading(false);
          onLogin(data.user as AppUser, rememberMe);
        }, 420);
        return;
      }

      if (response.status === 401 || response.status === 400 || response.status === 403 || response.status === 422 || data?.status === 'error') {
        const lowerId = cleanIdentifier.toLowerCase();
        const matchedClientUser = users.find(
          (u) =>
            u.username.trim().toLowerCase() === lowerId ||
            u.email.trim().toLowerCase() === lowerId
        );

        if (matchedClientUser) {
          const clientPasswordOk = await verifyPassword(cleanPassword, matchedClientUser.password, matchedClientUser.role);
          if (clientPasswordOk) {
            setNotice({
              type: 'success',
              text: isEn
                ? 'Signed in successfully. Redirecting to workspace...'
                : 'تم تسجيل الدخول بنجاح، جارٍ التوجيه إلى لوحة العمل...',
            });
            setTimeout(() => {
              setIsLoading(false);
              onLogin(matchedClientUser, rememberMe);
            }, 420);
            return;
          }
          setNotice({
            type: 'error',
            text: isEn
              ? 'Incorrect password. Please verify and try again.'
              : 'كلمة المرور غير صحيحة، يرجى التحقق والمحاولة مرة أخرى.',
          });
          setIsLoading(false);
          return;
        }

        // Cross-device fallback: if the server couldn't reach Supabase, check Supabase app_users directly from this browser
        if (isSupabaseUrlReachable()) {
          try {
            const { data: sbUsers, error: sbErr } = await supabase.from('app_users').select('*');
            if (sbErr && isSupabaseNetworkError(sbErr)) {
              markSupabaseUrlUnreachable();
            } else if (!sbErr && Array.isArray(sbUsers) && sbUsers.length > 0) {
              const matchedRow = sbUsers.find(
                (row: any) =>
                  (typeof row.username === 'string' && row.username.trim().toLowerCase() === lowerId) ||
                  (typeof row.email === 'string' && row.email.trim().toLowerCase() === lowerId)
              );
              if (matchedRow) {
                const sbUser: AppUser = {
                  id: matchedRow.id,
                  name: matchedRow.name,
                  username: matchedRow.username,
                  email: matchedRow.email,
                  role: matchedRow.role,
                  department: matchedRow.department,
                  avatar: matchedRow.avatar || matchedRow.name?.trim()?.charAt(0) || 'م',
                  permissions: Array.isArray(matchedRow.permissions) ? matchedRow.permissions : [],
                  password: matchedRow.password || getDefaultPasswordForRole(matchedRow.role),
                };
                const sbPasswordOk = await verifyPassword(cleanPassword, sbUser.password, sbUser.role);
                if (sbPasswordOk) {
                  setNotice({
                    type: 'success',
                    text: isEn
                      ? 'Signed in successfully. Redirecting to workspace...'
                      : 'تم تسجيل الدخول بنجاح، جارٍ التوجيه إلى لوحة العمل...',
                  });
                  setTimeout(() => {
                    setIsLoading(false);
                    onLogin(sbUser, rememberMe);
                  }, 420);
                  return;
                }
                setNotice({
                  type: 'error',
                  text: isEn
                    ? 'Incorrect password. Please verify and try again.'
                    : 'كلمة المرور غير صحيحة، يرجى التحقق والمحاولة مرة أخرى.',
                });
                setIsLoading(false);
                return;
              }
            }
          } catch (err) {
            if (isSupabaseNetworkError(err)) {
              markSupabaseUrlUnreachable();
            }
          }
        }

        const code = data?.code;
        if (code === 'INVALID_PASSWORD') {
          setNotice({
            type: 'error',
            text: isEn
              ? 'Incorrect password. Please verify and try again.'
              : 'كلمة المرور غير صحيحة، يرجى التحقق والمحاولة مرة أخرى.',
          });
        } else if (code === 'USER_NOT_FOUND') {
          setNotice({
            type: 'error',
            text: isEn
              ? 'Incorrect username or email address. Please verify and try again.'
              : 'اسم المستخدم أو البريد الإلكتروني غير صحيح، يرجى التحقق والمحاولة مرة أخرى.',
          });
        } else {
          setNotice({
            type: 'error',
            text: isEn
              ? 'Incorrect username/email or password. Please verify and try again.'
              : 'اسم المستخدم أو كلمة المرور غير صحيحة، يرجى التحقق والمحاولة مرة أخرى.',
          });
        }
        setIsLoading(false);
        return;
      }

      // If server isn't seeded yet ('client_fallback') or endpoint isn't JSON (e.g. static preview), validate against hydrated users
      if (data?.status === 'client_fallback' || response.status === 404 || response.status === 405 || !data) {
        if (typeof navigator !== 'undefined' && navigator.onLine === false) {
          setNotice({
            type: 'connection',
            text: isEn
              ? 'No internet connection. Please check your network and try again.'
              : 'لا يوجد اتصال بالشبكة، يرجى التحقق من الاتصال والمحاولة مرة أخرى.',
          });
          setIsLoading(false);
          return;
        }
        if (users.length > 0) {
          authenticateLocally();
          return;
        }
      }

      setNotice({
        type: 'connection',
        text: isEn
          ? 'Unable to reach the authentication server. Please check your connection.'
          : 'تعذر الاتصال بخادم المصادقة، يرجى التحقق من الاتصال.',
      });
      setIsLoading(false);
    } catch {
      setNotice({
        type: 'connection',
        text: isEn
          ? 'Connection error: Could not reach the authentication server.'
          : 'حدث خطأ في الاتصال: تعذر الوصول إلى خادم المصادقة، يرجى التحقق من الشبكة.',
      });
      setIsLoading(false);
    }
  };

  const handleMicrosoftSignIn = async () => {
    setNotice(null);
    setIsMsLoading(true);
    try {
      const res = await fetch('/api/auth/microsoft/status');
      if (isRateLimitResponse(res)) {
        recordRateLimitHit(res.headers.get('Retry-After'));
        setNotice({
          type: 'connection',
          text: isEn
            ? 'Too many requests in a short time. Please wait a few seconds and try again.'
            : 'تم إرسال عدة طلبات متتالية، يرجى الانتظار قليلاً ثم المحاولة مجدداً.',
        });
        return;
      }
      if (!res.ok) {
        throw new Error('Status check failed');
      }
      const data = await res.json();

      if (data.configured) {
        const width = 520;
        const height = 640;
        const left = window.screenX + (window.outerWidth - width) / 2;
        const top = window.screenY + (window.outerHeight - height) / 2;
        const popup = window.open(
          '/api/auth/microsoft/login',
          'tool_microsoft_sso',
          `width=${width},height=${height},left=${left},top=${top},resizable=yes,scrollbars=yes`
        );
        if (!popup) {
          window.location.href = '/api/auth/microsoft/login';
        }
        return;
      }

      // Honest feedback when Microsoft Entra ID credentials are not yet configured in server environment
      const missingText = Array.isArray(data.missingVars) && data.missingVars.length > 0
        ? data.missingVars.join(', ')
        : 'MICROSOFT_CLIENT_ID, MICROSOFT_CLIENT_SECRET, MICROSOFT_TENANT_ID';

      setNotice({
        type: 'info',
        text: isEn
          ? `Microsoft Entra ID SSO integration is ready, but OAuth credentials (${missingText}) are not configured on the server yet.`
          : `نقطة ربط Microsoft Entra ID جاهزة، ولكن يلزم تفعيل بيانات الاعتماد (${missingText}) في إعدادات الخادم أولاً.`,
      });
    } catch {
      setNotice({
        type: 'connection',
        text: isEn
          ? 'Connection error while verifying Microsoft Entra ID configuration.'
          : 'حدث خطأ في الاتصال أثناء التحقق من إعدادات مصادقة Microsoft.',
      });
    } finally {
      setIsMsLoading(false);
    }
  };

  const handleForgotSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setForgotFeedback(null);
    const clean = forgotIdentifier.trim();
    if (!clean) {
      setForgotFeedback({
        type: 'error',
        text: isEn
          ? 'Please enter your username or email address.'
          : 'يرجى إدخال اسم المستخدم أو البريد الإلكتروني.',
      });
      return;
    }

    setForgotSubmitting(true);
    try {
      const res = await fetch('/api/auth/forgot-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ identifier: clean }),
      });

      if (isRateLimitResponse(res)) {
        recordRateLimitHit(res.headers.get('Retry-After'));
        const errData = await res.json().catch(() => null);
        setForgotFeedback({
          type: 'error',
          text:
            errData?.error ||
            (isEn
              ? 'Too many requests in a short time. Please wait a few seconds and try again.'
              : 'تم إرسال عدة طلبات متتالية، يرجى الانتظار قليلاً ثم المحاولة مجدداً.'),
        });
        return;
      }

      if (!res.ok) {
        throw new Error('Failed');
      }

      setForgotFeedback({
        type: 'success',
        text: isEn
          ? 'Your password reset request has been sent to the System Administrators. They will update your credentials shortly.'
          : 'تم إرسال طلب إعادة تعيين كلمة المرور إلى مسؤولي النظام بنجاح لمراجعته وتحديث بياناتك.',
      });
      setForgotIdentifier('');
    } catch {
      setForgotFeedback({
        type: 'error',
        text: isEn
          ? 'Connection error while sending the request. Please contact an administrator directly.'
          : 'تعذر إرسال الطلب بسبب خطأ في الاتصال، يرجى التواصل مع مسؤول النظام مباشرة.',
      });
    } finally {
      setForgotSubmitting(false);
    }
  };

  const adminsList = users.filter((u) => u.role === 'Admin');

  const features = [
    {
      icon: ShieldCheck,
      label: isEn ? 'SLA Monitoring' : 'مراقبة SLA',
    },
    {
      icon: TrendingUp,
      label: isEn ? 'CSAT Analytics' : 'تحليلات CSAT',
    },
    {
      icon: Clock,
      label: isEn ? 'Work Timer' : 'مؤقت العمل',
    },
    {
      icon: ClipboardCheck,
      label: isEn ? 'Activity Tracking' : 'تتبع الأنشطة',
    },
  ];

  const sloganWords = isEn
    ? ['Track', 'Optimize', 'Operate', 'Lead']
    : ['تتبّع', 'حسّن', 'شغّل', 'قُد'];

  return (
    <div
      className={`min-h-screen w-full relative overflow-x-hidden bg-[#00243A] text-white flex flex-col selection:bg-[#00B4C7] selection:text-white ${
        isEn ? "font-['Plus_Jakarta_Sans',sans-serif]" : "font-['Cairo',sans-serif]"
      }`}
    >
      {/* Full-Screen Original Attached Background (Proportions Preserved Strictly) */}
      <div className="fixed inset-0 z-0 pointer-events-none select-none bg-[#05324E]" dir="ltr">
        <img
          src={toolBgImage}
          alt=""
          aria-hidden="true"
          referrerPolicy="no-referrer"
          className="w-full h-full object-cover object-right brightness-[1.32] contrast-[1.03] saturate-[1.10]"
        />
        {/* Luminous ambient lighting aligned with TOOL palette */}
        <div
          className="absolute inset-0"
          style={{
            background:
              'radial-gradient(circle at 18% 28%, rgba(34, 211, 238, 0.24) 0%, transparent 50%), radial-gradient(circle at 60% 85%, rgba(56, 189, 248, 0.18) 0%, transparent 46%)',
          }}
        />
      </div>

      {/* Top Right Corner Language Selector (Single Trigger Element in Transparent Rounded Frame) */}
      <header dir="ltr" className="w-full max-w-[1360px] mx-auto px-5 sm:px-8 lg:px-12 pt-5 sm:pt-7 flex justify-end relative z-40">
        <div className="relative" ref={langMenuRef}>
          <button
            type="button"
            onClick={() => setShowLangDropdown((prev) => !prev)}
            aria-haspopup="listbox"
            aria-expanded={showLangDropdown}
            aria-label={isEn ? 'Select language' : 'اختر اللغة'}
            className="flex items-center gap-2.5 px-4 py-2 rounded-full bg-[#002B43]/45 hover:bg-[#002B43]/70 backdrop-blur-md border border-white/20 hover:border-[#00B4C7]/60 text-white text-xs sm:text-sm font-semibold transition-all duration-200 cursor-pointer shadow-lg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#00B4C7]"
          >
            {isEn ? <EnglandFlagSvg /> : <SaudiFlagSvg />}
            <span className="whitespace-nowrap">{isEn ? 'English' : 'العربية'}</span>
            <ChevronDown
              className={`w-4 h-4 text-white/75 transition-transform duration-200 ${
                showLangDropdown ? 'rotate-180 text-[#00B4C7]' : ''
              }`}
            />
          </button>

          {/* Animated Language Dropdown */}
          <div
            role="listbox"
            aria-label={isEn ? 'Available languages' : 'اللغات المتاحة'}
            className={`absolute right-0 top-full mt-2 w-48 rounded-2xl bg-[#00243A]/95 backdrop-blur-xl border border-white/15 shadow-[0_20px_50px_rgba(0,12,24,0.65)] p-1.5 origin-top-right transition-all duration-200 ${
              showLangDropdown
                ? 'opacity-100 scale-100 translate-y-0 pointer-events-auto'
                : 'opacity-0 scale-95 -translate-y-1.5 pointer-events-none'
            }`}
          >
            <button
              type="button"
              role="option"
              aria-selected={language === 'en'}
              onClick={() => {
                setLanguage('en');
                setShowLangDropdown(false);
              }}
              className={`w-full px-3 py-2.5 rounded-xl text-xs sm:text-sm font-semibold flex items-center justify-between transition-colors cursor-pointer ${
                language === 'en'
                  ? 'bg-[#00B4C7]/20 text-white border border-[#00B4C7]/45'
                  : 'text-slate-200 hover:bg-white/10 hover:text-white border border-transparent'
              }`}
            >
              <span className="flex items-center gap-2.5">
                <EnglandFlagSvg />
                <span>English</span>
              </span>
              {language === 'en' && <Check className="w-4 h-4 text-[#00B4C7]" />}
            </button>

            <button
              type="button"
              role="option"
              aria-selected={language === 'ar'}
              onClick={() => {
                setLanguage('ar');
                setShowLangDropdown(false);
              }}
              className={`w-full px-3 py-2.5 rounded-xl text-xs sm:text-sm font-semibold flex items-center justify-between transition-colors cursor-pointer mt-1 font-['Cairo',sans-serif] ${
                language === 'ar'
                  ? 'bg-[#00B4C7]/20 text-white border border-[#00B4C7]/45'
                  : 'text-slate-200 hover:bg-white/10 hover:text-white border border-transparent'
              }`}
            >
              <span className="flex items-center gap-2.5">
                <SaudiFlagSvg />
                <span>العربية</span>
              </span>
              {language === 'ar' && <Check className="w-4 h-4 text-[#00B4C7]" />}
            </button>
          </div>
        </div>
      </header>

      {/* Main Split-Screen Container (Maintains visual balance against navy left & cyan ring right) */}
      <main
        dir="ltr"
        className="w-full max-w-[1360px] mx-auto px-5 sm:px-8 lg:px-12 pb-10 pt-3 lg:py-8 flex-1 flex items-center relative z-10"
      >
        <div className="w-full grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
          {/* LEFT SIDE – Brand Headline + Interactive 3D Floating System Box */}
          <section
            dir={direction}
            aria-label={isEn ? `${systemName} Brand Overview` : `نبذة عن منظومة ${systemName}`}
            className="lg:col-span-7 flex flex-col justify-center space-y-5 lg:space-y-6 tool-fade-up"
          >
            {/* Brand Lockup + Slogan */}
            <div className="space-y-2">
              <div className="flex items-center gap-3.5">
                <ToolLogoMark className="w-12 h-10 sm:w-14 sm:h-12 drop-shadow-[0_10px_24px_rgba(8,102,255,0.35)] shrink-0" />
                <span className="text-3xl sm:text-4xl font-extrabold tracking-[0.06em] text-white leading-none font-['Plus_Jakarta_Sans',sans-serif]">
                  {systemName}
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs sm:text-sm font-medium text-slate-200/90 tracking-wide">
                {sloganWords.map((word, idx) => (
                  <React.Fragment key={word}>
                    <span>{word}</span>
                    {idx < sloganWords.length - 1 && (
                      <span className="text-[#00B4C7] font-bold" aria-hidden="true">
                        •
                      </span>
                    )}
                  </React.Fragment>
                ))}
              </div>
            </div>

            {/* Headline & Short Description */}
            <div className="space-y-2 max-w-xl tool-fade-up tool-fade-delay-1">
              <h1 className="text-2xl sm:text-3xl lg:text-[38px] font-extrabold leading-[1.18] tracking-tight text-balance">
                <span className="text-white">
                  {isEn ? 'Smarter Operations. ' : 'عمليات أكثر ذكاءً.. '}
                </span>
                <span className="bg-gradient-to-r from-[#00B4C7] via-[#2B8CFF] to-[#8B24FF] bg-clip-text text-transparent">
                  {isEn ? 'Greater Impact.' : 'وتأثير أكبر.'}
                </span>
              </h1>
              <p className="text-xs sm:text-sm lg:text-[15px] text-slate-200/85 leading-relaxed">
                {isEn
                  ? `A new dimension for ${systemName}. Manage your tickets, connect workflows, and keep operational performance in view.`
                  : `بُعد جديد لإدارة أعمالك عبر ${systemName}؛ تابع التذاكر، اربط فرقك، وراقب الأداء التشغيلي واتفاقيات الخدمة في مكان واحد.`}
              </p>
            </div>

            {/* Interactive 3D Floating System Showcase Box */}
            <div className="pt-1 tool-fade-up tool-fade-delay-2">
              <SystemShowcase3DBox
                systemName={systemName}
                isEn={isEn}
                onPrimaryCardClick={() => {
                  document.getElementById('tool-login-identifier')?.focus();
                }}
                onSecondaryCardClick={() => {
                  if (onOpenCustomerPortal) {
                    onOpenCustomerPortal();
                  } else {
                    document.getElementById('tool-login-identifier')?.focus();
                  }
                }}
              />
            </div>

            {/* Concise Feature Strip */}
            <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-slate-200/85 pt-1 tool-fade-up tool-fade-delay-3">
              {features.map((feat) => {
                const Icon = feat.icon;
                return (
                  <div key={feat.label} className="inline-flex items-center gap-2 select-none">
                    <Icon className="w-4 h-4 text-[#38DFF2] shrink-0" />
                    <span className="font-semibold whitespace-nowrap">{feat.label}</span>
                  </div>
                );
              })}
            </div>
          </section>

          {/* RIGHT SIDE – White Premium Glass / Clean UI Login Card */}
          <section
            dir={direction}
            aria-label={isEn ? 'Sign in form' : 'نموذج تسجيل الدخول'}
            className="lg:col-span-5 flex flex-col items-center lg:items-end tool-fade-up tool-fade-delay-1"
          >
            <div className="w-full max-w-[445px] bg-white/95 backdrop-blur-xl rounded-[28px] shadow-[0_28px_64px_-12px_rgba(0,18,36,0.58)] border border-white p-7 sm:p-9 text-[#00243A]">
              {/* 1. System Logo at Top of Card */}
              <div className="flex items-center justify-center gap-3 mb-4">
                <ToolLogoMark className="w-12 h-10 shrink-0" />
                <span className="text-3xl font-extrabold tracking-[0.05em] text-[#00243A] leading-none font-['Plus_Jakarta_Sans',sans-serif]">
                  {systemName}
                </span>
              </div>

              {/* 2. Title */}
              <h2 className="text-xl sm:text-[22px] font-bold text-[#00243A] text-center mb-6">
                {isEn ? 'Sign in to your account' : 'تسجيل الدخول إلى حسابك'}
              </h2>

              {/* Feedback Status Message (Validation / Auth Error / Connection / Success / Microsoft Info) */}
              {notice && (
                <div
                  role="alert"
                  className={`mb-5 px-3.5 py-3 rounded-xl border text-xs sm:text-[13px] font-semibold flex items-start gap-2.5 leading-relaxed ${
                    notice.type === 'success'
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                      : notice.type === 'connection'
                      ? 'bg-amber-50 border-amber-200 text-amber-800'
                      : notice.type === 'info'
                      ? 'bg-sky-50 border-sky-200 text-[#002B43]'
                      : 'bg-rose-50 border-rose-200 text-rose-700'
                  }`}
                >
                  {notice.type === 'success' ? (
                    <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600 mt-0.5" />
                  ) : notice.type === 'connection' ? (
                    <WifiOff className="w-4 h-4 shrink-0 text-amber-600 mt-0.5" />
                  ) : notice.type === 'info' ? (
                    <Info className="w-4 h-4 shrink-0 text-[#0866FF] mt-0.5" />
                  ) : (
                    <AlertCircle className="w-4 h-4 shrink-0 text-rose-600 mt-0.5" />
                  )}
                  <span>{notice.text}</span>
                </div>
              )}

              {/* Login Form */}
              <form onSubmit={handleSubmit} noValidate className="space-y-4">
                {/* 3. Username or Email Address */}
                <div>
                  <label htmlFor="tool-login-identifier" className="sr-only">
                    {isEn ? 'Username or Email Address' : 'اسم المستخدم أو البريد الإلكتروني'}
                  </label>
                  <div className="flex items-center rounded-xl border border-slate-200 bg-slate-50/70 focus-within:bg-white focus-within:border-[#0866FF] focus-within:ring-4 focus-within:ring-[#0866FF]/10 transition-all duration-150 overflow-hidden">
                    <div
                      className={`px-3.5 py-3 text-slate-400 border-slate-200/80 flex items-center justify-center ${
                        isEn ? 'border-r' : 'border-l'
                      }`}
                    >
                      <User className="w-4.5 h-4.5 text-[#002B43]/70" />
                    </div>
                    <input
                      id="tool-login-identifier"
                      type="text"
                      autoComplete="username"
                      value={identifier}
                      onChange={(e) => {
                        setIdentifier(e.target.value);
                        if (notice) setNotice(null);
                      }}
                      placeholder={isEn ? 'Username or Email Address' : 'اسم المستخدم أو البريد الإلكتروني'}
                      className="w-full bg-transparent px-3.5 py-3 text-sm text-[#00243A] placeholder:text-slate-400 focus:outline-none font-medium"
                    />
                  </div>
                </div>

                {/* 4 & 5. Password + Show/Hide Icon */}
                <div>
                  <label htmlFor="tool-login-password" className="sr-only">
                    {isEn ? 'Password' : 'كلمة المرور'}
                  </label>
                  <div className="flex items-center rounded-xl border border-slate-200 bg-slate-50/70 focus-within:bg-white focus-within:border-[#0866FF] focus-within:ring-4 focus-within:ring-[#0866FF]/10 transition-all duration-150 overflow-hidden">
                    <div
                      className={`px-3.5 py-3 text-slate-400 border-slate-200/80 flex items-center justify-center ${
                        isEn ? 'border-r' : 'border-l'
                      }`}
                    >
                      <Lock className="w-4.5 h-4.5 text-[#002B43]/70" />
                    </div>
                    <input
                      id="tool-login-password"
                      type={showPassword ? 'text' : 'password'}
                      autoComplete="current-password"
                      value={password}
                      onChange={(e) => {
                        setPassword(e.target.value);
                        if (notice) setNotice(null);
                      }}
                      placeholder={isEn ? 'Password' : 'كلمة المرور'}
                      className="w-full bg-transparent px-3.5 py-3 text-sm text-[#00243A] placeholder:text-slate-400 focus:outline-none font-medium"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      aria-label={
                        showPassword
                          ? isEn
                            ? 'Hide password'
                            : 'إخفاء كلمة المرور'
                          : isEn
                          ? 'Show password'
                          : 'إظهار كلمة المرور'
                      }
                      className="px-3.5 py-3 text-slate-400 hover:text-[#00243A] transition-colors cursor-pointer focus-visible:outline-none focus-visible:text-[#0866FF]"
                    >
                      {showPassword ? <EyeOff className="w-4.5 h-4.5" /> : <Eye className="w-4.5 h-4.5" />}
                    </button>
                  </div>
                </div>

                {/* 6 & 7. Remember Me & Forgot Password? */}
                <div className="flex items-center justify-between pt-0.5 text-xs sm:text-[13px]">
                  <label className="inline-flex items-center gap-2 cursor-pointer select-none text-slate-700 font-medium">
                    <input
                      type="checkbox"
                      checked={rememberMe}
                      onChange={(e) => {
                        const checked = e.target.checked;
                        setRememberMe(checked);
                        try {
                          if (!checked) {
                            localStorage.removeItem(STORAGE_REMEMBER_FLAG);
                            localStorage.removeItem(STORAGE_REMEMBER_ID);
                          }
                        } catch {}
                      }}
                      className="w-4 h-4 rounded border-slate-300 text-[#0866FF] focus:ring-[#0866FF] accent-[#0866FF] cursor-pointer"
                    />
                    <span>{isEn ? 'Remember Me' : 'تذكرني'}</span>
                  </label>

                  <button
                    type="button"
                    onClick={() => {
                      setForgotIdentifier(identifier.trim());
                      setForgotFeedback(null);
                      setShowForgotModal(true);
                    }}
                    className="font-semibold text-[#0866FF] hover:text-[#002B43] transition-colors cursor-pointer whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0866FF] rounded"
                  >
                    {isEn ? 'Forgot Password?' : 'نسيت كلمة المرور؟'}
                  </button>
                </div>

                {/* 8. Sign In Button (Cyan -> Electric Blue -> Purple) */}
                <button
                  type="submit"
                  disabled={isLoading || isMsLoading}
                  className="w-full py-3.5 px-5 rounded-xl text-white font-bold text-sm sm:text-[15px] shadow-[0_12px_28px_-6px_rgba(8,102,255,0.48)] hover:shadow-[0_16px_34px_-6px_rgba(139,36,255,0.52)] hover:-translate-y-0.5 active:translate-y-0 active:scale-[0.99] transition-all duration-200 flex items-center justify-center gap-2 cursor-pointer disabled:opacity-65 disabled:cursor-not-allowed focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0866FF]"
                  style={{
                    background: 'linear-gradient(90deg, #00B4C7 0%, #0866FF 50%, #8B24FF 100%)',
                  }}
                >
                  {isLoading ? (
                    <>
                      <Loader2 className="w-4.5 h-4.5 animate-spin" />
                      <span>{isEn ? 'Signing In...' : 'جارٍ تسجيل الدخول...'}</span>
                    </>
                  ) : (
                    <>
                      <span>{isEn ? 'Sign In' : 'تسجيل الدخول'}</span>
                      {isEn ? <ArrowRight className="w-4.5 h-4.5" /> : <ArrowLeft className="w-4.5 h-4.5" />}
                    </>
                  )}
                </button>
              </form>

              {/* 9. OR Divider */}
              <div className="relative my-5 flex items-center justify-center">
                <div className="w-full h-px bg-slate-200" />
                <span className="px-3 bg-white text-xs font-medium text-slate-400 uppercase tracking-wider shrink-0">
                  {isEn ? 'or' : 'أو'}
                </span>
                <div className="w-full h-px bg-slate-200" />
              </div>

              {/* 10. Sign in with Microsoft Button */}
              <button
                type="button"
                onClick={handleMicrosoftSignIn}
                disabled={isLoading || isMsLoading}
                className="w-full py-3 px-4 rounded-xl bg-white hover:bg-slate-50 border border-slate-200 hover:border-slate-300 text-[#00243A] font-semibold text-xs sm:text-sm transition-all duration-150 flex items-center justify-center gap-2.5 shadow-xs hover:shadow-sm cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0866FF]"
              >
                {isMsLoading ? (
                  <Loader2 className="w-4 h-4 animate-spin text-[#0866FF]" />
                ) : (
                  <MicrosoftLogoSvg className="w-4.5 h-4.5 shrink-0" />
                )}
                <span>{isEn ? 'Sign in with Microsoft' : 'تسجيل الدخول باستخدام Microsoft'}</span>
              </button>

              {/* 11. Bottom Card Prompt */}
              <div className="mt-6 text-center text-xs sm:text-[13px] text-slate-600">
                <span>{isEn ? "Don't have an account?" : 'ليس لديك حساب؟'} </span>
                <button
                  type="button"
                  onClick={() => setShowContactAdminModal(true)}
                  className="font-bold text-[#0866FF] hover:text-[#002B43] hover:underline underline-offset-4 transition-colors cursor-pointer"
                >
                  {isEn ? 'Contact Administrator' : 'التواصل مع مسؤول النظام'}
                </button>
              </div>
            </div>
          </section>
        </div>
      </main>

      {/* Forgot Password Modal */}
      {showForgotModal && (
        <div
          dir={direction}
          className="fixed inset-0 z-50 bg-[#001624]/70 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setShowForgotModal(false)}
        >
          <div
            className="w-full max-w-md bg-white rounded-2xl shadow-2xl border border-slate-200 p-6 text-[#00243A]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-lg font-bold text-[#00243A]">
                {isEn ? 'Password Recovery Request' : 'طلب استعادة كلمة المرور'}
              </h3>
              <button
                type="button"
                onClick={() => setShowForgotModal(false)}
                aria-label={isEn ? 'Close' : 'إغلاق'}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs sm:text-sm text-slate-600 mb-4 leading-relaxed">
              {isEn
                ? `Enter your ${systemName} username or email address to notify the System Administrators to reset your password.`
                : 'أدخل اسم المستخدم أو البريد الإلكتروني لإرسال طلب إعادة تعيين كلمة المرور إلى مسؤولي النظام.'}
            </p>

            {forgotFeedback && (
              <div
                className={`mb-4 p-3 rounded-xl text-xs sm:text-sm font-medium border flex items-start gap-2 ${
                  forgotFeedback.type === 'success'
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                    : 'bg-rose-50 border-rose-200 text-rose-700'
                }`}
              >
                {forgotFeedback.type === 'success' ? (
                  <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600 mt-0.5" />
                ) : (
                  <AlertCircle className="w-4 h-4 shrink-0 text-rose-600 mt-0.5" />
                )}
                <span>{forgotFeedback.text}</span>
              </div>
            )}

            <form onSubmit={handleForgotSubmit} className="space-y-4">
              <input
                type="text"
                value={forgotIdentifier}
                onChange={(e) => setForgotIdentifier(e.target.value)}
                placeholder={isEn ? 'Username or Email Address' : 'اسم المستخدم أو البريد الإلكتروني'}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-sm text-[#00243A] focus:bg-white focus:border-[#0866FF] focus:outline-none focus:ring-4 focus:ring-[#0866FF]/10"
              />
              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowForgotModal(false)}
                  className="px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold text-slate-600 hover:bg-slate-100 transition cursor-pointer"
                >
                  {isEn ? 'Cancel' : 'إلغاء'}
                </button>
                <button
                  type="submit"
                  disabled={forgotSubmitting}
                  className="px-4 py-2 rounded-xl text-xs sm:text-sm font-bold text-white flex items-center gap-2 cursor-pointer disabled:opacity-60 transition"
                  style={{ background: 'linear-gradient(90deg, #00B4C7 0%, #0866FF 55%, #8B24FF 100%)' }}
                >
                  {forgotSubmitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                  <span>{isEn ? 'Notify Administrator' : 'إرسال الطلب للمسؤول'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Contact Administrator Modal */}
      {showContactAdminModal && (
        <div
          dir={direction}
          className="fixed inset-0 z-50 bg-[#001624]/70 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setShowContactAdminModal(false)}
        >
          <div
            className="w-full max-w-md bg-white rounded-2xl shadow-2xl border border-slate-200 p-6 text-[#00243A]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-lg font-bold text-[#00243A]">
                {isEn ? 'System Administrators' : 'التواصل مع مسؤول النظام'}
              </h3>
              <button
                type="button"
                onClick={() => setShowContactAdminModal(false)}
                aria-label={isEn ? 'Close' : 'إغلاق'}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs sm:text-sm text-slate-600 mb-4 leading-relaxed">
              {isEn
                ? `Accounts in ${systemName} are provisioned by organization administrators. Reach out to an administrator below to request access:`
                : `يتم إنشاء الحسابات في منظومة ${systemName} عبر مسؤولي النظام. يمكنك التواصل مع أحد المسؤولين التاليين لطلب صلاحية الدخول:`}
            </p>

            <div className="space-y-2.5 max-h-60 overflow-y-auto">
              {adminsList.length > 0 ? (
                adminsList.map((admin) => (
                  <div
                    key={admin.id}
                    className="p-3 rounded-xl border border-slate-200 bg-slate-50 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-[#00243A] truncate">{admin.name}</p>
                      <p className="text-xs text-slate-500 truncate">{admin.department}</p>
                    </div>
                    {admin.email && (
                      <a
                        href={`mailto:${admin.email}?subject=${encodeURIComponent('TOOL Account Access Request')}`}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0866FF]/10 hover:bg-[#0866FF]/15 text-[#0866FF] text-xs font-bold shrink-0 transition"
                      >
                        <Mail className="w-3.5 h-3.5" />
                        <span>{isEn ? 'Email' : 'مراسلة'}</span>
                      </a>
                    )}
                  </div>
                ))
              ) : (
                <div className="p-3 rounded-xl border border-slate-200 bg-slate-50 text-xs text-slate-600">
                  {isEn
                    ? 'Please reach out to your IT Operations / Support lead for account provisioning.'
                    : 'يرجى التواصل مع مسؤول عمليات تقنية المعلومات أو الدعم الفني لإنشاء حسابك.'}
                </div>
              )}
            </div>

            <div className="mt-5 flex justify-end">
              <button
                type="button"
                onClick={() => setShowContactAdminModal(false)}
                className="px-4 py-2 rounded-xl bg-[#00243A] text-white text-xs sm:text-sm font-bold hover:bg-[#002B43] transition cursor-pointer"
              >
                {isEn ? 'Close' : 'إغلاق'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

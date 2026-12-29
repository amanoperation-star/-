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
  CalendarCheck,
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
import { verifyPassword } from '../utils/password';
import {
  setSessionToken,
  recordRateLimitHit,
  isRateLimitResponse,
} from '../utils/authSession';
import { AmanToolLogo } from './AmanToolLogo';
import { SystemShowcase3DBox } from './SystemShowcase3DBox';

export interface PublicAdminContact {
  id: string;
  name: string;
  department: string;
  email?: string;
}

interface LoginScreenProps {
  users: AppUser[];
  adminContacts?: PublicAdminContact[];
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
  adminContacts,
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
              : (data?.error || 'اسم المستخدم أو كلمة المرور غير صحيحة، يرجى التحقق والمحاولة مرة أخرى.'),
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

  const adminsList =
    Array.isArray(adminContacts) && adminContacts.length > 0
      ? adminContacts
      : users.filter((u) => u.role === 'Admin');

  return (
    <div
      dir="rtl"
      className={`min-h-screen w-full relative overflow-hidden bg-[#01294B] text-white flex flex-col justify-between selection:bg-[#00D5E5] selection:text-[#003B64] ${
        isEn ? "font-['Plus_Jakarta_Sans',sans-serif]" : "font-['Cairo',sans-serif]"
      }`}
    >
      {/* Full-Screen Studio Office Horizon + Deep Navy Diagonal Lighting + Curved Cyan Edge Ribbons */}
      <div className="fixed inset-0 z-0 pointer-events-none select-none overflow-hidden" dir="ltr">
        {/* Base Deep Corporate Navy Gradient */}
        <div
          className="absolute inset-0"
          style={{
            background:
              'linear-gradient(125deg, #022749 0%, #033E71 42%, #055A94 74%, #02325B 100%)',
          }}
        />

        {/* Soft Diagonal Studio Light Shafts */}
        <div
          className="absolute -top-24 left-[28%] w-[520px] h-[120%] opacity-22 rotate-[26deg]"
          style={{
            background: 'linear-gradient(90deg, transparent 0%, rgba(125, 232, 245, 0.28) 50%, transparent 100%)',
          }}
        />
        <div
          className="absolute -top-32 left-[48%] w-[360px] h-[120%] opacity-15 rotate-[26deg]"
          style={{
            background: 'linear-gradient(90deg, transparent 0%, rgba(0, 213, 229, 0.32) 50%, transparent 100%)',
          }}
        />

        {/* Soft-Focus Daylight Office Window & Indoor Potted Plant Silhouette on Far Left */}
        <div className="hidden md:block absolute top-0 left-0 bottom-[26%] w-[26%] opacity-42">
          {/* Bright daylight window gradient */}
          <div
            className="absolute inset-0"
            style={{
              background:
                'radial-gradient(ellipse at 12% 38%, rgba(168, 235, 255, 0.48) 0%, rgba(18, 108, 168, 0.25) 48%, transparent 78%)',
            }}
          />
          {/* Window mullions */}
          <div className="absolute inset-y-0 left-[5%] w-1.5 bg-[#04345C]/45 blur-[2px]" />
          <div className="absolute inset-y-0 left-[12%] w-1.5 bg-[#04345C]/40 blur-[2px]" />
          <div className="absolute inset-y-0 left-[19%] w-1 bg-[#04345C]/30 blur-[2px]" />
          <div className="absolute top-[42%] left-0 w-[26%] h-1 bg-[#04345C]/35 blur-[2px]" />
          {/* Blurred green potted plant on far left desk */}
          <div className="absolute bottom-2 left-3 w-24 h-36 blur-[3px] opacity-85">
            <svg viewBox="0 0 100 140" className="w-full h-full">
              <ellipse cx="42" cy="52" rx="18" ry="26" transform="rotate(-18 42 52)" fill="#1D7A6E" />
              <ellipse cx="58" cy="48" rx="16" ry="24" transform="rotate(14 58 48)" fill="#279282" />
              <ellipse cx="48" cy="34" rx="14" ry="22" fill="#32A896" />
              <path d="M28,88 L72,88 L66,134 L34,134 Z" fill="#DDEEF8" opacity="0.9" />
            </svg>
          </div>
        </div>

        {/* Glossy Reflective Blue Glass Desk Plane (Lower Studio Horizon) */}
        <div
          className="absolute inset-x-0 bottom-0 h-[34%]"
          style={{
            background:
              'linear-gradient(180deg, rgba(8, 92, 152, 0.42) 0%, rgba(4, 52, 95, 0.84) 24%, #022646 72%, #011B34 100%)',
            borderTop: '1px solid rgba(125, 232, 245, 0.22)',
          }}
        />
        {/* Subtle Desk Surface Specular Reflection Under Laptop */}
        <div
          className="hidden lg:block absolute bottom-[8%] left-[14%] w-[44%] h-[20%] opacity-45"
          style={{
            background:
              'radial-gradient(ellipse at center, rgba(0, 213, 229, 0.34) 0%, rgba(14, 130, 198, 0.16) 52%, transparent 78%)',
            filter: 'blur(18px)',
          }}
        />

        {/* Sweeping Curved Bright Cyan Ribbons on Page Edges */}
        <svg
          aria-hidden="true"
          viewBox="0 0 1440 900"
          preserveAspectRatio="none"
          className="absolute inset-0 w-full h-full"
        >
          <defs>
            <linearGradient id="amanTopLeftWave" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#6AF5FF" />
              <stop offset="48%" stopColor="#00C4D8" />
              <stop offset="100%" stopColor="#006CA8" stopOpacity="0" />
            </linearGradient>
            <linearGradient id="amanRightSweep" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#00B5C5" stopOpacity="0.45" />
              <stop offset="55%" stopColor="#00DDF0" stopOpacity="0.92" />
              <stop offset="100%" stopColor="#5CF5FF" stopOpacity="0.95" />
            </linearGradient>
            <linearGradient id="amanBottomRightSweep" x1="0%" y1="100%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#0082B8" />
              <stop offset="45%" stopColor="#00CAE0" />
              <stop offset="100%" stopColor="#63F3FF" />
            </linearGradient>
          </defs>

          {/* Top-Left Diagonal Curved Cyan Accent */}
          <path d="M0,0 L165,0 C115,92 65,165 0,245 Z" fill="url(#amanTopLeftWave)" opacity="0.92" />
          <path d="M0,0 L235,0 C165,120 95,215 0,320 Z" fill="#00D5E5" opacity="0.22" />

          {/* Top-Right & Right-Edge Layered Curved Ribbons Behind Login Card */}
          <path d="M1110,0 L1440,0 L1440,540 C1345,355 1245,165 1110,0 Z" fill="#009EC4" opacity="0.52" />
          <path d="M1230,0 L1440,0 L1440,420 C1375,260 1310,120 1230,0 Z" fill="url(#amanRightSweep)" opacity="0.88" />

          {/* Bottom-Right Sweeping Cyan Wave Under Login Card */}
          <path
            d="M495,900 C795,845 1145,745 1440,485 L1440,900 Z"
            fill="url(#amanBottomRightSweep)"
            opacity="0.95"
          />
          <path
            d="M665,900 C925,845 1205,760 1440,585 L1440,900 Z"
            fill="#56F2FF"
            opacity="0.42"
          />
        </svg>
      </div>

      {/* Discreet Top-Left Language Switcher */}
      <div className="absolute top-3.5 left-4 sm:left-6 z-40" ref={langMenuRef} dir="ltr">
        <button
          type="button"
          onClick={() => setShowLangDropdown((prev) => !prev)}
          aria-haspopup="listbox"
          aria-expanded={showLangDropdown}
          aria-label={isEn ? 'Select language' : 'اختر اللغة'}
          className="flex items-center gap-2 px-3 py-1.5 rounded-full bg-[#002847]/65 hover:bg-[#00345D]/85 backdrop-blur-md border border-white/25 hover:border-[#00E5F5]/65 text-white text-xs font-semibold transition-all duration-200 cursor-pointer shadow-md"
        >
          {isEn ? <EnglandFlagSvg /> : <SaudiFlagSvg />}
          <span className="whitespace-nowrap">{isEn ? 'English' : 'العربية'}</span>
          <ChevronDown
            className={`w-3.5 h-3.5 text-white/75 transition-transform duration-200 ${
              showLangDropdown ? 'rotate-180 text-[#00E5F5]' : ''
            }`}
          />
        </button>

        <div
          role="listbox"
          aria-label={isEn ? 'Available languages' : 'اللغات المتاحة'}
          className={`absolute left-0 top-full mt-2 w-44 rounded-2xl bg-[#00243A]/95 backdrop-blur-xl border border-white/15 shadow-[0_20px_50px_rgba(0,12,24,0.65)] p-1.5 origin-top-left transition-all duration-200 ${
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
            className={`w-full px-3 py-2 rounded-xl text-xs font-semibold flex items-center justify-between transition-colors cursor-pointer ${
              language === 'en'
                ? 'bg-[#00B4C7]/25 text-white border border-[#00B4C7]/45'
                : 'text-slate-200 hover:bg-white/10 hover:text-white border border-transparent'
            }`}
          >
            <span className="flex items-center gap-2">
              <EnglandFlagSvg />
              <span>English</span>
            </span>
            {language === 'en' && <Check className="w-3.5 h-3.5 text-[#00D5E5]" />}
          </button>

          <button
            type="button"
            role="option"
            aria-selected={language === 'ar'}
            onClick={() => {
              setLanguage('ar');
              setShowLangDropdown(false);
            }}
            className={`w-full px-3 py-2 rounded-xl text-xs font-semibold flex items-center justify-between transition-colors cursor-pointer mt-1 font-['Cairo',sans-serif] ${
              language === 'ar'
                ? 'bg-[#00B4C7]/25 text-white border border-[#00B4C7]/45'
                : 'text-slate-200 hover:bg-white/10 hover:text-white border border-transparent'
            }`}
          >
            <span className="flex items-center gap-2">
              <SaudiFlagSvg />
              <span>العربية</span>
            </span>
            {language === 'ar' && <Check className="w-3.5 h-3.5 text-[#00D5E5]" />}
          </button>
        </div>
      </div>

      {/* Main Split-Screen Container: 60% Left Branding & Laptop | 40% Right White Login Card */}
      <main
        dir="ltr"
        className="w-full max-w-[1440px] mx-auto px-5 sm:px-8 lg:px-12 pt-6 sm:pt-8 pb-3 flex-1 flex items-center relative z-10"
      >
        <div className="w-full grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-8 items-center">
          {/* LEFT SECTION (60%) – AMAN TOOL Logo, Headline, Description & 3D Silver Laptop */}
          <section
            dir={direction}
            aria-label={isEn ? 'AMAN TOOL Brand Overview' : 'نبذة عن منظومة AMAN TOOL'}
            className="order-2 lg:order-1 lg:col-span-7 flex flex-col items-center text-center justify-center space-y-3 sm:space-y-4 tool-fade-up"
          >
            {/* Main Logo */}
            <div className="flex items-center justify-center">
              <AmanToolLogo
                systemName={systemName}
                variant="dark"
                size="lg"
                className="drop-shadow-[0_8px_22px_rgba(0,18,38,0.45)]"
              />
            </div>

            {/* Headline & Subtitle */}
            <div className="space-y-2 max-w-2xl tool-fade-up tool-fade-delay-1">
              <h1 className="text-[28px] sm:text-4xl lg:text-[42px] font-black leading-[1.2] tracking-tight text-balance">
                <span className="text-white">
                  {isEn ? 'Smarter Operations .. ' : 'عمليات أكثر ذكاءً .. '}
                </span>
                <span className="text-[#00E5F5]">
                  {isEn ? 'Greater Impact' : 'وتأثير أكبر'}
                </span>
              </h1>
              <p className="text-xs sm:text-sm lg:text-[15px] text-slate-100/90 leading-relaxed max-w-xl mx-auto font-medium">
                {isEn
                  ? 'A new dimension to manage your business through Aman. Track your company operations, connect your services, and monitor performance, reports and service in one place.'
                  : 'تعدد جديد لإدارة أعمالك عبر أمان، تابع أعمال شركتك، اربط خدماتك وراقب الأداء والتقارير والخدمة في مكان واحد.'}
              </p>
            </div>

            {/* 3D Silver Laptop + Cyan Ring + 3 Floating Glass Icons */}
            <div className="w-full pt-1 tool-fade-up tool-fade-delay-2">
              <SystemShowcase3DBox systemName={systemName} isEn={isEn} />
            </div>
          </section>

          {/* RIGHT SECTION (40%) – Large White Corporate Login Card */}
          <section
            dir={direction}
            aria-label={isEn ? 'Sign in form' : 'نموذج تسجيل الدخول'}
            className="order-1 lg:order-2 lg:col-span-5 flex flex-col items-center lg:items-end tool-fade-up tool-fade-delay-1"
          >
            <div className="w-full max-w-[445px] bg-white rounded-[30px] shadow-[0_32px_72px_-12px_rgba(0,18,40,0.68)] border border-white/95 px-7 py-8 sm:px-9 sm:py-9 text-[#07365A] relative overflow-hidden">
              {/* Top-Right Bright Cyan Curved Corner Accent inside White Card (matches reference card) */}
              <svg
                aria-hidden="true"
                viewBox="0 0 180 180"
                className="pointer-events-none absolute top-0 right-0 w-28 h-28 sm:w-32 sm:h-32"
              >
                <defs>
                  <linearGradient id="amanCardCornerSwoop" x1="0%" y1="0%" x2="100%" y2="100%">
                    <stop offset="0%" stopColor="#00C4D8" />
                    <stop offset="100%" stopColor="#3EF2FF" />
                  </linearGradient>
                </defs>
                <path
                  d="M25,0 L180,0 L180,155 C142,88 102,42 25,0 Z"
                  fill="url(#amanCardCornerSwoop)"
                  opacity="0.92"
                />
                <path
                  d="M72,0 L180,0 L180,110 C148,58 118,28 72,0 Z"
                  fill="#00B5C5"
                  opacity="0.55"
                />
              </svg>

              {/* Login Header: Original AMAN TOOL Logo */}
              <div className="flex items-center justify-center mb-3.5 relative z-10">
                <AmanToolLogo systemName={systemName} variant="light" size="lg" />
              </div>

              {/* Title + Centered Subtle Cyan Line */}
              <div className="text-center mb-6 relative z-10">
                <h2 className="text-xl sm:text-[23px] font-black text-[#07365A]">
                  {isEn ? 'Sign in to your account' : 'تسجيل الدخول إلى حسابك'}
                </h2>
                <div
                  aria-hidden="true"
                  className="mx-auto mt-2.5 h-[1.5px] w-56 max-w-[82%] rounded-full"
                  style={{
                    background: 'linear-gradient(90deg, transparent 0%, #00D5E5 50%, transparent 100%)',
                  }}
                />
              </div>

              {/* Status Banner */}
              {notice && (
                <div
                  role="alert"
                  className={`mb-4 px-3.5 py-2.5 rounded-xl border text-xs sm:text-[13px] font-semibold flex items-start gap-2.5 leading-relaxed relative z-10 ${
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
              <form onSubmit={handleSubmit} noValidate className="space-y-3.5 relative z-10">
                {/* Username Field */}
                <div>
                  <label htmlFor="tool-login-identifier" className="sr-only">
                    {isEn ? 'Username or Email Address' : 'اسم المستخدم أو البريد الإلكتروني'}
                  </label>
                  <div className="flex items-center rounded-xl border border-[#DCE7F2] bg-[#FAFBFD] focus-within:bg-white focus-within:border-[#0099D6] focus-within:ring-4 focus-within:ring-[#00B5C5]/12 transition-all duration-150 overflow-hidden">
                    <div
                      className={`px-3.5 py-3 text-[#004B78] border-[#DCE7F2] flex items-center justify-center ${
                        isEn ? 'border-r' : 'border-l'
                      }`}
                    >
                      <User className="w-4.5 h-4.5" />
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
                      placeholder="Mohamed.abbas"
                      className="w-full bg-transparent px-3.5 py-3 text-sm text-[#07365A] placeholder:text-[#07365A]/65 focus:outline-none font-semibold"
                    />
                  </div>
                </div>

                {/* Password Field */}
                <div>
                  <label htmlFor="tool-login-password" className="sr-only">
                    {isEn ? 'Password' : 'كلمة المرور'}
                  </label>
                  <div className="flex items-center rounded-xl border border-[#DCE7F2] bg-[#FAFBFD] focus-within:bg-white focus-within:border-[#0099D6] focus-within:ring-4 focus-within:ring-[#00B5C5]/12 transition-all duration-150 overflow-hidden">
                    <div
                      className={`px-3.5 py-3 text-[#004B78] border-[#DCE7F2] flex items-center justify-center ${
                        isEn ? 'border-r' : 'border-l'
                      }`}
                    >
                      <Lock className="w-4.5 h-4.5" />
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
                      placeholder="••••••"
                      className="w-full bg-transparent px-3.5 py-3 text-sm text-[#07365A] placeholder:text-[#07365A]/80 placeholder:tracking-[0.2em] focus:outline-none font-bold"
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
                      className="px-3.5 py-3 text-[#07365A]/75 hover:text-[#004B78] transition-colors cursor-pointer focus-visible:outline-none"
                    >
                      {showPassword ? <EyeOff className="w-4.5 h-4.5" /> : <Eye className="w-4.5 h-4.5" />}
                    </button>
                  </div>
                </div>

                {/* Remember Me & Forgot Password */}
                <div className="flex items-center justify-between pt-0.5 text-xs sm:text-[13px]">
                  <label className="inline-flex items-center gap-2 cursor-pointer select-none text-[#07365A] font-semibold">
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
                      className="w-4 h-4 rounded border-slate-300 text-[#0D6EFD] focus:ring-[#0D6EFD] accent-[#0D6EFD] cursor-pointer"
                    />
                    <span>{isEn ? 'Remember me' : 'أتذكرني'}</span>
                  </label>

                  <button
                    type="button"
                    onClick={() => {
                      setForgotIdentifier(identifier.trim());
                      setForgotFeedback(null);
                      setShowForgotModal(true);
                    }}
                    className="font-bold text-[#0D6EFD] hover:text-[#004B78] transition-colors cursor-pointer whitespace-nowrap"
                  >
                    {isEn ? 'Forgot password?' : 'نسيت كلمة المرور؟'}
                  </button>
                </div>

                {/* Sign In Button (Bright Cyan -> Deep Blue gradient) */}
                <button
                  type="submit"
                  disabled={isLoading || isMsLoading}
                  className="w-full py-3.5 px-5 rounded-xl text-white font-bold text-sm sm:text-[15px] shadow-[0_12px_26px_-6px_rgba(0,118,214,0.55)] hover:shadow-[0_16px_32px_-6px_rgba(0,95,195,0.62)] hover:-translate-y-0.5 active:translate-y-0 active:scale-[0.99] transition-all duration-200 flex items-center justify-center gap-2 cursor-pointer disabled:opacity-65 disabled:cursor-not-allowed mt-1"
                  style={{
                    background: 'linear-gradient(90deg, #00D2E2 0%, #009DE2 42%, #0058B8 100%)',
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

              {/* Divider */}
              <div className="relative my-4 flex items-center justify-center z-10">
                <div className="w-full h-px bg-slate-200" />
                <span className="px-3 bg-white text-xs font-bold text-[#07365A]/75 shrink-0">
                  {isEn ? 'or' : 'أو'}
                </span>
                <div className="w-full h-px bg-slate-200" />
              </div>

              {/* Microsoft SSO Button */}
              <button
                type="button"
                onClick={handleMicrosoftSignIn}
                disabled={isLoading || isMsLoading}
                className="relative z-10 w-full py-3 px-4 rounded-xl bg-white hover:bg-slate-50 border border-[#DCE7F2] hover:border-slate-300 text-[#07365A] font-bold text-xs sm:text-sm transition-all duration-150 flex items-center justify-center gap-2.5 shadow-2xs hover:shadow-sm cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
              >
                {isMsLoading ? (
                  <Loader2 className="w-4 h-4 animate-spin text-[#0D6EFD]" />
                ) : (
                  <MicrosoftLogoSvg className="w-4.5 h-4.5 shrink-0" />
                )}
                <span>{isEn ? 'Sign in with Microsoft' : 'تسجيل الدخول باستخدام Microsoft'}</span>
              </button>

              {/* Support Footer Link */}
              <div className="mt-5 text-center text-xs sm:text-[13px] text-[#07365A] font-medium relative z-10">
                <span>{isEn ? "Don't have an account?" : 'ليس لديك حساب؟'} </span>
                <button
                  type="button"
                  onClick={() => setShowContactAdminModal(true)}
                  className="font-bold text-[#0D6EFD] hover:text-[#004B78] hover:underline underline-offset-4 transition-colors cursor-pointer"
                >
                  {isEn ? 'Contact System Admin' : 'التواصل مع مسؤول النظام'}
                </button>
              </div>
            </div>
          </section>
        </div>
      </main>

      {/* Bottom Features Bar (Single-line 4 items in dark navy bar matching reference image) */}
      <footer
        dir={direction}
        className="w-full max-w-[1440px] mx-auto px-5 sm:px-8 lg:px-12 pb-5 pt-1 relative z-20"
      >
        <div
          className={`w-full lg:w-[88%] rounded-[22px] bg-[#032645]/92 backdrop-blur-xl border border-[#00D5E5]/22 shadow-[0_14px_34px_-10px_rgba(0,14,32,0.72)] px-4 sm:px-6 py-3 grid grid-cols-2 lg:grid-cols-4 gap-3 lg:gap-0 lg:divide-x ${
            isEn ? '' : 'lg:divide-x-reverse'
          } divide-white/20`}
        >
          {[
            { icon: ShieldCheck, ar: 'مزامنة SLA', en: 'SLA Sync', onClick: undefined },
            { icon: TrendingUp, ar: 'تقارير CSAT', en: 'CSAT Reports', onClick: undefined },
            { icon: Clock, ar: 'موقف العميل', en: 'Customer Status', onClick: onOpenCustomerPortal },
            { icon: CalendarCheck, ar: 'تابع الأنشطة', en: 'Track Activities', onClick: undefined },
          ].map((feat) => {
            const Icon = feat.icon;
            return (
              <button
                key={feat.en}
                type="button"
                onClick={feat.onClick || (() => document.getElementById('tool-login-identifier')?.focus())}
                className="flex items-center justify-center gap-2.5 px-3 py-1 text-white hover:text-[#66F0FA] transition-colors cursor-pointer select-none"
              >
                <Icon className="w-5 h-5 text-[#00D5E5] shrink-0 stroke-[2]" />
                <span className="text-xs sm:text-sm font-bold whitespace-nowrap">
                  {isEn ? feat.en : feat.ar}
                </span>
              </button>
            );
          })}
        </div>
      </footer>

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

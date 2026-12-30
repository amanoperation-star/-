import React, { useState, useRef, useEffect } from 'react';
import {
  ChevronDown,
  AlertCircle,
  CheckCircle2,
  Loader2,
  Check,
  X,
  Mail,
  Send,
} from 'lucide-react';
import { AppUser, GeneralSettings } from '../types';
import { useLanguage } from '../context/LanguageContext';
import { verifyPassword } from '../utils/password';
import {
  setSessionToken,
  recordRateLimitHit,
  isRateLimitResponse,
} from '../utils/authSession';
import { MainHeroSection } from './Login/MainHeroSection';
import { LoginCard, LoginNotice } from './Login/LoginCard';
import { FooterFeatures } from './Login/FooterFeatures';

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

const EnglandFlagSvg: React.FC<{ className?: string }> = ({ className = 'w-5 h-3.5' }) => (
  <svg viewBox="0 0 24 16" className={`${className} rounded-[3px] shadow-xs shrink-0`} aria-hidden="true">
    <rect width="24" height="16" fill="#FFFFFF" />
    <rect x="10" y="0" width="4" height="16" fill="#CE1124" />
    <rect x="0" y="6" width="24" height="4" fill="#CE1124" />
  </svg>
);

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
      const rememberedFlag = localStorage.getItem(STORAGE_REMEMBER_FLAG);
      if (rememberedFlag === 'true') {
        const saved = localStorage.getItem(STORAGE_REMEMBER_ID);
        if (saved && saved.trim() && saved.trim() !== 'Mohamed.abbas') {
          return saved;
        }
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
  const [notice, setNotice] = useState<LoginNotice | null>(null);
  const [showLangDropdown, setShowLangDropdown] = useState(false);

  // Forgot Password & Contact Administrator modals
  const [showForgotModal, setShowForgotModal] = useState(false);
  const [forgotIdentifier, setForgotIdentifier] = useState('');
  const [forgotSubmitting, setForgotSubmitting] = useState(false);
  const [forgotFeedback, setForgotFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [showContactAdminModal, setShowContactAdminModal] = useState(false);

  const langMenuRef = useRef<HTMLDivElement>(null);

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
          text:
            data.error ||
            (isEn
              ? 'Microsoft sign-in could not be completed.'
              : 'تعذر إتمام تسجيل الدخول عبر Microsoft.'),
        });
      }
    };

    window.addEventListener('message', handleMsMessage);
    return () => window.removeEventListener('message', handleMsMessage);
  }, [isEn, onLogin, rememberMe]);

  const persistRememberChoice = (checked: boolean, idValue: string) => {
    try {
      localStorage.setItem(STORAGE_REMEMBER_FLAG, checked ? 'true' : 'false');
      if (checked && idValue.trim()) {
        localStorage.setItem(STORAGE_REMEMBER_ID, idValue.trim());
      } else if (!checked) {
        localStorage.removeItem(STORAGE_REMEMBER_ID);
      }
    } catch {}
  };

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

      persistRememberChoice(rememberMe, cleanIdentifier);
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
        persistRememberChoice(rememberMe, cleanIdentifier);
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

      if (
        response.status === 401 ||
        response.status === 400 ||
        response.status === 403 ||
        response.status === 422 ||
        data?.status === 'error'
      ) {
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
              : data?.error ||
                'اسم المستخدم أو كلمة المرور غير صحيحة، يرجى التحقق والمحاولة مرة أخرى.',
          });
        }
        setIsLoading(false);
        return;
      }

      if (
        data?.status === 'client_fallback' ||
        response.status === 404 ||
        response.status === 405 ||
        !data
      ) {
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

      const missingText =
        Array.isArray(data.missingVars) && data.missingVars.length > 0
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
      className={`min-h-screen w-full relative overflow-x-hidden bg-[#002B4D] text-white flex flex-col justify-between selection:bg-[#00D5E5] selection:text-[#003B64] ${
        isEn ? "font-['Plus_Jakarta_Sans',sans-serif]" : "font-['Cairo',sans-serif]"
      }`}
    >
      {/* Futuristic Corporate Backdrop + Left-Side Modern Office Glass Windows & Plant + Sweeping Cyan Ribbons */}
      <div className="fixed inset-0 z-0 pointer-events-none select-none overflow-hidden" dir="ltr">
        {/* Base Layered Deep Navy & Corporate Blue Surface */}
        <div
          className="absolute inset-0"
          style={{
            background:
              'linear-gradient(122deg, #00294C 0%, #003B64 38%, #00518A 70%, #003156 100%)',
          }}
        />

        {/* Subtle Layered Diagonal Blue Surfaces */}
        <div
          className="absolute -top-[18%] left-[20%] w-[58%] h-[125%] rotate-[22deg] opacity-30"
          style={{
            background:
              'linear-gradient(90deg, transparent 0%, rgba(0,181,197,0.18) 46%, rgba(105,232,240,0.08) 65%, transparent 100%)',
          }}
        />
        <div
          className="absolute -top-[22%] left-[44%] w-[36%] h-[135%] rotate-[22deg] opacity-22"
          style={{
            background:
              'linear-gradient(90deg, transparent 0%, rgba(0,213,229,0.22) 50%, transparent 100%)',
          }}
        />

        {/* Modern Corporate Office Environment (Left Side): Glass Windows, Natural Daylight, Indoor Plant */}
        <div className="hidden md:block absolute top-0 left-0 bottom-[26%] w-[30%] overflow-hidden">
          {/* Soft blue-tinted architectural daylight glow through tall glass windows */}
          <div
            className="absolute inset-0"
            style={{
              background:
                'radial-gradient(ellipse at 18% 42%, rgba(158,236,255,0.52) 0%, rgba(16,120,182,0.30) 48%, rgba(0,59,100,0) 82%)',
            }}
          />

          {/* Perspective Curtain-Wall Glass Window Grid */}
          <svg
            aria-hidden="true"
            viewBox="0 0 420 580"
            preserveAspectRatio="xMinYMax slice"
            className="absolute inset-0 w-full h-full opacity-55"
          >
            <defs>
              <linearGradient id="amanGlassPane" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#92ECFF" stopOpacity="0.45" />
                <stop offset="55%" stopColor="#0D72AE" stopOpacity="0.22" />
                <stop offset="100%" stopColor="#003B64" stopOpacity="0" />
              </linearGradient>
              <filter id="amanOfficeBlur">
                <feGaussianBlur stdDeviation="2.6" />
              </filter>
            </defs>

            <g filter="url(#amanOfficeBlur)">
              {/* Tall glass panels tapering toward center */}
              <polygon points="0,0 115,65 115,495 0,550" fill="url(#amanGlassPane)" />
              <polygon points="122,70 218,125 218,460 122,492" fill="url(#amanGlassPane)" opacity="0.72" />
              <polygon points="224,130 300,174 300,438 224,458" fill="url(#amanGlassPane)" opacity="0.42" />

              {/* Window vertical mullions */}
              <line x1="0" y1="0" x2="0" y2="555" stroke="#032A4A" strokeWidth="10" opacity="0.65" />
              <line x1="118" y1="62" x2="118" y2="495" stroke="#032A4A" strokeWidth="9" opacity="0.62" />
              <line x1="221" y1="125" x2="221" y2="462" stroke="#032A4A" strokeWidth="7" opacity="0.5" />
              <line x1="302" y1="172" x2="302" y2="440" stroke="#032A4A" strokeWidth="5" opacity="0.34" />

              {/* Horizontal transoms receding in perspective */}
              <line x1="0" y1="165" x2="302" y2="262" stroke="#032A4A" strokeWidth="6" opacity="0.52" />
              <line x1="0" y1="330" x2="302" y2="364" stroke="#032A4A" strokeWidth="6" opacity="0.48" />
              <line x1="0" y1="485" x2="302" y2="442" stroke="#032A4A" strokeWidth="6" opacity="0.4" />
            </g>
          </svg>

          {/* Soft-focus Green Indoor Plant in White Ceramic Pot (Bottom-Left Foreground Accent) */}
          <div className="absolute -bottom-3 left-[3%] w-28 lg:w-36 h-44 lg:h-52 blur-[1.6px] opacity-92">
            <svg viewBox="0 0 140 200" className="w-full h-full">
              <defs>
                <linearGradient id="amanPotGrad" x1="0%" y1="0%" x2="100%" y2="0%">
                  <stop offset="0%" stopColor="#B8D2E3" />
                  <stop offset="42%" stopColor="#FFFFFF" />
                  <stop offset="78%" stopColor="#E6F1F8" />
                  <stop offset="100%" stopColor="#8AAEC7" />
                </linearGradient>
                <linearGradient id="amanLeafDark" x1="0%" y1="0%" x2="100%" y2="100%">
                  <stop offset="0%" stopColor="#2F9E68" />
                  <stop offset="100%" stopColor="#0E5A47" />
                </linearGradient>
                <linearGradient id="amanLeafLight" x1="0%" y1="0%" x2="100%" y2="100%">
                  <stop offset="0%" stopColor="#58C984" />
                  <stop offset="100%" stopColor="#1D7A5C" />
                </linearGradient>
              </defs>
              {/* Plant stems */}
              <path d="M68,125 Q64,86 48,66" stroke="#165E45" strokeWidth="3" fill="none" />
              <path d="M70,125 Q72,78 72,44" stroke="#165E45" strokeWidth="3" fill="none" />
              <path d="M72,125 Q82,86 98,70" stroke="#165E45" strokeWidth="3" fill="none" />
              <path d="M69,125 Q54,104 34,94" stroke="#165E45" strokeWidth="2.5" fill="none" />
              <path d="M73,125 Q88,106 108,96" stroke="#165E45" strokeWidth="2.5" fill="none" />
              {/* Layered foliage leaves */}
              <ellipse cx="44" cy="64" rx="18" ry="28" transform="rotate(-32 44 64)" fill="url(#amanLeafDark)" />
              <ellipse cx="96" cy="68" rx="16" ry="27" transform="rotate(28 96 68)" fill="url(#amanLeafDark)" />
              <ellipse cx="72" cy="48" rx="15" ry="29" transform="rotate(-4 72 48)" fill="url(#amanLeafLight)" />
              <ellipse cx="34" cy="96" rx="16" ry="22" transform="rotate(-52 34 96)" fill="url(#amanLeafLight)" />
              <ellipse cx="106" cy="98" rx="16" ry="22" transform="rotate(48 106 98)" fill="url(#amanLeafLight)" />
              <ellipse cx="58" cy="84" rx="15" ry="23" transform="rotate(-18 58 84)" fill="#38B273" opacity="0.92" />
              <ellipse cx="86" cy="86" rx="14" ry="21" transform="rotate(16 86 86)" fill="#2D9662" opacity="0.92" />
              {/* Crisp White Ceramic Pot */}
              <ellipse cx="70" cy="128" rx="31" ry="6" fill="#C4DAE8" />
              <path d="M39,128 L101,128 L93,192 Q70,198 47,192 Z" fill="url(#amanPotGrad)" />
            </svg>
          </div>
        </div>

        {/* Reflective Blue Corporate Floor Plane beneath the Laptop */}
        <div
          className="absolute inset-x-0 bottom-0 h-[33%]"
          style={{
            background:
              'linear-gradient(180deg, rgba(0,115,172,0.40) 0%, rgba(0,59,100,0.82) 26%, #002847 72%, #001B32 100%)',
            borderTop: '1px solid rgba(105,232,240,0.22)',
          }}
        />
        {/* Ambient Cyan Floor Reflection Pool under Laptop */}
        <div
          className="hidden lg:block absolute bottom-[8%] left-[14%] w-[44%] h-[20%] opacity-44"
          style={{
            background:
              'radial-gradient(ellipse at center, rgba(0,213,229,0.34) 0%, rgba(0,128,192,0.16) 52%, transparent 78%)',
            filter: 'blur(20px)',
          }}
        />

        {/* Sweeping Curved Turquoise / Bright Cyan Geometric Edge Shapes */}
        <svg
          aria-hidden="true"
          viewBox="0 0 1440 900"
          preserveAspectRatio="none"
          className="absolute inset-0 w-full h-full"
        >
          <defs>
            <linearGradient id="amanEdgeTopLeft" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#69E8F0" />
              <stop offset="50%" stopColor="#00D5E5" />
              <stop offset="100%" stopColor="#0082B8" stopOpacity="0" />
            </linearGradient>
            <linearGradient id="amanEdgeTopRight" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#00B5C5" stopOpacity="0.45" />
              <stop offset="52%" stopColor="#00D5E5" stopOpacity="0.88" />
              <stop offset="100%" stopColor="#69E8F0" stopOpacity="0.96" />
            </linearGradient>
            <linearGradient id="amanEdgeBottomRight" x1="0%" y1="100%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#00518A" />
              <stop offset="48%" stopColor="#00B5C5" />
              <stop offset="100%" stopColor="#69E8F0" />
            </linearGradient>
          </defs>

          {/* Top-Left Sweeping Cyan Wave */}
          <path d="M0,0 L215,0 C145,105 72,190 0,280 Z" fill="url(#amanEdgeTopLeft)" opacity="0.90" />
          <path d="M0,0 L290,0 C195,135 102,240 0,360 Z" fill="#00B5C5" opacity="0.22" />

          {/* Top-Right Layered Blue-Cyan Curved Ribbons Behind Login Card */}
          <path d="M1080,0 L1440,0 L1440,560 C1340,365 1230,170 1080,0 Z" fill="#008CB8" opacity="0.50" />
          <path d="M1220,0 L1440,0 L1440,425 C1372,265 1304,122 1220,0 Z" fill="url(#amanEdgeTopRight)" opacity="0.90" />

          {/* Bottom-Right Sweeping Cyan Wave framing the Login Card */}
          <path
            d="M490,900 C800,848 1150,740 1440,475 L1440,900 Z"
            fill="url(#amanEdgeBottomRight)"
            opacity="0.94"
          />
          <path
            d="M665,900 C930,842 1210,756 1440,580 L1440,900 Z"
            fill="#69E8F0"
            opacity="0.38"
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
          className="flex items-center gap-2 px-3 py-1.5 rounded-full bg-[#002B4D]/70 hover:bg-[#003B64]/90 backdrop-blur-md border border-white/22 hover:border-[#69E8F0]/65 text-white text-xs font-semibold transition-all duration-150 cursor-pointer shadow-md"
        >
          {isEn ? <EnglandFlagSvg /> : <SaudiFlagSvg />}
          <span className="whitespace-nowrap">{isEn ? 'English' : 'العربية'}</span>
          <ChevronDown
            className={`w-3.5 h-3.5 text-white/75 transition-transform duration-150 ${
              showLangDropdown ? 'rotate-180 text-[#00D5E5]' : ''
            }`}
          />
        </button>

        <div
          role="listbox"
          aria-label={isEn ? 'Available languages' : 'اللغات المتاحة'}
          className={`absolute left-0 top-full mt-2 w-44 rounded-2xl bg-[#002544]/96 backdrop-blur-xl border border-white/15 shadow-[0_20px_50px_rgba(0,12,24,0.65)] p-1.5 origin-top-left transition-all duration-150 ${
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
                ? 'bg-[#00B5C5]/25 text-white border border-[#00B5C5]/45'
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
                ? 'bg-[#00B5C5]/25 text-white border border-[#00B5C5]/45'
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

      {/* Main Split-Screen 16:9 Composition: Left 60% Branding & Laptop | Right 40% White Login Card */}
      <main
        dir="ltr"
        className="w-full max-w-[1440px] mx-auto px-5 sm:px-8 lg:px-12 pt-12 lg:pt-7 pb-3 flex-1 flex items-center relative z-10"
      >
        <div className="w-full grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-6 items-center">
          <MainHeroSection
            systemName={systemName}
            isEn={isEn}
            direction={direction}
          />

          <LoginCard
            systemName={systemName}
            isEn={isEn}
            direction={direction}
            identifier={identifier}
            onIdentifierChange={(val) => {
              setIdentifier(val);
              if (notice) setNotice(null);
            }}
            password={password}
            onPasswordChange={(val) => {
              setPassword(val);
              if (notice) setNotice(null);
            }}
            showPassword={showPassword}
            onToggleShowPassword={() => setShowPassword((prev) => !prev)}
            rememberMe={rememberMe}
            onRememberMeChange={(checked) => {
              setRememberMe(checked);
              persistRememberChoice(checked, identifier);
            }}
            isLoading={isLoading}
            isMsLoading={isMsLoading}
            notice={notice}
            onSubmit={handleSubmit}
            onMicrosoftSignIn={handleMicrosoftSignIn}
            onForgotPassword={() => {
              setForgotIdentifier(identifier.trim());
              setForgotFeedback(null);
              setShowForgotModal(true);
            }}
            onContactAdmin={() => setShowContactAdminModal(true)}
          />
        </div>
      </main>

      {/* Bottom Full-Width Curved Dark Navy Corporate Features Bar */}
      <FooterFeatures
        isEn={isEn}
        direction={direction}
        onOpenCustomerPortal={onOpenCustomerPortal}
        onFocusLogin={() => document.getElementById('tool-login-identifier')?.focus()}
      />

      {/* Forgot Password Modal */}
      {showForgotModal && (
        <div
          dir={direction}
          className="fixed inset-0 z-50 bg-[#00182B]/75 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setShowForgotModal(false)}
        >
          <div
            className="w-full max-w-md bg-white rounded-2xl shadow-2xl border border-[#DCE7F2] p-6 text-[#07365A]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-lg font-bold text-[#07365A]">
                {isEn ? 'Password Recovery Request' : 'طلب استعادة كلمة المرور'}
              </h3>
              <button
                type="button"
                onClick={() => setShowForgotModal(false)}
                aria-label={isEn ? 'Close' : 'إغلاق'}
                className="p-1.5 rounded-lg text-slate-400 hover:text-[#07365A] hover:bg-[#F5F8FC] transition cursor-pointer"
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
                className="w-full rounded-xl border border-[#D4E1EE] bg-[#F5F8FC] px-4 py-2.5 text-sm text-[#07365A] focus:bg-white focus:border-[#00B5C5] focus:outline-none focus:ring-4 focus:ring-[#00D5E5]/15"
              />
              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowForgotModal(false)}
                  className="px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold text-slate-600 hover:bg-[#F5F8FC] transition cursor-pointer"
                >
                  {isEn ? 'Cancel' : 'إلغاء'}
                </button>
                <button
                  type="submit"
                  disabled={forgotSubmitting}
                  className="px-4 py-2 rounded-xl text-xs sm:text-sm font-bold text-white flex items-center gap-2 cursor-pointer disabled:opacity-60 transition shadow-[0_8px_18px_-6px_rgba(0,118,214,0.45)]"
                  style={{
                    background:
                      'linear-gradient(90deg, #00D5E5 0%, #00B5C5 32%, #00518A 100%)',
                  }}
                >
                  {forgotSubmitting ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Send className="w-4 h-4" />
                  )}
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
          className="fixed inset-0 z-50 bg-[#00182B]/75 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setShowContactAdminModal(false)}
        >
          <div
            className="w-full max-w-md bg-white rounded-2xl shadow-2xl border border-[#DCE7F2] p-6 text-[#07365A]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-lg font-bold text-[#07365A]">
                {isEn ? 'System Administrators' : 'التواصل مع مسؤول النظام'}
              </h3>
              <button
                type="button"
                onClick={() => setShowContactAdminModal(false)}
                aria-label={isEn ? 'Close' : 'إغلاق'}
                className="p-1.5 rounded-lg text-slate-400 hover:text-[#07365A] hover:bg-[#F5F8FC] transition cursor-pointer"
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
                    className="p-3 rounded-xl border border-[#DCE7F2] bg-[#F5F8FC] flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-[#07365A] truncate">{admin.name}</p>
                      <p className="text-xs text-slate-500 truncate">{admin.department}</p>
                    </div>
                    {admin.email && (
                      <a
                        href={`mailto:${admin.email}?subject=${encodeURIComponent('AMAN TOOL Account Access Request')}`}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#00B5C5]/12 hover:bg-[#00B5C5]/20 text-[#00518A] text-xs font-bold shrink-0 transition"
                      >
                        <Mail className="w-3.5 h-3.5" />
                        <span>{isEn ? 'Email' : 'مراسلة'}</span>
                      </a>
                    )}
                  </div>
                ))
              ) : (
                <div className="p-3 rounded-xl border border-[#DCE7F2] bg-[#F5F8FC] text-xs text-slate-600">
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
                className="px-4 py-2 rounded-xl bg-[#003B64] text-white text-xs sm:text-sm font-bold hover:bg-[#00518A] transition cursor-pointer"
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

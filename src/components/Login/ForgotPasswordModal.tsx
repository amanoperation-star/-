import React, { useState, useEffect } from 'react';
import {
  X,
  KeyRound,
  User,
  Phone,
  FileText,
  Send,
  Loader2,
  CheckCircle2,
  AlertCircle,
  Copy,
  Check,
  ShieldCheck,
  MessageCircle,
  Headphones,
} from 'lucide-react';
import { recordRateLimitHit, isRateLimitResponse } from '../../utils/authSession';

interface ForgotPasswordModalProps {
  isOpen: boolean;
  onClose: () => void;
  onOpenContactAdmin: () => void;
  initialIdentifier: string;
  systemName: string;
  isEn: boolean;
  direction: 'rtl' | 'ltr';
}

type ResetChannel = 'both' | 'admin_panel';

const QUICK_REASONS_AR = [
  'نسيت كلمة المرور',
  'الحساب مقفل بعد محاولات خاطئة',
  'طلب كلمة مرور لمستخدم جديد',
];

const QUICK_REASONS_EN = [
  'Forgot password',
  'Account locked after failed attempts',
  'Initial password for new account',
];

export const ForgotPasswordModal: React.FC<ForgotPasswordModalProps> = ({
  isOpen,
  onClose,
  onOpenContactAdmin,
  initialIdentifier,
  systemName,
  isEn,
  direction,
}) => {
  const [identifier, setIdentifier] = useState(initialIdentifier);
  const [contactInfo, setContactInfo] = useState('');
  const [reason, setReason] = useState('');
  const [channel, setChannel] = useState<ResetChannel>('both');
  const [submitting, setSubmitting] = useState(false);
  const [errorText, setErrorText] = useState<string | null>(null);
  const [successInfo, setSuccessInfo] = useState<{
    refCode: string;
    message: string;
    whatsappAvailable: boolean;
  } | null>(null);
  const [copiedRef, setCopiedRef] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setIdentifier(initialIdentifier);
      setContactInfo('');
      setReason('');
      setChannel('both');
      setErrorText(null);
      setSuccessInfo(null);
      setCopiedRef(false);
    }
  }, [isOpen, initialIdentifier]);

  if (!isOpen) return null;

  const quickReasons = isEn ? QUICK_REASONS_EN : QUICK_REASONS_AR;

  const handleCopyRef = async () => {
    if (!successInfo?.refCode) return;
    try {
      await navigator.clipboard.writeText(successInfo.refCode);
      setCopiedRef(true);
      setTimeout(() => setCopiedRef(false), 1800);
    } catch {
      setCopiedRef(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorText(null);

    const cleanId = identifier.trim();
    if (!cleanId) {
      setErrorText(
        isEn
          ? 'Please enter your username or email address.'
          : 'يرجى إدخال اسم المستخدم أو البريد الإلكتروني.'
      );
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch('/api/auth/forgot-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          identifier: cleanId,
          contactInfo: contactInfo.trim(),
          reason: reason.trim(),
          channel,
        }),
      });

      const contentType = res.headers.get('content-type') || '';
      const data = contentType.includes('application/json')
        ? await res.json().catch(() => null)
        : null;

      if (isRateLimitResponse(res) || res.status === 429) {
        recordRateLimitHit(res.headers.get('Retry-After'));
        setErrorText(
          data?.error ||
            (isEn
              ? 'Too many requests in a short time. Please wait a few minutes and try again.'
              : 'تم إرسال عدة طلبات متتالية، يرجى الانتظار قليلاً ثم المحاولة مجدداً.')
        );
        return;
      }

      if (!res.ok) {
        if (res.status === 400 && data?.error) {
          setErrorText(data.error);
          return;
        }
        if (res.status >= 500) {
          setErrorText(
            data?.error ||
              (isEn
                ? 'The server could not process your request right now. Please try again shortly.'
                : 'تعذر تسجيل الطلب حالياً على الخادم. يرجى المحاولة مرة أخرى بعد قليل.')
          );
          return;
        }
        setErrorText(
          data?.error ||
            (isEn
              ? 'Unable to submit the request right now. Please contact a system administrator.'
              : 'تعذر إرسال الطلب حالياً. يرجى التواصل مع مسؤول النظام مباشرة.')
        );
        return;
      }

      setSuccessInfo({
        refCode: typeof data?.refCode === 'string' && data.refCode ? data.refCode : `RST-${Date.now().toString().slice(-4)}`,
        message:
          isEn
            ? 'Your password recovery request has been logged and sent to the System Administrators for review.'
            : data?.message ||
              'تم تسجيل طلب استعادة كلمة المرور بنجاح وإبلاغ مسؤولي النظام لمراجعته وتحديث بياناتك.',
        whatsappAvailable: Boolean(data?.whatsappAvailable),
      });
    } catch {
      setErrorText(
        isEn
          ? 'Network error: Unable to reach the server. Please check your connection and try again.'
          : 'خطأ في الشبكة: تعذر الوصول إلى الخادم. يرجى التأكد من الاتصال ثم المحاولة مجدداً.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      dir={direction}
      role="dialog"
      aria-modal="true"
      aria-labelledby="forgot-pwd-title"
      className="fixed inset-0 z-50 bg-[#00182B]/78 backdrop-blur-sm flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-[472px] bg-white rounded-[26px] shadow-[0_32px_72px_-12px_rgba(0,18,36,0.72),0_0_40px_rgba(0,213,229,0.20)] ring-1 ring-[#69E8F0]/35 overflow-hidden relative text-[#07365A]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top-Right Sweeping Cyan Corner Accent */}
        <svg
          aria-hidden="true"
          viewBox="0 0 180 180"
          className="pointer-events-none absolute top-0 right-0 w-24 h-24 sm:w-28 sm:h-28"
        >
          <defs>
            <linearGradient id="amanForgotCorner" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#00B5C5" />
              <stop offset="60%" stopColor="#00D5E5" />
              <stop offset="100%" stopColor="#69E8F0" />
            </linearGradient>
          </defs>
          <path d="M28,0 L180,0 L180,152 C142,84 102,38 28,0 Z" fill="url(#amanForgotCorner)" opacity="0.22" />
        </svg>

        <div className="p-6 sm:p-7 relative z-10">
          {/* Header */}
          <div className="flex items-start justify-between gap-3 mb-4">
            <div className="flex items-center gap-3">
              <div
                className="w-11 h-11 rounded-2xl flex items-center justify-center text-white shadow-[0_10px_22px_-6px_rgba(0,118,214,0.48)] shrink-0"
                style={{
                  background: 'linear-gradient(135deg, #00D5E5 0%, #0077C8 62%, #003B64 100%)',
                }}
              >
                <KeyRound className="w-5 h-5" />
              </div>
              <div>
                <h3 id="forgot-pwd-title" className="text-lg font-black text-[#07365A] leading-tight">
                  {isEn ? 'Password Recovery Request' : 'طلب استعادة كلمة المرور'}
                </h3>
                <p className="text-xs text-slate-500 mt-0.5 font-medium">
                  {isEn
                    ? `Send a verified reset request to ${systemName} admins`
                    : `إرسال طلب موثّق إلى مسؤولي نظام ${systemName}`}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label={isEn ? 'Close' : 'إغلاق'}
              className="p-1.5 rounded-xl text-slate-400 hover:text-[#07365A] hover:bg-[#F1F6FB] transition cursor-pointer shrink-0"
            >
              <X className="w-4.5 h-4.5" />
            </button>
          </div>

          {successInfo ? (
            /* Rich Success State */
            <div className="space-y-4 pt-1">
              <div className="rounded-2xl bg-emerald-50/90 border border-emerald-200 p-4 text-center">
                <div className="w-12 h-12 rounded-full bg-emerald-100 text-emerald-600 mx-auto flex items-center justify-center mb-2.5">
                  <CheckCircle2 className="w-6 h-6" />
                </div>
                <p className="text-sm font-extrabold text-emerald-900">
                  {isEn ? 'Request Submitted Successfully' : 'تم إرسال طلب الاستعادة بنجاح'}
                </p>
                <p className="text-xs text-emerald-800/85 mt-1 leading-relaxed">
                  {successInfo.message}
                </p>

                {/* Tracking Ref Code */}
                <div className="mt-3.5 inline-flex items-center gap-2 bg-white border border-emerald-200 rounded-xl px-3.5 py-2 shadow-2xs">
                  <span className="text-[11px] font-semibold text-slate-500">
                    {isEn ? 'Reference ID:' : 'رقم المتابعة:'}
                  </span>
                  <span className="font-mono font-black text-sm text-[#003B64] tracking-wider" dir="ltr">
                    {successInfo.refCode}
                  </span>
                  <button
                    type="button"
                    onClick={handleCopyRef}
                    className="p-1 rounded-lg text-[#0066CC] hover:bg-sky-50 transition cursor-pointer"
                    title={isEn ? 'Copy reference ID' : 'نسخ رقم المتابعة'}
                  >
                    {copiedRef ? (
                      <Check className="w-3.5 h-3.5 text-emerald-600" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                  </button>
                </div>

                {channel === 'both' && (
                  <p className="mt-2.5 text-[11px] font-semibold text-emerald-700">
                    {successInfo.whatsappAvailable
                      ? isEn
                        ? 'Alert queued for Admin panel & WhatsApp.'
                        : 'تم إرسال التنبيه للوحة المسؤول وتجهيز إشعار واتساب.'
                      : isEn
                      ? 'Logged in Admin panel (WhatsApp bridge is currently offline).'
                      : 'تم تسجيل الطلب في لوحة المسؤول (واتساب غير متصل حالياً).'}
                  </p>
                )}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenContactAdmin();
                  }}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold text-[#0066CC] bg-sky-50 hover:bg-sky-100 border border-sky-200 transition cursor-pointer"
                >
                  <Headphones className="w-3.5 h-3.5" />
                  <span>{isEn ? 'Contact Admin Directly' : 'التواصل المباشر مع المسؤول'}</span>
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  className="px-5 py-2 rounded-xl text-xs sm:text-sm font-bold text-white cursor-pointer transition shadow-[0_8px_18px_-6px_rgba(0,118,214,0.45)]"
                  style={{
                    background: 'linear-gradient(90deg, #00D5E5 0%, #00B5C5 30%, #00518A 100%)',
                  }}
                >
                  {isEn ? 'Back to Sign In' : 'العودة لتسجيل الدخول'}
                </button>
              </div>
            </div>
          ) : (
            /* Form State */
            <form onSubmit={handleSubmit} noValidate className="space-y-3.5">
              {errorText && (
                <div
                  role="alert"
                  className="p-3 rounded-xl text-xs font-semibold border bg-rose-50 border-rose-200 text-rose-700 flex items-start gap-2 leading-relaxed"
                >
                  <AlertCircle className="w-4 h-4 shrink-0 text-rose-600 mt-0.5" />
                  <span>{errorText}</span>
                </div>
              )}

              {/* Identifier */}
              <div>
                <label
                  htmlFor="forgot-pwd-identifier"
                  className="block text-xs font-bold text-[#07365A] mb-1.5"
                >
                  {isEn ? 'Username or Email Address' : 'اسم المستخدم أو البريد الإلكتروني'}{' '}
                  <span className="text-rose-500">*</span>
                </label>
                <div className="flex items-center rounded-xl border border-[#D4E1EE] bg-[#F5F8FC] focus-within:bg-white focus-within:border-[#00B5C5] focus-within:ring-4 focus-within:ring-[#00D5E5]/15 transition-all overflow-hidden">
                  <div
                    className={`px-3 py-2.5 text-[#00518A] border-[#D4E1EE] flex items-center justify-center shrink-0 ${
                      isEn ? 'border-r' : 'border-l'
                    }`}
                  >
                    <User className="w-4 h-4" />
                  </div>
                  <input
                    id="forgot-pwd-identifier"
                    type="text"
                    dir="ltr"
                    value={identifier}
                    onChange={(e) => {
                      setIdentifier(e.target.value);
                      if (errorText) setErrorText(null);
                    }}
                    placeholder={isEn ? 'e.g. ahmed.ali or email@company.com' : 'مثال: admin أو ahmed@company.com'}
                    className={`w-full bg-transparent px-3 py-2.5 text-sm text-[#07365A] placeholder:text-[#07365A]/40 placeholder:font-normal focus:outline-none font-semibold ${
                      isEn ? 'text-left' : 'text-right'
                    }`}
                  />
                </div>
              </div>

              {/* Contact Info */}
              <div>
                <label
                  htmlFor="forgot-pwd-contact"
                  className="block text-xs font-bold text-[#07365A] mb-1.5"
                >
                  {isEn ? 'Phone / WhatsApp for callback' : 'رقم الموبايل / واتساب للتواصل معك'}{' '}
                  <span className="text-slate-400 font-medium">
                    ({isEn ? 'Optional' : 'اختياري'})
                  </span>
                </label>
                <div className="flex items-center rounded-xl border border-[#D4E1EE] bg-[#F5F8FC] focus-within:bg-white focus-within:border-[#00B5C5] focus-within:ring-4 focus-within:ring-[#00D5E5]/15 transition-all overflow-hidden">
                  <div
                    className={`px-3 py-2.5 text-[#00518A] border-[#D4E1EE] flex items-center justify-center shrink-0 ${
                      isEn ? 'border-r' : 'border-l'
                    }`}
                  >
                    <Phone className="w-4 h-4" />
                  </div>
                  <input
                    id="forgot-pwd-contact"
                    type="text"
                    dir="ltr"
                    value={contactInfo}
                    onChange={(e) => setContactInfo(e.target.value)}
                    placeholder={isEn ? 'e.g. +20 100 000 0000' : '010xxxxxxxx أو بريد بديل'}
                    className={`w-full bg-transparent px-3 py-2.5 text-sm text-[#07365A] placeholder:text-[#07365A]/40 placeholder:font-normal focus:outline-none font-medium ${
                      isEn ? 'text-left' : 'text-right'
                    }`}
                  />
                </div>
              </div>

              {/* Reason / Quick Chips */}
              <div>
                <label
                  htmlFor="forgot-pwd-reason"
                  className="block text-xs font-bold text-[#07365A] mb-1.5"
                >
                  {isEn ? 'Reason / Note' : 'سبب الطلب / ملاحظة سريعة'}{' '}
                  <span className="text-slate-400 font-medium">
                    ({isEn ? 'Optional' : 'اختياري'})
                  </span>
                </label>
                <div className="flex flex-wrap gap-1.5 mb-2">
                  {quickReasons.map((chip) => {
                    const active = reason === chip;
                    return (
                      <button
                        key={chip}
                        type="button"
                        onClick={() => setReason(active ? '' : chip)}
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition cursor-pointer ${
                          active
                            ? 'bg-[#00B5C5]/15 border-[#00B5C5] text-[#003B64]'
                            : 'bg-[#F5F8FC] border-[#DCE7F2] text-slate-600 hover:border-[#00B5C5]/50 hover:text-[#003B64]'
                        }`}
                      >
                        {chip}
                      </button>
                    );
                  })}
                </div>
                <div className="flex items-start rounded-xl border border-[#D4E1EE] bg-[#F5F8FC] focus-within:bg-white focus-within:border-[#00B5C5] focus-within:ring-4 focus-within:ring-[#00D5E5]/15 transition-all overflow-hidden">
                  <div
                    className={`px-3 pt-2.5 text-[#00518A] flex items-center justify-center shrink-0`}
                  >
                    <FileText className="w-4 h-4" />
                  </div>
                  <textarea
                    id="forgot-pwd-reason"
                    rows={2}
                    maxLength={300}
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                    placeholder={
                      isEn
                        ? 'Any extra details to help the admin verify your request...'
                        : 'اكتب أي تفاصيل تساعد مسؤول النظام على مراجعة طلبك بسرعة...'
                    }
                    className="w-full bg-transparent px-2 py-2 text-xs sm:text-sm text-[#07365A] placeholder:text-[#07365A]/40 focus:outline-none resize-none"
                  />
                </div>
              </div>

              {/* Delivery Channel Selector */}
              <div>
                <p className="text-xs font-bold text-[#07365A] mb-1.5">
                  {isEn ? 'Notification method' : 'طريقة إبلاغ المسؤول'}
                </p>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setChannel('both')}
                    className={`flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl border text-xs font-bold transition cursor-pointer ${
                      channel === 'both'
                        ? 'bg-[#003B64] text-white border-[#003B64] shadow-sm'
                        : 'bg-[#F5F8FC] text-slate-600 border-[#DCE7F2] hover:border-[#00B5C5]/60'
                    }`}
                  >
                    <MessageCircle className={`w-3.5 h-3.5 ${channel === 'both' ? 'text-[#00D5E5]' : 'text-emerald-600'}`} />
                    <span>{isEn ? 'Panel + WhatsApp' : 'لوحة المسؤول + واتساب'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setChannel('admin_panel')}
                    className={`flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl border text-xs font-bold transition cursor-pointer ${
                      channel === 'admin_panel'
                        ? 'bg-[#003B64] text-white border-[#003B64] shadow-sm'
                        : 'bg-[#F5F8FC] text-slate-600 border-[#DCE7F2] hover:border-[#00B5C5]/60'
                    }`}
                  >
                    <ShieldCheck className={`w-3.5 h-3.5 ${channel === 'admin_panel' ? 'text-[#00D5E5]' : 'text-[#0066CC]'}`} />
                    <span>{isEn ? 'Admin Panel Only' : 'لوحة المسؤول فقط'}</span>
                  </button>
                </div>
              </div>

              {/* Footer Actions */}
              <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#E6EEF6]">
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenContactAdmin();
                  }}
                  className="text-[11px] sm:text-xs font-bold text-[#0066CC] hover:text-[#003B64] hover:underline underline-offset-4 cursor-pointer"
                >
                  {isEn ? 'Direct admin contact' : 'تواصل مباشر مع المسؤول'}
                </button>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={onClose}
                    className="px-3.5 py-2 rounded-xl text-xs sm:text-sm font-semibold text-slate-600 hover:bg-[#F1F6FB] transition cursor-pointer"
                  >
                    {isEn ? 'Cancel' : 'إلغاء'}
                  </button>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="px-4 py-2 rounded-xl text-xs sm:text-sm font-bold text-white flex items-center gap-2 cursor-pointer disabled:opacity-60 transition shadow-[0_10px_22px_-6px_rgba(0,118,214,0.50)] hover:-translate-y-0.5 active:translate-y-0"
                    style={{
                      background: 'linear-gradient(90deg, #00D5E5 0%, #00B5C5 30%, #00518A 100%)',
                    }}
                  >
                    {submitting ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <Send className="w-4 h-4" />
                    )}
                    <span>{isEn ? 'Send Request' : 'إرسال الطلب للمسؤول'}</span>
                  </button>
                </div>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};

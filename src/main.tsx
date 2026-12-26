// Suppress Vite dev client WebSocket errors per AI Studio environment constraints
if (typeof window !== "undefined") {
  window.addEventListener("unhandledrejection", (event) => {
    const reason = event.reason;
    const msg = (reason && (reason.stack || reason.message || String(reason))) || "";
    if (
      msg.includes("@vite/client") ||
      msg.includes("createWebSocketModuleRunnerTransport") ||
      msg.includes("WebSocket closed without opened") ||
      msg.includes("WebSocket") ||
      msg.includes("vite")
    ) {
      event.stopImmediatePropagation();
      event.preventDefault();
    }
  }, true);

  window.addEventListener("error", (event) => {
    const msg = event.message || "";
    const src = event.filename || "";
    const stack = (event.error && event.error.stack) || "";
    if (
      src.includes("@vite/client") ||
      msg.includes("createWebSocketModuleRunnerTransport") ||
      msg.includes("WebSocket closed without opened") ||
      msg.includes("WebSocket") ||
      stack.includes("@vite/client") ||
      stack.includes("createWebSocketModuleRunnerTransport")
    ) {
      event.stopImmediatePropagation();
      event.preventDefault();
    }
  }, true);
}

import React, { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import './index.css';
import { LanguageProvider } from './context/LanguageContext';

class AppErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { hasError: boolean; errorMsg: string }
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, errorMsg: '' };
  }

  static getDerivedStateFromError(error: unknown) {
    return {
      hasError: true,
      errorMsg: error instanceof Error ? error.message : String(error || 'Unexpected error'),
    };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div
          dir="rtl"
          className="min-h-screen bg-[#041E30] text-white flex items-center justify-center p-6 font-['Cairo',sans-serif]"
        >
          <div className="max-w-md w-full rounded-2xl bg-[#07334F] border border-cyan-400/35 p-6 text-center space-y-4 shadow-2xl">
            <h1 className="text-lg font-extrabold text-cyan-300">تعذر عرض الصفحة مؤقتاً</h1>
            <p className="text-xs text-slate-200 leading-relaxed">
              حدث خطأ غير متوقع في الجلسة المحلية. يمكنك إعادة تحميل الصفحة أو مسح الجلسة المؤقتة والبدء من جديد.
            </p>
            {this.state.errorMsg && (
              <p className="text-[11px] font-mono text-rose-200 bg-slate-950/50 rounded-xl p-2.5 break-all">
                {this.state.errorMsg}
              </p>
            )}
            <div className="flex items-center justify-center gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="px-4 py-2 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 text-xs font-bold cursor-pointer transition"
              >
                إعادة تحميل
              </button>
              <button
                type="button"
                onClick={() => {
                  try {
                    sessionStorage.clear();
                  } catch {}
                  window.location.reload();
                }}
                className="px-4 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-bold cursor-pointer transition"
              >
                إعادة ضبط الجلسة
              </button>
            </div>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <AppErrorBoundary>
      <LanguageProvider>
        <App />
      </LanguageProvider>
    </AppErrorBoundary>
  </StrictMode>,
);

export type ToastType = 'info' | 'success' | 'warning' | 'error';

export interface ToastItem {
  id: string;
  message: string;
  type: ToastType;
}

type ToastListener = (items: ToastItem[]) => void;

let currentToasts: ToastItem[] = [];
const listeners = new Set<ToastListener>();

const emit = () => {
  const snapshot = [...currentToasts];
  listeners.forEach((fn) => fn(snapshot));
};

export const dismissToast = (id: string) => {
  currentToasts = currentToasts.filter((t) => t.id !== id);
  emit();
};

const inferType = (message: string): ToastType => {
  if (message.includes('✅') || message.includes('بنجاح') || message.includes('تم حفظ')) {
    return 'success';
  }
  if (message.includes('تعذر') || message.includes('خطأ') || message.includes('فشل') || message.includes('يتجاوز')) {
    return 'error';
  }
  if (message.includes('يرجى') || message.includes('الرجاء') || message.includes('يجب') || message.includes('تنبيه') || message.includes('مسبقاً') || message.includes('لا توجد')) {
    return 'warning';
  }
  return 'info';
};

export const showToast = (message: string, type?: ToastType, durationMs = 4200) => {
  const cleanMsg = String(message || '').trim();
  if (!cleanMsg) return;
  const resolvedType = type || inferType(cleanMsg);
  const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  const item: ToastItem = { id, message: cleanMsg, type: resolvedType };
  currentToasts = [item, ...currentToasts].slice(0, 4);
  emit();

  if (durationMs > 0) {
    window.setTimeout(() => {
      dismissToast(id);
    }, durationMs);
  }
};

export const subscribeToasts = (listener: ToastListener): (() => void) => {
  listeners.add(listener);
  listener([...currentToasts]);
  return () => {
    listeners.delete(listener);
  };
};

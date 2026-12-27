import { createClient } from '@supabase/supabase-js';

const STORAGE_KEY = 'ENTERPRISE_ISSUE_TRACKER_PRO_V9';
export const DEFAULT_SUPABASE_PROJECT_URL = 'https://jdwgkaxhmuywetnpdhqt.supabase.co';
export const DEFAULT_SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_5WAZhnB_h-tAZrzT56rhgQ_WeANxqJD';

let supabaseUrl = import.meta.env.VITE_SUPABASE_URL || DEFAULT_SUPABASE_PROJECT_URL;
let supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY || DEFAULT_SUPABASE_PUBLISHABLE_KEY;

try {
  const saved = localStorage.getItem(STORAGE_KEY + '_SUPABASE');
  if (saved) {
    const parsed = JSON.parse(saved);
    if (parsed.url && parsed.url.includes('supabase.co') && parsed.key) {
      supabaseUrl = parsed.url;
      supabaseAnonKey = parsed.key;
    }
  }
} catch (e) {
  console.warn('[SupabaseClient] Error reading config from localStorage:', e);
}

const UNREACHABLE_COOLDOWN_MS = 30_000;
const unreachableSupabaseUrls = new Map<string, number>();

export const getActiveSupabaseUrl = (): string => supabaseUrl.trim().replace(/\/+$/, '');

export const isSupabaseNetworkError = (err: any): boolean => {
  if (!err) return false;
  const text = `${err?.message || ''} ${err?.details || ''} ${err?.cause?.code || ''} ${String(err)}`.toLowerCase();
  return (
    text.includes('networkerror') ||
    text.includes('failed to fetch') ||
    text.includes('fetch failed') ||
    text.includes('enotfound') ||
    text.includes('econnrefused') ||
    text.includes('etimedout') ||
    text.includes('load failed') ||
    text.includes('network request failed')
  );
};

export const isSupabaseUrlReachable = (url?: string): boolean => {
  const target = (url || supabaseUrl || '').trim().replace(/\/+$/, '');
  if (!target || !target.startsWith('https://')) return false;
  const failedAt = unreachableSupabaseUrls.get(target);
  if (failedAt === undefined) return true;
  if (Date.now() - failedAt >= UNREACHABLE_COOLDOWN_MS) {
    unreachableSupabaseUrls.delete(target);
    return true;
  }
  return false;
};

export const markSupabaseUrlUnreachable = (url?: string): void => {
  const target = (url || supabaseUrl || '').trim().replace(/\/+$/, '');
  if (target) {
    unreachableSupabaseUrls.set(target, Date.now());
  }
};

export const resetSupabaseReachability = (url?: string): void => {
  if (url) {
    unreachableSupabaseUrls.delete(url.trim().replace(/\/+$/, ''));
  } else {
    unreachableSupabaseUrls.clear();
  }
};

export const supabase = createClient(supabaseUrl.trim(), supabaseAnonKey.trim());

export const testSupabaseConnection = async (
  url: string,
  key: string
): Promise<{ success: boolean; message: string }> => {
  const cleanUrl = url.trim().replace(/\/+$/, '');
  resetSupabaseReachability(cleanUrl);
  try {
    const testClient = createClient(cleanUrl, key.trim());
    const { error } = await testClient.from('issues').select('id').limit(1);
    
    if (error) {
      if (isSupabaseNetworkError(error)) {
        markSupabaseUrlUnreachable(cleanUrl);
        return {
          success: false,
          message: 'تعذر الوصول إلى خادم Supabase (DNS/Network). يعمل النظام حالياً بقاعدة البيانات المحلية المدمجة بنجاح.',
        };
      }
      if (
        error.code === '42P01' ||
        error.code === 'PGRST116' ||
        error.code === 'PGRST204' ||
        error.message?.toLowerCase().includes('does not exist') ||
        error.message?.includes('relation "issues" does not exist')
      ) {
        return {
          success: true,
          message: 'تم التحقق من الـ Publishable API Key وحفظه مركزياً بنجاح! 🟢 (ملاحظة: الجداول السحابية لم تُنشأ بعد، يرجى نسخ كود SQL الشامل من الزر بالأسفل وتشغيله في Supabase SQL Editor لحفظ التذاكر واليوزرات والإعدادات).',
        };
      }

      return {
        success: false,
        message: `فشل التحقق من المفتاح: ${error.message} (رمز الخطأ: ${error.code || 'عام'})`,
      };
    }

    return {
      success: true,
      message: 'الاتصال سليم 100%! تم التحقق من مشروع Supabase وحفظ بيانات الربط مركزياً لكافة المتصفحات والأجهزة 🟢',
    };
  } catch (err: any) {
    if (isSupabaseNetworkError(err)) {
      markSupabaseUrlUnreachable(cleanUrl);
    }
    return {
      success: false,
      message: `تعذر الاتصال بـ Supabase: ${err?.message || 'تأكد من صحة الرابط ومفتاح الـ API'}`
    };
  }
};

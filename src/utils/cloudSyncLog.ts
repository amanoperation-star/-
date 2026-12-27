import { supabase, isSupabaseUrlReachable, isSupabaseNetworkError, markSupabaseUrlUnreachable } from './supabaseClient';

export interface CloudSyncLogEntry {
  id: string;
  timestamp: string;
  target: string;
  action: string;
  status: 'ok' | 'error';
  message: string;
}

const SYNC_LOG_KEY = 'ENTERPRISE_CLOUD_SYNC_LOG_V1';
const MAX_SYNC_LOG_ENTRIES = 40;

type SyncLogListener = (entries: CloudSyncLogEntry[]) => void;
const listeners = new Set<SyncLogListener>();

const readEntries = (): CloudSyncLogEntry[] => {
  try {
    const raw = localStorage.getItem(SYNC_LOG_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.slice(0, MAX_SYNC_LOG_ENTRIES) : [];
  } catch {
    return [];
  }
};

let memoryEntries: CloudSyncLogEntry[] = typeof window !== 'undefined' ? readEntries() : [];

const persistAndNotify = () => {
  try {
    localStorage.setItem(SYNC_LOG_KEY, JSON.stringify(memoryEntries));
  } catch {}
  const snapshot = [...memoryEntries];
  listeners.forEach((cb) => {
    try {
      cb(snapshot);
    } catch {}
  });
};

export const getCloudSyncLogs = (): CloudSyncLogEntry[] => [...memoryEntries];

export const recordCloudSyncEvent = (entry: Omit<CloudSyncLogEntry, 'id' | 'timestamp'>): void => {
  const now = new Date().toLocaleTimeString('ar-EG', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
  const next: CloudSyncLogEntry = {
    id: `sync-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    timestamp: now,
    ...entry,
  };
  memoryEntries = [next, ...memoryEntries].slice(0, MAX_SYNC_LOG_ENTRIES);
  persistAndNotify();
};

export const clearCloudSyncLogs = (): void => {
  memoryEntries = [];
  persistAndNotify();
};

export const subscribeCloudSyncLogs = (cb: SyncLogListener): (() => void) => {
  listeners.add(cb);
  cb([...memoryEntries]);
  return () => {
    listeners.delete(cb);
  };
};

export const isMissingTableError = (err: any): boolean => {
  if (!err) return false;
  const code = String(err.code || '').toUpperCase();
  const msg = String(err.message || err.details || '').toLowerCase();
  return (
    code === '42P01' ||
    code === 'PGRST205' ||
    msg.includes('does not exist') ||
    msg.includes('could not find the table') ||
    msg.includes('relation ') && msg.includes('not exist')
  );
};

const STORAGE_BUCKET = 'issue-attachments';

const sanitizeFileName = (name: string): string =>
  name
    .replace(/[^a-zA-Z0-9._-]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 80) || 'file';

/**
 * Uploads an attachment to Supabase Storage bucket `issue-attachments` when available,
 * returning its public URL. Falls back safely to null if the bucket isn't configured or unreachable.
 */
export const uploadAttachmentToSupabaseStorage = async (
  file: File,
  folder = 'tickets'
): Promise<{ url: string; storagePath: string } | null> => {
  if (!file || !isSupabaseUrlReachable()) return null;
  try {
    const safeFolder = sanitizeFileName(folder) || 'tickets';
    const uniqueName = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}-${sanitizeFileName(file.name)}`;
    const storagePath = `${safeFolder}/${uniqueName}`;

    const { error: uploadError } = await supabase.storage
      .from(STORAGE_BUCKET)
      .upload(storagePath, file, {
        cacheControl: '3600',
        upsert: false,
        contentType: file.type || undefined,
      });

    if (uploadError) {
      if (isSupabaseNetworkError(uploadError)) {
        markSupabaseUrlUnreachable();
      }
      recordCloudSyncEvent({
        target: 'Storage',
        action: `رفع مرفق (${file.name})`,
        status: 'error',
        message: uploadError.message || 'تأكد من إنشاء bucket باسم issue-attachments في Supabase Storage',
      });
      return null;
    }

    const { data } = supabase.storage.from(STORAGE_BUCKET).getPublicUrl(storagePath);
    if (!data?.publicUrl) return null;

    recordCloudSyncEvent({
      target: 'Storage',
      action: `رفع مرفق (${file.name})`,
      status: 'ok',
      message: 'تم رفع المرفق سحابياً بنجاح',
    });

    return { url: data.publicUrl, storagePath };
  } catch (err: any) {
    if (isSupabaseNetworkError(err)) {
      markSupabaseUrlUnreachable();
    }
    recordCloudSyncEvent({
      target: 'Storage',
      action: `رفع مرفق (${file.name})`,
      status: 'error',
      message: err?.message || 'تعذر الرفع إلى التخزين السحابي',
    });
    return null;
  }
};

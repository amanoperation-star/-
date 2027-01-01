import 'dotenv/config';
import express from 'express';
import http from 'http';
import path from 'path';
import fs from 'fs';
import crypto from 'crypto';
import { WebSocketServer, WebSocket } from 'ws';
import { fileURLToPath } from 'url';
import { GoogleGenAI, Type, ThinkingLevel } from '@google/genai';
import nodemailer from 'nodemailer';
import { whatsappBridge, normalizeWhatsAppPhone, isValidWhatsAppGroupJid } from './whatsappBridge.ts';
import { buildDailyTicketsReport } from './dailyReportBuilder.ts';
import {
  createInitialRosterStore,
  normalizeRosterStore,
  formatHandoverWhatsAppMessage,
} from './src/utils/handoverSeed.ts';
import { getStaleTickets, formatIdleDaysAr } from './src/utils/staleTickets.ts';

// Signed session token setup (persisted in gitignored /data/.session_secret when SESSION_SECRET env var is unset)
const resolveSessionSecret = (): string => {
  const fromEnv = (process.env.SESSION_SECRET || '').trim();
  if (fromEnv) return fromEnv;
  try {
    const secretDir = path.join(process.cwd(), 'data');
    const secretFile = path.join(secretDir, '.session_secret');
    if (fs.existsSync(secretFile)) {
      const existing = fs.readFileSync(secretFile, 'utf8').trim();
      if (existing.length >= 32) return existing;
    }
    fs.mkdirSync(secretDir, { recursive: true, mode: 0o700 });
    try { fs.chmodSync(secretDir, 0o700); } catch {}
    const generated = crypto.randomBytes(32).toString('hex');
    fs.writeFileSync(secretFile, generated, { mode: 0o600, encoding: 'utf8' });
    try { fs.chmodSync(secretFile, 0o600); } catch {}
    return generated;
  } catch {
    return crypto.randomBytes(32).toString('hex');
  }
};
const SESSION_SECRET = resolveSessionSecret();
const SESSION_TTL_MS = 24 * 60 * 60 * 1000;

interface AuthSessionPayload {
  userId: string;
  username: string;
  role: string;
  exp: number;
}

const createSessionToken = (user: { id: string; username: string; role: string }): string => {
  const payload: AuthSessionPayload = {
    userId: String(user.id),
    username: String(user.username || ''),
    role: String(user.role || 'Agent'),
    exp: Date.now() + SESSION_TTL_MS,
  };
  const payloadB64 = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sigB64 = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(payloadB64)
    .digest('base64url');
  return `${payloadB64}.${sigB64}`;
};

const verifySessionToken = (token?: string | null): AuthSessionPayload | null => {
  if (!token || typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [payloadB64, sigB64] = parts;
  const expectedSig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(payloadB64)
    .digest('base64url');
  const a = Buffer.from(sigB64, 'utf8');
  const b = Buffer.from(expectedSig, 'utf8');
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try {
    const parsed = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8')) as AuthSessionPayload;
    if (!parsed || !parsed.userId || !parsed.exp || Date.now() > parsed.exp) return null;
    return parsed;
  } catch {
    return null;
  }
};

const getAuthenticatedUser = (req: express.Request): AuthSessionPayload | null => {
  const authHeader = req.headers.authorization || '';
  if (!authHeader.startsWith('Bearer ')) return null;
  return verifySessionToken(authHeader.slice(7).trim());
};

const requireAuth: express.RequestHandler = (req, res, next) => {
  const session = getAuthenticatedUser(req);
  if (!session) {
    res.status(401).json({
      status: 'error',
      code: 'AUTH_REQUIRED',
      error: 'يرجى تسجيل الدخول أولاً لتنفيذ هذا الإجراء.',
    });
    return;
  }
  (req as any).authUser = session;
  next();
};

const requireAdmin: express.RequestHandler = (req, res, next) => {
  const session = getAuthenticatedUser(req);
  if (!session) {
    res.status(401).json({
      status: 'error',
      code: 'AUTH_REQUIRED',
      error: 'يرجى تسجيل الدخول كمدير نظام لتنفيذ هذا الإجراء الحساس.',
    });
    return;
  }
  if (session.role !== 'Admin') {
    res.status(403).json({
      status: 'error',
      code: 'ADMIN_REQUIRED',
      error: 'هذا الإجراء متاح فقط لمدير النظام (Admin).',
    });
    return;
  }
  (req as any).authUser = session;
  next();
};

const sanitizeUserForAuthResponse = (user: any) => {
  if (!user || typeof user !== 'object') return user;
  const { password: _omitted, ...safe } = user;
  return safe;
};

const sanitizeStateForClient = (rawState: any) => {
  if (!rawState || typeof rawState !== 'object') return rawState;
  return {
    ...rawState,
    users: Array.isArray(rawState.users) ? rawState.users.map(sanitizeUserForAuthResponse) : [],
    personalTasks: [],
    reportDeliveryConfig: undefined,
  };
};

const escapeHtml = (input: unknown): string =>
  String(input ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

const isValidEmailAddress = (email: unknown): email is string =>
  typeof email === 'string' && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());

interface WhatsAppRecipient {
  id: string;
  label?: string;
  phone: string;
  apiKey?: string;
}

interface ReportDeliveryConfig {
  smtpHost?: string;
  smtpPort?: number;
  smtpUser?: string;
  smtpPass?: string;
  smtpFrom?: string;
  telegramBotToken?: string;
  telegramChatId?: string;
  ntfyServerUrl?: string;
  ntfyTopic?: string;
  whatsappPhone?: string;
  whatsappApiKey?: string;
  whatsappRecipients?: WhatsAppRecipient[];
}

const getEffectiveSmtp = () => {
  const saved: ReportDeliveryConfig = state?.reportDeliveryConfig || {};
  const host = (saved.smtpHost || process.env.SMTP_HOST || '').trim();
  const port = Number(saved.smtpPort || process.env.SMTP_PORT || 587) || 587;
  const user = (saved.smtpUser || process.env.SMTP_USER || '').trim();
  const pass = (saved.smtpPass || process.env.SMTP_PASS || '').trim();
  const from = (saved.smtpFrom || process.env.SMTP_FROM || user || '').trim();
  return { host, port, user, pass, from };
};

const getEffectiveTelegram = () => {
  const saved: ReportDeliveryConfig = state?.reportDeliveryConfig || {};
  const botToken = (saved.telegramBotToken || process.env.TELEGRAM_BOT_TOKEN || '').trim();
  const chatId = (saved.telegramChatId || process.env.TELEGRAM_CHAT_ID || '').trim();
  return { botToken, chatId };
};

const getEffectiveNtfy = () => {
  const saved: ReportDeliveryConfig = state?.reportDeliveryConfig || {};
  const rawUrl = (saved.ntfyServerUrl || process.env.NTFY_SERVER_URL || 'https://ntfy.sh').trim().replace(/\/+$/, '');
  const serverUrl = /^https:\/\/[a-zA-Z0-9.-]+(:\d+)?(\/[a-zA-Z0-9._/-]*)?$/.test(rawUrl)
    ? rawUrl
    : 'https://ntfy.sh';
  const topic = (saved.ntfyTopic || process.env.NTFY_TOPIC || '').trim();
  return { serverUrl, topic };
};

const getEffectiveWhatsAppRecipients = (): WhatsAppRecipient[] => {
  const saved: ReportDeliveryConfig = state?.reportDeliveryConfig || {};
  if (Array.isArray(saved.whatsappRecipients) && saved.whatsappRecipients.length > 0) {
    return saved.whatsappRecipients
      .map((r, idx) => ({
        id: typeof r?.id === 'string' && r.id.trim() ? r.id.trim() : `wa-${idx + 1}`,
        label: typeof r?.label === 'string' ? r.label.trim().slice(0, 60) : '',
        phone: String(r?.phone || '').replace(/[^\d]/g, ''),
        apiKey: typeof r?.apiKey === 'string' ? r.apiKey.trim() : '',
      }))
      .filter((r) => /^\d{8,15}$/.test(r.phone));
  }
  const rawPhone = (saved.whatsappPhone || process.env.WHATSAPP_PHONE || '').replace(/[^\d]/g, '');
  const apiKey = (saved.whatsappApiKey || process.env.WHATSAPP_API_KEY || '').trim();
  if (/^\d{8,15}$/.test(rawPhone)) {
    return [{ id: 'wa-default', label: 'رقمي الأساسي', phone: rawPhone, apiKey }];
  }
  return [];
};

const isSmtpConfigured = (): boolean => {
  const s = getEffectiveSmtp();
  return Boolean(s.host && s.user && s.pass);
};

const isTelegramConfigured = (): boolean => {
  const t = getEffectiveTelegram();
  return Boolean(t.botToken && t.chatId && /^\d+:[A-Za-z0-9_-]{20,}$/.test(t.botToken));
};

const isNtfyConfigured = (): boolean => {
  const n = getEffectiveNtfy();
  return Boolean(n.topic && /^[A-Za-z0-9_-]{4,64}$/.test(n.topic));
};

const isWhatsAppConfigured = (): boolean =>
  whatsappBridge.isConnected() ||
  getEffectiveWhatsAppRecipients().some(
    (r) => /^\d{8,15}$/.test(r.phone) && Boolean(r.apiKey && r.apiKey.length >= 4)
  );

const isAnyReportDeliveryConfigured = (): boolean =>
  isSmtpConfigured() || isTelegramConfigured() || isNtfyConfigured() || isWhatsAppConfigured();

const createSmtpTransporter = () => {
  const s = getEffectiveSmtp();
  return nodemailer.createTransport({
    host: s.host,
    port: s.port,
    secure: s.port === 465,
    auth: { user: s.user, pass: s.pass },
  });
};

const buildPublicDeliveryStatus = () => {
  const smtp = getEffectiveSmtp();
  const tg = getEffectiveTelegram();
  const ntfy = getEffectiveNtfy();
  const waRecipients = getEffectiveWhatsAppRecipients();
  return {
    smtp: {
      host: smtp.host,
      port: smtp.port,
      user: smtp.user,
      from: smtp.from,
      hasPass: Boolean(smtp.pass),
      configured: isSmtpConfigured(),
    },
    telegram: {
      chatId: tg.chatId,
      hasBotToken: Boolean(tg.botToken),
      configured: isTelegramConfigured(),
    },
    ntfy: {
      serverUrl: ntfy.serverUrl,
      hasTopic: Boolean(ntfy.topic),
      topicMasked: ntfy.topic ? `${ntfy.topic.slice(0, 3)}••••` : '',
      configured: isNtfyConfigured(),
    },
    whatsapp: {
      phone: whatsappBridge.getStatus().phone || waRecipients[0]?.phone || '',
      hasApiKey: waRecipients.some((r) => Boolean(r.apiKey)),
      configured: isWhatsAppConfigured(),
      qrConnected: whatsappBridge.isConnected(),
      recipients: waRecipients.map((r) => ({
        id: r.id,
        label: r.label || '',
        phone: r.phone,
        hasApiKey: Boolean(r.apiKey),
        configured: Boolean(
          whatsappBridge.isConnected() ||
            (/^\d{8,15}$/.test(r.phone) && r.apiKey && r.apiKey.length >= 4)
        ),
      })),
    },
    anyConfigured: isAnyReportDeliveryConfigured(),
  };
};

const sendTelegramReport = async (text: string): Promise<void> => {
  const tg = getEffectiveTelegram();
  if (!isTelegramConfigured()) {
    throw new Error('إعدادات بوت Telegram غير مكتملة (Bot Token و Chat ID).');
  }
  const resp = await fetch(`https://api.telegram.org/bot${encodeURIComponent(tg.botToken)}/sendMessage`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      chat_id: tg.chatId,
      text: text.slice(0, 4000),
      disable_web_page_preview: true,
    }),
  });
  const data = await resp.json().catch(() => ({}));
  if (!resp.ok || !data?.ok) {
    throw new Error(data?.description || `Telegram API error (${resp.status})`);
  }
};

const sendNtfyReport = async (title: string, text: string): Promise<void> => {
  const ntfy = getEffectiveNtfy();
  if (!isNtfyConfigured()) {
    throw new Error('اسم قناة ntfy غير صالح (4-64 حرفاً إنجليزياً أو أرقاماً أو - أو _).');
  }
  const cleanTitle = String(title || 'TOOL Report').replace(/[\r\n]+/g, ' ').trim().slice(0, 140);
  const resp = await fetch(`${ntfy.serverUrl}/`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
    },
    body: JSON.stringify({
      topic: ntfy.topic,
      title: cleanTitle,
      message: String(text || '').slice(0, 3800),
      priority: 4,
      tags: ['clipboard', 'bell'],
    }),
  });
  if (!resp.ok) {
    if (resp.status === 429) {
      throw new Error('وصل خادم ntfy.sh للحد اليومي المجاني على هذا السيرفر (429). استخدم زر «واتساب الآن» أو فعّل Telegram / CallMeBot / SMTP للإرسال التلقائي بدون حدود يومية.');
    }
    const errText = await resp.text().catch(() => '');
    throw new Error(`ntfy push error (${resp.status})${errText ? `: ${errText.slice(0, 120)}` : ''}`);
  }
};

const sendWhatsAppToSingle = async (recipient: WhatsAppRecipient, text: string): Promise<void> => {
  if (!/^\d{8,15}$/.test(recipient.phone) || !recipient.apiKey || recipient.apiKey.length < 4) {
    throw new Error(`الرقم ${recipient.phone || 'غير محدد'} غير مكتمل (يحتاج CallMeBot API Key).`);
  }
  const url =
    `https://api.callmebot.com/whatsapp.php?phone=${encodeURIComponent(recipient.phone)}` +
    `&text=${encodeURIComponent(text.slice(0, 3000))}` +
    `&apikey=${encodeURIComponent(recipient.apiKey)}`;
  const resp = await fetch(url, { method: 'GET' });
  const bodyText = await resp.text().catch(() => '');
  if (!resp.ok || /error|invalid|wrong|apikey/i.test(bodyText)) {
    throw new Error(bodyText ? bodyText.replace(/<[^>]+>/g, ' ').trim().slice(0, 140) : `WhatsApp API error (${resp.status})`);
  }
};

const sendWhatsAppReport = async (
  text: string,
  targetRecipientId?: string,
  attachment?: {
    buffer: Buffer;
    fileName: string;
    mimetype: string;
    caption?: string;
  }
): Promise<{ sentCount: number; totalReady: number; errors: string[] }> => {
  const allRecipients = getEffectiveWhatsAppRecipients();
  const pool = targetRecipientId
    ? allRecipients.filter((r) => r.id === targetRecipientId)
    : allRecipients;

  // Preferred path: send directly over the linked WhatsApp Web QR session (zero API keys needed!)
  if (whatsappBridge.isConnected()) {
    const res = await whatsappBridge.sendToMany(pool, text, attachment);
    return { sentCount: res.sentCount, totalReady: res.total, errors: res.errors };
  }

  const ready = pool.filter(
    (r) => /^\d{8,15}$/.test(r.phone) && Boolean(r.apiKey && r.apiKey.length >= 4)
  );
  if (ready.length === 0) {
    throw new Error(
      targetRecipientId
        ? 'هذا الرقم لا يملك مفتاح CallMeBot API Key محفوظاً بعد.'
        : 'لا يوجد أي رقم واتساب مفعّل بمفتاح CallMeBot API Key للإرسال التلقائي.'
    );
  }
  let sentCount = 0;
  const errors: string[] = [];
  for (const recipient of ready) {
    try {
      await sendWhatsAppToSingle(recipient, text);
      sentCount += 1;
    } catch (err: any) {
      const name = recipient.label ? `${recipient.label} (${recipient.phone})` : recipient.phone;
      errors.push(`${name}: ${err?.message || 'فشل'}`);
    }
  }
  if (sentCount === 0) {
    throw new Error(errors.join(' | ') || 'فشل الإرسال لجميع أرقام واتساب.');
  }
  return { sentCount, totalReady: ready.length, errors };
};

const computeNextRunIso = (schedule: any): string => {
  const now = new Date();
  const [hh, mm] = String(schedule?.time || '09:00').split(':').map((n) => Number(n) || 0);
  const next = new Date(now);
  next.setHours(hh, mm, 0, 0);
  if (schedule?.frequency === 'daily') {
    next.setDate(next.getDate() + 1);
  } else if (schedule?.frequency === 'monthly') {
    next.setMonth(next.getMonth() + 1);
    next.setDate(Math.min(Math.max(Number(schedule?.dayOfMonth || 1), 1), 28));
  } else {
    const targetDay = Number(schedule?.dayOfWeek ?? 0);
    const diff = ((targetDay - next.getDay() + 7) % 7) || 7;
    next.setDate(next.getDate() + diff);
  }
  return next.toISOString();
};

const getDefaultPasswordForRole = (role?: string): string =>
  role === 'Admin' ? 'admin' : '123';

const verifyStoredPassword = (candidate: string, stored?: string | null, role?: string): boolean => {
  const expected = stored && stored.trim() ? stored.trim() : getDefaultPasswordForRole(role);
  if (expected.startsWith('scrypt$')) {
    const parts = expected.slice('scrypt$'.length).split('$');
    if (parts.length !== 2) return false;
    const [salt, expectedHex] = parts;
    try {
      const derived = crypto.scryptSync(candidate.trim(), salt, 32);
      const expectedBuf = Buffer.from(expectedHex, 'hex');
      return derived.length === expectedBuf.length && crypto.timingSafeEqual(derived, expectedBuf);
    } catch {
      return false;
    }
  }
  if (expected.startsWith('sha256$')) {
    const parts = expected.slice('sha256$'.length).split('$');
    if (parts.length !== 2) return false;
    const [salt, expectedHex] = parts;
    const computedHex = crypto.createHash('sha256').update(`${salt}:${candidate.trim()}`).digest('hex');
    const a = Buffer.from(computedHex, 'utf8');
    const b = Buffer.from(expectedHex, 'utf8');
    return a.length === b.length && crypto.timingSafeEqual(a, b);
  }
  const a = Buffer.from(candidate, 'utf8');
  const b = Buffer.from(expected, 'utf8');
  if (a.length === b.length && crypto.timingSafeEqual(a, b)) return true;
  const at = Buffer.from(candidate.trim(), 'utf8');
  return at.length === b.length && crypto.timingSafeEqual(at, b);
};

const hashServerPassword = (plain: string): string => {
  const clean = String(plain || '').trim();
  if (!clean || clean.startsWith('scrypt$') || clean.startsWith('sha256$')) return clean;
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(clean, salt, 32).toString('hex');
  return `scrypt$${salt}$${derived}`;
};

const getGeminiClient = () => {
  const apiKey = (process.env.GEMINI_API_KEY || '').trim();
  if (!apiKey) return null;
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
};

// Audio transcription (gemini-3.5-transcribe) requires v1beta on @google/genai >= 3.0.0
const getAudioGeminiClient = () => {
  const apiKey = (process.env.GEMINI_API_KEY || '').trim();
  if (!apiKey) return null;
  return new GoogleGenAI({
    apiKey,
    apiVersion: 'v1beta',
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
};

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = process.env.PORT || 3000;
const DATA_DIR = path.resolve(__dirname, 'data');
const DB_FILE = path.join(DATA_DIR, 'app_database.json');
const DB_BACKUP_FILE = path.join(DATA_DIR, 'app_database.json.bak');

// Ensure data directory exists with restricted permissions
if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true, mode: 0o700 });
}
try { fs.chmodSync(DATA_DIR, 0o700); } catch {}
try { if (fs.existsSync(DB_FILE)) fs.chmodSync(DB_FILE, 0o600); } catch {}
try { if (fs.existsSync(DB_BACKUP_FILE)) fs.chmodSync(DB_BACKUP_FILE, 0o600); } catch {}

// In-memory state cache
const DEFAULT_SUPABASE_CONFIG = {
  url: 'https://jdwgkaxhmuywetnpdhqt.supabase.co',
  key: 'sb_publishable_5WAZhnB_h-tAZrzT56rhgQ_WeANxqJD',
  connected: true,
  autoSyncEnabled: true,
};

let state: {
  issues: any[];
  categories: any[];
  users: any[];
  tags: string[];
  cannedResponses: string[];
  soundSettings: any;
  generalSettings: any;
  auditLogs: any[];
  externalVendors: any[];
  slaSettings: any;
  cabActivities: any[];
  crisisIncidents: any[];
  epaymentJiraTickets: any[];
  meetRooms: any[];
  managedIssues: any[];
  savedPresentations: any[];
  personalTasks: any[];
  scheduledReports: any[];
  handoverLogs?: any[];
  shiftRoster?: any;
  handoverWhatsAppConfig?: any;
  knowledgeCenter?: any;
  passwordResetRequests?: any[];
  warRooms?: any[];
  reportDeliveryConfig?: ReportDeliveryConfig;
  userPreferences: Record<string, any>;
  supabaseConfig: any;
  deletedIssueIds?: string[];
  deletedUserIds?: string[];
  notifications?: any[];
  isSeeded?: boolean;
} = {
  issues: [],
  categories: [],
  users: [],
  tags: [],
  cannedResponses: [],
  soundSettings: null,
  generalSettings: null,
  auditLogs: [],
  externalVendors: [],
  slaSettings: null,
  cabActivities: [],
  crisisIncidents: [],
  epaymentJiraTickets: [],
  meetRooms: [],
  managedIssues: [],
  savedPresentations: [],
  personalTasks: [],
  scheduledReports: [],
  handoverLogs: [],
  shiftRoster: createInitialRosterStore(),
  knowledgeCenter: null,
  handoverWhatsAppConfig: {
    selectedRecipientIds: [],
    selectedGroupJids: [],
    savedGroups: [],
    extraPhones: [],
  },
  passwordResetRequests: [],
  warRooms: [],
  reportDeliveryConfig: {},
  userPreferences: {},
  supabaseConfig: DEFAULT_SUPABASE_CONFIG,
  deletedIssueIds: [],
  deletedUserIds: [],
  notifications: [],
  isSeeded: false,
};

const DEFAULT_SLA_SETTINGS = {
  businessHoursOnly: false,
  workStartHour: 9,
  workEndHour: 17,
  workDays: [0, 1, 2, 3, 4],
  pauseOnExternalPending: true,
  pauseOnCustomerPending: true,
  warningThresholdMinutes: 120,
  autoEscalateOnBreach: true,
  soundAlertOnRisk: true,
  activePreset: 'standard',
};

const DEFAULT_EXTERNAL_VENDORS = [
  {
    id: 'ext-1',
    name: 'م/ أحمد مصطفى',
    company: 'فودافون مصر / الاتصالات والبنية التحتية',
    role: 'مزود خدمة اتصالات وإنترنت',
    phone: '+20 10 1234 5678',
    email: 'noc-support@vodafone.com',
    notes: 'الدعم الفني للخطوط الساخنة والألياف الضوئية والإنترنت المركزي',
  },
  {
    id: 'ext-2',
    name: 'فريق الدعم الفني',
    company: 'AWS / Cloud Infrastructure',
    role: 'مزود خدمة سحابية / تقنية (Service Provider)',
    phone: '+1 206 555 0100',
    email: 'aws-enterprise-support@amazon.com',
    notes: 'بلاغات خوادم EC2 وقواعد بيانات RDS السحابية. اذكر رقم الحساب المؤسسي',
  },
  {
    id: 'ext-3',
    name: 'م/ كريم الشريف',
    company: 'الرواد لصيانة الشبكات والسيرفرات',
    role: 'مقاول صيانة / دعم خارجي (Contractor)',
    phone: '+966 54 888 9911',
    email: 'support@alrowad-networks.com',
    notes: 'صيانة كبائن السيرفرات والراوترات وتمديدات الكابلات الميدانية',
  },
  {
    id: 'ext-4',
    name: 'دعم المعاملات والتسويات',
    company: 'Paymob / بوابة الدفع الإلكتروني',
    role: 'شريك تقني متكامل (Tech Partner)',
    phone: '+20 2 2588 0000',
    email: 'merchants-support@paymob.com',
    notes: 'الاستعلام عن تعليق العمليات المالية والربط مع بوابات الدفع',
  },
];

// Safe JSON parser helper
const safeParseJson = (content: string) => {
  try {
    return JSON.parse(content);
  } catch {
    return null;
  }
};

// Atomic save helper
const performAtomicSave = (dataToSave = state) => {
  // Safety guard: never overwrite with empty users if we previously had users in the backup
  if ((!dataToSave.users || dataToSave.users.length === 0) && fs.existsSync(DB_BACKUP_FILE)) {
    try {
      const checkRaw = fs.readFileSync(DB_BACKUP_FILE, 'utf-8');
      const checkParsed = safeParseJson(checkRaw);
      if (checkParsed && Array.isArray(checkParsed.users) && checkParsed.users.length > 0) {
        console.warn('[Database] Guard prevented saving empty users over existing data.');
        return;
      }
    } catch {}
  }

  try {
    const jsonStr = JSON.stringify(dataToSave, null, 2);
    const tempFile = path.join(DATA_DIR, `app_database.tmp.${Date.now()}.${Math.random().toString(36).substring(2, 7)}`);
    fs.writeFileSync(tempFile, jsonStr, { encoding: 'utf-8', mode: 0o600 });

    // Verify temp file is valid JSON before renaming
    const testParse = safeParseJson(fs.readFileSync(tempFile, 'utf-8'));
    if (!testParse) {
      console.error('[Database] Atomic save aborted: temporary file validation failed.');
      try { fs.unlinkSync(tempFile); } catch {}
      return;
    }

    // Keep backup synced with the last known good file
    if (fs.existsSync(DB_FILE)) {
      try {
        fs.copyFileSync(DB_FILE, DB_BACKUP_FILE);
        fs.chmodSync(DB_BACKUP_FILE, 0o600);
      } catch {}
    }

    // POSIX Atomic rename
    fs.renameSync(tempFile, DB_FILE);
    try { fs.chmodSync(DB_FILE, 0o600); } catch {}
  } catch (err) {
    console.error('[Database] Failed to atomic save database file:', err);
  }
};

// Load initial database from file with self-healing and backup fallback
const loadDatabase = () => {
  let loaded = false;
  let parsed: any = null;

  // 1. Try primary database file
  if (fs.existsSync(DB_FILE)) {
    try {
      const raw = fs.readFileSync(DB_FILE, 'utf-8');
      parsed = safeParseJson(raw);
      if (parsed && typeof parsed === 'object') {
        loaded = true;
      } else {
        console.warn('[Database] Primary database file is corrupted or not valid JSON. Checking backup...');
      }
    } catch (err) {
      console.warn('[Database] Could not read primary DB file:', err);
    }
  }

  // 2. If primary failed or was invalid, try backup file
  if (!loaded && fs.existsSync(DB_BACKUP_FILE)) {
    try {
      const backupRaw = fs.readFileSync(DB_BACKUP_FILE, 'utf-8');
      const backupParsed = safeParseJson(backupRaw);
      if (backupParsed && typeof backupParsed === 'object') {
        parsed = backupParsed;
        loaded = true;
        console.log('✅ [Database] Successfully recovered all data from backup file (app_database.json.bak)!');
        performAtomicSave(parsed);
      }
    } catch (bErr) {
      console.warn('[Database] Could not read backup DB file:', bErr);
    }
  }

  // 3. Populate state
  if (loaded && parsed) {
    state = { ...state, ...parsed };
    if (parsed.isSeeded !== undefined) {
      state.isSeeded = parsed.isSeeded;
    } else if (Array.isArray(state.issues) && state.issues.length > 0) {
      state.isSeeded = true;
    }
    // Sync backup
    try {
      fs.copyFileSync(DB_FILE, DB_BACKUP_FILE);
    } catch {}
  } else {
    console.log('[Database] Initializing fresh state defaults.');
  }

  if (!Array.isArray(state.externalVendors) || state.externalVendors.length === 0) {
    state.externalVendors = DEFAULT_EXTERNAL_VENDORS;
  }
  if (!state.slaSettings) {
    state.slaSettings = DEFAULT_SLA_SETTINGS;
  }
  if (!Array.isArray(state.notifications)) {
    state.notifications = [];
  }
  if (!Array.isArray(state.cabActivities)) {
    state.cabActivities = [];
  }
  if (!Array.isArray(state.crisisIncidents)) {
    state.crisisIncidents = [];
  }
  if (!Array.isArray(state.epaymentJiraTickets)) {
    state.epaymentJiraTickets = [];
  }
  if (!Array.isArray(state.meetRooms)) {
    state.meetRooms = [];
  }
  if (!Array.isArray(state.managedIssues)) {
    state.managedIssues = [];
  }
  if (!Array.isArray(state.savedPresentations)) {
    state.savedPresentations = [];
  }
  if (!Array.isArray(state.personalTasks)) {
    state.personalTasks = [];
  }
  if (!Array.isArray(state.deletedUserIds)) {
    state.deletedUserIds = [];
  }
  // Automatically hash any legacy plaintext user passwords at rest using scrypt
  let migratedPasswords = false;
  if (Array.isArray(state.users)) {
    state.users = state.users.map((u: any) => {
      if (!u || typeof u !== 'object') return u;
      const raw = typeof u.password === 'string' && u.password.trim() ? u.password.trim() : getDefaultPasswordForRole(u.role);
      if (!raw.startsWith('scrypt$') && !raw.startsWith('sha256$')) {
        migratedPasswords = true;
        return { ...u, password: hashServerPassword(raw) };
      }
      return u;
    });
  }
  if (migratedPasswords) {
    try {
      performAtomicSave(state);
      console.log('[Security] Migrated legacy plaintext passwords to scrypt hashes.');
    } catch {}
  }
  if (state.supabaseConfig && state.supabaseConfig.url && state.supabaseConfig.url.includes('supabase.co')) {
    if (typeof state.supabaseConfig.autoSyncEnabled !== 'boolean') {
      state.supabaseConfig.autoSyncEnabled = true;
    }
  } else {
    state.supabaseConfig = { ...DEFAULT_SUPABASE_CONFIG };
  }

  console.log(`[Database] Loaded ${state.issues?.length || 0} tickets, ${state.users?.length || 0} users, ${state.externalVendors?.length || 0} external vendors, ${state.notifications?.length || 0} notifications, Supabase: ${state.supabaseConfig ? 'configured' : 'none'} from disk.`);
};

// Automatic debounced full Supabase push coordinator
let autoSupabasePushTimer: NodeJS.Timeout | null = null;
let isAutoSupabasePushRunning = false;
let autoSupabasePushQueued = false;
let lastAutoSupabasePushMeta: {
  pushedAt: string;
  status: 'ok' | 'partial' | 'error';
  okCount: number;
  totalCount: number;
  error?: string;
  trigger: 'auto' | 'manual';
} | null = null;
const AUTO_SUPABASE_PUSH_DEBOUNCE_MS = 2500;

const scheduleAutoSupabaseFullPush = (_reason = 'mutation') => {
  if (state.supabaseConfig?.autoSyncEnabled === false) return;
  if (!hasSupabaseServiceRoleKey()) return;
  if (autoSupabasePushTimer) {
    clearTimeout(autoSupabasePushTimer);
  }
  autoSupabasePushTimer = setTimeout(() => {
    autoSupabasePushTimer = null;
    if (state.supabaseConfig?.autoSyncEnabled === false) return;
    if (isAutoSupabasePushRunning) {
      autoSupabasePushQueued = true;
      return;
    }
    isAutoSupabasePushRunning = true;
    performFullSupabasePush('auto')
      .catch((err) => {
        console.warn('[Supabase-AutoPush] Notice:', err?.message || err);
      })
      .finally(() => {
        isAutoSupabasePushRunning = false;
        if (autoSupabasePushQueued) {
          autoSupabasePushQueued = false;
          scheduleAutoSupabaseFullPush('queued');
        }
      });
  }, AUTO_SUPABASE_PUSH_DEBOUNCE_MS);
};

// Immediate or debounced atomic save to disk
let saveTimeout: NodeJS.Timeout | null = null;
const saveDatabase = (immediate = true, options?: { skipAutoPush?: boolean }) => {
  if (saveTimeout) {
    clearTimeout(saveTimeout);
    saveTimeout = null;
  }
  if (immediate) {
    performAtomicSave();
  } else {
    saveTimeout = setTimeout(() => {
      saveTimeout = null;
      performAtomicSave();
    }, 100);
  }
  if (!options?.skipAutoPush) {
    scheduleAutoSupabaseFullPush('save');
  }
};

// Immediate flush on shutdown
const flushDatabaseSync = () => {
  if (saveTimeout) {
    clearTimeout(saveTimeout);
    saveTimeout = null;
  }
  performAtomicSave();
};

process.on('SIGINT', () => {
  flushDatabaseSync();
  process.exit(0);
});
process.on('SIGTERM', () => {
  flushDatabaseSync();
  process.exit(0);
});
process.on('beforeExit', () => {
  flushDatabaseSync();
});
process.on('unhandledRejection', (reason) => {
  console.warn('[Server] Unhandled promise rejection:', reason);
});
process.on('uncaughtException', (err) => {
  console.error('[Server] Uncaught exception:', err);
});

loadDatabase();

const unreachableSupabaseUrls = new Set<string>();

function isSupabaseNetworkError(err: any): boolean {
  if (!err) return false;
  const code = err?.cause?.code || err?.code || '';
  const msg = `${err?.message || ''} ${code} ${String(err)}`.toLowerCase();
  return (
    code === 'ENOTFOUND' ||
    code === 'ECONNREFUSED' ||
    code === 'ETIMEDOUT' ||
    msg.includes('enotfound') ||
    msg.includes('econnrefused') ||
    msg.includes('etimedout') ||
    msg.includes('fetch failed') ||
    msg.includes('networkerror')
  );
}

function isSafeSupabaseUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(String(rawUrl || '').trim());
    if (parsed.protocol !== 'https:') return false;
    const host = parsed.hostname.toLowerCase();
    if (!host || host === 'localhost' || host === '127.0.0.1' || host === '169.254.169.254') {
      return false;
    }
    return host.endsWith('.supabase.co') || host.endsWith('.supabase.in');
  } catch {
    return false;
  }
}

function getSupabaseServiceRoleKey(): string {
  return (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
}

function hasSupabaseServiceRoleKey(): boolean {
  return getSupabaseServiceRoleKey().length > 0;
}

function getResolvedSupabaseUrl(): string {
  const candidates = [
    process.env.SUPABASE_URL,
    process.env.VITE_SUPABASE_URL,
    state.supabaseConfig?.url,
    DEFAULT_SUPABASE_CONFIG.url,
  ];
  for (const c of candidates) {
    let clean = String(c || '').trim().replace(/\/+$/, '');
    if (!clean) continue;
    if (!/^https?:\/\//i.test(clean) && /^[a-z0-9.-]+\.supabase\.(co|in)(\/.*)?$/i.test(clean)) {
      clean = `https://${clean}`;
    }
    if (isSafeSupabaseUrl(clean)) {
      try {
        return new URL(clean).origin;
      } catch {
        return clean;
      }
    }
  }
  return '';
}

function getSupabaseCredentials(): { url: string; key: string; isServiceRole: boolean } | null {
  const url = getResolvedSupabaseUrl();
  if (!url) return null;
  if (state.supabaseConfig?.connected === false || unreachableSupabaseUrls.has(url)) return null;
  const serviceKey = getSupabaseServiceRoleKey();
  if (serviceKey) {
    return { url, key: serviceKey, isServiceRole: true };
  }
  const anonKey = (
    process.env.VITE_SUPABASE_ANON_KEY ||
    state.supabaseConfig?.key ||
    DEFAULT_SUPABASE_CONFIG.key ||
    ''
  ).trim();
  if (!anonKey) return null;
  return { url, key: anonKey, isServiceRole: false };
}

function handleSupabaseFetchError(url: string, context: string, err: any) {
  if (isSupabaseNetworkError(err)) {
    if (!unreachableSupabaseUrls.has(url)) {
      unreachableSupabaseUrls.add(url);
      console.log(`[Supabase] Cloud host (${url}) is unreachable from server. Browser clients will connect directly when available.`);
    }
    return;
  }
  console.warn(`[${context}] Non-fatal Supabase sync notice:`, err?.message || err);
}

async function deleteIssuesFromSupabase(issueIds: string[]) {
  if (!issueIds || issueIds.length === 0) return;
  const creds = getSupabaseCredentials();
  if (!creds) return;

  const filter = `id=in.(${issueIds.map((id) => encodeURIComponent(id)).join(',')})`;
  try {
    await fetch(`${creds.url}/rest/v1/issues?${filter}`, {
      method: 'DELETE',
      headers: { apikey: creds.key, Authorization: `Bearer ${creds.key}` },
    });
  } catch (err) {
    handleSupabaseFetchError(creds.url, 'Supabase-Delete', err);
  }
}

async function deleteUserFromSupabase(userId: string) {
  const creds = getSupabaseCredentials();
  if (!creds) return;

  try {
    await fetch(`${creds.url}/rest/v1/app_users?id=eq.${encodeURIComponent(userId)}`, {
      method: 'DELETE',
      headers: { apikey: creds.key, Authorization: `Bearer ${creds.key}` },
    });
  } catch (err) {
    handleSupabaseFetchError(creds.url, 'Supabase-Delete-User', err);
  }
}

async function pushUsersToSupabase(usersList: any[]) {
  if (!usersList || usersList.length === 0) return;
  const creds = getSupabaseCredentials();
  if (!creds) return;

  const headers = {
    apikey: creds.key,
    Authorization: `Bearer ${creds.key}`,
    'Content-Type': 'application/json',
    Prefer: 'resolution=merge-duplicates',
  };

  const payload = usersList.map((u) => ({
    id: u.id,
    name: u.name,
    username: u.username,
    email: u.email,
    role: u.role,
    department: u.department,
    avatar: u.avatar || '',
    permissions: u.permissions || [],
    password: u.password ? (String(u.password).startsWith('sha256$') ? u.password : hashServerPassword(u.password)) : hashServerPassword(getDefaultPasswordForRole(u.role)),
  }));

  try {
    await fetch(`${creds.url}/rest/v1/app_users`, {
      method: 'POST',
      headers,
      body: JSON.stringify(payload),
    });
  } catch (err) {
    handleSupabaseFetchError(creds.url, 'Supabase-Push-Users', err);
  }
}

async function deleteCabActivityFromSupabase(cabId: string) {
  const creds = getSupabaseCredentials();
  if (!creds) return;

  try {
    await fetch(`${creds.url}/rest/v1/cab_activities?id=eq.${encodeURIComponent(cabId)}`, {
      method: 'DELETE',
      headers: { apikey: creds.key, Authorization: `Bearer ${creds.key}` },
    });
  } catch (err) {
    handleSupabaseFetchError(creds.url, 'Supabase-Delete-CAB', err);
  }
}

async function pushCabActivitiesToSupabase(cabList: any[]) {
  if (!cabList || cabList.length === 0) return;
  const creds = getSupabaseCredentials();
  if (!creds) return;

  const headers = {
    apikey: creds.key,
    Authorization: `Bearer ${creds.key}`,
    'Content-Type': 'application/json',
    Prefer: 'resolution=merge-duplicates',
  };

  const payload = cabList.map((c) => ({
    id: c.id,
    activity_name: c.activityName,
    scope: c.scope,
    impacted_services: c.impactedServices,
    service_impact: c.serviceImpact,
    stop_service_target_system: c.stopServiceTargetSystem,
    stopped_system_name: c.stoppedSystemName,
    downtime_required: c.downtimeRequired,
    date: c.date,
    start_time: c.startTime,
    end_time: c.endTime,
    maintenance_window: c.maintenanceWindow,
    requestor: c.requestor,
    tpm: c.tpm,
    change_management: c.changeManagement,
    status: c.status,
    risk_level: c.riskLevel,
    rollback_plan: c.rollbackPlan,
    rollback_reason: c.rollbackReason,
    comments: c.comments || [],
    audit_trail: c.auditTrail || [],
    created_at: c.createdAt || new Date().toISOString(),
  }));

  try {
    await fetch(`${creds.url}/rest/v1/cab_activities`, {
      method: 'POST',
      headers,
      body: JSON.stringify(payload),
    });
  } catch (err) {
    handleSupabaseFetchError(creds.url, 'Supabase-Push-CAB', err);
  }
}

async function deleteCrisisIncidentFromSupabase(crisisId: string) {
  const creds = getSupabaseCredentials();
  if (!creds) return;

  try {
    await fetch(`${creds.url}/rest/v1/crisis_incidents?id=eq.${encodeURIComponent(crisisId)}`, {
      method: 'DELETE',
      headers: { apikey: creds.key, Authorization: `Bearer ${creds.key}` },
    });
  } catch (err) {
    handleSupabaseFetchError(creds.url, 'Supabase-Delete-Crisis', err);
  }
}

async function pushCrisisIncidentsToSupabase(crisisList: any[]) {
  if (!crisisList || crisisList.length === 0) return;
  const creds = getSupabaseCredentials();
  if (!creds) return;

  const headers = {
    apikey: creds.key,
    Authorization: `Bearer ${creds.key}`,
    'Content-Type': 'application/json',
    Prefer: 'resolution=merge-duplicates',
  };

  const payload = crisisList.map((c) => ({
    id: c.id,
    sender: c.sender || 'Tech-IM',
    system_affected: c.systemAffected || 'Unknown',
    start_time: c.startTime || '',
    closure_time: c.closureTime || '',
    impact: c.impact || '',
    description: c.description || '',
    root_cause: c.rootCause || '',
    owner: c.owner || '',
    status: c.status || 'Open',
    severity: c.severity || null,
    notes: c.notes || null,
    created_by: c.createdBy || null,
    closed_by: c.closedBy || null,
    created_at: c.createdAt || new Date().toISOString(),
    updated_at: c.updatedAt || new Date().toISOString(),
  }));

  try {
    await fetch(`${creds.url}/rest/v1/crisis_incidents`, {
      method: 'POST',
      headers,
      body: JSON.stringify(payload),
    });
  } catch (err) {
    handleSupabaseFetchError(creds.url, 'Supabase-Push-Crisis', err);
  }
}

async function deletePersonalTaskFromSupabase(taskId: string) {
  const creds = getSupabaseCredentials();
  if (!creds) return;
  try {
    await fetch(`${creds.url}/rest/v1/personal_tasks?id=eq.${encodeURIComponent(taskId)}`, {
      method: 'DELETE',
      headers: {
        apikey: creds.key,
        Authorization: `Bearer ${creds.key}`,
      },
    });
  } catch (err) {
    handleSupabaseFetchError(creds.url, 'Supabase-Delete-PersonalTask', err);
  }
}

async function pushPersonalTasksToSupabase(tasks: any[]) {
  const creds = getSupabaseCredentials();
  if (!creds || !Array.isArray(tasks) || tasks.length === 0) return;

  const headers = {
    apikey: creds.key,
    Authorization: `Bearer ${creds.key}`,
    'Content-Type': 'application/json',
    Prefer: 'resolution=merge-duplicates',
  };

  const payload = tasks.map((t) => ({
    id: t.id,
    user_id: t.userId || '',
    user_name: t.userName || null,
    date_key: t.dateKey || '',
    bucket: t.bucket || 'new',
    title: t.title || '',
    notes: t.notes || null,
    priority: t.priority || 'Normal',
    waiting_on: t.waitingOn || null,
    follow_up_at: t.followUpAt || null,
    follow_up_date_time: t.followUpDateTime || null,
    reminder_triggered_at: t.reminderTriggeredAt || null,
    reminder_dismissed: Boolean(t.reminderDismissed),
    linked_ticket_id: t.linkedTicketId || null,
    completed_at: t.completedAt || null,
    created_at: t.createdAt || new Date().toISOString(),
    updated_at: t.updatedAt || new Date().toISOString(),
  }));

  try {
    await fetch(`${creds.url}/rest/v1/personal_tasks`, {
      method: 'POST',
      headers,
      body: JSON.stringify(payload),
    });
  } catch (err) {
    handleSupabaseFetchError(creds.url, 'Supabase-Push-PersonalTasks', err);
  }
}

async function pushSystemStoreToSupabase(keyName: string, data: any) {
  if (data === null || data === undefined) return;
  const creds = getSupabaseCredentials();
  if (!creds) return;

  const headers = {
    apikey: creds.key,
    Authorization: `Bearer ${creds.key}`,
    'Content-Type': 'application/json',
    Prefer: 'resolution=merge-duplicates',
  };

  try {
    await fetch(`${creds.url}/rest/v1/system_cloud_store`, {
      method: 'POST',
      headers,
      body: JSON.stringify([{ key: keyName, data, updated_at: new Date().toISOString() }]),
    });
  } catch (err) {
    handleSupabaseFetchError(creds.url, 'Supabase-Push-Store', err);
  }
}

let lastSupabaseSync = 0;
async function syncWithSupabase(force = false) {
  const now = Date.now();
  if (!force && now - lastSupabaseSync < 15000) {
    return;
  }
  const creds = getSupabaseCredentials();
  if (!creds) return;
  const { url, key } = creds;

  const headers = { apikey: key, Authorization: `Bearer ${key}` };

  try {
    // Quick probe first so 4 parallel requests don't fail simultaneously on ENOTFOUND
    const issuesRes = await fetch(`${url}/rest/v1/issues?select=*`, { headers });
    const [usersRes, cabRes, crisisRes, personalTasksRes, storeRes] = await Promise.all([
      fetch(`${url}/rest/v1/app_users?select=*`, { headers }).catch(() => null),
      fetch(`${url}/rest/v1/cab_activities?select=*`, { headers }).catch(() => null),
      fetch(`${url}/rest/v1/crisis_incidents?select=*`, { headers }).catch(() => null),
      fetch(`${url}/rest/v1/personal_tasks?select=*`, { headers }).catch(() => null),
      fetch(`${url}/rest/v1/system_cloud_store?select=*`, { headers }).catch(() => null),
    ]);

    let changed = false;

    if (issuesRes && issuesRes.ok) {
      const issuesData = await issuesRes.json();
      if (Array.isArray(issuesData)) {
        const deletedSet = new Set(state.deletedIssueIds || []);
        const validRows = issuesData.filter((row: any) => !deletedSet.has(row.id));

        if (validRows.length === 0) {
          // Do not wipe locally stored tickets if Supabase happens to return an empty table
          if (!state.issues) state.issues = [];
        } else {
          state.issues = validRows.map((row: any) => {
            const existing = (state.issues || []).find((i: any) => i.id === row.id);
            return {
              id: row.id,
              client: row.client || existing?.client || 'عميل',
              clientEmail: row.client_email || existing?.clientEmail || undefined,
              clientPhone: row.client_phone || existing?.clientPhone || undefined,
              tag: row.tag || existing?.tag || 'VIP Client',
              type: row.type || existing?.type || 'تقني / Technical',
              desc: row.desc_text || existing?.desc || '',
              assigned: row.assigned || existing?.assigned || 'فريق الدعم',
              owner: row.owner || existing?.owner || 'محمد علي',
              priority: row.priority || existing?.priority || 'Medium',
              status: row.status || existing?.status || 'Open',
              workTime: row.worktime ?? existing?.workTime ?? 0,
              csat: row.csat ?? existing?.csat ?? 5,
              createdAt: row.created_at || existing?.createdAt || new Date().toISOString(),
              dueDate: row.due_date || existing?.dueDate || new Date().toISOString(),
              timeline: Array.isArray(row.timeline) && row.timeline.length > 0 ? row.timeline : (existing?.timeline || []),
              comments: Array.isArray(row.comments) && row.comments.length > 0 ? row.comments : (existing?.comments || []),
              resolutionReason: existing?.resolutionReason || undefined,
              resolvedAt: existing?.resolvedAt || undefined,
              attachment: row.attachment || existing?.attachment || undefined,
            };
          });
          state.isSeeded = true;
          changed = true;
        }
      }
    }

    if (usersRes && usersRes.ok) {
      const usersData = await usersRes.json();
      if (Array.isArray(usersData)) {
        const deletedUserSet = new Set(state.deletedUserIds || []);
        const mapRemoteUser = (row: any) => ({
          id: row.id,
          name: row.name,
          username: row.username,
          email: row.email,
          role: row.role,
          department: row.department,
          avatar: row.avatar || 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=100&h=100&fit=crop&crop=faces',
          permissions: Array.isArray(row.permissions) ? row.permissions : [],
          password: row.password || getDefaultPasswordForRole(row.role),
        });

        if (state.isSeeded && Array.isArray(state.users) && state.users.length > 0) {
          // Only remove remote users that were explicitly deleted; merge any newly created remote users
          const mergedMap = new Map<string, any>();
          for (const localUser of state.users) {
            if (localUser?.id && !deletedUserSet.has(localUser.id)) {
              mergedMap.set(localUser.id, localUser);
            }
          }
          for (const row of usersData) {
            if (!row?.id) continue;
            if (deletedUserSet.has(row.id)) {
              deleteUserFromSupabase(row.id).catch(() => {});
              continue;
            }
            if (!mergedMap.has(row.id)) {
              mergedMap.set(row.id, mapRemoteUser(row));
              changed = true;
            }
          }
          const nextUsers = Array.from(mergedMap.values());
          if (nextUsers.length !== state.users.length) {
            state.users = nextUsers;
            changed = true;
          }
        } else if (usersData.length > 0) {
          state.users = usersData
            .filter((row: any) => row?.id && !deletedUserSet.has(row.id))
            .map(mapRemoteUser);
          changed = true;
        }
      }
    }

    if (cabRes && cabRes.ok) {
      const cabData = await cabRes.json();
      if (Array.isArray(cabData)) {
        if (state.isSeeded && Array.isArray(state.cabActivities) && state.cabActivities.length === 0) {
          if (cabData.length > 0) {
            for (const orphan of cabData) {
              deleteCabActivityFromSupabase(orphan.id).catch(() => {});
            }
          }
        } else if (cabData.length > 0) {
          state.cabActivities = cabData.map((row: any) => ({
            id: row.id,
            activityName: row.activity_name || row.activityName || 'نشاط صيانة',
            scope: row.scope,
            impactedServices: row.impacted_services || row.impactedServices,
            serviceImpact: row.service_impact || row.serviceImpact,
            stopServiceTargetSystem: row.stop_service_target_system || row.stopServiceTargetSystem,
            stoppedSystemName: row.stopped_system_name || row.stoppedSystemName,
            downtimeRequired: row.downtime_required || row.downtimeRequired || 'No',
            date: row.date,
            startTime: row.start_time || row.startTime,
            endTime: row.end_time || row.endTime,
            maintenanceWindow: row.maintenance_window || row.maintenanceWindow,
            requestor: row.requestor,
            tpm: row.tpm,
            changeManagement: row.change_management || row.changeManagement,
            status: row.status || 'Pending Approval',
            riskLevel: row.risk_level || row.riskLevel || 'Low',
            rollbackPlan: row.rollback_plan || row.rollbackPlan,
            rollbackReason: row.rollback_reason || row.rollbackReason,
            comments: row.comments || [],
            auditTrail: row.audit_trail || row.auditTrail || [],
            createdAt: row.created_at || row.createdAt || new Date().toISOString(),
          }));
          changed = true;
        }
      }
    }

    if (crisisRes && crisisRes.ok) {
      const crisisData = await crisisRes.json();
      if (Array.isArray(crisisData)) {
        if (state.isSeeded && Array.isArray(state.crisisIncidents) && state.crisisIncidents.length === 0) {
          if (crisisData.length > 0) {
            for (const orphan of crisisData) {
              deleteCrisisIncidentFromSupabase(orphan.id).catch(() => {});
            }
          }
        } else if (crisisData.length > 0) {
          state.crisisIncidents = crisisData.map((row: any) => ({
            id: row.id,
            sender: row.sender || 'Tech-IM',
            systemAffected: row.system_affected || row.systemAffected || 'Unknown',
            startTime: row.start_time || row.startTime || '',
            closureTime: row.closure_time || row.closureTime || '',
            impact: row.impact || '',
            description: row.description || '',
            rootCause: row.root_cause || row.rootCause || '',
            owner: row.owner || '',
            status: row.status || 'Open',
            severity: row.severity || undefined,
            notes: row.notes || undefined,
            createdBy: row.created_by || row.createdBy || undefined,
            closedBy: row.closed_by || row.closedBy || undefined,
            createdAt: row.created_at || row.createdAt || new Date().toISOString(),
            updatedAt: row.updated_at || row.updatedAt || undefined,
          }));
          changed = true;
        }
      }
    }

    if (personalTasksRes && personalTasksRes.ok) {
      const ptData = await personalTasksRes.json();
      if (Array.isArray(ptData) && ptData.length > 0) {
        state.personalTasks = ptData.map((row: any) => ({
          id: row.id,
          userId: row.user_id || row.userId || '',
          userName: row.user_name || row.userName || undefined,
          dateKey: row.date_key || row.dateKey || '',
          bucket: row.bucket || 'new',
          title: row.title || '',
          notes: row.notes || undefined,
          priority: row.priority || 'Normal',
          waitingOn: row.waiting_on || row.waitingOn || undefined,
          followUpAt: row.follow_up_at || row.followUpAt || undefined,
          followUpDateTime: row.follow_up_date_time || row.followUpDateTime || undefined,
          reminderTriggeredAt: row.reminder_triggered_at || row.reminderTriggeredAt || undefined,
          reminderDismissed: Boolean(row.reminder_dismissed ?? row.reminderDismissed),
          linkedTicketId: row.linked_ticket_id || row.linkedTicketId || undefined,
          completedAt: row.completed_at || row.completedAt || undefined,
          createdAt: row.created_at || row.createdAt || new Date().toISOString(),
          updatedAt: row.updated_at || row.updatedAt || new Date().toISOString(),
        }));
        changed = true;
      }
    }

    if (storeRes && storeRes.ok) {
      const storeData = await storeRes.json();
      if (Array.isArray(storeData)) {
        for (const item of storeData) {
          if (item.key === 'categories' && Array.isArray(item.data)) {
            if (!state.isSeeded || !state.categories || state.categories.length === 0) {
              state.categories = item.data;
              changed = true;
            }
          } else if (item.key === 'tags' && Array.isArray(item.data)) {
            if (!state.isSeeded || !state.tags || state.tags.length === 0) {
              state.tags = item.data;
              changed = true;
            }
          } else if (item.key === 'canned_responses' && Array.isArray(item.data)) {
            if (!state.isSeeded || !state.cannedResponses || state.cannedResponses.length === 0) {
              state.cannedResponses = item.data;
              changed = true;
            }
          } else if (item.key === 'general_settings' && item.data) {
            if (!state.generalSettings) {
              state.generalSettings = item.data;
              changed = true;
            }
          } else if (item.key === 'sound_settings' && item.data) {
            if (!state.soundSettings) {
              state.soundSettings = item.data;
              changed = true;
            }
          } else if (item.key === 'external_vendors' && Array.isArray(item.data)) {
            if (!state.externalVendors || state.externalVendors.length === 0) {
              state.externalVendors = item.data;
              changed = true;
            }
          } else if (item.key === 'sla_settings' && item.data) {
            if (!state.slaSettings) {
              state.slaSettings = item.data;
              changed = true;
            }
          } else if (item.key === 'audit_logs' && Array.isArray(item.data)) {
            if (!state.auditLogs || state.auditLogs.length === 0) {
              state.auditLogs = item.data;
              changed = true;
            }
          } else if (item.key === 'scheduled_reports' && Array.isArray(item.data)) {
            if (!state.scheduledReports || state.scheduledReports.length === 0) {
              state.scheduledReports = item.data;
              changed = true;
            }
          } else if (item.key === 'handover_logs' && Array.isArray(item.data)) {
            if (!state.handoverLogs || state.handoverLogs.length === 0) {
              state.handoverLogs = item.data;
              changed = true;
            }
          } else if (item.key === 'shift_roster' && item.data && typeof item.data === 'object') {
            if (!state.shiftRoster || !Array.isArray(state.shiftRoster.weeks) || state.shiftRoster.weeks.length === 0) {
              state.shiftRoster = normalizeRosterStore(item.data);
              changed = true;
            }
          } else if (item.key === 'handover_whatsapp_config' && item.data && typeof item.data === 'object') {
            state.handoverWhatsAppConfig = sanitizeHandoverWhatsAppConfig(item.data);
            changed = true;
          } else if (item.key === 'knowledge_center' && item.data && typeof item.data === 'object') {
            state.knowledgeCenter = item.data;
            changed = true;
          } else if (item.key === 'password_reset_requests' && Array.isArray(item.data)) {
            if (!state.passwordResetRequests || state.passwordResetRequests.length === 0) {
              state.passwordResetRequests = item.data;
              changed = true;
            }
          } else if (item.key === 'epayment_jira_tickets' && Array.isArray(item.data)) {
            if (!state.epaymentJiraTickets || state.epaymentJiraTickets.length === 0) {
              state.epaymentJiraTickets = item.data;
              changed = true;
            }
          } else if (item.key === 'google_meet_rooms' && Array.isArray(item.data)) {
            if (!state.meetRooms || state.meetRooms.length === 0) {
              state.meetRooms = item.data;
              changed = true;
            }
          } else if (item.key === 'deleted_user_ids' && Array.isArray(item.data)) {
            const mergedDeleted = new Set([
              ...(state.deletedUserIds || []),
              ...item.data.filter((id: any) => typeof id === 'string' && id.trim()),
            ]);
            if (mergedDeleted.size !== (state.deletedUserIds || []).length) {
              state.deletedUserIds = Array.from(mergedDeleted);
              changed = true;
            }
            const beforeCount = (state.users || []).length;
            state.users = (state.users || []).filter((u: any) => u?.id && !mergedDeleted.has(u.id));
            if (state.users.length !== beforeCount) {
              changed = true;
            }
          } else if (typeof item.key === 'string' && item.key.startsWith('user_preferences_') && item.data && typeof item.data === 'object') {
            const prefUserId = item.key.slice('user_preferences_'.length);
            if (prefUserId) {
              if (!state.userPreferences) state.userPreferences = {};
              state.userPreferences[prefUserId] = item.data;
              changed = true;
            }
          }
        }
      }
    }

    lastSupabaseSync = Date.now();
    if (changed) {
      saveDatabase(true, { skipAutoPush: true });
      console.log(`[Supabase-Sync] Synced with Supabase: ${state.issues.length} issues, ${state.users.length} users, ${state.cabActivities.length} CAB, ${state.crisisIncidents.length} crisis`);
    }
  } catch (e) {
    lastSupabaseSync = Date.now();
    handleSupabaseFetchError(url, 'Supabase-Sync', e);
  }
}

async function pushIssueToSupabase(issue: any) {
  const creds = getSupabaseCredentials();
  if (!creds) return;

  const headers = {
    apikey: creds.key,
    Authorization: `Bearer ${creds.key}`,
    'Content-Type': 'application/json',
    Prefer: 'resolution=merge-duplicates',
  };

  const payload = {
    id: issue.id,
    client: issue.client || 'عميل',
    client_email: issue.clientEmail || null,
    client_phone: issue.clientPhone || null,
    tag: issue.tag || 'General',
    type: issue.type || 'تقني / Technical',
    desc_text: issue.desc || '',
    assigned: issue.assigned || 'فريق الدعم',
    owner: issue.owner || 'محمد علي',
    priority: issue.priority || 'Medium',
    status: issue.status || 'Open',
    worktime: issue.workTime || 0,
    csat: issue.csat || 5,
    created_at: issue.createdAt || new Date().toISOString(),
    due_date: issue.dueDate || new Date().toISOString(),
    timeline: issue.timeline || [],
    comments: issue.comments || [],
    attachment: issue.attachment || null,
  };

  try {
    await fetch(`${creds.url}/rest/v1/issues`, {
      method: 'POST',
      headers,
      body: JSON.stringify([payload]),
    });
  } catch (err) {
    handleSupabaseFetchError(creds.url, 'Supabase-Push-Issue', err);
  }
}

// Initial sync with Supabase (skipped if unreachable)
syncWithSupabase(true).catch(() => {});

// Express app setup
const app = express();
app.disable('x-powered-by');
app.set('trust proxy', 1);

const getClientIp = (req: express.Request): string => {
  const fwd = req.headers['x-forwarded-for'];
  const raw = Array.isArray(fwd) ? fwd[0] : (fwd || req.socket.remoteAddress || 'unknown');
  return String(raw).split(',')[0].trim() || 'unknown';
};

// Sliding-window rate limiter helper
const createSlidingWindowLimiter = (windowMs: number, maxAttempts: number) => {
  const buckets = new Map<string, number[]>();
  const cleanupThreshold = 500;

  const prune = (now: number) => {
    if (buckets.size < cleanupThreshold) return;
    for (const [k, list] of buckets.entries()) {
      const fresh = list.filter((ts) => now - ts < windowMs);
      if (fresh.length === 0) buckets.delete(k);
      else buckets.set(k, fresh);
    }
  };

  return {
    check(key: string): { allowed: boolean; retryAfterSec: number; remaining: number } {
      const now = Date.now();
      prune(now);
      const list = (buckets.get(key) || []).filter((ts) => now - ts < windowMs);
      buckets.set(key, list);
      if (list.length >= maxAttempts) {
        const oldest = list[0] || now;
        const retryAfterSec = Math.max(1, Math.ceil((oldest + windowMs - now) / 1000));
        return { allowed: false, retryAfterSec, remaining: 0 };
      }
      return { allowed: true, retryAfterSec: 0, remaining: Math.max(0, maxAttempts - list.length) };
    },
    hit(key: string): void {
      const now = Date.now();
      const list = (buckets.get(key) || []).filter((ts) => now - ts < windowMs);
      list.push(now);
      buckets.set(key, list);
    },
    reset(key: string): void {
      buckets.delete(key);
    },
  };
};

const loginIdentifierLimiter = createSlidingWindowLimiter(10 * 60 * 1000, 8);
const loginIpLimiter = createSlidingWindowLimiter(10 * 60 * 1000, 25);
const publicPortalSubmitLimiter = createSlidingWindowLimiter(10 * 60 * 1000, 8);
const publicPortalInteractionLimiter = createSlidingWindowLimiter(10 * 60 * 1000, 25);
const aiExtractLimiter = createSlidingWindowLimiter(10 * 60 * 1000, 20);

const isAllowedRequestOrigin = (req: express.Request, originHeader: string): boolean => {
  try {
    const parsedOrigin = new URL(originHeader);
    const reqHost = String(req.headers['x-forwarded-host'] || req.headers.host || '').split(',')[0].trim().toLowerCase();
    if (reqHost && parsedOrigin.host.toLowerCase() === reqHost) return true;
    const configuredAppUrl = (process.env.APP_URL || '').trim();
    if (configuredAppUrl) {
      const parsedAppUrl = new URL(configuredAppUrl);
      if (parsedOrigin.origin === parsedAppUrl.origin) return true;
    }
    if (/^(localhost|127\.0\.0\.1)(:\d+)?$/i.test(parsedOrigin.host)) return true;
    return false;
  } catch {
    return false;
  }
};

// Security headers & strict origin policy (preserves iframe embedding in AI Studio preview)
app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(self), geolocation=()');
  res.setHeader('Cross-Origin-Opener-Policy', 'same-origin-allow-popups');

  if (req.path.startsWith('/api/')) {
    res.setHeader('Cache-Control', 'no-store');
    const originHeader = typeof req.headers.origin === 'string' ? req.headers.origin.trim() : '';
    if (originHeader) {
      if (isAllowedRequestOrigin(req, originHeader)) {
        res.setHeader('Access-Control-Allow-Origin', originHeader);
        res.setHeader('Vary', 'Origin');
        res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PUT,DELETE,OPTIONS');
        res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
      } else if (['POST', 'PUT', 'DELETE', 'PATCH'].includes(req.method.toUpperCase())) {
        res.status(403).json({ status: 'error', error: 'Origin not allowed for API mutation.' });
        return;
      }
    }
    if (req.method.toUpperCase() === 'OPTIONS') {
      res.status(204).end();
      return;
    }
  }
  next();
});

app.use(express.json({ limit: '20mb' }));
app.use(express.text({ type: 'text/plain', limit: '20mb' }));
app.use((err: any, _req: any, res: any, next: any) => {
  if (err && (err.type === 'entity.too.large' || err.status === 413)) {
    res.status(413).json({ error: 'حجم الصورة أو البيانات أكبر من الحد المسموح (20MB).' });
    return;
  }
  if (err instanceof SyntaxError && 'body' in err) {
    res.status(400).json({ error: 'صيغة الطلب غير صالحة (Invalid JSON).' });
    return;
  }
  next(err);
});
app.get('/favicon.ico', (_req, res) => res.status(204).end());

// Active team members presence & ticket collision tracking
interface ConnectedClient {
  ws: WebSocket;
  id: string;
  authenticated: boolean;
  authSession: AuthSessionPayload | null;
  userId?: string;
  name?: string;
  role?: string;
  department?: string;
  location?: string;
  joinedAt: string;
  lastPing: number;
}
const connectedClients = new Map<WebSocket, ConnectedClient>();

// Ticket Collision Detection State: Map of WebSocket to active ticket view
interface ActiveTicketView {
  ticketId: string;
  userId: string;
  userName: string;
  userRole: string;
  userAvatar?: string;
  action: 'viewing' | 'editing' | 'working';
  timestamp: number;
}
const activeTicketViews = new Map<WebSocket, ActiveTicketView>();

const getCollisionsMap = (): Record<string, ActiveTicketView[]> => {
  const map: Record<string, ActiveTicketView[]> = {};
  const now = Date.now();
  for (const [ws, view] of activeTicketViews.entries()) {
    if (ws.readyState === WebSocket.OPEN && now - view.timestamp < 60000) {
      if (!map[view.ticketId]) map[view.ticketId] = [];
      map[view.ticketId].push(view);
    } else {
      activeTicketViews.delete(ws);
    }
  }
  return map;
};

const broadcastCollisions = () => {
  broadcast({
    type: 'collisions:updated',
    collisions: getCollisionsMap(),
  });
};

const getActiveUsersList = () => {
  const users: any[] = [];
  const seen = new Set<string>();
  for (const client of connectedClients.values()) {
    if (client.authenticated && client.name && !seen.has(client.name)) {
      seen.add(client.name);
      users.push({
        id: client.id,
        name: client.name,
        role: client.role || 'Member',
        department: client.department || 'الدعم الفني',
        location: client.location || 'فرع رئيسي',
        joinedAt: client.joinedAt,
      });
    }
  }
  return users;
};

// Broadcast to authenticated connected WebSockets only
const broadcast = (data: any, excludeWs?: WebSocket) => {
  const message = JSON.stringify(data);
  for (const [ws, info] of connectedClients) {
    if (info.authenticated && ws !== excludeWs && ws.readyState === WebSocket.OPEN) {
      try {
        ws.send(message);
      } catch (err) {
        console.error('[WS] Broadcast send error:', err);
      }
    }
  }
};

const broadcastPresence = () => {
  const activeUsers = getActiveUsersList();
  broadcast({
    type: 'presence:updated',
    activeUsers,
    totalConnections: connectedClients.size,
  });
};

// Deduplicate instant team alerts across WS & HTTP fallback
const seenTeamAlertIds = new Map<string, number>();

const processAndBroadcastTeamAlert = (
  alert: any,
  actor?: string,
  excludeWs?: WebSocket,
  clientInfo?: ConnectedClient
) => {
  const now = Date.now();
  for (const [key, ts] of seenTeamAlertIds.entries()) {
    if (now - ts > 5 * 60 * 1000) {
      seenTeamAlertIds.delete(key);
    }
  }

  const alertId =
    alert?.id || `alert-${now}-${Math.random().toString(36).substring(2, 6)}`;

  if (seenTeamAlertIds.has(alertId)) {
    const existing = (state.notifications || []).find((n: any) => n.id === alertId);
    return existing || { id: alertId, deduplicated: true };
  }
  seenTeamAlertIds.set(alertId, now);

  const authorName = actor || alert?.author || clientInfo?.name || 'فريق العمل';
  const alertPayload = {
    id: alertId,
    title: alert?.title || 'تنبيه سحابي فوري ⚡',
    desc: alert?.desc || 'إشعار فوري من خادم المنظومة السحابي',
    ticketId: alert?.ticketId || undefined,
    type: alert?.type || 'info',
    time: new Date().toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit' }),
    author: authorName,
    location: alert?.location || clientInfo?.location || undefined,
    senderId: alert?.senderId || undefined,
    timestamp: alert?.timestamp || now,
  };

  if (!state.notifications) state.notifications = [];
  state.notifications = [
    alertPayload,
    ...state.notifications.filter((n: any) => n.id !== alertPayload.id),
  ].slice(0, 50);
  saveDatabase();

  broadcast(
    {
      type: 'team:alert_received',
      alert: alertPayload,
      actor: authorName,
      timestamp: now,
    },
    excludeWs
  );

  return alertPayload;
};

// Sanitize ticket for public Customer Portal view (strips staff emails/phones/internal payloads)
const sanitizeTicketForCustomerPortal = (issue: any) => {
  if (!issue || typeof issue !== 'object') return null;
  return {
    id: issue.id,
    client: issue.client || 'عميل',
    tag: issue.tag || '',
    type: issue.type || '',
    desc: issue.desc || '',
    assigned: issue.assigned || '',
    owner: issue.owner || '',
    priority: issue.priority || 'Medium',
    status: issue.status || 'Open',
    createdAt: issue.createdAt,
    dueDate: issue.dueDate,
    resolvedAt: issue.resolvedAt,
    slaPaused: Boolean(issue.slaPaused),
    csat: typeof issue.csat === 'number' ? issue.csat : 0,
    clientNotes: issue.clientNotes || '',
    submittedByClient: Boolean(issue.submittedByClient),
    externalOwnerDetails: issue.externalOwnerDetails?.externalTicketId
      ? { externalTicketId: issue.externalOwnerDetails.externalTicketId }
      : undefined,
    comments: Array.isArray(issue.comments)
      ? issue.comments.slice(-30).map((c: any) => ({
          id: c.id,
          user: c.user,
          text: c.text,
          time: c.time,
        }))
      : [],
    timeline: Array.isArray(issue.timeline)
      ? issue.timeline.slice(0, 40).map((t: any) => ({
          id: t.id,
          time: t.time,
          actor: t.actor,
          title: t.title,
          details: t.details,
          type: t.type,
        }))
      : [],
  };
};

// API: Minimal Public Bootstrap for Login Screen (zero private issues/users/tokens leaked)
app.get('/api/public/bootstrap', (_req, res) => {
  const g = state.generalSettings || null;
  const safeGeneralSettings = g
    ? {
        appName: g.appName,
        appLogoIcon: g.appLogoIcon,
        appBadge: g.appBadge,
        appSubtitle: g.appSubtitle,
        companyName: g.companyName,
        customFooterNote: g.customFooterNote,
        welcomeBannerTitle: g.welcomeBannerTitle,
        welcomeBannerBadge: g.welcomeBannerBadge,
        welcomeBannerDesc: g.welcomeBannerDesc,
        systemBrightness: g.systemBrightness,
        badgeStyle: g.badgeStyle,
      }
    : null;
  const adminContacts = (Array.isArray(state.users) ? state.users : [])
    .filter((u: any) => u?.role === 'Admin')
    .map((u: any) => ({
      id: u.id,
      name: u.name,
      department: u.department || 'الإدارة العامة',
      email: u.email || '',
    }));

  res.json({
    status: 'ok',
    generalSettings: safeGeneralSettings,
    adminContacts,
    isSeeded: Boolean(state.isSeeded || (Array.isArray(state.users) && state.users.length > 0)),
  });
});

// API: Scoped Public Customer Portal Ticket Lookup (requires explicit search query >= 3 chars)
app.get('/api/public/customer-tickets/lookup', (req, res) => {
  const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
  const statusFilter = typeof req.query.status === 'string' ? req.query.status.trim() : 'All';
  if (q.length < 3) {
    res.json({ status: 'ok', tickets: [] });
    return;
  }
  const lowerQ = q.toLowerCase();
  const normalizedPhoneQ = q.replace(/[^\d]/g, '');
  const matched = (state.issues || [])
    .filter((i: any) => {
      if (!i || !i.id) return false;
      const matchesId = String(i.id).toLowerCase() === lowerQ || (q.length >= 4 && String(i.id).toLowerCase().includes(lowerQ));
      const matchesClient = q.length >= 3 && String(i.client || '').toLowerCase().includes(lowerQ);
      const itemPhoneDigits = String(i.clientPhone || '').replace(/[^\d]/g, '');
      const matchesPhone = normalizedPhoneQ.length >= 6 && itemPhoneDigits.includes(normalizedPhoneQ);
      const matchesExt = String(i.externalOwnerDetails?.externalTicketId || '').toLowerCase().includes(lowerQ);
      return matchesId || matchesClient || matchesPhone || matchesExt;
    })
    .filter((i: any) => {
      if (statusFilter === 'Open') return i.status !== 'Resolved' && i.status !== 'Closed';
      if (statusFilter === 'Resolved') return i.status === 'Resolved' || i.status === 'Closed';
      return true;
    })
    .slice(0, 20)
    .map(sanitizeTicketForCustomerPortal)
    .filter(Boolean);

  res.json({ status: 'ok', tickets: matched });
});

// API: Public Customer Portal Ticket Submission (rate-limited, strictly scoped fields)
app.post('/api/public/customer-tickets', (req, res) => {
  const ip = getClientIp(req);
  const check = publicPortalSubmitLimiter.check(ip);
  if (!check.allowed) {
    res.setHeader('Retry-After', String(check.retryAfterSec));
    res.status(429).json({
      status: 'error',
      error: 'تم إرسال عدة بلاغات متتالية من نفس الاتصال. يرجى الانتظار قليلاً قبل المحاولة مجدداً.',
    });
    return;
  }
  publicPortalSubmitLimiter.hit(ip);

  const body = req.body || {};
  const client = typeof body.client === 'string' ? body.client.trim().slice(0, 120) : '';
  const desc = typeof body.desc === 'string' ? body.desc.trim().slice(0, 3000) : '';
  if (!client || !desc) {
    res.status(400).json({ status: 'error', error: 'يرجى إدخال اسم العميل ووصف البلاغ.' });
    return;
  }

  let nextNum = 1001;
  const existingIds = new Set((state.issues || []).map((i: any) => String(i.id || '').toUpperCase()));
  const deletedSet = new Set((state.deletedIssueIds || []).map((id) => String(id).toUpperCase()));
  while (existingIds.has(`INC-${nextNum}`) || deletedSet.has(`INC-${nextNum}`)) {
    nextNum++;
  }

  const nowIso = new Date().toISOString();
  const allowedPriority = ['Low', 'Medium', 'High', 'Critical'].includes(body.priority) ? body.priority : 'Medium';
  const defaultHours = allowedPriority === 'Critical' ? 2 : allowedPriority === 'High' ? 6 : allowedPriority === 'Low' ? 48 : 24;
  const dueDate = new Date(Date.now() + defaultHours * 3600 * 1000).toISOString();

  const newIssue = {
    id: `INC-${nextNum}`,
    client,
    clientEmail: isValidEmailAddress(body.clientEmail) ? body.clientEmail.trim().slice(0, 120) : undefined,
    clientPhone: typeof body.clientPhone === 'string' ? body.clientPhone.trim().slice(0, 32) : undefined,
    tag: typeof body.tag === 'string' && body.tag.trim() ? body.tag.trim().slice(0, 60) : (state.tags?.[0] || 'بوابة العملاء'),
    type: typeof body.type === 'string' && body.type.trim() ? body.type.trim().slice(0, 80) : (state.categories?.[0]?.name || 'تقني / Technical'),
    desc,
    assigned: state.categories?.find((c: any) => c.name === body.type)?.assignedTeam || state.categories?.[0]?.assignedTeam || 'فريق الدعم',
    owner: 'بوابة العملاء',
    priority: allowedPriority,
    status: 'Open',
    createdAt: nowIso,
    dueDate,
    workTime: 0,
    isWorkingNow: false,
    activeWorker: null,
    csat: 0,
    submittedByClient: true,
    comments: [],
    timeline: [
      {
        id: `t-${Date.now()}`,
        time: 'الآن',
        actor: client,
        title: 'بلاغ وارد من بوابة العملاء 🌐',
        details: 'تم تسجيل البلاغ عبر بوابة خدمة العملاء ومتابعته فورياً.',
        type: 'create',
      },
    ],
  };

  state.issues = [newIssue, ...(state.issues || [])];
  state.isSeeded = true;
  saveDatabase();
  pushIssueToSupabase(newIssue).catch(() => {});

  broadcast({
    type: 'ticket:created',
    issue: newIssue,
    author: client,
    location: 'بوابة العملاء',
    timestamp: nowIso,
  });

  res.json({ status: 'ok', ticket: sanitizeTicketForCustomerPortal(newIssue) });
});

// API: Public Customer Portal Ticket Comment
app.post('/api/public/customer-tickets/:id/comment', (req, res) => {
  const ip = getClientIp(req);
  const check = publicPortalInteractionLimiter.check(ip);
  if (!check.allowed) {
    res.setHeader('Retry-After', String(check.retryAfterSec));
    res.status(429).json({ status: 'error', error: 'تم إرسال عدة طلبات متتالية، يرجى الانتظار قليلاً.' });
    return;
  }
  publicPortalInteractionLimiter.hit(ip);

  const { id } = req.params;
  const text = typeof req.body?.text === 'string' ? req.body.text.trim().slice(0, 1500) : '';
  if (!id || !text) {
    res.status(400).json({ status: 'error', error: 'نص التعليق مطلوب.' });
    return;
  }

  let updatedIssue: any = null;
  state.issues = (state.issues || []).map((i: any) => {
    if (String(i.id).toLowerCase() === String(id).toLowerCase()) {
      if (i.status === 'Resolved' || i.status === 'Closed') return i;
      const actor = i.client || 'العميل';
      const newComment = {
        id: `c-${Date.now()}`,
        user: actor,
        text,
        time: 'الآن',
      };
      const timeline = [
        {
          id: `t-${Date.now()}`,
          time: 'الآن',
          actor,
          title: 'رد من العميل عبر البوابة 💬',
          details: text.slice(0, 80),
          type: 'comment',
        },
        ...(i.timeline || []),
      ];
      updatedIssue = { ...i, comments: [...(i.comments || []), newComment], timeline };
      return updatedIssue;
    }
    return i;
  });

  if (!updatedIssue) {
    res.status(404).json({ status: 'error', error: 'التذكرة غير موجودة أو تم إغلاقها بالفعل.' });
    return;
  }

  saveDatabase();
  pushIssueToSupabase(updatedIssue).catch(() => {});
  broadcast({
    type: 'ticket:updated',
    issue: updatedIssue,
    actor: updatedIssue.client || 'العميل',
    changeType: 'رد من العميل',
    details: text.slice(0, 80),
    timestamp: new Date().toISOString(),
  });

  res.json({ status: 'ok', ticket: sanitizeTicketForCustomerPortal(updatedIssue) });
});

// API: Public Customer Portal CSAT Rating (resolved/closed tickets only)
app.post('/api/public/customer-tickets/:id/csat', (req, res) => {
  const ip = getClientIp(req);
  const check = publicPortalInteractionLimiter.check(ip);
  if (!check.allowed) {
    res.setHeader('Retry-After', String(check.retryAfterSec));
    res.status(429).json({ status: 'error', error: 'تم إرسال عدة طلبات متتالية، يرجى الانتظار قليلاً.' });
    return;
  }
  publicPortalInteractionLimiter.hit(ip);

  const { id } = req.params;
  const rating = Math.round(Number(req.body?.csat));
  const clientNotes = typeof req.body?.clientNotes === 'string' ? req.body.clientNotes.trim().slice(0, 500) : '';
  if (!id || !Number.isFinite(rating) || rating < 1 || rating > 5) {
    res.status(400).json({ status: 'error', error: 'يرجى اختيار تقييم صحيح من 1 إلى 5.' });
    return;
  }

  let updatedIssue: any = null;
  state.issues = (state.issues || []).map((i: any) => {
    if (String(i.id).toLowerCase() === String(id).toLowerCase()) {
      if (i.status !== 'Resolved' && i.status !== 'Closed') return i;
      const actor = i.client || 'العميل';
      const timeline = [
        {
          id: `t-${Date.now()}`,
          time: 'الآن',
          actor,
          title: 'تقييم رضا العميل (CSAT)',
          details: `تم تسجيل تقييم الخدمة (${rating} من 5)${clientNotes ? `: ${clientNotes}` : '.'}`,
          type: 'comment',
        },
        ...(i.timeline || []),
      ];
      updatedIssue = { ...i, csat: rating, clientNotes, timeline };
      return updatedIssue;
    }
    return i;
  });

  if (!updatedIssue) {
    res.status(404).json({ status: 'error', error: 'يمكن تقييم التذاكر المنجزة أو المغلقة فقط.' });
    return;
  }

  saveDatabase();
  pushIssueToSupabase(updatedIssue).catch(() => {});
  broadcast({
    type: 'ticket:updated',
    issue: updatedIssue,
    actor: updatedIssue.client || 'العميل',
    changeType: 'تقييم رضا العميل',
    details: `${rating} من 5`,
    timestamp: new Date().toISOString(),
  });

  res.json({ status: 'ok', ticket: sanitizeTicketForCustomerPortal(updatedIssue) });
});

// API: Health check (minimal non-sensitive response)
app.get('/api/health', (_req, res) => {
  const creds = getSupabaseCredentials();
  res.json({
    status: 'healthy',
    timestamp: new Date().toISOString(),
    supabaseReachable: Boolean(creds),
  });
});

// API: Get complete state (Authenticated staff only)
app.get('/api/state', requireAuth, async (req, res) => {
  try {
    await syncWithSupabase(req.query.fresh === '1' || (!state.isSeeded && (!state.issues || state.issues.length === 0)));
  } catch {}
  res.json({
    status: 'ok',
    state: sanitizeStateForClient(state),
    activeUsers: getActiveUsersList(),
    totalConnections: Array.from(connectedClients.values()).filter((c) => c.authenticated).length,
    collisions: getCollisionsMap(),
  });
});

app.get('/api/reload-db', requireAdmin, (_req, res) => {
  loadDatabase();
  res.json({ status: 'ok', count: state.issues?.length || 0, state: sanitizeStateForClient(state) });
});

// API: Get active ticket collisions
app.get('/api/collisions', requireAuth, (_req, res) => {
  res.json({
    status: 'ok',
    collisions: getCollisionsMap(),
  });
});

// API: Notifications CRUD
app.get('/api/notifications', requireAuth, (_req, res) => {
  res.json({ status: 'ok', notifications: state.notifications || [] });
});

const seenNotificationIds = new Map<string, number>();

const processAndBroadcastNotification = (notification: any, actor?: string, excludeWs?: WebSocket) => {
  if (!notification || !notification.id) return;
  const now = Date.now();
  for (const [k, ts] of seenNotificationIds.entries()) {
    if (now - ts > 5 * 60 * 1000) seenNotificationIds.delete(k);
  }
  if (seenNotificationIds.has(notification.id)) return;
  seenNotificationIds.set(notification.id, now);

  state.notifications = [
    notification,
    ...(state.notifications || []).filter((n: any) => n.id !== notification.id),
  ].slice(0, 50);
  saveDatabase();
  broadcast(
    {
      type: 'notification:created',
      notification,
      actor: actor || notification.author || 'عضو في الفريق',
    },
    excludeWs
  );
};

app.post('/api/notifications', requireAuth, (req, res) => {
  const authUser = (req as any).authUser as AuthSessionPayload;
  const { notification, actor } = req.body || {};
  processAndBroadcastNotification(notification, actor || authUser?.username);
  res.json({ status: 'ok', count: state.notifications?.length || 0 });
});

app.delete('/api/notifications', requireAuth, (req, res) => {
  const authUser = (req as any).authUser as AuthSessionPayload;
  const actor = req.body?.actor || req.query.actor || authUser?.username || 'عضو في الفريق';
  state.notifications = [];
  saveDatabase();
  broadcast({
    type: 'notifications:cleared',
    actor,
  });
  res.json({ status: 'ok', message: 'All notifications cleared' });
});

app.delete('/api/notifications/:id', requireAuth, (req, res) => {
  const authUser = (req as any).authUser as AuthSessionPayload;
  const { id } = req.params;
  const actor = req.body?.actor || req.query.actor || authUser?.username || 'عضو في الفريق';
  if (id) {
    state.notifications = (state.notifications || []).filter((n: any) => n.id !== id);
    saveDatabase();
    broadcast({
      type: 'notification:cleared_single',
      id,
      actor,
    });
  }
  res.json({ status: 'ok', remaining: state.notifications?.length || 0 });
});

// API: Broadcast Instant Cloud Alert to all connected devices & team members
app.post('/api/team-alert', requireAuth, (req, res) => {
  const authUser = (req as any).authUser as AuthSessionPayload;
  const { alert, actor } = req.body || {};
  const alertPayload = processAndBroadcastTeamAlert(alert, actor || authUser?.username);
  res.json({ status: 'ok', alert: alertPayload });
});

// API: Initialize or seed server state if empty (locks to Admin once seeded)
app.post('/api/init-seed', (req, res) => {
  if (state.isSeeded || (Array.isArray(state.users) && state.users.length > 0)) {
    const session = getAuthenticatedUser(req);
    if (!session) {
      res.status(401).json({ status: 'error', error: 'Authentication required to modify seeded system.' });
      return;
    }
    if (session.role !== 'Admin') {
      res.status(403).json({ status: 'error', error: 'Admin privileges required.' });
      return;
    }
  }
  const initialData = req.body;
  if (!state.isSeeded) {
    if (initialData.issues && Array.isArray(initialData.issues)) {
      state.issues = initialData.issues;
    }
    if (initialData.categories && initialData.categories.length > 0) {
      state.categories = initialData.categories;
    }
    if (initialData.users && initialData.users.length > 0) {
      state.users = initialData.users;
    }
    if (initialData.tags) state.tags = initialData.tags;
    if (initialData.cannedResponses) state.cannedResponses = initialData.cannedResponses;
    if (initialData.generalSettings) state.generalSettings = initialData.generalSettings;
    if (initialData.soundSettings) state.soundSettings = initialData.soundSettings;
    if (initialData.auditLogs) state.auditLogs = initialData.auditLogs;
    if (Array.isArray(initialData.externalVendors) && initialData.externalVendors.length > 0) {
      state.externalVendors = initialData.externalVendors;
    }
    if (initialData.slaSettings) state.slaSettings = initialData.slaSettings;
    if (Array.isArray(initialData.cabActivities) && initialData.cabActivities.length > 0) {
      state.cabActivities = initialData.cabActivities;
    }
    if (Array.isArray(initialData.crisisIncidents) && initialData.crisisIncidents.length > 0) {
      state.crisisIncidents = initialData.crisisIncidents;
    }
    if (Array.isArray(initialData.epaymentJiraTickets) && initialData.epaymentJiraTickets.length > 0) {
      state.epaymentJiraTickets = initialData.epaymentJiraTickets;
    }
    if (Array.isArray(initialData.meetRooms) && initialData.meetRooms.length > 0) {
      state.meetRooms = initialData.meetRooms;
    }
    if (Array.isArray(initialData.managedIssues) && initialData.managedIssues.length > 0) {
      state.managedIssues = initialData.managedIssues;
    }
    if (Array.isArray(initialData.savedPresentations) && initialData.savedPresentations.length > 0) {
      state.savedPresentations = initialData.savedPresentations;
    }
    if (Array.isArray(initialData.personalTasks) && initialData.personalTasks.length > 0) {
      state.personalTasks = initialData.personalTasks;
    }
    if (initialData.supabaseConfig && !state.supabaseConfig) {
      state.supabaseConfig = initialData.supabaseConfig;
    }
    state.isSeeded = true;
    saveDatabase();
    console.log(`[Database] Seeded with ${state.issues.length} tickets, ${state.cabActivities?.length || 0} CAB activities from client.`);
  } else {
    let changed = false;
    if ((!state.cabActivities || state.cabActivities.length === 0) && Array.isArray(initialData.cabActivities) && initialData.cabActivities.length > 0) {
      state.cabActivities = initialData.cabActivities;
      changed = true;
    }
    if ((!state.crisisIncidents || state.crisisIncidents.length === 0) && Array.isArray(initialData.crisisIncidents) && initialData.crisisIncidents.length > 0) {
      state.crisisIncidents = initialData.crisisIncidents;
      changed = true;
    }
    if ((!state.epaymentJiraTickets || state.epaymentJiraTickets.length === 0) && Array.isArray(initialData.epaymentJiraTickets) && initialData.epaymentJiraTickets.length > 0) {
      state.epaymentJiraTickets = initialData.epaymentJiraTickets;
      changed = true;
    }
    if ((!state.meetRooms || state.meetRooms.length === 0) && Array.isArray(initialData.meetRooms) && initialData.meetRooms.length > 0) {
      state.meetRooms = initialData.meetRooms;
      changed = true;
    }
    if ((!state.managedIssues || state.managedIssues.length === 0) && Array.isArray(initialData.managedIssues) && initialData.managedIssues.length > 0) {
      state.managedIssues = initialData.managedIssues;
      changed = true;
    }
    if ((!state.savedPresentations || state.savedPresentations.length === 0) && Array.isArray(initialData.savedPresentations) && initialData.savedPresentations.length > 0) {
      state.savedPresentations = initialData.savedPresentations;
      changed = true;
    }
    if ((!state.personalTasks || state.personalTasks.length === 0) && Array.isArray(initialData.personalTasks) && initialData.personalTasks.length > 0) {
      state.personalTasks = initialData.personalTasks;
      changed = true;
    }
    if (!state.supabaseConfig && initialData.supabaseConfig) {
      state.supabaseConfig = initialData.supabaseConfig;
      changed = true;
    }
    if (changed) saveDatabase();
  }
  res.json({ status: 'ok', state: sanitizeStateForClient(state) });
});

// API: Create new ticket (Authenticated staff; public customers use /api/public/customer-tickets)
app.post('/api/issues', requireAuth, (req, res) => {
  const authUser = (req as any).authUser as AuthSessionPayload;
  const { issue, author, location } = req.body || {};
  if (!issue || !issue.id) {
    res.status(400).json({ error: 'Missing issue payload' });
    return;
  }

  // Ensure unique ID or replace if duplicate
  state.issues = [issue, ...(state.issues || []).filter((i) => i.id !== issue.id)];

  // Add audit log
  const newLog = {
    id: `a-${Date.now()}`,
    time: new Date().toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit' }),
    user: author || 'فريق العمل',
    action: 'إنشاء تذكرة سحابية',
    details: `تم إنشاء التذكرة ${issue.id} للعميل ${issue.client || ''} عبر السحابة الموحدة`,
  };
  state.auditLogs = [newLog, ...(state.auditLogs || []).slice(0, 99)];

  saveDatabase();
  pushIssueToSupabase(issue).catch(() => {});

  // Instant Realtime Broadcast to ALL team members across all regions!
  broadcast({
    type: 'ticket:created',
    issue,
    author: author || 'عضو في الفريق',
    location: location || 'فرع آخر',
    auditLog: newLog,
    timestamp: new Date().toISOString(),
  });

  res.json({ status: 'ok', issue, message: 'Ticket created and broadcasted to team' });
});

// API: Update an existing ticket
app.put('/api/issues/:id', requireAuth, (req, res) => {
  const { id } = req.params;
  const { issue, actor, changeType, details } = req.body || {};
  if (!issue) {
    res.status(400).json({ error: 'Missing issue payload' });
    return;
  }

  let found = false;
  state.issues = (state.issues || []).map((i) => {
    if (i.id === id) {
      found = true;
      return { ...i, ...issue };
    }
    return i;
  });

  if (!found) {
    // If not found, add it
    state.issues.unshift(issue);
  }

  let newLog: any = null;
  if (details) {
    newLog = {
      id: `a-${Date.now()}`,
      time: new Date().toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit' }),
      user: actor || 'عضو في الفريق',
      action: changeType || 'تحديث تذكرة سحابياً',
      details: details,
    };
    state.auditLogs = [newLog, ...(state.auditLogs || []).slice(0, 99)];
  }

  saveDatabase();
  pushIssueToSupabase(issue).catch(() => {});

  // Broadcast to all connected clients
  broadcast({
    type: 'ticket:updated',
    issue,
    actor: actor || 'عضو في الفريق',
    changeType,
    details,
    auditLog: newLog,
    timestamp: new Date().toISOString(),
  });

  res.json({ status: 'ok', issue });
});

// API: Add comment to a ticket
app.post('/api/issues/:id/comments', requireAuth, (req, res) => {
  const { id } = req.params;
  const { comment, actor } = req.body || {};
  if (!comment) {
    res.status(400).json({ error: 'Missing comment payload' });
    return;
  }

  let updatedIssue: any = null;
  state.issues = (state.issues || []).map((i) => {
    if (i.id === id) {
      const comments = [...(i.comments || []), comment];
      const timeline = [
        {
          id: `t-${Date.now()}`,
          time: 'الآن',
          actor: actor || 'الدعم الفني',
          title: 'رد / تعليق سحابي جديد 💬',
          details: comment.text ? comment.text.substring(0, 60) : '',
          type: 'comment',
        },
        ...(i.timeline || []),
      ];
      updatedIssue = { ...i, comments, timeline };
      return updatedIssue;
    }
    return i;
  });

  if (updatedIssue) {
    saveDatabase();
    broadcast({
      type: 'ticket:comment_added',
      issueId: id,
      issue: updatedIssue,
      comment,
      actor: actor || 'الدعم الفني',
    });
    res.json({ status: 'ok', issue: updatedIssue });
  } else {
    res.status(404).json({ error: 'Ticket not found' });
  }
});

// API: Bulk Delete Tickets (registered BEFORE :id route so "bulk" is not captured as :id)
app.delete('/api/issues/bulk', requireAdmin, async (req, res) => {
  const { issueIds, actor } = req.body || {};
  if (!Array.isArray(issueIds) || issueIds.length === 0) {
    res.status(400).json({ error: 'issueIds must be a non-empty array' });
    return;
  }

  if (!state.deletedIssueIds) state.deletedIssueIds = [];
  issueIds.forEach((id: string) => {
    if (!state.deletedIssueIds!.includes(id)) state.deletedIssueIds!.push(id);
  });

  const idsSet = new Set(issueIds);
  state.issues = (state.issues || []).filter((i) => !idsSet.has(i.id));
  state.isSeeded = true;

  const newLog = {
    id: `a-${Date.now()}`,
    time: new Date().toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit' }),
    user: (actor as string) || 'مدير النظام',
    action: 'حذف جماعي للتذاكر',
    details: `تم حذف ${issueIds.length} تذكرة نهائياً من الخادم والشبكة`,
  };
  state.auditLogs = [newLog, ...(state.auditLogs || []).slice(0, 99)];

  saveDatabase();
  deleteIssuesFromSupabase(issueIds).catch(() => {});
  pushSystemStoreToSupabase('deleted_issue_ids', state.deletedIssueIds).catch(() => {});

  broadcast({
    type: 'ticket:bulk_deleted',
    issueIds,
    actor: actor || 'مدير النظام',
  });

  res.json({ status: 'ok', message: `${issueIds.length} tickets deleted successfully` });
});

// API: Delete ALL Tickets (registered BEFORE :id route so "all" is not captured as :id)
app.delete('/api/issues/all', requireAdmin, async (req, res) => {
  const { actor } = req.body || {};
  const previousCount = state.issues?.length || 0;

  if (!state.deletedIssueIds) state.deletedIssueIds = [];
  (state.issues || []).forEach((i: any) => {
    if (i.id && !state.deletedIssueIds!.includes(i.id)) state.deletedIssueIds!.push(i.id);
  });

  state.issues = [];
  state.isSeeded = true;

  const newLog = {
    id: `a-${Date.now()}`,
    time: new Date().toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit' }),
    user: (actor as string) || 'مدير النظام',
    action: 'تفريغ كافة التذاكر',
    details: `تم مسح ووايب جميع التذاكر (${previousCount} تذكرة) نهائياً`,
  };
  state.auditLogs = [newLog, ...(state.auditLogs || []).slice(0, 99)];

  saveDatabase();
  pushSystemStoreToSupabase('deleted_issue_ids', state.deletedIssueIds).catch(() => {});

  const credsAll = getSupabaseCredentials();
  if (credsAll) {
    try {
      await fetch(`${credsAll.url}/rest/v1/issues?id=neq.dummy_clean_id`, {
        method: 'DELETE',
        headers: { apikey: credsAll.key, Authorization: `Bearer ${credsAll.key}` },
      });
    } catch (err) {
      handleSupabaseFetchError(credsAll.url, 'Supabase-Wipe', err);
    }
  }

  broadcast({
    type: 'tickets:cleared',
    actor: actor || 'مدير النظام',
  });

  res.json({ status: 'ok', message: 'All tickets wiped successfully' });
});

// API: Delete a single ticket
app.delete('/api/issues/:id', requireAuth, (req, res) => {
  const { id } = req.params;
  const { actor } = req.query;

  if (!state.deletedIssueIds) state.deletedIssueIds = [];
  if (!state.deletedIssueIds.includes(id)) state.deletedIssueIds.push(id);

  state.issues = (state.issues || []).filter((i) => i.id !== id);
  state.isSeeded = true;

  const newLog = {
    id: `a-${Date.now()}`,
    time: new Date().toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit' }),
    user: (actor as string) || 'مدير النظام',
    action: 'حذف تذكرة',
    details: `تم حذف التذكرة ${id} من الخادم المركزي`,
  };
  state.auditLogs = [newLog, ...(state.auditLogs || []).slice(0, 99)];

  saveDatabase();
  deleteIssuesFromSupabase([id]).catch(() => {});
  pushSystemStoreToSupabase('deleted_issue_ids', state.deletedIssueIds).catch(() => {});

  broadcast({
    type: 'ticket:deleted',
    issueId: id,
    actor: actor || 'مدير النظام',
  });

  res.json({ status: 'ok', message: 'Ticket deleted' });
});

// API: Delete an existing user account permanently (Admin only)
app.delete('/api/users/:id', requireAdmin, async (req, res) => {
  const authUser = (req as any).authUser as AuthSessionPayload;
  const userId = typeof req.params.id === 'string' ? req.params.id.trim() : '';
  const actorQuery = typeof req.query.actor === 'string' ? req.query.actor.trim() : '';
  const actorName = actorQuery || authUser.username || 'مدير النظام';

  if (!userId || userId.length > 120) {
    res.status(400).json({ status: 'error', error: 'معرّف المستخدم غير صالح.' });
    return;
  }

  if (String(authUser.userId) === userId) {
    res.status(400).json({
      status: 'error',
      code: 'CANNOT_DELETE_SELF',
      error: 'لا يمكنك حذف حسابك الحالي أثناء تسجيل الدخول.',
    });
    return;
  }

  const currentUsers = Array.isArray(state.users) ? state.users : [];
  const targetUser = currentUsers.find((u: any) => String(u?.id) === userId);
  if (!targetUser) {
    res.status(404).json({ status: 'error', error: 'لم يتم العثور على هذا الحساب.' });
    return;
  }

  if (currentUsers.length <= 1) {
    res.status(400).json({
      status: 'error',
      code: 'CANNOT_DELETE_LAST_USER',
      error: 'لا يمكن حذف الحساب الوحيد المتبقي في المنظومة.',
    });
    return;
  }

  if (targetUser.role === 'Admin') {
    const remainingAdmins = currentUsers.filter(
      (u: any) => u?.role === 'Admin' && String(u?.id) !== userId
    );
    if (remainingAdmins.length === 0) {
      res.status(400).json({
        status: 'error',
        code: 'CANNOT_DELETE_LAST_ADMIN',
        error: 'لا يمكن حذف آخر حساب مدير نظام (Admin) في المنظومة.',
      });
      return;
    }
  }

  if (!Array.isArray(state.deletedUserIds)) state.deletedUserIds = [];
  if (!state.deletedUserIds.includes(userId)) {
    state.deletedUserIds.push(userId);
  }

  state.users = currentUsers.filter((u: any) => String(u?.id) !== userId);
  if (state.userPreferences && state.userPreferences[userId]) {
    delete state.userPreferences[userId];
  }
  state.isSeeded = true;

  const newLog = {
    id: `a-${Date.now()}`,
    time: new Date().toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit' }),
    user: actorName,
    action: 'حذف مستخدم',
    details: `تم حذف الحساب ${targetUser.name || targetUser.username || userId} نهائياً`,
  };
  state.auditLogs = [newLog, ...(state.auditLogs || []).slice(0, 99)];

  saveDatabase();
  deleteUserFromSupabase(userId).catch(() => {});
  pushSystemStoreToSupabase('deleted_user_ids', state.deletedUserIds).catch(() => {});

  broadcast({
    type: 'state:synced',
    state: sanitizeStateForClient(state),
    actor: actorName,
  });

  res.json({
    status: 'ok',
    deletedUserId: userId,
    users: state.users.map(sanitizeUserForAuthResponse),
    deletedUserIds: state.deletedUserIds,
  });
});

// API: Complete Production / Factory Reset (Wipes test data based on custom selected options)
app.post('/api/system/reset-production', requireAdmin, async (req, res) => {
  const { actor, options } = req.body || {};
  console.log(`[Production-Reset] Initiated by ${actor || 'مدير النظام'} with options:`, options);

  const opts = options || { clearTickets: true, clearAuditLogs: true };

  if (opts.clearTickets !== false) {
    state.issues = [];
    state.deletedIssueIds = [];
    state.cabActivities = [];
    state.crisisIncidents = [];
  }

  if (opts.clearUsers) {
    const adminUsers = (state.users || []).filter((u: any) => u.role === 'Admin');
    state.users = adminUsers.length > 0 ? adminUsers : state.users.slice(0, 1);
  }

  if (opts.clearCategories) {
    state.categories = [];
  }

  if (opts.clearTagsAndCanned) {
    state.tags = [];
    state.cannedResponses = [];
  }

  if (opts.resetGeneralSettings) {
    state.generalSettings = null;
  }

  state.isSeeded = true;

  const newLog = {
    id: `a-${Date.now()}`,
    time: new Date().toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit' }),
    user: (actor as string) || 'مدير النظام',
    action: 'تهيئة مخصصة للنظام 🚀',
    details: 'تم مسح وتصفير العناصر المحددة وتحديث حالة السحابة والذاكرة',
  };

  if (opts.clearAuditLogs !== false) {
    state.auditLogs = [newLog];
  } else {
    state.auditLogs.unshift(newLog);
  }

  saveDatabase();

  const credsReset = getSupabaseCredentials();
  if (credsReset) {
    if (opts.clearTickets !== false) {
      try {
        await fetch(`${credsReset.url}/rest/v1/issues?id=neq.dummy_clean_id_zero`, {
          method: 'DELETE',
          headers: { apikey: credsReset.key, Authorization: `Bearer ${credsReset.key}` },
        });
      } catch (err) {
        handleSupabaseFetchError(credsReset.url, 'Supabase-Wipe-Reset', err);
      }

      if (getSupabaseCredentials()) {
        try {
          await fetch(`${credsReset.url}/rest/v1/cab_activities?id=neq.dummy_clean_id_zero`, {
            method: 'DELETE',
            headers: { apikey: credsReset.key, Authorization: `Bearer ${credsReset.key}` },
          });
        } catch {}

        try {
          await fetch(`${credsReset.url}/rest/v1/crisis_incidents?id=neq.dummy_clean_id_zero`, {
            method: 'DELETE',
            headers: { apikey: credsReset.key, Authorization: `Bearer ${credsReset.key}` },
          });
        } catch {}

        pushSystemStoreToSupabase('deleted_issue_ids', []).catch(() => {});
      }
    }
  }

  broadcast({
    type: 'system:reset_production',
    actor: actor || 'مدير النظام',
    options: opts,
  });

  broadcast({
    type: 'state:synced',
    state: sanitizeStateForClient(state),
    actor: actor || 'مدير النظام',
  });

  res.json({
    status: 'ok',
    message: 'System successfully reset with custom selected options.',
  });
});

// API: Bulk sync / full or partial state persist (authenticated; admin-only for users & global config)
app.post('/api/sync-all', requireAuth, (req, res) => {
  const authUser = (req as any).authUser as AuthSessionPayload;
  const isAdmin = authUser?.role === 'Admin';
  const payload = typeof req.body === 'string' ? safeParseJson(req.body) : req.body;
  if (!payload || typeof payload !== 'object') {
    res.status(400).json({ error: 'Invalid sync payload' });
    return;
  }
  state.isSeeded = true;

  if (Array.isArray(payload.deletedIssueIds)) {
    state.deletedIssueIds = payload.deletedIssueIds;
  }

  if (Array.isArray(payload.issues)) {
    const oldIds = (state.issues || []).map((i) => i.id);
    const newIds = new Set(payload.issues.map((i: any) => i.id));
    const removedIds = oldIds.filter((id) => !newIds.has(id));

    state.issues = payload.issues;

    if (removedIds.length > 0) {
      deleteIssuesFromSupabase(removedIds).catch(() => {});
    }
  }

  if (isAdmin && Array.isArray(payload.deletedUserIds)) {
    const mergedDeletedUsers = new Set([...(state.deletedUserIds || []), ...payload.deletedUserIds.filter((id: any) => typeof id === 'string' && id.trim())]);
    state.deletedUserIds = Array.from(mergedDeletedUsers);
    pushSystemStoreToSupabase('deleted_user_ids', state.deletedUserIds).catch(() => {});
  }

  if (isAdmin && Array.isArray(payload.users)) {
    const deletedUserSet = new Set(state.deletedUserIds || []);
    const previousUserIds = new Set((state.users || []).map((u) => u.id));
    const mergedUsers = new Map<string, any>();

    // Preserve existing server users unless explicitly deleted via deletedUserIds
    for (const existing of state.users || []) {
      if (existing?.id && !deletedUserSet.has(existing.id)) {
        mergedUsers.set(existing.id, existing);
      }
    }
    // Apply updates/additions while preserving existing hashed password when client sends sanitized user objects
    for (const incoming of payload.users) {
      if (!incoming?.id || deletedUserSet.has(incoming.id)) continue;
      const existing = mergedUsers.get(incoming.id);
      let resolvedPassword = incoming.password;
      if (!resolvedPassword || typeof resolvedPassword !== 'string' || !resolvedPassword.trim()) {
        resolvedPassword = existing?.password || hashServerPassword(getDefaultPasswordForRole(incoming.role));
      } else if (!resolvedPassword.startsWith('scrypt$') && !resolvedPassword.startsWith('sha256$')) {
        resolvedPassword = hashServerPassword(resolvedPassword);
      }
      mergedUsers.set(incoming.id, { ...existing, ...incoming, password: resolvedPassword });
    }

    state.users = Array.from(mergedUsers.values());

    for (const uid of deletedUserSet) {
      if (previousUserIds.has(uid)) {
        deleteUserFromSupabase(uid).catch(() => {});
      }
    }
    if (state.users.length > 0) {
      pushUsersToSupabase(state.users).catch(() => {});
    }
  } else if (isAdmin && Array.isArray(payload.deletedUserIds) && payload.deletedUserIds.length > 0) {
    const deletedUserSet = new Set(state.deletedUserIds || []);
    state.users = (state.users || []).filter((u: any) => u?.id && !deletedUserSet.has(u.id));
    for (const uid of payload.deletedUserIds) {
      if (typeof uid === 'string' && uid.trim()) {
        deleteUserFromSupabase(uid.trim()).catch(() => {});
      }
    }
  }

  if (Array.isArray(payload.categories)) {
    state.categories = payload.categories;
    pushSystemStoreToSupabase('categories', payload.categories).catch(() => {});
  }

  if (Array.isArray(payload.tags)) {
    state.tags = payload.tags;
    pushSystemStoreToSupabase('tags', payload.tags).catch(() => {});
  }

  if (Array.isArray(payload.cannedResponses)) {
    state.cannedResponses = payload.cannedResponses;
    pushSystemStoreToSupabase('canned_responses', payload.cannedResponses).catch(() => {});
  }

  if (isAdmin && payload.generalSettings) {
    state.generalSettings = payload.generalSettings;
    pushSystemStoreToSupabase('general_settings', payload.generalSettings).catch(() => {});
  }

  if (payload.soundSettings) {
    state.soundSettings = payload.soundSettings;
    pushSystemStoreToSupabase('sound_settings', payload.soundSettings).catch(() => {});
  }

  if (Array.isArray(payload.auditLogs)) {
    state.auditLogs = payload.auditLogs;
    pushSystemStoreToSupabase('audit_logs', payload.auditLogs.slice(0, 100)).catch(() => {});
  }

  if (isAdmin && Array.isArray(payload.externalVendors)) {
    state.externalVendors = payload.externalVendors;
    pushSystemStoreToSupabase('external_vendors', payload.externalVendors).catch(() => {});
  }

  if (isAdmin && payload.slaSettings) {
    state.slaSettings = payload.slaSettings;
    pushSystemStoreToSupabase('sla_settings', payload.slaSettings).catch(() => {});
  }

  if (Array.isArray(payload.cabActivities)) {
    const oldCabIds = (state.cabActivities || []).map((c) => c.id);
    const newCabIds = new Set(payload.cabActivities.map((c: any) => c.id));
    const removedCabIds = oldCabIds.filter((id) => !newCabIds.has(id));

    state.cabActivities = payload.cabActivities;
    for (const cid of removedCabIds) {
      deleteCabActivityFromSupabase(cid).catch(() => {});
    }
    if (payload.cabActivities.length > 0) {
      pushCabActivitiesToSupabase(payload.cabActivities).catch(() => {});
    }
  }

  if (Array.isArray(payload.crisisIncidents)) {
    const oldCrisisIds = (state.crisisIncidents || []).map((c: any) => c.id);
    const newCrisisIds = new Set(payload.crisisIncidents.map((c: any) => c.id));
    const removedCrisisIds = oldCrisisIds.filter((id: string) => !newCrisisIds.has(id));

    state.crisisIncidents = payload.crisisIncidents;
    for (const cid of removedCrisisIds) {
      deleteCrisisIncidentFromSupabase(cid).catch(() => {});
    }
    if (payload.crisisIncidents.length > 0) {
      pushCrisisIncidentsToSupabase(payload.crisisIncidents).catch(() => {});
    }
  }

  if (Array.isArray(payload.epaymentJiraTickets)) {
    state.epaymentJiraTickets = payload.epaymentJiraTickets;
    pushSystemStoreToSupabase('epayment_jira_tickets', payload.epaymentJiraTickets).catch(() => {});
  }

  if (Array.isArray(payload.meetRooms)) {
    state.meetRooms = payload.meetRooms;
    pushSystemStoreToSupabase('google_meet_rooms', payload.meetRooms).catch(() => {});
  }

  if (Array.isArray(payload.managedIssues)) {
    state.managedIssues = payload.managedIssues;
    pushSystemStoreToSupabase('managed_issues', payload.managedIssues).catch(() => {});
  }

  if (Array.isArray(payload.savedPresentations)) {
    state.savedPresentations = payload.savedPresentations;
    pushSystemStoreToSupabase('saved_presentations', payload.savedPresentations).catch(() => {});
  }

  if (Array.isArray(payload.personalTasks)) {
    // Strictly isolate personal tasks to the authenticated owner
    const uid = String(authUser.userId);
    const otherUsersTasks = (state.personalTasks || []).filter((t: any) => String(t?.userId) !== uid);
    const ownIncoming = payload.personalTasks.filter((t: any) => t && String(t.userId) === uid);
    const oldOwnIds = (state.personalTasks || [])
      .filter((t: any) => String(t?.userId) === uid)
      .map((t: any) => t.id);
    const newOwnIds = new Set(ownIncoming.map((t: any) => t.id));
    const removedIds = oldOwnIds.filter((id: string) => !newOwnIds.has(id));

    state.personalTasks = [...otherUsersTasks, ...ownIncoming];
    for (const tid of removedIds) {
      deletePersonalTaskFromSupabase(tid).catch(() => {});
    }
    if (ownIncoming.length > 0) {
      pushPersonalTasksToSupabase(ownIncoming).catch(() => {});
    }
  }

  if (Array.isArray(payload.scheduledReports)) {
    state.scheduledReports = payload.scheduledReports;
    pushSystemStoreToSupabase('scheduled_reports', payload.scheduledReports).catch(() => {});
  }

  if (Array.isArray(payload.notifications)) {
    state.notifications = payload.notifications.slice(0, 50);
  }

  if (isAdmin && payload.supabaseConfig) {
    state.supabaseConfig = {
      ...state.supabaseConfig,
      ...payload.supabaseConfig,
      autoSyncEnabled:
        typeof payload.supabaseConfig.autoSyncEnabled === 'boolean'
          ? payload.supabaseConfig.autoSyncEnabled
          : state.supabaseConfig?.autoSyncEnabled !== false,
    };
  }

  saveDatabase();

  if (!payload.skipBroadcast) {
    broadcast({
      type: 'state:synced',
      state: sanitizeStateForClient(state),
      senderId: payload.senderId || undefined,
      actor: payload.actor || 'مدير النظام',
    });
  }

  res.json({ status: 'ok', message: 'All data synchronized across all devices' });
});

// API: External Vendors CRUD
app.get('/api/external-vendors', requireAuth, (_req, res) => {
  res.json({ status: 'ok', externalVendors: state.externalVendors || [] });
});

app.post('/api/external-vendors', requireAdmin, (req, res) => {
  const vendor = req.body;
  if (!vendor || !vendor.name) {
    res.status(400).json({ error: 'Name is required' });
    return;
  }
  const newVendor = {
    id: vendor.id || `ext-${Date.now()}`,
    name: vendor.name.trim(),
    company: (vendor.company || '').trim(),
    role: vendor.role || 'مورد معتمد (Vendor)',
    phone: (vendor.phone || '').trim(),
    email: (vendor.email || '').trim(),
    notes: (vendor.notes || '').trim(),
  };

  state.externalVendors = [...(state.externalVendors || []), newVendor];
  saveDatabase();

  broadcast({
    type: 'external_vendors:updated',
    externalVendors: state.externalVendors,
    vendor: newVendor,
    action: 'add',
  });

  res.json({ status: 'ok', vendor: newVendor, externalVendors: state.externalVendors });
});

app.put('/api/external-vendors/:id', requireAdmin, (req, res) => {
  const { id } = req.params;
  const updates = req.body;
  state.externalVendors = (state.externalVendors || []).map((v) => (v.id === id ? { ...v, ...updates } : v));
  saveDatabase();

  broadcast({
    type: 'external_vendors:updated',
    externalVendors: state.externalVendors,
    action: 'update',
  });

  res.json({ status: 'ok', externalVendors: state.externalVendors });
});

app.delete('/api/external-vendors/:id', requireAdmin, (req, res) => {
  const { id } = req.params;
  state.externalVendors = (state.externalVendors || []).filter((v) => v.id !== id);
  saveDatabase();

  broadcast({
    type: 'external_vendors:updated',
    externalVendors: state.externalVendors,
    action: 'delete',
  });

  res.json({ status: 'ok', externalVendors: state.externalVendors });
});

// API: SLA Settings
app.get('/api/sla-settings', requireAuth, (_req, res) => {
  res.json({ status: 'ok', slaSettings: state.slaSettings || DEFAULT_SLA_SETTINGS });
});

app.post('/api/sla-settings', requireAdmin, (req, res) => {
  const newSettings = req.body;
  state.slaSettings = { ...DEFAULT_SLA_SETTINGS, ...newSettings };
  saveDatabase();

  broadcast({
    type: 'sla_settings:updated',
    slaSettings: state.slaSettings,
  });

  res.json({ status: 'ok', slaSettings: state.slaSettings });
});

// API: CAB Activities CRUD
app.get('/api/cab-activities', requireAuth, (_req, res) => {
  res.json({ status: 'ok', cabActivities: state.cabActivities || [] });
});

app.post('/api/cab-activities', requireAuth, (req, res) => {
  const { activity, author } = req.body || {};
  if (!activity || !activity.id) {
    res.status(400).json({ error: 'Missing CAB activity payload' });
    return;
  }

  state.cabActivities = [activity, ...(state.cabActivities || []).filter((a) => a.id !== activity.id)];
  saveDatabase();

  broadcast({
    type: 'cab:created',
    activity,
    author: author || 'فريق العمل',
    timestamp: new Date().toISOString(),
  });

  res.json({ status: 'ok', activity, cabActivities: state.cabActivities });
});

app.put('/api/cab-activities/:id', requireAuth, (req, res) => {
  const { id } = req.params;
  const { activity, author, details } = req.body || {};
  if (!activity) {
    res.status(400).json({ error: 'Missing CAB activity payload' });
    return;
  }

  let found = false;
  state.cabActivities = (state.cabActivities || []).map((a) => {
    if (a.id === id) {
      found = true;
      return { ...a, ...activity };
    }
    return a;
  });

  if (!found) {
    state.cabActivities.unshift(activity);
  }

  saveDatabase();

  broadcast({
    type: 'cab:updated',
    activity,
    author: author || 'فريق العمل',
    details,
    timestamp: new Date().toISOString(),
  });

  res.json({ status: 'ok', activity, cabActivities: state.cabActivities });
});

app.delete('/api/cab-activities/:id', requireAuth, (req, res) => {
  const { id } = req.params;
  const { author } = req.query;

  state.cabActivities = (state.cabActivities || []).filter((a) => a.id !== id);
  saveDatabase();

  broadcast({
    type: 'cab:deleted',
    activityId: id,
    author: author || 'مدير النظام',
  });

  res.json({ status: 'ok', message: 'CAB activity deleted', cabActivities: state.cabActivities });
});

// API: Extract CAB Business Activity from uploaded screenshot/image using Gemini Vision
app.post('/api/cab-activities/extract-from-image', requireAuth, async (req, res) => {
  const authUser = (req as any).authUser as AuthSessionPayload;
  const aiCheck = aiExtractLimiter.check(`${authUser.userId}:ai`);
  if (!aiCheck.allowed) {
    res.setHeader('Retry-After', String(aiCheck.retryAfterSec));
    res.status(429).json({ error: 'تم تجاوز حد طلبات التحليل بالذكاء الاصطناعي مؤقتاً، يرجى الانتظار قليلاً.' });
    return;
  }
  aiExtractLimiter.hit(`${authUser.userId}:ai`);
  try {
    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        error: 'GEMINI_API_KEY is not configured on the server. Please check Settings > Secrets.',
      });
      return;
    }

    const { imageBase64, mimeType } = req.body || {};
    if (!imageBase64 || typeof imageBase64 !== 'string') {
      res.status(400).json({ error: 'يرجى إرفاق صورة صالحة للاستخراج (imageBase64 مطلوب).' });
      return;
    }

    let resolvedMime = typeof mimeType === 'string' && mimeType.startsWith('image/') ? mimeType : 'image/png';
    let cleanBase64 = imageBase64.trim();
    const dataUrlMatch = cleanBase64.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/s);
    if (dataUrlMatch) {
      resolvedMime = dataUrlMatch[1];
      cleanBase64 = dataUrlMatch[2];
    }

    if (!cleanBase64 || cleanBase64.length < 32) {
      res.status(400).json({ error: 'بيانات الصورة غير صالحة أو فارغة.' });
      return;
    }

    const systemInstruction = `You are an IT Change Management (CAB) specialist. Extract structured Business Activity Change (CAB) records from the provided screenshot (WhatsApp notice, email, ticket, or table in English or Arabic).

Extraction rules:
- Extract EVERY Business Activity Change notice visible in the image into the "activities" array (usually 1, or more if a table/list).
- "activityName": Title/name of the Business Activity Change (e.g. from 'Business Activity Change: "..."' -> MF - Super App - Integration).
- "scope": Full change scope and bullet points combined clearly (e.g. 'Planned Maintenance - Upgrade on the Public Nginx server.').
- "downtimeRequired": Strictly "Yes" if downtime/disturbance/outage/interruption is mentioned as Yes or expected; otherwise "No".
- "serviceImpact": Brief description of expected disturbance/impact (e.g. 'Disturbance on Integration Services - SuperAPP - MF').
- "impactedServices": Comma-separated list of impacted services/apps (e.g. 'Integration Services, SuperAPP, MF').
- "stopServiceTargetSystem": Specific server/node/component being upgraded or stopped (e.g. 'Public Nginx server').
- "stoppedSystemName": Systems experiencing disturbance or downtime (e.g. 'Integration Services - SuperAPP - MF').
- "date": Date as written or normalized clearly with weekday if present (e.g. 'Friday, 04/12/2026').
- "startTime": Maintenance start time (e.g. '12:00 AM').
- "endTime": Maintenance end time (e.g. '01:00 AM').
- "maintenanceWindow": Window summary (e.g. '12:00 AM - 01:00 AM (1 Hour)' or '12:00 AM - 01:00 AM').
- "requestor": Name of Requestor (e.g. 'Bola Wissa').
- "tpm": Technical Project Manager / implementer if explicitly shown, otherwise empty string "".
- "changeManagement": Change Management team / signature (e.g. 'IT Change Management').
- "riskLevel": Strictly one of "Low", "Medium", "High", "Critical". If downtimeRequired is "Yes", choose at least "Medium" (or "High" if critical production/core integration outage is indicated); if "No", choose "Low".
- "status": Strictly one of "Pending Approval", "Approved", "Draft", "Completed", "Rolled Back", "Rejected". Default to "Pending Approval" unless the notice explicitly states Approved or Completed.
- "rollbackPlan": Rollback steps if mentioned, otherwise empty string "".
Do not invent people or dates not present in the image.`;

    const responseSchema = {
      type: Type.OBJECT,
      properties: {
        activities: {
          type: Type.ARRAY,
          description: 'Extracted CAB Business Activity records from the screenshot.',
          items: {
            type: Type.OBJECT,
            properties: {
              activityName: { type: Type.STRING },
              scope: { type: Type.STRING },
              impactedServices: { type: Type.STRING },
              serviceImpact: { type: Type.STRING },
              stopServiceTargetSystem: { type: Type.STRING },
              stoppedSystemName: { type: Type.STRING },
              downtimeRequired: { type: Type.STRING, enum: ['Yes', 'No'] },
              date: { type: Type.STRING },
              startTime: { type: Type.STRING },
              endTime: { type: Type.STRING },
              maintenanceWindow: { type: Type.STRING },
              requestor: { type: Type.STRING },
              tpm: { type: Type.STRING },
              changeManagement: { type: Type.STRING },
              riskLevel: { type: Type.STRING, enum: ['Low', 'Medium', 'High', 'Critical'] },
              status: {
                type: Type.STRING,
                enum: ['Pending Approval', 'Approved', 'Draft', 'Completed', 'Rolled Back', 'Rejected'],
              },
              rollbackPlan: { type: Type.STRING },
            },
            required: ['activityName', 'scope', 'downtimeRequired', 'date', 'requestor'],
          },
        },
      },
      required: ['activities'],
    };

    const callGeminiWithRetry = async () => {
      const delays = [0, 1500, 3500];
      let lastErr: any = null;
      for (let attempt = 0; attempt < delays.length; attempt++) {
        if (delays[attempt] > 0) {
          await new Promise((r) => setTimeout(r, delays[attempt]));
        }
        try {
          return await ai.models.generateContent({
            model: 'gemini-4-hydrogen',
            contents: {
              parts: [
                {
                  inlineData: {
                    mimeType: resolvedMime,
                    data: cleanBase64,
                  },
                },
                {
                  text: 'Extract all CAB Business Activity Change details from this screenshot into structured JSON.',
                },
              ],
            },
            config: {
              systemInstruction,
              thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
              responseMimeType: 'application/json',
              responseSchema,
            },
          });
        } catch (err: any) {
          lastErr = err;
          const status = err?.status || err?.code;
          const isRateErr = Number(status) === 429 || /rate\s*exceeded|resource_exhausted|too\s*many\s*requests/i.test(String(err?.message || ''));
          if (status && Number(status) < 500 && !isRateErr) {
            throw err;
          }
        }
      }
      throw lastErr;
    };

    const response = await callGeminiWithRetry();
    const rawText = (response.text || '{}').trim();
    const parsed = JSON.parse(rawText);
    const extractedList = Array.isArray(parsed?.activities) ? parsed.activities : [];

    if (extractedList.length === 0) {
      res.status(422).json({
        error: 'لم يتم العثور على بيانات نشاط CAB واضحة داخل الصورة. تأكد من وضوح النص في الصورة.',
      });
      return;
    }

    const normalized = extractedList.map((item: any) => {
      const startTime = (item.startTime || '').trim();
      const endTime = (item.endTime || '').trim();
      const fallbackWindow = startTime && endTime ? `${startTime} - ${endTime}` : (startTime || endTime || '');
      return {
        activityName: (item.activityName || 'Business Activity Change').trim(),
        scope: (item.scope || '').trim(),
        impactedServices: (item.impactedServices || '').trim(),
        serviceImpact: (item.serviceImpact || '').trim(),
        stopServiceTargetSystem: (item.stopServiceTargetSystem || '').trim(),
        stoppedSystemName: (item.stoppedSystemName || '').trim(),
        downtimeRequired: item.downtimeRequired === 'Yes' ? 'Yes' : 'No',
        date: (item.date || '').trim(),
        startTime,
        endTime,
        maintenanceWindow: (item.maintenanceWindow || fallbackWindow).trim(),
        requestor: (item.requestor || '').trim(),
        tpm: (item.tpm || '').trim(),
        changeManagement: (item.changeManagement || 'IT Change Management').trim(),
        riskLevel: ['Low', 'Medium', 'High', 'Critical'].includes(item.riskLevel)
          ? item.riskLevel
          : item.downtimeRequired === 'Yes'
          ? 'Medium'
          : 'Low',
        status: ['Pending Approval', 'Approved', 'Draft', 'Completed', 'Rolled Back', 'Rejected'].includes(item.status)
          ? item.status
          : 'Pending Approval',
        rollbackPlan: (item.rollbackPlan || '').trim(),
      };
    });

    res.json({ status: 'ok', activities: normalized });
  } catch (err: any) {
    console.error('[CAB-Image-Extract] Error:', err?.message || err);
    const rawMsg = String(err?.message || '');
    const isRateLimit = Number(err?.status) === 429 || /rate\s*exceeded|resource_exhausted|too\s*many\s*requests/i.test(rawMsg);
    const statusCode = isRateLimit ? 429 : (Number(err?.status) >= 400 && Number(err?.status) < 600 ? Number(err.status) : 500);
    res.status(statusCode).json({
      error: isRateLimit
        ? 'تم تجاوز حد الطلبات المؤقت لخدمة الذكاء الاصطناعي، يرجى الانتظار قليلاً والمحاولة مجدداً.'
        : (rawMsg || 'حدث خطأ أثناء تحليل الصورة واستخراج بيانات الـ CAB.'),
    });
  }
});

// API: Extract Crisis Incident fields from uploaded screenshot/image using Gemini Vision
app.post('/api/crisis/extract-from-image', requireAuth, async (req, res) => {
  const authUser = (req as any).authUser as AuthSessionPayload;
  const aiCheck = aiExtractLimiter.check(`${authUser.userId}:ai`);
  if (!aiCheck.allowed) {
    res.setHeader('Retry-After', String(aiCheck.retryAfterSec));
    res.status(429).json({ error: 'تم تجاوز حد طلبات التحليل بالذكاء الاصطناعي مؤقتاً، يرجى الانتظار قليلاً.' });
    return;
  }
  aiExtractLimiter.hit(`${authUser.userId}:ai`);
  try {
    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        error: 'GEMINI_API_KEY is not configured on the server. Please check Settings > Secrets.',
      });
      return;
    }

    const { imageBase64, mimeType } = req.body || {};
    if (!imageBase64 || typeof imageBase64 !== 'string') {
      res.status(400).json({ error: 'يرجى إرفاق صورة صالحة للاستخراج (imageBase64 مطلوب).' });
      return;
    }

    let resolvedMime = typeof mimeType === 'string' && mimeType.startsWith('image/') ? mimeType : 'image/png';
    let cleanBase64 = imageBase64.trim();
    const dataUrlMatch = cleanBase64.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/s);
    if (dataUrlMatch) {
      resolvedMime = dataUrlMatch[1];
      cleanBase64 = dataUrlMatch[2];
    }

    if (!cleanBase64 || cleanBase64.length < 32) {
      res.status(400).json({ error: 'بيانات الصورة غير صالحة أو فارغة.' });
      return;
    }

    const systemInstruction = `You are a Crisis Management / Tech-IM incident extraction specialist. Extract structured Crisis Management incident records from the provided screenshot (WhatsApp alert, Teams message, email, or ticket in English or Arabic).

Extraction rules:
- Extract every incident report visible in the image into the "incidents" array (typically 1).
- Map each labeled field accurately into its corresponding JSON property:
  - "sender": Value after "Sender:" (e.g. "Tech-IM \\ Severity 3 Yellow \\ Green."). Preserve backslashes and severity wording cleanly.
  - "systemAffected": Value after "System Affected:" (e.g. "E-Payment", trimming trailing punctuation like a lone period).
  - "startTime": Value after "Start Time:" (e.g. "10/12/2026 03:10 AM", trimming trailing lone period).
  - "closureTime": Value after "Closure Time:" (e.g. "10/12/2026 03:40 AM", trimming trailing lone period; empty string "" if still open / not present).
  - "impact": Value after "Impact:" (e.g. "Middle Egypt Electricity Prepaid.").
  - "description": Full value after "Description:". IMPORTANT: If the description wraps onto multiple lines before "Root cause:" / "Owner:", merge all wrapped lines into one clean sentence separated by a space (e.g. "Customers are facing issues while trying to recharge their Electricity cards.").
  - "rootCause": Value after "Root cause:" or "Root Cause:" (e.g. "Due to an issue from biller side.").
  - "owner": Value after "Owner:" (e.g. "Sahl", trimming trailing lone period).
  - "status": Value after "Status:" (e.g. "Closed", "Open", "Investigating", "Monitoring", trimming trailing lone period).
- Do NOT invent values that do not appear in the image; use empty string "" for any missing field.`;

    const responseSchema = {
      type: Type.OBJECT,
      properties: {
        incidents: {
          type: Type.ARRAY,
          description: 'Extracted crisis incident records from the screenshot.',
          items: {
            type: Type.OBJECT,
            properties: {
              sender: { type: Type.STRING },
              systemAffected: { type: Type.STRING },
              startTime: { type: Type.STRING },
              closureTime: { type: Type.STRING },
              impact: { type: Type.STRING },
              description: { type: Type.STRING },
              rootCause: { type: Type.STRING },
              owner: { type: Type.STRING },
              status: { type: Type.STRING },
            },
            required: ['sender', 'systemAffected', 'startTime', 'impact', 'description', 'status'],
          },
        },
      },
      required: ['incidents'],
    };

    const callGeminiWithRetry = async () => {
      const delays = [0, 1500, 3500];
      let lastErr: any = null;
      for (let attempt = 0; attempt < delays.length; attempt++) {
        if (delays[attempt] > 0) {
          await new Promise((r) => setTimeout(r, delays[attempt]));
        }
        try {
          return await ai.models.generateContent({
            model: 'gemini-4-hydrogen',
            contents: {
              parts: [
                {
                  inlineData: {
                    mimeType: resolvedMime,
                    data: cleanBase64,
                  },
                },
                {
                  text: 'Extract all Crisis Incident fields (Sender, System Affected, Start Time, Closure Time, Impact, Description, Root cause, Owner, Status) from this screenshot into structured JSON.',
                },
              ],
            },
            config: {
              systemInstruction,
              thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
              responseMimeType: 'application/json',
              responseSchema,
            },
          });
        } catch (err: any) {
          lastErr = err;
          const status = err?.status || err?.code;
          const isRateErr = Number(status) === 429 || /rate\s*exceeded|resource_exhausted|too\s*many\s*requests/i.test(String(err?.message || ''));
          if (status && Number(status) < 500 && !isRateErr) {
            throw err;
          }
        }
      }
      throw lastErr;
    };

    const response = await callGeminiWithRetry();
    const rawText = (response.text || '{}').trim();
    const parsed = JSON.parse(rawText);
    const extractedList = Array.isArray(parsed?.incidents) ? parsed.incidents : [];

    if (extractedList.length === 0) {
      res.status(422).json({
        error: 'لم يتم العثور على بيانات أزمة واضحة داخل الصورة. تأكد من وضوح النص في الصورة.',
      });
      return;
    }

    const stripSingleTrailingPeriod = (val: string) =>
      val.trim().replace(/\.+$/, '').trim();

    const normalized = extractedList.map((item: any) => ({
      sender: String(item.sender || '').trim(),
      systemAffected: stripSingleTrailingPeriod(String(item.systemAffected || '')),
      startTime: stripSingleTrailingPeriod(String(item.startTime || '')),
      closureTime: stripSingleTrailingPeriod(String(item.closureTime || '')),
      impact: String(item.impact || '').trim(),
      description: String(item.description || '').replace(/\s+/g, ' ').trim(),
      rootCause: String(item.rootCause || '').replace(/\s+/g, ' ').trim(),
      owner: stripSingleTrailingPeriod(String(item.owner || '')),
      status: stripSingleTrailingPeriod(String(item.status || 'Open')) || 'Open',
    }));

    res.json({ status: 'ok', incidents: normalized });
  } catch (err: any) {
    console.error('[Crisis-Image-Extract] Error:', err?.message || err);
    const rawMsg = String(err?.message || '');
    const isRateLimit = Number(err?.status) === 429 || /rate\s*exceeded|resource_exhausted|too\s*many\s*requests/i.test(rawMsg);
    const statusCode = isRateLimit ? 429 : (Number(err?.status) >= 400 && Number(err?.status) < 600 ? Number(err.status) : 500);
    res.status(statusCode).json({
      error: isRateLimit
        ? 'تم تجاوز حد الطلبات المؤقت لخدمة الذكاء الاصطناعي، يرجى الانتظار قليلاً والمحاولة مجدداً.'
        : (rawMsg || 'حدث خطأ أثناء تحليل الصورة واستخراج بيانات الأزمة.'),
    });
  }
});

// API: Extract E-Payment & Acceptance Jira Ticket(s) from uploaded screenshot/image using Gemini Vision
app.post('/api/epayment-jira/extract-from-image', requireAuth, async (req, res) => {
  const authUser = (req as any).authUser as AuthSessionPayload;
  const aiCheck = aiExtractLimiter.check(`${authUser.userId}:ai`);
  if (!aiCheck.allowed) {
    res.setHeader('Retry-After', String(aiCheck.retryAfterSec));
    res.status(429).json({ error: 'تم تجاوز حد طلبات التحليل بالذكاء الاصطناعي مؤقتاً، يرجى الانتظار قليلاً.' });
    return;
  }
  aiExtractLimiter.hit(`${authUser.userId}:ai`);
  try {
    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        error: 'GEMINI_API_KEY is not configured on the server. Please check Settings > Secrets.',
      });
      return;
    }

    const { imageBase64, mimeType } = req.body || {};
    if (!imageBase64 || typeof imageBase64 !== 'string') {
      res.status(400).json({ error: 'يرجى إرفاق صورة صالحة للاستخراج (imageBase64 مطلوب).' });
      return;
    }

    let resolvedMime = typeof mimeType === 'string' && mimeType.startsWith('image/') ? mimeType : 'image/png';
    let cleanBase64 = imageBase64.trim();
    const dataUrlMatch = cleanBase64.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/s);
    if (dataUrlMatch) {
      resolvedMime = dataUrlMatch[1];
      cleanBase64 = dataUrlMatch[2];
    }

    if (!cleanBase64 || cleanBase64.length < 32) {
      res.status(400).json({ error: 'بيانات الصورة غير صالحة أو فارغة.' });
      return;
    }

    const systemInstruction = `You are a senior E-Payment & Merchant Acceptance Jira Ticket extraction specialist.
Extract EVERY visible Jira ticket from the provided screenshot (which may be a single Jira ticket detail page, a Jira board/filter/table list, an Excel screenshot, an email, or a WhatsApp/Teams message in English or Arabic).

Extraction rules:
- Put every ticket row/record into the "tickets" array (1 item for a detail screenshot, multiple items for a table/list/board screenshot).
- Map each field accurately:
  - "ticketKey": Jira key/ID such as "EPAY-1234", "ACC-567", "POS-89", etc. If missing, leave "".
  - "summary": Short ticket title/summary. Merge wrapped title lines cleanly.
  - "stream": Strictly one of "E-Payment", "Acceptance", or "Both".
    - Choose "Acceptance" for POS, mPOS, SoftPOS, merchant acquiring, QR, terminal, settlement, chargeback, refund, void, card gateway, checkout, 3DS, Meeza/Visa/Mastercard acquiring.
    - Choose "E-Payment" for billers, bill payment, electricity/water/gas/telecom recharge, prepaid cards, wallets, disbursement, payouts, Fawry/Sahl, InstaPay bills.
    - Choose "Both" if clearly spanning both domains.
  - "issueType": e.g. "Bug", "Incident", "Task", "Story", "Service Request", "Change", "Sub-task", "Investigation".
  - "status": Normalized status such as "Open", "To Do", "In Progress", "Waiting for Support", "Waiting for Vendor", "Blocked", "QA / UAT", "Resolved", "Closed", "Done" (or exact visible status).
  - "priority": "Critical", "Highest", "High", "Medium", "Low", or "Lowest" (leave "" if not shown).
  - "assignee": Assigned owner/engineer name.
  - "reporter": Reporter / requester / sender name.
  - "component": Affected service, biller, channel, module, or component.
  - "merchantOrClient": Merchant name/ID, bank, partner, or client if mentioned.
  - "environment": "Production", "UAT", "Staging", "Sandbox", or "Dev" if shown.
  - "sprint": Sprint name, release version, or labels if shown.
  - "description": Full ticket description cleanly merged into readable text.
  - "rootCauseOrNotes": Any visible root cause, resolution, latest comment, or action note.
  - "createdDate": Created date/time as shown.
  - "updatedDate": Updated/resolved date/time as shown.
  - "dueDate": Due/target date as shown.
  - "jiraUrl": Any visible URL/link.
- Do NOT fabricate data that is not visible in the image; use empty string "" for missing fields.`;

    const responseSchema = {
      type: Type.OBJECT,
      properties: {
        tickets: {
          type: Type.ARRAY,
          description: 'All Jira ticket records visible in the screenshot.',
          items: {
            type: Type.OBJECT,
            properties: {
              ticketKey: { type: Type.STRING },
              summary: { type: Type.STRING },
              stream: { type: Type.STRING },
              issueType: { type: Type.STRING },
              status: { type: Type.STRING },
              priority: { type: Type.STRING },
              assignee: { type: Type.STRING },
              reporter: { type: Type.STRING },
              component: { type: Type.STRING },
              merchantOrClient: { type: Type.STRING },
              environment: { type: Type.STRING },
              sprint: { type: Type.STRING },
              description: { type: Type.STRING },
              rootCauseOrNotes: { type: Type.STRING },
              createdDate: { type: Type.STRING },
              updatedDate: { type: Type.STRING },
              dueDate: { type: Type.STRING },
              jiraUrl: { type: Type.STRING },
            },
            required: ['summary', 'stream', 'status'],
          },
        },
      },
      required: ['tickets'],
    };

    const callGeminiWithRetry = async () => {
      const delays = [0, 1500, 3500];
      let lastErr: any = null;
      for (let attempt = 0; attempt < delays.length; attempt++) {
        if (delays[attempt] > 0) {
          await new Promise((r) => setTimeout(r, delays[attempt]));
        }
        try {
          return await ai.models.generateContent({
            model: 'gemini-4-hydrogen',
            contents: {
              parts: [
                {
                  inlineData: {
                    mimeType: resolvedMime,
                    data: cleanBase64,
                  },
                },
                {
                  text: 'Extract all E-Payment & Acceptance Jira Ticket records from this screenshot and map every field accurately into structured JSON.',
                },
              ],
            },
            config: {
              systemInstruction,
              thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
              responseMimeType: 'application/json',
              responseSchema,
            },
          });
        } catch (err: any) {
          lastErr = err;
          const status = err?.status || err?.code;
          const isRateErr = Number(status) === 429 || /rate\s*exceeded|resource_exhausted|too\s*many\s*requests/i.test(String(err?.message || ''));
          if (status && Number(status) < 500 && !isRateErr) {
            throw err;
          }
        }
      }
      throw lastErr;
    };

    const response = await callGeminiWithRetry();
    const rawText = (response.text || '{}').trim();
    const parsed = JSON.parse(rawText);
    const extractedList = Array.isArray(parsed?.tickets) ? parsed.tickets : [];

    if (extractedList.length === 0) {
      res.status(422).json({
        error: 'لم يتم العثور على تذاكر Jira واضحة داخل الصورة. تأكد من وضوح النص في الصورة.',
      });
      return;
    }

    const normalized = extractedList.map((item: any) => {
      const rawStream = String(item.stream || '').trim();
      const stream =
        rawStream === 'Acceptance' || rawStream === 'Both' || rawStream === 'E-Payment'
          ? rawStream
          : /accept|pos|merchant|acquir/i.test(rawStream)
          ? 'Acceptance'
          : 'E-Payment';
      return {
        ticketKey: String(item.ticketKey || '').trim(),
        summary: String(item.summary || '').replace(/\s+/g, ' ').trim(),
        stream,
        issueType: String(item.issueType || 'Incident').trim() || 'Incident',
        status: String(item.status || 'Open').trim() || 'Open',
        priority: String(item.priority || 'Medium').trim() || 'Medium',
        assignee: String(item.assignee || '').trim(),
        reporter: String(item.reporter || '').trim(),
        component: String(item.component || '').trim(),
        merchantOrClient: String(item.merchantOrClient || '').trim(),
        environment: String(item.environment || 'Production').trim(),
        sprint: String(item.sprint || '').trim(),
        description: String(item.description || '').replace(/\s+/g, ' ').trim(),
        rootCauseOrNotes: String(item.rootCauseOrNotes || '').replace(/\s+/g, ' ').trim(),
        createdDate: String(item.createdDate || '').trim(),
        updatedDate: String(item.updatedDate || '').trim(),
        dueDate: String(item.dueDate || '').trim(),
        jiraUrl: String(item.jiraUrl || '').trim(),
      };
    });

    res.json({ status: 'ok', tickets: normalized });
  } catch (err: any) {
    console.error('[Epayment-Jira-Image-Extract] Error:', err?.message || err);
    const rawMsg = String(err?.message || '');
    const isRateLimit = Number(err?.status) === 429 || /rate\s*exceeded|resource_exhausted|too\s*many\s*requests/i.test(rawMsg);
    const statusCode = isRateLimit ? 429 : (Number(err?.status) >= 400 && Number(err?.status) < 600 ? Number(err.status) : 500);
    res.status(statusCode).json({
      error: isRateLimit
        ? 'تم تجاوز حد الطلبات المؤقت لخدمة الذكاء الاصطناعي، يرجى الانتظار قليلاً والمحاولة مجدداً.'
        : (rawMsg || 'حدث خطأ أثناء تحليل الصورة واستخراج بيانات تذاكر Jira.'),
    });
  }
});

// ============================================================
// API: AI-Powered SLA Simulation & Matrix Optimization (Gemini Interactions API)
// ============================================================

app.post('/api/sla/ai-simulate', requireAuth, async (req, res) => {
  const authUser = (req as any).authUser as AuthSessionPayload;
  const aiCheck = aiExtractLimiter.check(`${authUser.userId}:ai`);
  if (!aiCheck.allowed) {
    res.setHeader('Retry-After', String(aiCheck.retryAfterSec));
    res.status(429).json({ error: 'تم تجاوز حد طلبات الذكاء الاصطناعي مؤقتاً، يرجى الانتظار قليلاً.' });
    return;
  }
  aiExtractLimiter.hit(`${authUser.userId}:ai`);

  try {
    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        error: 'GEMINI_API_KEY غير مفعّل على الخادم. يرجى إضافته في Settings > Secrets.',
      });
      return;
    }

    const {
      categoryId = '',
      categoryName = '',
      priority = 'High',
      currentHours = 12,
      openedAtIso = new Date().toISOString(),
      businessHoursOnly = false,
      scenarioText = '',
    } = req.body || {};

    const allIssues = Array.isArray(state.issues) ? state.issues : [];
    const matchingIssues = allIssues.filter((i: any) => {
      const sameCat = categoryName
        ? String(i?.type || '').trim().toLowerCase() === String(categoryName).trim().toLowerCase()
        : true;
      return sameCat;
    });
    const samePrioIssues = matchingIssues.filter(
      (i: any) => String(i?.priority || '').toLowerCase() === String(priority).toLowerCase()
    );

    const openCount = matchingIssues.filter(
      (i: any) => i?.status !== 'Resolved' && i?.status !== 'Closed'
    ).length;
    const breachedCount = matchingIssues.filter((i: any) => {
      if (i?.status === 'Resolved' || i?.status === 'Closed' || i?.slaPaused) return false;
      const dueMs = i?.dueDate ? new Date(i.dueDate).getTime() : NaN;
      return !Number.isNaN(dueMs) && Date.now() > dueMs;
    }).length;

    const resolutionSamplesHours: number[] = [];
    (samePrioIssues.length > 0 ? samePrioIssues : matchingIssues).forEach((i: any) => {
      if ((i?.status === 'Resolved' || i?.status === 'Closed') && i?.createdAt && i?.resolvedAt) {
        const start = new Date(i.createdAt).getTime();
        const end = new Date(i.resolvedAt).getTime();
        if (!Number.isNaN(start) && !Number.isNaN(end) && end > start) {
          resolutionSamplesHours.push(Math.round(((end - start) / 3600000) * 10) / 10);
        }
      }
    });
    const avgResolutionHours =
      resolutionSamplesHours.length > 0
        ? Math.round(
            (resolutionSamplesHours.reduce((a, b) => a + b, 0) / resolutionSamplesHours.length) * 10
          ) / 10
        : null;

    const contextPayload = {
      categoryId,
      categoryName: categoryName || 'General Support',
      priority,
      currentMatrixHours: Number(currentHours) || 12,
      openedAtIso,
      businessHoursOnly: Boolean(businessHoursOnly),
      scenarioDescription: String(scenarioText || '').trim().slice(0, 600),
      historicalStats: {
        totalTicketsInCategory: matchingIssues.length,
        ticketsWithSamePriority: samePrioIssues.length,
        currentlyOpenInCategory: openCount,
        currentlyBreachedInCategory: breachedCount,
        avgActualResolutionHours: avgResolutionHours,
        totalOpenTicketsSystemWide: allIssues.filter(
          (i: any) => i?.status !== 'Resolved' && i?.status !== 'Closed'
        ).length,
      },
    };

    const systemInstruction = `You are a senior Enterprise IT Service Management (ITSM) & SLA Architect.
Analyze the provided category, priority, optional incident scenario, opening timestamp, operational mode (24/7 vs business hours), and live historical ticket performance.
Recommend a realistic, balanced SLA target in hours ("recommendedHours", >= 1 and rounded cleanly like 1, 2, 4, 6, 8, 12, 16, 24, 36, 48, 72) and estimate expected actual resolution duration ("estimatedResolutionHours").
Assess breach risk ("Low" | "Medium" | "High" | "Critical") given the current matrix target vs workload/scenario.
Write "reasoningAr" in clear, concise, practical Arabic (2-3 sentences explaining WHY this duration fits the priority, scenario, and load).
Provide 2-3 short actionable Arabic tips in "mitigationTips" to avoid SLA breach.
Keep all JSON fields strictly compliant with the schema.`;

    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      input: `Analyze this SLA simulation request and return JSON:\n${JSON.stringify(contextPayload, null, 2)}`,
      system_instruction: systemInstruction,
      store: false,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            recommendedHours: { type: 'number', description: 'Recommended SLA hours target (>= 1).' },
            estimatedResolutionHours: { type: 'number', description: 'Realistic expected resolution hours.' },
            breachRisk: { type: 'string', enum: ['Low', 'Medium', 'High', 'Critical'] },
            reasoningAr: { type: 'string', description: 'Clear Arabic explanation of the recommendation.' },
            mitigationTips: {
              type: 'array',
              items: { type: 'string' },
              description: 'Short practical Arabic tips to prevent SLA breach.',
            },
          },
          required: ['recommendedHours', 'estimatedResolutionHours', 'breachRisk', 'reasoningAr', 'mitigationTips'],
        },
      },
    });

    const rawText = (interaction.output_text || '').trim();
    if (!rawText) {
      res.status(502).json({ error: 'لم يُرجع الذكاء الاصطناعي استجابة صالحة.' });
      return;
    }

    const parsed = JSON.parse(rawText);
    const recommendedHours = Math.max(1, Math.round(Number(parsed.recommendedHours || currentHours || 4) * 10) / 10);
    const estimatedResolutionHours = Math.max(
      0.5,
      Math.round(Number(parsed.estimatedResolutionHours || recommendedHours) * 10) / 10
    );
    const validRisk = ['Low', 'Medium', 'High', 'Critical'].includes(parsed.breachRisk)
      ? parsed.breachRisk
      : 'Medium';

    res.json({
      status: 'ok',
      analysis: {
        recommendedHours,
        estimatedResolutionHours,
        breachRisk: validRisk,
        reasoningAr: String(parsed.reasoningAr || '').trim(),
        mitigationTips: Array.isArray(parsed.mitigationTips)
          ? parsed.mitigationTips.map((t: any) => String(t || '').trim()).filter(Boolean).slice(0, 4)
          : [],
        statsUsed: contextPayload.historicalStats,
      },
    });
  } catch (err: any) {
    console.error('[SLA-AI-Simulate] Error:', err?.message || err);
    const rawMsg = String(err?.message || '');
    const isRateLimit = Number(err?.status) === 429 || /rate\s*exceeded|resource_exhausted|too\s*many\s*requests/i.test(rawMsg);
    const statusCode = isRateLimit ? 429 : (Number(err?.status) >= 400 && Number(err?.status) < 600 ? Number(err.status) : 500);
    res.status(statusCode).json({
      error: isRateLimit
        ? 'تم تجاوز حد الطلبات المؤقت لخدمة الذكاء الاصطناعي، يرجى الانتظار قليلاً والمحاولة مجدداً.'
        : (rawMsg || 'تعذر تحليل المهلة بالذكاء الاصطناعي.'),
    });
  }
});

app.post('/api/sla/ai-optimize-matrix', requireAuth, async (req, res) => {
  const authUser = (req as any).authUser as AuthSessionPayload;
  const aiCheck = aiExtractLimiter.check(`${authUser.userId}:ai`);
  if (!aiCheck.allowed) {
    res.setHeader('Retry-After', String(aiCheck.retryAfterSec));
    res.status(429).json({ error: 'تم تجاوز حد طلبات الذكاء الاصطناعي مؤقتاً، يرجى الانتظار قليلاً.' });
    return;
  }
  aiExtractLimiter.hit(`${authUser.userId}:ai`);

  try {
    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        error: 'GEMINI_API_KEY غير مفعّل على الخادم. يرجى إضافته في Settings > Secrets.',
      });
      return;
    }

    const inputCategories = Array.isArray(req.body?.categories)
      ? req.body.categories
      : Array.isArray(state.categories)
      ? state.categories
      : [];

    if (inputCategories.length === 0) {
      res.status(400).json({ error: 'لا توجد أقسام لتحليل مصفوفة الـ SLA الخاصة بها.' });
      return;
    }

    const allIssues = Array.isArray(state.issues) ? state.issues : [];
    const categoryMetrics = inputCategories.slice(0, 25).map((cat: any) => {
      const catIssues = allIssues.filter(
        (i: any) => String(i?.type || '').trim().toLowerCase() === String(cat?.name || '').trim().toLowerCase()
      );
      const breached = catIssues.filter((i: any) => {
        if (i?.status === 'Resolved' || i?.status === 'Closed' || i?.slaPaused) return false;
        const dueMs = i?.dueDate ? new Date(i.dueDate).getTime() : NaN;
        return !Number.isNaN(dueMs) && Date.now() > dueMs;
      }).length;
      return {
        categoryId: String(cat.id || ''),
        categoryName: String(cat.name || ''),
        assignedTeam: String(cat.assignedTeam || ''),
        currentSlaHours: cat.slaHours || { Critical: 4, High: 12, Medium: 24, Low: 48 },
        totalTickets: catIssues.length,
        breachedOpenCount: breached,
      };
    });

    const systemInstruction = `You are an Enterprise ITSM & SLA Optimization Architect.
Given each support category, its current SLA matrix hours (Critical, High, Medium, Low), and ticket/breach volume, recommend an optimized SLA matrix.
Ensure Critical <= High <= Medium <= Low (in hours, integers >= 1).
Provide a short Arabic summary ("overallSummaryAr") and a concise Arabic reason ("reasonAr") for each category.`;

    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      input: `Optimize the SLA hours matrix for these categories:\n${JSON.stringify(categoryMetrics, null, 2)}`,
      system_instruction: systemInstruction,
      store: false,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            overallSummaryAr: { type: 'string', description: 'Concise Arabic summary of matrix recommendations.' },
            recommendations: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  categoryId: { type: 'string' },
                  categoryName: { type: 'string' },
                  Critical: { type: 'integer' },
                  High: { type: 'integer' },
                  Medium: { type: 'integer' },
                  Low: { type: 'integer' },
                  reasonAr: { type: 'string' },
                },
                required: ['categoryId', 'categoryName', 'Critical', 'High', 'Medium', 'Low', 'reasonAr'],
              },
            },
          },
          required: ['overallSummaryAr', 'recommendations'],
        },
      },
    });

    const rawText = (interaction.output_text || '').trim();
    if (!rawText) {
      res.status(502).json({ error: 'لم يُرجع الذكاء الاصطناعي استجابة صالحة.' });
      return;
    }

    const parsed = JSON.parse(rawText);
    const recommendations = (Array.isArray(parsed.recommendations) ? parsed.recommendations : []).map((r: any) => {
      const crit = Math.max(1, Math.round(Number(r.Critical || 4)));
      const high = Math.max(crit, Math.round(Number(r.High || 12)));
      const med = Math.max(high, Math.round(Number(r.Medium || 24)));
      const low = Math.max(med, Math.round(Number(r.Low || 48)));
      return {
        categoryId: String(r.categoryId || ''),
        categoryName: String(r.categoryName || ''),
        Critical: crit,
        High: high,
        Medium: med,
        Low: low,
        reasonAr: String(r.reasonAr || '').trim(),
      };
    });

    res.json({
      status: 'ok',
      overallSummaryAr: String(parsed.overallSummaryAr || '').trim(),
      recommendations,
    });
  } catch (err: any) {
    console.error('[SLA-AI-Optimize-Matrix] Error:', err?.message || err);
    const rawMsg = String(err?.message || '');
    const isRateLimit = Number(err?.status) === 429 || /rate\s*exceeded|resource_exhausted|too\s*many\s*requests/i.test(rawMsg);
    const statusCode = isRateLimit ? 429 : (Number(err?.status) >= 400 && Number(err?.status) < 600 ? Number(err.status) : 500);
    res.status(statusCode).json({
      error: isRateLimit
        ? 'تم تجاوز حد الطلبات المؤقت لخدمة الذكاء الاصطناعي، يرجى الانتظار قليلاً والمحاولة مجدداً.'
        : (rawMsg || 'تعذر اقتراح مصفوفة SLA بالذكاء الاصطناعي.'),
    });
  }
});

// ============================================================
// API: Jira Cloud Integration (Aman PMO — amanpmo.atlassian.net)
// Read-only pull sync; credentials stay strictly on server via process.env
// ============================================================

const getSafeJiraBaseUrl = (): string => {
  const raw = (process.env.JIRA_BASE_URL || 'https://amanpmo.atlassian.net').trim().replace(/\/+$/, '');
  try {
    const parsed = new URL(raw);
    const host = parsed.hostname.toLowerCase();
    const isPrivateOrLocal =
      host === 'localhost' ||
      host === '127.0.0.1' ||
      host === '::1' ||
      host.endsWith('.local') ||
      /^10\./.test(host) ||
      /^192\.168\./.test(host) ||
      /^172\.(1[6-9]|2\d|3[0-1])\./.test(host) ||
      /^169\.254\./.test(host);
    if (parsed.protocol !== 'https:' || isPrivateOrLocal || !host.endsWith('.atlassian.net')) {
      return 'https://amanpmo.atlassian.net';
    }
    return `${parsed.protocol}//${parsed.host}`;
  } catch {
    return 'https://amanpmo.atlassian.net';
  }
};

const getJiraServerConfig = () => {
  const baseUrl = getSafeJiraBaseUrl();
  const email = (process.env.JIRA_EMAIL || '').trim();
  const apiToken = (process.env.JIRA_API_TOKEN || '').trim();
  const defaultJql = (process.env.JIRA_DEFAULT_JQL || 'textfields ~ "b*"').trim();
  return {
    baseUrl,
    email,
    apiToken,
    defaultJql,
    configured: Boolean(baseUrl && email && apiToken),
  };
};

const buildJiraAuthHeaders = (email: string, apiToken: string): Record<string, string> => ({
  Authorization: `Basic ${Buffer.from(`${email}:${apiToken}`).toString('base64')}`,
  Accept: 'application/json',
  'Content-Type': 'application/json',
});

const extractJqlQuery = (rawInput: string | undefined, fallbackJql: string): string => {
  const trimmed = String(rawInput || '').trim();
  if (!trimmed) return fallbackJql;
  if (/^https?:\/\//i.test(trimmed)) {
    try {
      const parsed = new URL(trimmed);
      const jqlParam = parsed.searchParams.get('jql');
      if (jqlParam && jqlParam.trim()) {
        return jqlParam.trim();
      }
    } catch {
      // Fall through if not a valid URL
    }
  }
  return trimmed;
};

const extractPlainTextFromAdf = (node: any): string => {
  if (!node) return '';
  if (typeof node === 'string') return node;
  if (Array.isArray(node)) {
    return node.map(extractPlainTextFromAdf).filter(Boolean).join(' ').replace(/\s+/g, ' ').trim();
  }
  if (typeof node === 'object') {
    if (node.type === 'text' && typeof node.text === 'string') {
      return node.text;
    }
    if (node.type === 'hardBreak') return '\n';
    if (Array.isArray(node.content)) {
      const sep = node.type === 'paragraph' || node.type === 'heading' || node.type === 'listItem' ? '\n' : '';
      return node.content.map(extractPlainTextFromAdf).join(node.type === 'paragraph' ? '' : ' ') + sep;
    }
  }
  return '';
};

const detectJiraStreamFromFields = (text: string): 'E-Payment' | 'Acceptance' | 'Both' => {
  const lower = String(text || '').toLowerCase();
  const isAccept =
    /\b(pos|mpos|softpos|acquir|terminal|settlement|chargeback|refund|void|checkout|3ds|meeza|visa|mastercard|qr)\b/.test(lower) ||
    /merchant|acceptance|تاجر|ماكينة|قبول/.test(lower);
  const isEpay =
    /\b(biller|bill\s*payment|recharge|topup|top-up|wallet|payout|disbursement|instapay|fawry|sahl|epay|e-payment)\b/.test(lower) ||
    /فواتير|شحن|محفظة|سداد/.test(lower);
  if (isAccept && isEpay) return 'Both';
  if (isAccept) return 'Acceptance';
  return 'E-Payment';
};

const normalizeJiraPriorityServer = (raw?: string): string => {
  const s = String(raw || '').trim().toLowerCase();
  if (s === 'critical' || s === 'blocker') return 'Critical';
  if (s === 'highest' || s === 'p1') return 'Highest';
  if (s === 'high' || s === 'p2') return 'High';
  if (s === 'low' || s === 'p4') return 'Low';
  if (s === 'lowest' || s === 'trivial') return 'Lowest';
  return 'Medium';
};

const mapJiraIssueToLocalTicket = (issue: any, baseUrl: string) => {
  const fields = issue?.fields || {};
  const key = String(issue?.key || '').trim();
  const summary = String(fields.summary || '').trim();
  const components = Array.isArray(fields.components)
    ? fields.components.map((c: any) => c?.name).filter(Boolean).join(', ')
    : '';
  const labels = Array.isArray(fields.labels) ? fields.labels.filter(Boolean).join(', ') : '';
  const description = extractPlainTextFromAdf(fields.description).trim();
  const comments = Array.isArray(fields.comment?.comments) ? fields.comment.comments : [];
  const latestComment = comments.length > 0 ? comments[comments.length - 1] : null;
  const latestCommentText = latestComment
    ? `${latestComment.author?.displayName ? `${latestComment.author.displayName}: ` : ''}${extractPlainTextFromAdf(latestComment.body).trim()}`
    : '';
  const projectLabel = fields.project?.name || fields.project?.key || '';
  const combinedForStream = `${key} ${projectLabel} ${summary} ${components} ${labels} ${description}`;

  return {
    id: `JIRA-API-${key.replace(/[^a-zA-Z0-9_-]/g, '') || Date.now()}`,
    ticketKey: key,
    summary: summary || key,
    stream: detectJiraStreamFromFields(combinedForStream),
    issueType: String(fields.issuetype?.name || 'Incident').trim(),
    status: String(fields.status?.name || 'Open').trim(),
    priority: normalizeJiraPriorityServer(fields.priority?.name),
    assignee: String(fields.assignee?.displayName || '').trim(),
    reporter: String(fields.reporter?.displayName || '').trim(),
    component: components || projectLabel,
    merchantOrClient: '',
    environment: String(fields.environment ? extractPlainTextFromAdf(fields.environment) : 'Production').trim() || 'Production',
    sprint: labels,
    description,
    rootCauseOrNotes: latestCommentText,
    createdDate: fields.created ? String(fields.created).slice(0, 10) : '',
    updatedDate: fields.updated ? String(fields.updated).slice(0, 10) : '',
    dueDate: fields.duedate ? String(fields.duedate).slice(0, 10) : '',
    jiraUrl: key ? `${baseUrl}/browse/${encodeURIComponent(key)}` : baseUrl,
    source: 'jira-api' as const,
    createdAt: fields.created || new Date().toISOString(),
    updatedAt: fields.updated || new Date().toISOString(),
  };
};

// Check Jira integration availability (never exposes JIRA_API_TOKEN)
app.get('/api/jira/status', requireAuth, (_req, res) => {
  const cfg = getJiraServerConfig();
  res.json({
    status: 'ok',
    configured: cfg.configured,
    baseUrl: cfg.baseUrl,
    email: cfg.email,
    defaultJql: cfg.defaultJql,
  });
});

// Sync issues from Jira Cloud using JQL or pasted Jira Filter URL
app.post('/api/jira/sync', requireAuth, async (req, res) => {
  const cfg = getJiraServerConfig();
  if (!cfg.configured) {
    res.status(503).json({
      status: 'error',
      code: 'JIRA_NOT_CONFIGURED',
      error: 'متغير JIRA_API_TOKEN غير مضاف بعد في إعدادات الأسرار على الخادم (Settings > Secrets).',
      baseUrl: cfg.baseUrl,
      email: cfg.email,
      defaultJql: cfg.defaultJql,
    });
    return;
  }

  try {
    const requestedMonths = Number(req.body?.months);
    const months = Number.isFinite(requestedMonths)
      ? Math.min(Math.max(Math.trunc(requestedMonths), 1), 24)
      : 3;
    const days = months * 30;
    const cutoffMs = Date.now() - days * 24 * 60 * 60 * 1000;

    const baseRawJql = extractJqlQuery(req.body?.jqlOrUrl, cfg.defaultJql);
    const orderByMatch = baseRawJql.match(/\border\s+by\b[\s\S]*$/i);
    const orderByClause = orderByMatch ? orderByMatch[0].trim() : 'ORDER BY updated DESC';
    const filterPart = (orderByMatch ? baseRawJql.slice(0, orderByMatch.index) : baseRawJql).trim();
    const hasDateConstraint = /\b(updated|created|updateddate|createddate)\s*(>=|>)/i.test(filterPart);
    const boundedFilter = hasDateConstraint
      ? filterPart
      : filterPart
      ? `(${filterPart}) AND updated >= -${days}d`
      : `updated >= -${days}d`;
    const jql = `${boundedFilter} ${orderByClause}`.trim();
    const maxPerPageRaw = Number(req.body?.maxResults);
    const pageSize = Number.isFinite(maxPerPageRaw) ? Math.min(Math.max(Math.trunc(maxPerPageRaw), 1), 100) : 100;
    const maxPages = 50; // up to 5,000 newest tickets per sync
    const fieldsList = [
      'summary',
      'issuetype',
      'status',
      'priority',
      'assignee',
      'reporter',
      'components',
      'environment',
      'labels',
      'description',
      'created',
      'updated',
      'duedate',
      'comment',
      'project',
    ];
    const headers = buildJiraAuthHeaders(cfg.email, cfg.apiToken);

    const rawIssues: any[] = [];
    let nextPageToken: string | undefined = undefined;
    let useLegacySearch = false;

    // 1. Primary Atlassian Jira Cloud v3 /search/jql endpoint with nextPageToken pagination
    for (let page = 0; page < maxPages; page++) {
      const bodyPayload: Record<string, any> = {
        jql,
        maxResults: pageSize,
        fields: fieldsList,
      };
      if (nextPageToken) {
        bodyPayload.nextPageToken = nextPageToken;
      }

      const jiraResp = await fetch(`${cfg.baseUrl}/rest/api/3/search/jql`, {
        method: 'POST',
        headers,
        body: JSON.stringify(bodyPayload),
      });

      if (page === 0 && (jiraResp.status === 404 || jiraResp.status === 405)) {
        useLegacySearch = true;
        break;
      }

      const jiraPayload: any = await jiraResp.json().catch(() => ({}));
      if (!jiraResp.ok) {
        const errMsg =
          (Array.isArray(jiraPayload?.errorMessages) && jiraPayload.errorMessages.join(' | ')) ||
          jiraPayload?.message ||
          `Jira API responded with HTTP ${jiraResp.status}`;
        res.status(jiraResp.status === 401 || jiraResp.status === 403 ? jiraResp.status : 502).json({
          status: 'error',
          error: `تعذر الاتصال بـ Jira (${jiraResp.status}): ${errMsg}`,
        });
        return;
      }

      const batch = Array.isArray(jiraPayload?.issues) ? jiraPayload.issues : [];
      rawIssues.push(...batch);
      nextPageToken = typeof jiraPayload?.nextPageToken === 'string' && jiraPayload.nextPageToken.trim()
        ? jiraPayload.nextPageToken.trim()
        : undefined;

      if (jiraPayload?.isLast === true || !nextPageToken || batch.length === 0) {
        break;
      }
    }

    // 2. Fallback to /rest/api/3/search with startAt pagination if /search/jql returned 404/405
    if (useLegacySearch) {
      let startAt = 0;
      for (let page = 0; page < maxPages; page++) {
        const params = new URLSearchParams({
          jql,
          startAt: String(startAt),
          maxResults: String(pageSize),
          fields: fieldsList.join(','),
        });
        const jiraResp = await fetch(`${cfg.baseUrl}/rest/api/3/search?${params.toString()}`, {
          method: 'GET',
          headers,
        });
        const jiraPayload: any = await jiraResp.json().catch(() => ({}));
        if (!jiraResp.ok) {
          const errMsg =
            (Array.isArray(jiraPayload?.errorMessages) && jiraPayload.errorMessages.join(' | ')) ||
            jiraPayload?.message ||
            `Jira API responded with HTTP ${jiraResp.status}`;
          res.status(jiraResp.status === 401 || jiraResp.status === 403 ? jiraResp.status : 502).json({
            status: 'error',
            error: `تعذر الاتصال بـ Jira (${jiraResp.status}): ${errMsg}`,
          });
          return;
        }

        const batch = Array.isArray(jiraPayload?.issues) ? jiraPayload.issues : [];
        rawIssues.push(...batch);
        startAt += batch.length;
        const total = Number(jiraPayload?.total);
        if (batch.length === 0 || (Number.isFinite(total) && startAt >= total)) {
          break;
        }
      }
    }

    const mappedTickets = rawIssues
      .map((issue: any) => mapJiraIssueToLocalTicket(issue, cfg.baseUrl))
      .filter((t: any) => {
        const refDate = t?.updatedDate || t?.createdDate;
        if (!refDate) return true;
        const ts = Date.parse(String(refDate));
        return !Number.isFinite(ts) || ts >= cutoffMs;
      });

    // Upsert synced tickets into server state & broadcast
    const existingList = Array.isArray(state.epaymentJiraTickets) ? [...state.epaymentJiraTickets] : [];
    let added = 0;
    let updated = 0;
    for (const incoming of mappedTickets) {
      const normKey = String(incoming.ticketKey || '').trim().toUpperCase();
      const idx = normKey
        ? existingList.findIndex((t: any) => String(t?.ticketKey || '').trim().toUpperCase() === normKey)
        : -1;
      if (idx !== -1) {
        existingList[idx] = {
          ...existingList[idx],
          ...incoming,
          id: existingList[idx].id || incoming.id,
          merchantOrClient: existingList[idx].merchantOrClient || incoming.merchantOrClient,
          rootCauseOrNotes: existingList[idx].rootCauseOrNotes || incoming.rootCauseOrNotes,
          stream: existingList[idx].stream || incoming.stream,
        };
        updated++;
      } else {
        existingList.unshift(incoming);
        added++;
      }
    }

    state.epaymentJiraTickets = existingList;
    saveDatabase();
    pushSystemStoreToSupabase('epayment_jira_tickets', existingList).catch(() => {});

    const actorName = ((req as any).authUser as AuthSessionPayload | undefined)?.username || cfg.email;
    broadcast({
      type: 'state:synced',
      state: sanitizeStateForClient(state),
      actor: actorName,
    });

    res.json({
      status: 'ok',
      jql,
      months,
      days,
      cutoffDate: new Date(cutoffMs).toISOString(),
      totalFetched: mappedTickets.length,
      added,
      updated,
      tickets: mappedTickets,
      syncedAt: new Date().toISOString(),
    });
  } catch (err: any) {
    console.error('[Jira-Sync] Error:', err?.message || err);
    res.status(502).json({
      status: 'error',
      error: err?.message || 'حدث خطأ أثناء الاتصال بخدمة Jira Cloud.',
    });
  }
});

// Live read-only search in Jira Cloud by ticket key or text (merges found tickets locally)
app.get('/api/jira/search-live', requireAuth, async (req, res) => {
  const cfg = getJiraServerConfig();
  if (!cfg.configured) {
    res.status(503).json({
      status: 'error',
      code: 'JIRA_NOT_CONFIGURED',
      error: 'متغير JIRA_API_TOKEN غير مضاف بعد في إعدادات الأسرار على الخادم.',
    });
    return;
  }

  const rawQ = String(req.query?.q || '').trim();
  if (rawQ.length < 2) {
    res.status(400).json({
      status: 'error',
      error: 'يرجى كتابة حرفين على الأقل للبحث في Jira.',
    });
    return;
  }

  try {
    const isExactKey = /^[A-Z][A-Z0-9_]{0,19}-\d+$/i.test(rawQ);
    const safeText = rawQ.replace(/["\\]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 120);
    if (!isExactKey && safeText.length < 2) {
      res.status(400).json({
        status: 'error',
        error: 'يرجى إدخال نص بحث صالح (حرفان على الأقل).',
      });
      return;
    }
    const jql = isExactKey
      ? `key = "${rawQ.toUpperCase()}"`
      : `(summary ~ "${safeText}" OR textfields ~ "${safeText}") ORDER BY updated DESC`;

    const fieldsList = [
      'summary',
      'issuetype',
      'status',
      'priority',
      'assignee',
      'reporter',
      'components',
      'environment',
      'labels',
      'description',
      'created',
      'updated',
      'duedate',
      'comment',
      'project',
    ];
    const headers = buildJiraAuthHeaders(cfg.email, cfg.apiToken);

    let jiraResp = await fetch(`${cfg.baseUrl}/rest/api/3/search/jql`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        jql,
        maxResults: 30,
        fields: fieldsList,
      }),
    });

    if (jiraResp.status === 404 || jiraResp.status === 405) {
      const params = new URLSearchParams({
        jql,
        maxResults: '30',
        fields: fieldsList.join(','),
      });
      jiraResp = await fetch(`${cfg.baseUrl}/rest/api/3/search?${params.toString()}`, {
        method: 'GET',
        headers,
      });
    }

    const jiraPayload: any = await jiraResp.json().catch(() => ({}));
    if (!jiraResp.ok) {
      const errMsg =
        (Array.isArray(jiraPayload?.errorMessages) && jiraPayload.errorMessages.join(' | ')) ||
        jiraPayload?.message ||
        `Jira API responded with HTTP ${jiraResp.status}`;
      res.status(jiraResp.status === 401 || jiraResp.status === 403 ? jiraResp.status : 502).json({
        status: 'error',
        error: `تعذر البحث في Jira (${jiraResp.status}): ${errMsg}`,
      });
      return;
    }

    const rawIssues = Array.isArray(jiraPayload?.issues) ? jiraPayload.issues : [];
    const mappedTickets = rawIssues.map((issue: any) => mapJiraIssueToLocalTicket(issue, cfg.baseUrl));

    if (mappedTickets.length > 0) {
      const existingList = Array.isArray(state.epaymentJiraTickets) ? [...state.epaymentJiraTickets] : [];
      for (const incoming of mappedTickets) {
        const normKey = String(incoming.ticketKey || '').trim().toUpperCase();
        const idx = normKey
          ? existingList.findIndex((t: any) => String(t?.ticketKey || '').trim().toUpperCase() === normKey)
          : -1;
        if (idx !== -1) {
          existingList[idx] = {
            ...existingList[idx],
            ...incoming,
            id: existingList[idx].id || incoming.id,
            merchantOrClient: existingList[idx].merchantOrClient || incoming.merchantOrClient,
            rootCauseOrNotes: existingList[idx].rootCauseOrNotes || incoming.rootCauseOrNotes,
            stream: existingList[idx].stream || incoming.stream,
          };
        } else {
          existingList.unshift(incoming);
        }
      }
      state.epaymentJiraTickets = existingList;
      saveDatabase();
      pushSystemStoreToSupabase('epayment_jira_tickets', existingList).catch(() => {});
    }

    res.json({
      status: 'ok',
      query: rawQ,
      tickets: mappedTickets,
    });
  } catch (err: any) {
    console.error('[Jira-Live-Search] Error:', err?.message || err);
    res.status(502).json({
      status: 'error',
      error: err?.message || 'حدث خطأ أثناء البحث المباشر في Jira.',
    });
  }
});

// API: Supabase Configuration CRUD & Multi-browser Persistence
app.get('/api/supabase-config', requireAuth, (_req, res) => {
  res.json({
    status: 'ok',
    supabaseConfig: state.supabaseConfig || null,
    serverProxyActive: hasSupabaseServiceRoleKey(),
    autoSyncEnabled: state.supabaseConfig?.autoSyncEnabled !== false,
    lastAutoPush: lastAutoSupabasePushMeta,
  });
});

app.post('/api/supabase-config', requireAdmin, (req, res) => {
  const raw = req.body;
  if (raw && typeof raw === 'object') {
    const cleanUrl = String(raw.url || '').trim().replace(/\/+$/, '');
    if (cleanUrl && !isSafeSupabaseUrl(cleanUrl)) {
      res.status(400).json({ status: 'error', error: 'رابط مشروع Supabase غير صالح (يجب أن يكون https://*.supabase.co).' });
      return;
    }
    const nextAutoSyncEnabled =
      typeof raw.autoSyncEnabled === 'boolean'
        ? raw.autoSyncEnabled
        : state.supabaseConfig?.autoSyncEnabled !== false;
    // Never persist any private service role key inside app database JSON
    const safeConfig = {
      url: cleanUrl || state.supabaseConfig?.url || DEFAULT_SUPABASE_CONFIG.url,
      key: typeof raw.key === 'string' && raw.key.trim() ? raw.key.trim() : state.supabaseConfig?.key || DEFAULT_SUPABASE_CONFIG.key,
      connected: typeof raw.connected === 'boolean' ? raw.connected : state.supabaseConfig?.connected ?? true,
      lastSync: raw.lastSync || state.supabaseConfig?.lastSync,
      autoSyncEnabled: nextAutoSyncEnabled,
    };
    state.supabaseConfig = safeConfig;
    unreachableSupabaseUrls.delete(safeConfig.url);
    saveDatabase(true, { skipAutoPush: !nextAutoSyncEnabled });
    broadcast({
      type: 'supabase:config_updated',
      supabaseConfig: state.supabaseConfig,
    });
    if (nextAutoSyncEnabled && hasSupabaseServiceRoleKey()) {
      scheduleAutoSupabaseFullPush('config_enabled');
    }
    console.log(`[Database] Supabase configuration updated & persisted for all browsers/devices (${safeConfig.url}, autoSync=${nextAutoSyncEnabled}).`);
  }
  res.json({
    status: 'ok',
    supabaseConfig: state.supabaseConfig,
    serverProxyActive: hasSupabaseServiceRoleKey(),
    autoSyncEnabled: state.supabaseConfig?.autoSyncEnabled !== false,
    lastAutoPush: lastAutoSupabasePushMeta,
  });
});

// =============================================================================
// Server-Side Authenticated Supabase Proxy (keeps SUPABASE_SERVICE_ROLE_KEY strictly on server)
// =============================================================================
const SUPABASE_TABLE_PK: Record<string, string> = {
  issues: 'id',
  app_users: 'id',
  cab_activities: 'id',
  crisis_incidents: 'id',
  personal_tasks: 'id',
  system_cloud_store: 'key',
  system_store: 'key',
  audit_logs: 'id',
  epayment_jira_tickets: 'id',
  managed_issues: 'id',
  saved_presentations: 'id',
};

const SUPABASE_ADMIN_WRITE_TABLES = new Set(['app_users', 'system_cloud_store', 'system_store']);
const SUPABASE_OWNER_SCOPED_TABLES = new Set(['personal_tasks']);

const parseSupabaseContentRangeCount = (header: string | null): number | null => {
  if (!header) return null;
  const slashIdx = header.lastIndexOf('/');
  if (slashIdx === -1) return null;
  const totalPart = header.slice(slashIdx + 1).trim();
  if (!totalPart || totalPart === '*') return null;
  const num = Number(totalPart);
  return Number.isFinite(num) && num >= 0 ? num : null;
};

const mapIssueForSupabase = (i: any) => ({
  id: String(i.id),
  client: i.client || '',
  client_email: i.clientEmail || null,
  client_phone: i.clientPhone || null,
  tag: i.tag || '',
  type: i.type || '',
  desc_text: i.desc || '',
  assigned: i.assigned || '',
  owner: i.owner || '',
  priority: i.priority || 'Medium',
  status: i.status || 'Open',
  worktime: Number(i.workTime || 0) || 0,
  is_working_now: Boolean(i.isWorkingNow),
  active_worker: i.activeWorker || null,
  timer_started_at: i.timerStartedAt || null,
  csat: Number(i.csat || 5) || 5,
  created_at: i.createdAt || new Date().toISOString(),
  due_date: i.dueDate || null,
  resolved_at: i.resolvedAt || null,
  comments: Array.isArray(i.comments) ? i.comments : [],
  timeline: Array.isArray(i.timeline) ? i.timeline : [],
  attachment: i.attachment || null,
  is_external_owner: Boolean(i.isExternalOwner),
  external_owner_details: i.externalOwnerDetails || null,
  merged_into_ticket_id: i.mergedIntoTicketId || null,
  merged_ticket_ids: Array.isArray(i.mergedTicketIds) ? i.mergedTicketIds : [],
  client_notes: i.clientNotes || null,
  sla_paused: Boolean(i.slaPaused),
  sla_paused_reason: i.slaPausedReason || null,
  sla_paused_at: i.slaPausedAt || null,
  sla_extended_hours: Number(i.slaExtendedHours || 0) || 0,
  sla_extension_reason: i.slaExtensionReason || null,
  submitted_by_client: Boolean(i.submittedByClient),
});

const supabaseProxyUpsertRows = async (
  url: string,
  key: string,
  table: string,
  rows: any[],
  onConflict: string
): Promise<{ ok: boolean; count: number; error?: string }> => {
  if (!Array.isArray(rows) || rows.length === 0) {
    return { ok: true, count: 0 };
  }
  const safeConflict = onConflict === 'key' ? 'key' : 'id';
  const endpoint = `${url}/rest/v1/${table}?on_conflict=${encodeURIComponent(safeConflict)}`;
  const res = await fetch(endpoint, {
    method: 'POST',
    headers: {
      apikey: key,
      Authorization: `Bearer ${key}`,
      'Content-Type': 'application/json',
      Prefer: 'resolution=merge-duplicates,return=minimal',
    },
    body: JSON.stringify(rows),
  });
  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    let msg = `HTTP ${res.status}`;
    try {
      const parsed = JSON.parse(errText);
      msg = parsed?.message || parsed?.error || msg;
    } catch {
      if (errText) msg = errText.slice(0, 180);
    }
    return { ok: false, count: 0, error: msg };
  }
  return { ok: true, count: rows.length };
};

app.get('/api/supabase/proxy/status', requireAdmin, async (_req, res) => {
  try {
    const url = getResolvedSupabaseUrl();
    const hasServiceKey = hasSupabaseServiceRoleKey();
    if (!url) {
      res.json({
        status: 'ok',
        url: '',
        hasServiceRoleKey: hasServiceKey,
        usingServerProxy: hasServiceKey,
        tables: [],
        message: 'رابط مشروع Supabase غير مضبوط أو غير صالح.',
      });
      return;
    }

    // Always probe fresh when Admin opens status panel
    unreachableSupabaseUrls.delete(url);
    const creds = getSupabaseCredentials();
    const activeKey = hasServiceKey ? getSupabaseServiceRoleKey() : creds?.key || '';

    if (!activeKey) {
      res.json({
        status: 'ok',
        url,
        hasServiceRoleKey: hasServiceKey,
        usingServerProxy: false,
        tables: [],
        message: 'لا يوجد مفتاح اتصال متاح على الخادم حالياً.',
      });
      return;
    }

    const tables = await Promise.all(
      Object.entries(SUPABASE_TABLE_PK).map(async ([table, pk]) => {
        try {
          const probeRes = await fetch(`${url}/rest/v1/${table}?select=${pk}&limit=1`, {
            method: 'GET',
            headers: {
              apikey: activeKey,
              Authorization: `Bearer ${activeKey}`,
              Prefer: 'count=exact',
            },
            signal: AbortSignal.timeout(4500),
          });
          if (probeRes.ok) {
            const count = parseSupabaseContentRangeCount(probeRes.headers.get('content-range'));
            return { table, ok: true, count, status: probeRes.status };
          }
          const errText = await probeRes.text().catch(() => '');
          let msg = `HTTP ${probeRes.status}`;
          try {
            const parsed = JSON.parse(errText);
            msg = parsed?.message || parsed?.error || msg;
          } catch {
            if (errText) msg = errText.slice(0, 140);
          }
          const blockedByRls =
            probeRes.status === 401 ||
            probeRes.status === 403 ||
            msg.toLowerCase().includes('permission denied') ||
            msg.toLowerCase().includes('row-level security');
          return { table, ok: false, count: null, status: probeRes.status, blockedByRls, error: msg };
        } catch (err: any) {
          return {
            table,
            ok: false,
            count: null,
            status: 0,
            error: err?.name === 'TimeoutError' ? 'انتهت مهلة الاتصال بالجدول' : err?.message || 'تعذر الوصول إلى Supabase من الخادم.',
          };
        }
      })
    );

    res.json({
      status: 'ok',
      url,
      hasServiceRoleKey: hasServiceKey,
      usingServerProxy: hasServiceKey,
      autoSyncEnabled: state.supabaseConfig?.autoSyncEnabled !== false,
      lastAutoPush: lastAutoSupabasePushMeta,
      tables,
      checkedAt: new Date().toISOString(),
    });
  } catch (err: any) {
    console.error('[Supabase Proxy Status] Unexpected error:', err);
    res.status(500).json({
      status: 'error',
      error: `حدث خطأ داخلي أثناء فحص حالة Supabase: ${err?.message || 'خطأ غير متوقع'}`,
    });
  }
});

async function performFullSupabasePush(trigger: 'auto' | 'manual' = 'manual'): Promise<{
  status: 'ok' | 'partial' | 'error';
  results: Record<string, { ok: boolean; count: number; error?: string }>;
  pushedAt: string;
  okCount: number;
  totalCount: number;
  error?: string;
}> {
  const url = getResolvedSupabaseUrl();
  const serviceKey = getSupabaseServiceRoleKey();
  const nowIso = new Date().toISOString();
  if (!url) {
    return { status: 'error', results: {}, pushedAt: nowIso, okCount: 0, totalCount: 0, error: 'رابط مشروع Supabase غير صالح أو غير مضبوط.' };
  }
  if (!serviceKey) {
    return {
      status: 'error',
      results: {},
      pushedAt: nowIso,
      okCount: 0,
      totalCount: 0,
      error: 'أضف SUPABASE_SERVICE_ROLE_KEY في Settings > Secrets أولاً لتفعيل الرفع الآمن عبر الخادم.',
    };
  }

  unreachableSupabaseUrls.delete(url);
  broadcast({
    type: 'supabase:auto_pushing',
    startedAt: nowIso,
    trigger,
    autoSyncEnabled: state.supabaseConfig?.autoSyncEnabled !== false,
  });
  const results: Record<string, { ok: boolean; count: number; error?: string }> = {};

  try {
    const activeIssues = Array.isArray(state.issues) ? state.issues : [];
    results.issues = await supabaseProxyUpsertRows(
      url,
      serviceKey,
      'issues',
      activeIssues.map(mapIssueForSupabase),
      'id'
    );

    const activeUsers = Array.isArray(state.users) ? state.users : [];
    results.app_users = await supabaseProxyUpsertRows(
      url,
      serviceKey,
      'app_users',
      activeUsers.map((u: any) => ({
        id: String(u.id),
        name: u.name || '',
        username: u.username || '',
        email: u.email || '',
        role: u.role || 'Agent',
        department: u.department || '',
        avatar: u.avatar || '',
        permissions: Array.isArray(u.permissions) ? u.permissions : [],
        password: u.password
          ? hashServerPassword(String(u.password))
          : hashServerPassword(getDefaultPasswordForRole(u.role)),
      })),
      'id'
    );

    const activeCab = Array.isArray(state.cabActivities) ? state.cabActivities : [];
    results.cab_activities = await supabaseProxyUpsertRows(
      url,
      serviceKey,
      'cab_activities',
      activeCab.map((c: any) => ({
        id: String(c.id),
        activity_name: c.activityName || '',
        scope: c.scope || '',
        impacted_services: c.impactedServices || '',
        service_impact: c.serviceImpact || '',
        stop_service_target_system: c.stopServiceTargetSystem || '',
        stopped_system_name: c.stoppedSystemName || '',
        downtime_required: c.downtimeRequired || 'No',
        date: c.date || '',
        start_time: c.startTime || '',
        end_time: c.endTime || '',
        maintenance_window: c.maintenanceWindow || '',
        requestor: c.requestor || '',
        tpm: c.tpm || '',
        change_management: c.changeManagement || '',
        status: c.status || 'Pending Approval',
        risk_level: c.riskLevel || 'Low',
        rollback_plan: c.rollbackPlan || '',
        rollback_reason: c.rollbackReason || '',
        comments: Array.isArray(c.comments) ? c.comments : [],
        audit_trail: Array.isArray(c.auditTrail) ? c.auditTrail : [],
        created_at: c.createdAt || nowIso,
      })),
      'id'
    );

    const activeCrisis = Array.isArray(state.crisisIncidents) ? state.crisisIncidents : [];
    results.crisis_incidents = await supabaseProxyUpsertRows(
      url,
      serviceKey,
      'crisis_incidents',
      activeCrisis.map((c: any) => ({
        id: String(c.id),
        sender: c.sender || 'Tech-IM',
        system_affected: c.systemAffected || 'Unknown',
        start_time: c.startTime || '',
        closure_time: c.closureTime || '',
        impact: c.impact || '',
        description: c.description || '',
        root_cause: c.rootCause || '',
        owner: c.owner || '',
        status: c.status || 'Open',
        severity: c.severity || null,
        notes: c.notes || null,
        created_by: c.createdBy || null,
        closed_by: c.closedBy || null,
        created_at: c.createdAt || nowIso,
        updated_at: c.updatedAt || nowIso,
      })),
      'id'
    );

    const activeTasks = Array.isArray(state.personalTasks) ? state.personalTasks : [];
    results.personal_tasks = await supabaseProxyUpsertRows(
      url,
      serviceKey,
      'personal_tasks',
      activeTasks.map((t: any) => ({
        id: String(t.id),
        user_id: String(t.userId || ''),
        user_name: t.userName || null,
        date_key: t.dateKey || '',
        bucket: t.bucket || 'new',
        title: t.title || '',
        notes: t.notes || null,
        priority: t.priority || 'Normal',
        waiting_on: t.waitingOn || null,
        follow_up_at: t.followUpAt || null,
        follow_up_date_time: t.followUpDateTime || null,
        reminder_triggered_at: t.reminderTriggeredAt || null,
        reminder_dismissed: Boolean(t.reminderDismissed),
        linked_ticket_id: t.linkedTicketId || null,
        completed_at: t.completedAt || null,
        created_at: t.createdAt || nowIso,
        updated_at: t.updatedAt || nowIso,
      })),
      'id'
    );

    const activeJira = Array.isArray(state.epaymentJiraTickets) ? state.epaymentJiraTickets : [];
    results.epayment_jira_tickets = await supabaseProxyUpsertRows(
      url,
      serviceKey,
      'epayment_jira_tickets',
      activeJira.map((t: any) => ({
        id: String(t.id),
        ticket_key: t.ticketKey || null,
        stream: t.stream || null,
        summary: t.summary || '',
        status: t.status || 'Open',
        priority: t.priority || 'Medium',
        assignee: t.assignee || null,
        reporter: t.reporter || null,
        created_date: t.createdDate || null,
        updated_date: t.updatedDate || null,
        due_date: t.dueDate || null,
        payload: t,
        updated_at: nowIso,
      })),
      'id'
    );

    const activeManaged = Array.isArray(state.managedIssues) ? state.managedIssues : [];
    results.managed_issues = await supabaseProxyUpsertRows(
      url,
      serviceKey,
      'managed_issues',
      activeManaged.map((m: any) => ({
        id: String(m.id),
        title: m.serviceName || m.description || '',
        status: m.status || 'Open',
        priority: 'Medium',
        owner: m.lastHandler || null,
        payload: m,
        updated_at: nowIso,
      })),
      'id'
    );

    const activePres = Array.isArray(state.savedPresentations) ? state.savedPresentations : [];
    results.saved_presentations = await supabaseProxyUpsertRows(
      url,
      serviceKey,
      'saved_presentations',
      activePres.map((p: any) => ({
        id: String(p.id),
        title: p.title || '',
        created_by: p.createdBy || null,
        payload: p,
        updated_at: nowIso,
      })),
      'id'
    );

    const activeAudit = Array.isArray(state.auditLogs) ? state.auditLogs.slice(0, 100) : [];
    results.audit_logs = await supabaseProxyUpsertRows(
      url,
      serviceKey,
      'audit_logs',
      activeAudit.map((a: any) => ({
        id: String(a.id || `aud-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`),
        timestamp: a.timestamp || nowIso,
        user_name: a.user || a.userName || '',
        action: a.action || '',
        details: typeof a.details === 'string' ? a.details : JSON.stringify(a.details || ''),
      })),
      'id'
    );

    const cloudStoreRows = [
      { key: 'categories', data: state.categories || [], updated_at: nowIso },
      { key: 'tags', data: state.tags || [], updated_at: nowIso },
      { key: 'canned_responses', data: state.cannedResponses || [], updated_at: nowIso },
      { key: 'general_settings', data: state.generalSettings ?? null, updated_at: nowIso },
      { key: 'sound_settings', data: state.soundSettings ?? null, updated_at: nowIso },
      { key: 'audit_logs', data: activeAudit, updated_at: nowIso },
      { key: 'external_vendors', data: state.externalVendors || [], updated_at: nowIso },
      { key: 'sla_settings', data: state.slaSettings ?? null, updated_at: nowIso },
      { key: 'epayment_jira_tickets', data: activeJira, updated_at: nowIso },
      { key: 'google_meet_rooms', data: state.meetRooms || [], updated_at: nowIso },
      { key: 'managed_issues', data: activeManaged, updated_at: nowIso },
      { key: 'saved_presentations', data: activePres, updated_at: nowIso },
      { key: 'scheduled_reports', data: state.scheduledReports || [], updated_at: nowIso },
      { key: 'shift_roster', data: state.shiftRoster ?? null, updated_at: nowIso },
      { key: 'handover_logs', data: state.handoverLogs || [], updated_at: nowIso },
      { key: 'handover_whatsapp_config', data: state.handoverWhatsAppConfig ?? null, updated_at: nowIso },
      { key: 'knowledge_center', data: state.knowledgeCenter ?? null, updated_at: nowIso },
      { key: 'deleted_issue_ids', data: state.deletedIssueIds || [], updated_at: nowIso },
      { key: 'deleted_user_ids', data: state.deletedUserIds || [], updated_at: nowIso },
    ].filter((row) => row.data !== null && row.data !== undefined);
    results.system_cloud_store = await supabaseProxyUpsertRows(
      url,
      serviceKey,
      'system_cloud_store',
      cloudStoreRows,
      'key'
    );

    results.system_store = await supabaseProxyUpsertRows(
      url,
      serviceKey,
      'system_store',
      [{ key: 'deleted_issue_ids', value: state.deletedIssueIds || [], updated_at: nowIso }],
      'key'
    );

    const entries = Object.values(results);
    const okCount = entries.filter((r) => r.ok).length;
    const totalCount = entries.length;
    const finalStatus: 'ok' | 'partial' = okCount === totalCount ? 'ok' : 'partial';

    const lastSyncLabel = new Date(nowIso).toLocaleTimeString('ar-EG');
    if (state.supabaseConfig) {
      state.supabaseConfig.lastSync = lastSyncLabel;
      state.supabaseConfig.connected = okCount > 0;
    }
    lastAutoSupabasePushMeta = {
      pushedAt: nowIso,
      status: finalStatus,
      okCount,
      totalCount,
      trigger,
    };
    saveDatabase(true, { skipAutoPush: true });

    broadcast({
      type: 'supabase:auto_pushed',
      status: finalStatus,
      pushedAt: nowIso,
      lastSync: lastSyncLabel,
      okCount,
      totalCount,
      trigger,
      autoSyncEnabled: state.supabaseConfig?.autoSyncEnabled !== false,
    });

    if (trigger === 'auto') {
      console.log(`[Supabase-AutoPush] Synced automatically (${okCount}/${totalCount} tables).`);
    }

    return {
      status: finalStatus,
      results,
      pushedAt: nowIso,
      okCount,
      totalCount,
    };
  } catch (err: any) {
    const errMsg = err?.message || 'تعذر تنفيذ الرفع السحابي عبر الخادم.';
    lastAutoSupabasePushMeta = {
      pushedAt: nowIso,
      status: 'error',
      okCount: Object.values(results).filter((r) => r.ok).length,
      totalCount: Object.keys(results).length,
      error: errMsg,
      trigger,
    };
    broadcast({
      type: 'supabase:auto_pushed',
      status: 'error',
      pushedAt: nowIso,
      okCount: lastAutoSupabasePushMeta.okCount,
      totalCount: lastAutoSupabasePushMeta.totalCount,
      error: errMsg,
      trigger,
      autoSyncEnabled: state.supabaseConfig?.autoSyncEnabled !== false,
    });
    return {
      status: 'error',
      results,
      pushedAt: nowIso,
      okCount: lastAutoSupabasePushMeta.okCount,
      totalCount: lastAutoSupabasePushMeta.totalCount,
      error: errMsg,
    };
  }
}

app.post('/api/supabase/proxy/push', requireAdmin, async (_req, res) => {
  const result = await performFullSupabasePush('manual');
  if (result.status === 'error' && result.totalCount === 0) {
    res.status(400).json(result);
    return;
  }
  if (result.status === 'error') {
    res.status(502).json(result);
    return;
  }
  res.json(result);
});

app.post('/api/supabase/proxy/pull', requireAuth, async (req, res) => {
  const authUser = (req as any).authUser as AuthSessionPayload;
  const url = getResolvedSupabaseUrl();
  const serviceKey = getSupabaseServiceRoleKey();
  if (!url || !serviceKey) {
    res.status(400).json({
      status: 'error',
      error: 'وضع الرفع/السحب عبر الخادم يتطلب إضافة SUPABASE_SERVICE_ROLE_KEY في Settings > Secrets.',
    });
    return;
  }

  const fetchTable = async (table: string, query = 'select=*') => {
    const r = await fetch(`${url}/rest/v1/${table}?${query}`, {
      method: 'GET',
      headers: {
        apikey: serviceKey,
        Authorization: `Bearer ${serviceKey}`,
      },
    });
    if (!r.ok) return { ok: false, data: [] as any[], status: r.status };
    const data = await r.json().catch(() => []);
    return { ok: true, data: Array.isArray(data) ? data : [], status: r.status };
  };

  try {
    const uid = encodeURIComponent(String(authUser.userId));
    const [storeRes, issuesRes, usersRes, cabRes, crisisRes, ptRes, jiraRes, managedRes, presRes] =
      await Promise.all([
        fetchTable('system_cloud_store'),
        fetchTable('issues'),
        fetchTable('app_users', 'select=id,name,username,email,role,department,avatar,permissions'),
        fetchTable('cab_activities'),
        fetchTable('crisis_incidents'),
        fetchTable('personal_tasks', `select=*&user_id=eq.${uid}`),
        fetchTable('epayment_jira_tickets'),
        fetchTable('managed_issues'),
        fetchTable('saved_presentations'),
      ]);

    res.json({
      status: 'ok',
      pulledAt: new Date().toISOString(),
      data: {
        system_cloud_store: storeRes.data,
        issues: issuesRes.data,
        // Never return password hashes to browser clients
        app_users: usersRes.data.map(sanitizeUserForAuthResponse),
        cab_activities: cabRes.data,
        crisis_incidents: crisisRes.data,
        personal_tasks: ptRes.data,
        epayment_jira_tickets: jiraRes.data,
        managed_issues: managedRes.data,
        saved_presentations: presRes.data,
      },
      tableStatus: {
        system_cloud_store: storeRes.ok,
        issues: issuesRes.ok,
        app_users: usersRes.ok,
        cab_activities: cabRes.ok,
        crisis_incidents: crisisRes.ok,
        personal_tasks: ptRes.ok,
        epayment_jira_tickets: jiraRes.ok,
        managed_issues: managedRes.ok,
        saved_presentations: presRes.ok,
      },
    });
  } catch (err: any) {
    res.status(502).json({
      status: 'error',
      error: err?.message || 'تعذر السحب السحابي عبر الخادم.',
    });
  }
});

app.post('/api/supabase/proxy/upsert', requireAuth, async (req, res) => {
  const authUser = (req as any).authUser as AuthSessionPayload;
  const url = getResolvedSupabaseUrl();
  const serviceKey = getSupabaseServiceRoleKey();
  if (!url || !serviceKey) {
    res.status(400).json({ status: 'error', error: 'Proxy غير مفعّل على الخادم.' });
    return;
  }

  const table = String(req.body?.table || '').trim();
  if (!Object.prototype.hasOwnProperty.call(SUPABASE_TABLE_PK, table)) {
    res.status(400).json({ status: 'error', error: 'اسم الجدول غير مسموح به.' });
    return;
  }
  if (SUPABASE_ADMIN_WRITE_TABLES.has(table) && authUser.role !== 'Admin') {
    res.status(403).json({ status: 'error', error: 'صلاحية مدير النظام (Admin) مطلوبة لهذا الجدول.' });
    return;
  }

  const rawRows = Array.isArray(req.body?.rows)
    ? req.body.rows
    : req.body?.row && typeof req.body.row === 'object'
    ? [req.body.row]
    : [];
  if (rawRows.length === 0 || rawRows.length > 500) {
    res.status(400).json({ status: 'error', error: 'عدد السجلات غير صالح (1 إلى 500).' });
    return;
  }

  const rowsToWrite: any[] = [];
  for (const r of rawRows) {
    if (!r || typeof r !== 'object') continue;
    if (SUPABASE_OWNER_SCOPED_TABLES.has(table)) {
      rowsToWrite.push({ ...r, user_id: String(authUser.userId) });
    } else if (table === 'app_users') {
      const next = { ...r };
      if (typeof next.password === 'string' && next.password.trim()) {
        next.password = hashServerPassword(next.password);
      } else {
        delete next.password;
      }
      rowsToWrite.push(next);
    } else {
      rowsToWrite.push(r);
    }
  }

  if (table === 'app_users' && rowsToWrite.length === 1 && !('password' in rowsToWrite[0]) && rowsToWrite[0].id) {
    // Update without overwriting password hash
    const targetId = String(rowsToWrite[0].id);
    const { id: _id, ...updateFields } = rowsToWrite[0];
    const patchRes = await fetch(`${url}/rest/v1/app_users?id=eq.${encodeURIComponent(targetId)}`, {
      method: 'PATCH',
      headers: {
        apikey: serviceKey,
        Authorization: `Bearer ${serviceKey}`,
        'Content-Type': 'application/json',
        Prefer: 'return=minimal',
      },
      body: JSON.stringify(updateFields),
    });
    if (!patchRes.ok) {
      const errText = await patchRes.text().catch(() => '');
      res.status(502).json({ status: 'error', error: errText.slice(0, 180) || `HTTP ${patchRes.status}` });
      return;
    }
    res.json({ status: 'ok', count: 1 });
    return;
  }

  const pk = SUPABASE_TABLE_PK[table];
  const result = await supabaseProxyUpsertRows(url, serviceKey, table, rowsToWrite, pk);
  if (!result.ok) {
    res.status(502).json({ status: 'error', error: result.error || 'تعذر الحفظ في Supabase.' });
    return;
  }
  res.json({ status: 'ok', count: result.count });
});

app.post('/api/supabase/proxy/delete', requireAuth, async (req, res) => {
  const authUser = (req as any).authUser as AuthSessionPayload;
  const url = getResolvedSupabaseUrl();
  const serviceKey = getSupabaseServiceRoleKey();
  if (!url || !serviceKey) {
    res.status(400).json({ status: 'error', error: 'Proxy غير مفعّل على الخادم.' });
    return;
  }

  const table = String(req.body?.table || '').trim();
  if (!Object.prototype.hasOwnProperty.call(SUPABASE_TABLE_PK, table)) {
    res.status(400).json({ status: 'error', error: 'اسم الجدول غير مسموح به.' });
    return;
  }
  if (SUPABASE_ADMIN_WRITE_TABLES.has(table) && authUser.role !== 'Admin') {
    res.status(403).json({ status: 'error', error: 'صلاحية مدير النظام (Admin) مطلوبة لهذا الجدول.' });
    return;
  }

  const ids: string[] = Array.isArray(req.body?.ids)
    ? req.body.ids.map((id: any) => String(id || '').trim()).filter(Boolean).slice(0, 200)
    : [];
  if (ids.length === 0) {
    res.status(400).json({ status: 'error', error: 'يرجى تحديد معرف واحد على الأقل للحذف.' });
    return;
  }

  const pk = SUPABASE_TABLE_PK[table];
  const filter =
    ids.length === 1
      ? `${pk}=eq.${encodeURIComponent(ids[0])}`
      : `${pk}=in.(${ids.map((id: string) => encodeURIComponent(id)).join(',')})`;
  const ownerFilter = SUPABASE_OWNER_SCOPED_TABLES.has(table)
    ? `&user_id=eq.${encodeURIComponent(String(authUser.userId))}`
    : '';

  try {
    const delRes = await fetch(`${url}/rest/v1/${table}?${filter}${ownerFilter}`, {
      method: 'DELETE',
      headers: {
        apikey: serviceKey,
        Authorization: `Bearer ${serviceKey}`,
      },
    });
    if (!delRes.ok) {
      const errText = await delRes.text().catch(() => '');
      res.status(502).json({ status: 'error', error: errText.slice(0, 180) || `HTTP ${delRes.status}` });
      return;
    }
    res.json({ status: 'ok', deleted: ids.length });
  } catch (err: any) {
    res.status(502).json({ status: 'error', error: err?.message || 'تعذر الحذف في Supabase.' });
  }
});

app.get('/api/supabase/proxy/table/:table', requireAdmin, async (req, res) => {
  const table = String(req.params.table || '').trim();
  if (!Object.prototype.hasOwnProperty.call(SUPABASE_TABLE_PK, table)) {
    res.status(400).json({ status: 'error', error: 'اسم الجدول غير مسموح به.' });
    return;
  }

  const creds = getSupabaseCredentials();
  if (!creds?.url || !creds?.key) {
    res.status(400).json({
      status: 'error',
      code: 'missing_credentials',
      error: 'بيانات الاتصال بـ Supabase غير متوفرة على الخادم.',
    });
    return;
  }

  const selectCols = table === 'app_users'
    ? 'id,name,username,email,role,department,avatar,permissions'
    : '*';

  try {
    const fetchUrl = `${creds.url}/rest/v1/${table}?select=${encodeURIComponent(selectCols)}&limit=200`;
    const r = await fetch(fetchUrl, {
      headers: {
        apikey: creds.key,
        Authorization: `Bearer ${creds.key}`,
      },
    });

    if (!r.ok) {
      const errText = await r.text().catch(() => '');
      let parsedMsg = errText.slice(0, 220) || `HTTP ${r.status}`;
      let pgCode = '';
      try {
        const parsed = JSON.parse(errText);
        if (parsed?.message) parsedMsg = String(parsed.message);
        if (parsed?.code) pgCode = String(parsed.code);
      } catch {
        // ignore JSON parse failure
      }

      const isPermissionDenied =
        r.status === 401 ||
        r.status === 403 ||
        pgCode === '42501' ||
        /permission denied|row-level security|insufficient privilege/i.test(parsedMsg);

      const isMissingTable =
        r.status === 404 ||
        pgCode === '42P01' ||
        /does not exist|could not find the table/i.test(parsedMsg);

      res.status(isPermissionDenied ? 403 : isMissingTable ? 404 : 502).json({
        status: 'error',
        code: isPermissionDenied ? 'rls_denied' : isMissingTable ? 'missing_table' : 'query_failed',
        hasServiceRoleKey: creds.isServiceRole,
        error: parsedMsg,
      });
      return;
    }

    const rows = await r.json().catch(() => []);
    const sanitized = Array.isArray(rows)
      ? rows.map((row: any) => {
          if (table === 'app_users' && row && typeof row === 'object') {
            const copy = { ...row };
            delete copy.password;
            return copy;
          }
          return row;
        })
      : [];

    res.json({
      status: 'ok',
      table,
      rows: sanitized,
      hasServiceRoleKey: creds.isServiceRole,
    });
  } catch (err: any) {
    res.status(502).json({
      status: 'error',
      code: 'network_error',
      hasServiceRoleKey: creds.isServiceRole,
      error: err?.message || 'تعذر الاتصال بقاعدة بيانات Supabase من الخادم.',
    });
  }
});

// Helper: build text/html summary + multi-sheet styled ExcelJS workbook for scheduled & mobile reports
const buildOpenTicketsReportContent = async (schedule?: any) => {
  const built = await buildDailyTicketsReport(state, {
    title: schedule?.title || 'التقرير اليومي للتذاكر',
  });
  return {
    subject: built.subject,
    textBody: built.whatsappText,
    htmlBody: built.htmlBody,
    excelBuffer: built.excelBuffer,
    excelMimeType: built.excelMimeType,
    fileName: built.fileName,
    documentCaption: built.documentCaption,
    stats: built.stats,
  };
};

// Helper: send a scheduled report across all configured channels (WhatsApp + Excel, SMTP + Excel, Telegram, ntfy)
const buildAndSendScheduledReport = async (
  schedule: any
): Promise<{ ok: boolean; smtpNotConfigured?: boolean; message: string; sentChannels?: string[] }> => {
  const recipients = Array.isArray(schedule?.recipients)
    ? schedule.recipients.map((r: any) => String(r).trim()).filter(isValidEmailAddress)
    : [];
  const smtpReady = isSmtpConfigured() && recipients.length > 0;
  const tgReady = isTelegramConfigured();
  const ntfyReady = isNtfyConfigured();
  const waReady = isWhatsAppConfigured();

  if (!smtpReady && !tgReady && !ntfyReady && !waReady) {
    return {
      ok: false,
      smtpNotConfigured: true,
      message: 'الواتساب غير مربوط بعد. اضغط «إظهار كود QR للربط» في الأعلى وامسحه من واتساب موبايلك أولاً.',
    };
  }

  const report = await buildOpenTicketsReportContent(schedule);
  const sentChannels: string[] = [];
  const errors: string[] = [];

  if (smtpReady) {
    try {
      const smtp = getEffectiveSmtp();
      const transporter = createSmtpTransporter();
      await transporter.sendMail({
        from: smtp.from || smtp.user,
        to: recipients.join(', '),
        subject: report.subject,
        text: report.textBody,
        html: report.htmlBody,
        attachments: [
          {
            filename: report.fileName,
            content: report.excelBuffer,
            contentType: report.excelMimeType,
          },
        ],
      });
      sentChannels.push(`البريد (${recipients.length})`);
    } catch (err: any) {
      errors.push(`SMTP: ${err?.message || 'فشل'}`);
    }
  }

  if (tgReady) {
    try {
      await sendTelegramReport(report.textBody);
      sentChannels.push('Telegram');
    } catch (err: any) {
      errors.push(`Telegram: ${err?.message || 'فشل'}`);
    }
  }

  if (ntfyReady) {
    try {
      await sendNtfyReport(report.subject, report.textBody);
      sentChannels.push('ntfy');
    } catch (err: any) {
      errors.push(`ntfy: ${err?.message || 'فشل'}`);
    }
  }

  if (waReady) {
    try {
      const waResult = await sendWhatsAppReport(report.textBody, undefined, {
        buffer: report.excelBuffer,
        fileName: report.fileName,
        mimetype: report.excelMimeType,
        caption: report.documentCaption,
      });
      sentChannels.push(`WhatsApp + Excel (${waResult.sentCount}/${waResult.totalReady})`);
      if (waResult.errors.length > 0) {
        errors.push(`WhatsApp: ${waResult.errors.join(' • ')}`);
      }
    } catch (err: any) {
      errors.push(`WhatsApp: ${err?.message || 'فشل'}`);
    }
  }

  if (sentChannels.length === 0) {
    return { ok: false, message: `فشل الإرسال: ${errors.join(' | ')}` };
  }

  return {
    ok: true,
    sentChannels,
    message: `تم إرسال التقرير بنجاح عبر: ${sentChannels.join(' + ')}${errors.length ? ` (تنبيه: ${errors.join(' | ')})` : ''}.`,
  };
};

// API: Scheduled Reports Persistence & Dispatch
app.get('/api/scheduled-reports', requireAuth, (_req, res) => {
  res.json({
    status: 'ok',
    scheduledReports: Array.isArray(state.scheduledReports) ? state.scheduledReports : [],
    smtpConfigured: isSmtpConfigured(),
    mobileConfigured: isTelegramConfigured() || isNtfyConfigured() || isWhatsAppConfigured(),
    anyDeliveryConfigured: isAnyReportDeliveryConfigured(),
  });
});

app.post('/api/scheduled-reports', requireAuth, (req, res) => {
  const { scheduledReports } = req.body || {};
  if (!Array.isArray(scheduledReports)) {
    res.status(400).json({ status: 'error', error: 'scheduledReports must be an array' });
    return;
  }
  state.scheduledReports = scheduledReports;
  saveDatabase();
  pushSystemStoreToSupabase('scheduled_reports', scheduledReports).catch(() => {});
  res.json({
    status: 'ok',
    scheduledReports: state.scheduledReports,
    smtpConfigured: isSmtpConfigured(),
    mobileConfigured: isTelegramConfigured() || isNtfyConfigured() || isWhatsAppConfigured(),
    anyDeliveryConfigured: isAnyReportDeliveryConfigured(),
  });
});

app.post('/api/scheduled-reports/send', requireAuth, async (req, res) => {
  try {
    const authUser = (req as any).authUser as AuthSessionPayload;
    if (authUser.role !== 'Admin' && authUser.role !== 'Supervisor') {
      res.status(403).json({ status: 'error', error: 'إرسال التقارير الدورية متاح فقط للمدير أو المشرف.' });
      return;
    }
    const { schedule } = req.body || {};
    if (!schedule || typeof schedule !== 'object') {
      res.status(400).json({ status: 'error', error: 'بيانات الجدول مطلوبة.' });
      return;
    }
    const result = await buildAndSendScheduledReport(schedule);
    if (result.smtpNotConfigured) {
      res.json({ status: 'smtp_not_configured', message: result.message, smtpConfigured: false });
      return;
    }
    if (!result.ok) {
      res.status(400).json({ status: 'error', message: result.message, smtpConfigured: isSmtpConfigured() });
      return;
    }
    const nowIso = new Date().toISOString();
    state.scheduledReports = (state.scheduledReports || []).map((s: any) =>
      s.id === schedule.id ? { ...s, lastRun: nowIso, nextRun: computeNextRunIso(s) } : s
    );
    saveDatabase();
    pushSystemStoreToSupabase('scheduled_reports', state.scheduledReports).catch(() => {});
    res.json({ status: 'ok', message: result.message, lastRun: nowIso, smtpConfigured: isSmtpConfigured(), sentChannels: result.sentChannels });
  } catch (err: any) {
    res.status(500).json({ status: 'error', message: err?.message || 'فشل إرسال التقرير بالبريد.' });
  }
});

// API: Report Delivery Settings (Admin-only: WhatsApp + Telegram + ntfy + SMTP)
app.get('/api/report-delivery-config', requireAdmin, (_req, res) => {
  res.json({ status: 'ok', config: buildPublicDeliveryStatus() });
});

app.post('/api/report-delivery-config', requireAdmin, (req, res) => {
  const body = req.body || {};
  const prev: ReportDeliveryConfig = state.reportDeliveryConfig || {};
  const next: ReportDeliveryConfig = { ...prev };

  if (typeof body.smtpHost === 'string') next.smtpHost = body.smtpHost.trim();
  if (body.smtpPort !== undefined && body.smtpPort !== '') {
    const p = Number(body.smtpPort);
    if (Number.isFinite(p) && p > 0 && p < 65536) next.smtpPort = p;
  }
  if (typeof body.smtpUser === 'string') next.smtpUser = body.smtpUser.trim();
  if (typeof body.smtpFrom === 'string') next.smtpFrom = body.smtpFrom.trim();
  if (body.clearSmtpPass === true) next.smtpPass = '';
  else if (typeof body.smtpPass === 'string' && body.smtpPass.trim()) next.smtpPass = body.smtpPass.trim();

  if (typeof body.telegramChatId === 'string') next.telegramChatId = body.telegramChatId.trim();
  if (body.clearTelegramToken === true) next.telegramBotToken = '';
  else if (typeof body.telegramBotToken === 'string' && body.telegramBotToken.trim()) {
    next.telegramBotToken = body.telegramBotToken.trim();
  }

  if (typeof body.ntfyServerUrl === 'string' && body.ntfyServerUrl.trim()) {
    const cleaned = body.ntfyServerUrl.trim().replace(/\/+$/, '');
    if (!cleaned.startsWith('https://')) {
      res.status(400).json({ status: 'error', error: 'رابط خادم ntfy يجب أن يبدأ بـ https://' });
      return;
    }
    next.ntfyServerUrl = cleaned;
  }
  if (body.clearNtfyTopic === true) next.ntfyTopic = '';
  else if (typeof body.ntfyTopic === 'string' && body.ntfyTopic.trim()) {
    const t = body.ntfyTopic.trim();
    if (!/^[A-Za-z0-9_-]{4,64}$/.test(t)) {
      res.status(400).json({ status: 'error', error: 'اسم قناة ntfy يجب أن يحتوي على 4-64 حرفاً إنجليزياً أو أرقاماً أو - أو _ فقط.' });
      return;
    }
    next.ntfyTopic = t;
  }

  if (Array.isArray(body.whatsappRecipients)) {
    const existingList = getEffectiveWhatsAppRecipients();
    const existingById = new Map<string, WhatsAppRecipient>();
    const existingByPhone = new Map<string, WhatsAppRecipient>();
    for (const ex of existingList) {
      existingById.set(ex.id, ex);
      existingByPhone.set(ex.phone, ex);
    }

    const sanitizedList: WhatsAppRecipient[] = [];
    for (let i = 0; i < Math.min(body.whatsappRecipients.length, 20); i++) {
      const raw = body.whatsappRecipients[i] || {};
      const digits = String(raw.phone || '').replace(/[^\d]/g, '');
      if (!digits) continue;
      if (!/^\d{8,15}$/.test(digits)) {
        res.status(400).json({
          status: 'error',
          error: `رقم واتساب غير صالح (${raw.phone}). أدخل الرقم مع كود الدولة (مثال: 201012345678).`,
        });
        return;
      }
      const id =
        typeof raw.id === 'string' && raw.id.trim()
          ? raw.id.trim().slice(0, 64)
          : `wa-${Date.now()}-${i}`;
      const label = typeof raw.label === 'string' ? raw.label.trim().slice(0, 60) : '';
      const matched = existingById.get(id) || existingByPhone.get(digits);
      let apiKey = matched?.apiKey || '';
      if (raw.clearApiKey === true) {
        apiKey = '';
      } else if (typeof raw.apiKey === 'string' && raw.apiKey.trim()) {
        apiKey = raw.apiKey.trim().slice(0, 128);
      }
      // Deduplicate by phone number while preserving the latest entry
      const dupIdx = sanitizedList.findIndex((item) => item.phone === digits);
      if (dupIdx >= 0) {
        sanitizedList[dupIdx] = {
          id,
          label: label || sanitizedList[dupIdx].label,
          phone: digits,
          apiKey: apiKey || sanitizedList[dupIdx].apiKey,
        };
      } else {
        sanitizedList.push({ id, label, phone: digits, apiKey });
      }
    }

    next.whatsappRecipients = sanitizedList;
    next.whatsappPhone = sanitizedList[0]?.phone || '';
    next.whatsappApiKey = sanitizedList[0]?.apiKey || '';
  } else {
    if (typeof body.whatsappPhone === 'string') {
      const digits = body.whatsappPhone.replace(/[^\d]/g, '');
      if (digits && !/^\d{8,15}$/.test(digits)) {
        res.status(400).json({ status: 'error', error: 'رقم واتساب غير صالح. أدخل الرقم مع كود الدولة (مثال: 201012345678).' });
        return;
      }
      next.whatsappPhone = digits;
    }
    if (body.clearWhatsappApiKey === true) next.whatsappApiKey = '';
    else if (typeof body.whatsappApiKey === 'string' && body.whatsappApiKey.trim()) {
      next.whatsappApiKey = body.whatsappApiKey.trim();
    }
  }

  state.reportDeliveryConfig = next;
  saveDatabase();
  res.json({ status: 'ok', config: buildPublicDeliveryStatus() });
});

app.post('/api/report-delivery-config/test', requireAdmin, async (req, res) => {

  try {
    const { channel, recipient } = req.body || {};
    const { subject, textBody, htmlBody } = await buildOpenTicketsReportContent({
      title: 'رسالة اختبار التقرير الليلي',
    });

    if (channel === 'smtp') {
      if (!isSmtpConfigured()) {
        res.status(400).json({ status: 'error', error: 'يرجى حفظ إعدادات SMTP (Host / User / Password) أولاً.' });
        return;
      }
      const to = isValidEmailAddress(recipient) ? recipient.trim() : getEffectiveSmtp().user;
      const transporter = createSmtpTransporter();
      await transporter.sendMail({
        from: getEffectiveSmtp().from || getEffectiveSmtp().user,
        to,
        subject,
        text: textBody,
        html: htmlBody,
      });
      res.json({ status: 'ok', message: `تم إرسال رسالة اختبار بنجاح إلى ${to}!` });
      return;
    }

    if (channel === 'telegram') {
      await sendTelegramReport(textBody);
      res.json({ status: 'ok', message: 'تم إرسال إشعار الاختبار إلى Telegram على موبايلك بنجاح!' });
      return;
    }

    if (channel === 'ntfy') {
      await sendNtfyReport(subject, textBody);
      res.json({ status: 'ok', message: 'تم إرسال إشعار الاختبار إلى تطبيق ntfy على موبايلك بنجاح!' });
      return;
    }

    if (channel === 'whatsapp') {
      const targetId = typeof req.body?.recipientId === 'string' ? req.body.recipientId.trim() : undefined;
      const waResult = await sendWhatsAppReport(textBody, targetId || undefined);
      const partialNote = waResult.errors.length > 0 ? ` (تنبيه: ${waResult.errors.join(' • ')})` : '';
      res.json({
        status: 'ok',
        message: targetId
          ? 'تم إرسال رسالة الاختبار إلى رقم واتساب المحدد بنجاح!'
          : `تم إرسال رسالة الاختبار إلى ${waResult.sentCount} من أصل ${waResult.totalReady} أرقام واتساب مفعّلة!${partialNote}`,
      });
      return;
    }

    res.status(400).json({ status: 'error', error: 'قناة غير معروفة.' });
  } catch (err: any) {
    res.status(502).json({ status: 'error', error: err?.message || 'فشل إرسال رسالة الاختبار.' });
  }
});

// 1-Click Mobile Setup: auto-generate a private ntfy topic, ensure nightly 9 PM schedule, and send a live test push
app.post('/api/report-delivery-config/quick-ntfy', requireAdmin, async (req, res) => {
  try {
    const prev: ReportDeliveryConfig = state.reportDeliveryConfig || {};
    const regenerate = Boolean(req.body?.regenerate);
    const existingTopic = (prev.ntfyTopic || '').trim();
    const topic =
      !regenerate && existingTopic && /^[A-Za-z0-9_-]{4,64}$/.test(existingTopic)
        ? existingTopic
        : `aman-ops-${crypto.randomBytes(6).toString('hex')}`;

    state.reportDeliveryConfig = {
      ...prev,
      ntfyServerUrl: 'https://ntfy.sh',
      ntfyTopic: topic,
    };

    // Ensure the nightly 9:00 PM open-tickets schedule is active
    const list = Array.isArray(state.scheduledReports) ? state.scheduledReports : [];
    const hasNightly = list.some((s: any) => s?.id === 'nightly-open-tickets');
    if (!hasNightly) {
      const now = new Date();
      const next = new Date(now);
      next.setHours(21, 0, 0, 0);
      if (next <= now) next.setDate(next.getDate() + 1);
      state.scheduledReports = [
        {
          id: 'nightly-open-tickets',
          title: 'التقرير الليلي للتذاكر المفتوحة والمتأخرة عن SLA',
          frequency: 'daily',
          time: '21:00',
          recipients: [prev.smtpUser || 'mohamedrabas520@gmail.com'],
          includeMttr: true,
          includeCsat: true,
          includeSla: true,
          includeCategories: true,
          status: 'active',
          format: 'email_digest',
          nextRun: next.toISOString(),
          createdAt: now.toISOString(),
        },
        ...list,
      ];
      pushSystemStoreToSupabase('scheduled_reports', state.scheduledReports).catch(() => {});
    }

    saveDatabase();

    let testSent = false;
    let testError = '';
    try {
      const { subject, textBody } = await buildOpenTicketsReportContent({
        title: 'تم تفعيل التقرير الليلي على موبايلك بنجاح!',
      });
      await sendNtfyReport(subject, textBody);
      testSent = true;
    } catch (err: any) {
      testError = err?.message || 'تعذر إرسال الإشعار التجريبي الآن.';
    }

    res.json({
      status: 'ok',
      config: buildPublicDeliveryStatus(),
      generatedTopic: topic,
      subscribeUrl: `https://ntfy.sh/${encodeURIComponent(topic)}`,
      testSent,
      testError: testError || undefined,
    });
  } catch (err: any) {
    res.status(500).json({ status: 'error', error: err?.message || 'تعذر تفعيل الربط السريع للموبايل.' });
  }
});

// =========================================================================
// API: Direct WhatsApp Web QR Linking & Automatic Daily Report Scheduler
// =========================================================================
const buildNextDailyRunIso = (timeStr: string): string => {
  const [hhRaw, mmRaw] = String(timeStr || '21:00').split(':');
  const hh = Math.min(Math.max(Number(hhRaw) || 0, 0), 23);
  const mm = Math.min(Math.max(Number(mmRaw) || 0, 0), 59);
  const now = new Date();
  const next = new Date(now);
  next.setHours(hh, mm, 0, 0);
  if (next.getTime() <= now.getTime() + 1000) {
    next.setDate(next.getDate() + 1);
  }
  return next.toISOString();
};

const buildNextWeeklyRunIso = (dayOfWeek: number, timeStr: string): string => {
  const targetDay = Math.min(Math.max(Math.round(Number(dayOfWeek) || 0), 0), 6);
  const [hhRaw, mmRaw] = String(timeStr || '09:00').split(':');
  const hh = Math.min(Math.max(Number(hhRaw) || 0, 0), 23);
  const mm = Math.min(Math.max(Number(mmRaw) || 0, 0), 59);
  const now = new Date();
  const next = new Date(now);
  next.setHours(hh, mm, 0, 0);
  let diff = (targetDay - next.getDay() + 7) % 7;
  if (diff === 0 && next.getTime() <= now.getTime() + 1000) {
    diff = 7;
  }
  next.setDate(next.getDate() + diff);
  return next.toISOString();
};

const buildNextMonthlyRunIso = (dayOfMonth: number, timeStr: string): string => {
  const targetDate = Math.min(Math.max(Math.round(Number(dayOfMonth) || 1), 1), 28);
  const [hhRaw, mmRaw] = String(timeStr || '10:00').split(':');
  const hh = Math.min(Math.max(Number(hhRaw) || 0, 0), 23);
  const mm = Math.min(Math.max(Number(mmRaw) || 0, 0), 59);
  const now = new Date();
  const next = new Date(now);
  next.setHours(hh, mm, 0, 0);
  next.setDate(targetDate);
  if (next.getTime() <= now.getTime() + 1000) {
    next.setMonth(next.getMonth() + 1);
    next.setDate(targetDate);
  }
  return next.toISOString();
};

const getNightlyScheduleSummary = () => {
  const list = Array.isArray(state.scheduledReports) ? state.scheduledReports : [];
  const nightly = list.find((s: any) => s?.id === 'nightly-open-tickets') || null;
  return {
    enabled: Boolean(nightly && nightly.status === 'active'),
    time: typeof nightly?.time === 'string' && /^\d{2}:\d{2}$/.test(nightly.time) ? nightly.time : '21:00',
    lastRun: nightly?.lastRun || null,
    nextRun: nightly?.nextRun || null,
  };
};

const getWeeklyScheduleSummary = () => {
  const list = Array.isArray(state.scheduledReports) ? state.scheduledReports : [];
  const weekly =
    list.find((s: any) => s?.id === 'sched-1') ||
    list.find((s: any) => s?.frequency === 'weekly') ||
    null;
  const rawDay = Number(weekly?.dayOfWeek);
  return {
    enabled: Boolean(weekly && weekly.status === 'active'),
    dayOfWeek: Number.isFinite(rawDay) && rawDay >= 0 && rawDay <= 6 ? Math.round(rawDay) : 0,
    time: typeof weekly?.time === 'string' && /^\d{2}:\d{2}$/.test(weekly.time) ? weekly.time : '09:00',
    lastRun: weekly?.lastRun || null,
    nextRun: weekly?.nextRun || null,
  };
};

const getMonthlyScheduleSummary = () => {
  const list = Array.isArray(state.scheduledReports) ? state.scheduledReports : [];
  const monthly =
    list.find((s: any) => s?.id === 'sched-2') ||
    list.find((s: any) => s?.frequency === 'monthly') ||
    null;
  const rawDate = Number(monthly?.dayOfMonth);
  return {
    enabled: Boolean(monthly && monthly.status === 'active'),
    dayOfMonth: Number.isFinite(rawDate) && rawDate >= 1 && rawDate <= 28 ? Math.round(rawDate) : 1,
    time: typeof monthly?.time === 'string' && /^\d{2}:\d{2}$/.test(monthly.time) ? monthly.time : '10:00',
    lastRun: monthly?.lastRun || null,
    nextRun: monthly?.nextRun || null,
  };
};

// API: Task Handover Log (سجل تسليم المهام) & Editable Weekly Shift Roster
const getSafeShiftRoster = () => {
  if (!state.shiftRoster || !Array.isArray(state.shiftRoster.weeks) || state.shiftRoster.weeks.length === 0) {
    state.shiftRoster = createInitialRosterStore();
  }
  return state.shiftRoster;
};

const sanitizeHandoverWhatsAppConfig = (raw: any) => {
  const safe = raw && typeof raw === 'object' ? raw : {};
  const selectedRecipientIds = Array.isArray(safe.selectedRecipientIds)
    ? Array.from(new Set(safe.selectedRecipientIds.map((id: any) => String(id || '').trim()).filter(Boolean))).slice(0, 30)
    : [];
  const selectedGroupJids = Array.isArray(safe.selectedGroupJids)
    ? Array.from(new Set(safe.selectedGroupJids.map((id: any) => String(id || '').trim()).filter((id: string) => isValidWhatsAppGroupJid(id)))).slice(0, 20)
    : [];
  const savedGroups = Array.isArray(safe.savedGroups)
    ? safe.savedGroups
        .filter((g: any) => g && isValidWhatsAppGroupJid(String(g.id || '').trim()))
        .map((g: any) => ({
          id: String(g.id).trim(),
          name: String(g.name || 'جروب واتساب').trim().slice(0, 120),
          participantsCount: Number.isFinite(Number(g.participantsCount)) ? Number(g.participantsCount) : undefined,
        }))
        .slice(0, 40)
    : [];
  const extraPhones = Array.isArray(safe.extraPhones)
    ? Array.from(new Set(safe.extraPhones.map((p: any) => normalizeWhatsAppPhone(p)).filter(Boolean))).slice(0, 20)
    : [];
  return {
    selectedRecipientIds,
    selectedGroupJids,
    savedGroups,
    extraPhones,
  };
};

const getSafeHandoverWhatsAppConfig = () => {
  state.handoverWhatsAppConfig = sanitizeHandoverWhatsAppConfig(state.handoverWhatsAppConfig);
  return state.handoverWhatsAppConfig;
};

const dispatchHandoverWhatsApp = async (
  text: string,
  opts?: {
    targetRecipientIds?: string[];
    targetRecipientId?: string;
    targetGroupJids?: string[];
    extraPhones?: string[];
  }
): Promise<{
  sentCount: number;
  phonesSent: number;
  groupsSent: number;
  targetLabels: string[];
  errors: string[];
}> => {
  const allRecipients = getEffectiveWhatsAppRecipients();
  const savedCfg = getSafeHandoverWhatsAppConfig();

  const requestedIds = Array.isArray(opts?.targetRecipientIds)
    ? opts!.targetRecipientIds.map((x) => String(x || '').trim()).filter(Boolean)
    : opts?.targetRecipientId
    ? [opts.targetRecipientId]
    : savedCfg.selectedRecipientIds;

  const selectedRecipients = requestedIds.length > 0
    ? allRecipients.filter((r) => requestedIds.includes(r.id))
    : allRecipients;

  const rawExtraPhones: string[] = Array.isArray(opts?.extraPhones)
    ? opts!.extraPhones.map((p: unknown) => String(p ?? ''))
    : (savedCfg.extraPhones as string[]);

  const extraPhoneTargets = rawExtraPhones
    .map((p: string) => normalizeWhatsAppPhone(p))
    .filter(Boolean)
    .map((phone: string) => ({ label: '', phone }));

  const phonePool = [
    ...selectedRecipients.map((r) => ({ id: r.id, label: r.label || '', phone: r.phone, apiKey: r.apiKey })),
    ...extraPhoneTargets.map((p: { label: string; phone: string }) => ({ id: `extra-${p.phone}`, label: p.label, phone: p.phone, apiKey: '' })),
  ];

  const groupIds: string[] = Array.isArray(opts?.targetGroupJids)
    ? Array.from(new Set(opts!.targetGroupJids.map((g: unknown) => String(g || '').trim()).filter((g: string) => isValidWhatsAppGroupJid(g))))
    : (savedCfg.selectedGroupJids as string[]);

  const groupMap = new Map<string, string>();
  savedCfg.savedGroups.forEach((g: any) => groupMap.set(g.id, g.name));
  const groupTargets = groupIds.map((id: string) => ({
    id,
    name: groupMap.get(id) || id,
  }));

  const targetLabels: string[] = [
    ...phonePool.map((p) => (p.label ? `${p.label} (${p.phone})` : p.phone)),
    ...groupTargets.map((g: { id: string; name: string }) => `جروب: ${g.name}`),
  ];

  if (whatsappBridge.isConnected()) {
    const res = await whatsappBridge.sendToGroupsAndPhones(
      {
        phones: phonePool.map((p) => ({ label: p.label, phone: p.phone })),
        groups: groupTargets,
      },
      text
    );
    return {
      sentCount: res.sentCount,
      phonesSent: res.phonesSent,
      groupsSent: res.groupsSent,
      targetLabels,
      errors: res.errors,
    };
  }

  // Fallback when QR bridge is not connected: CallMeBot for configured phone numbers only
  const readyPhones = phonePool.filter(
    (r) => /^\d{8,15}$/.test(r.phone) && Boolean(r.apiKey && r.apiKey.length >= 4)
  );
  const errors: string[] = [];
  if (groupTargets.length > 0) {
    errors.push('إرسال الرسالة لجروبات واتساب يتطلب ربط واتساب عبر كود QR من إعدادات واتساب.');
  }
  if (readyPhones.length === 0) {
    throw new Error(
      groupTargets.length > 0
        ? 'الواتساب غير مربوط بكود QR لإرسال الرسالة للجروب. اربطه من إعدادات واتساب أولاً.'
        : 'الواتساب غير مربوط بكود QR ولا يوجد رقم بمفتاح CallMeBot API Key.'
    );
  }
  let phonesSent = 0;
  for (const r of readyPhones) {
    try {
      await sendWhatsAppToSingle(r, text);
      phonesSent += 1;
    } catch (err: any) {
      errors.push(`${r.label ? `${r.label} (${r.phone})` : r.phone}: ${err?.message || 'فشل'}`);
    }
  }
  if (phonesSent === 0) {
    throw new Error(errors.join(' | ') || 'فشل الإرسال عبر واتساب.');
  }
  return {
    sentCount: phonesSent,
    phonesSent,
    groupsSent: 0,
    targetLabels,
    errors,
  };
};

app.get('/api/handover/state', requireAuth, (_req, res) => {
  const waRecipients = getEffectiveWhatsAppRecipients().map((r) => ({
    id: r.id,
    label: r.label || '',
    phone: r.phone,
  }));
  res.json({
    status: 'ok',
    handoverLogs: Array.isArray(state.handoverLogs) ? state.handoverLogs : [],
    shiftRoster: getSafeShiftRoster(),
    handoverWhatsAppConfig: getSafeHandoverWhatsAppConfig(),
    whatsappConnected: whatsappBridge.isConnected(),
    whatsappConfigured: isWhatsAppConfigured(),
    recipientsCount: waRecipients.length,
    recipients: waRecipients,
  });
});

app.get('/api/handover/whatsapp-groups', requireAuth, async (_req, res) => {
  const cfg = getSafeHandoverWhatsAppConfig();
  if (!whatsappBridge.isConnected()) {
    res.json({
      status: 'ok',
      connected: false,
      groups: cfg.savedGroups,
      message: 'الواتساب غير مربوط بكود QR حالياً. اربطه من إعدادات واتساب لجلب الجروبات تلقائياً.',
    });
    return;
  }
  try {
    const groups = await whatsappBridge.listGroups();
    // Keep saved group names synced
    const mergedMap = new Map<string, { id: string; name: string; participantsCount?: number }>();
    cfg.savedGroups.forEach((g: any) => mergedMap.set(g.id, g));
    groups.forEach((g) => mergedMap.set(g.id, g));
    state.handoverWhatsAppConfig = sanitizeHandoverWhatsAppConfig({
      ...cfg,
      savedGroups: Array.from(mergedMap.values()),
    });
    saveDatabase();
    res.json({
      status: 'ok',
      connected: true,
      groups,
      handoverWhatsAppConfig: state.handoverWhatsAppConfig,
    });
  } catch (err: any) {
    res.status(500).json({
      status: 'error',
      connected: true,
      groups: cfg.savedGroups,
      error: err?.message || 'تعذر جلب جروبات واتساب.',
    });
  }
});

app.post('/api/handover/whatsapp-targets', requireAuth, (req, res) => {
  try {
    const nextConfig = sanitizeHandoverWhatsAppConfig(req.body?.config || req.body);
    state.handoverWhatsAppConfig = nextConfig;
    saveDatabase();
    pushSystemStoreToSupabase('handover_whatsapp_config', state.handoverWhatsAppConfig).catch(() => {});
    res.json({
      status: 'ok',
      handoverWhatsAppConfig: state.handoverWhatsAppConfig,
    });
  } catch (err: any) {
    res.status(500).json({ status: 'error', error: err?.message || 'تعذر حفظ جهات الإرسال.' });
  }
});

app.post('/api/handover/roster', requireAuth, (req, res) => {
  try {
    const authUser = (req as any).authUser as AuthSessionPayload;
    const rawRoster = req.body?.shiftRoster;
    if (!rawRoster || typeof rawRoster !== 'object' || !Array.isArray(rawRoster.weeks) || rawRoster.weeks.length === 0) {
      res.status(400).json({ status: 'error', error: 'بيانات الجدول الأسبوعي غير صالحة.' });
      return;
    }
    const normalized = normalizeRosterStore(rawRoster);
    const activeWeek = normalized.weeks.find((w) => w.id === normalized.activeWeekId) || normalized.weeks[0];
    if (activeWeek) {
      activeWeek.updatedAt = new Date().toISOString();
      activeWeek.updatedBy = authUser?.username || 'مستخدم';
    }
    state.shiftRoster = normalized;
    saveDatabase();
    pushSystemStoreToSupabase('shift_roster', state.shiftRoster).catch(() => {});
    res.json({
      status: 'ok',
      shiftRoster: state.shiftRoster,
    });
  } catch (err: any) {
    res.status(500).json({ status: 'error', error: err?.message || 'تعذر حفظ الجدول الأسبوعي.' });
  }
});

app.post('/api/handover/logs', requireAuth, async (req, res) => {
  try {
    const authUser = (req as any).authUser as AuthSessionPayload;
    const body = req.body || {};
    const shiftType = String(body.shiftType || 'Am').trim().slice(0, 32);
    const fromName = String(body.fromName || authUser?.username || '').trim().slice(0, 120);
    const toName = String(body.toName || '').trim().slice(0, 120);
    const notes = String(body.notes || '').trim().slice(0, 4000);
    const actionItems = String(body.actionItems || '').trim().slice(0, 4000);
    const sendWhatsApp = Boolean(body.sendWhatsApp);
    const targetRecipientId = typeof body.targetRecipientId === 'string' && body.targetRecipientId.trim()
      ? body.targetRecipientId.trim()
      : undefined;
    const targetRecipientIds = Array.isArray(body.targetRecipientIds) ? body.targetRecipientIds : undefined;
    const targetGroupJids = Array.isArray(body.targetGroupJids) ? body.targetGroupJids : undefined;
    const extraPhones = Array.isArray(body.extraPhones) ? body.extraPhones : undefined;

    if (!fromName || !toName) {
      res.status(400).json({ status: 'error', error: 'يرجى تحديد اسم المسلّم والمستلم.' });
      return;
    }

    const rawSnap = body.snapshot && typeof body.snapshot === 'object' ? body.snapshot : {};
    const snapshot = {
      total: Number(rawSnap.total) || 0,
      open: Number(rawSnap.open) || 0,
      openedToday: Number(rawSnap.openedToday) || 0,
      closedToday: Number(rawSnap.closedToday) || 0,
      breachedSla: Number(rawSnap.breachedSla) || 0,
      activeCrisis: Number(rawSnap.activeCrisis) || 0,
      upcomingCab: Number(rawSnap.upcomingCab) || 0,
      openEpayJira: Number(rawSnap.openEpayJira) || 0,
      openManagedIssues: Number(rawSnap.openManagedIssues) || 0,
      criticalTickets: Array.isArray(rawSnap.criticalTickets)
        ? rawSnap.criticalTickets.slice(0, 12).map((t: any) => ({
            id: String(t?.id || '').slice(0, 64),
            client: String(t?.client || '').slice(0, 120),
            priority: String(t?.priority || '').slice(0, 32),
            status: String(t?.status || '').slice(0, 32),
            breached: Boolean(t?.breached),
            owner: String(t?.owner || '').slice(0, 80),
          }))
        : [],
    };

    const createdAt = new Date().toISOString();
    const formattedMessage = formatHandoverWhatsAppMessage({
      shiftType,
      fromName,
      toName,
      createdAt,
      notes,
      actionItems,
      snapshot,
    });

    const record: any = {
      id: `HO-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      createdAt,
      createdBy: authUser?.username || fromName,
      shiftType,
      fromName,
      toName,
      notes,
      actionItems,
      snapshot,
      status: 'pending',
      formattedMessage,
      whatsappSent: false,
    };

    if (sendWhatsApp) {
      try {
        const result = await dispatchHandoverWhatsApp(formattedMessage, {
          targetRecipientId,
          targetRecipientIds,
          targetGroupJids,
          extraPhones,
        });
        record.whatsappSent = result.sentCount > 0;
        record.whatsappSentAt = new Date().toISOString();
        record.whatsappRecipientsCount = result.sentCount;
        record.whatsappPhonesCount = result.phonesSent;
        record.whatsappGroupsCount = result.groupsSent;
        record.whatsappTargetLabels = result.targetLabels.slice(0, 12);
        if (result.errors.length > 0) {
          record.whatsappError = result.errors.join(' | ');
        }
      } catch (waErr: any) {
        record.whatsappSent = false;
        record.whatsappError = waErr?.message || 'تعذر الإرسال عبر واتساب حالياً.';
      }
    }

    const existing = Array.isArray(state.handoverLogs) ? state.handoverLogs : [];
    state.handoverLogs = [record, ...existing].slice(0, 300);
    saveDatabase();
    pushSystemStoreToSupabase('handover_logs', state.handoverLogs).catch(() => {});

    res.json({
      status: 'ok',
      record,
      handoverLogs: state.handoverLogs,
    });
  } catch (err: any) {
    res.status(500).json({ status: 'error', error: err?.message || 'تعذر حفظ سجل تسليم المهام.' });
  }
});

// ========================================================
// Backoffice Knowledge Center — Dynamic Persistent Store
// ========================================================
app.get('/api/knowledge-center', requireAuth, (_req, res) => {
  res.json({
    status: 'ok',
    data: state.knowledgeCenter || null,
  });
});

app.put('/api/knowledge-center', requireAuth, (req, res) => {
  try {
    const authUser = (req as any).authUser as AuthSessionPayload;
    const payload = req.body?.data;
    if (!payload || typeof payload !== 'object' || !Array.isArray(payload.categories) || !Array.isArray(payload.items)) {
      return res.status(400).json({ status: 'error', error: 'بيانات مركز المعرفة غير صالحة.' });
    }

    const updatedAt = new Date().toISOString();
    const actorUser = (state.users || []).find((u: any) => String(u.id) === String(authUser.userId));
    const actorName = String(actorUser?.name || authUser.username || 'System');
    const prevCats = Array.isArray(state.knowledgeCenter?.categories) ? state.knowledgeCenter.categories : [];
    const roleUpper = String(authUser.role || '').toLowerCase();
    const isAdminOrLead = roleUpper === 'admin' || roleUpper === 'supervisor' || roleUpper === 'super_admin' || roleUpper === 'superadmin';

    // Non-admins cannot delete/reorder/modify category definitions when categories already exist
    const safeCategories = isAdminOrLead || prevCats.length === 0 ? payload.categories : prevCats;

    const normalized = {
      categories: safeCategories,
      subcategories: Array.isArray(payload.subcategories) ? payload.subcategories : [],
      items: payload.items,
      tips: Array.isArray(payload.tips) ? payload.tips : [],
      auditLogs: Array.isArray(payload.auditLogs) ? payload.auditLogs.slice(0, 500) : [],
      updatedAt,
      updatedBy: actorName,
    };

    state.knowledgeCenter = normalized;
    saveDatabase();
    pushSystemStoreToSupabase('knowledge_center', normalized).catch(() => {});

    return res.json({ status: 'ok', data: normalized });
  } catch (err: any) {
    return res.status(500).json({ status: 'error', error: err?.message || 'تعذر حفظ بيانات مركز المعرفة.' });
  }
});

app.post('/api/handover/logs/:id/acknowledge', requireAuth, (req, res) => {
  const authUser = (req as any).authUser as AuthSessionPayload;
  const targetId = String(req.params.id || '').trim();
  const actorName = String(req.body?.acknowledgedBy || authUser?.username || 'مستخدم').trim().slice(0, 120);
  const existing = Array.isArray(state.handoverLogs) ? state.handoverLogs : [];
  const idx = existing.findIndex((r: any) => r?.id === targetId);
  if (idx === -1) {
    res.status(404).json({ status: 'error', error: 'السجل غير موجود.' });
    return;
  }
  const updated = {
    ...existing[idx],
    status: 'acknowledged',
    acknowledgedBy: actorName,
    acknowledgedAt: new Date().toISOString(),
  };
  existing[idx] = updated;
  state.handoverLogs = [...existing];
  saveDatabase();
  pushSystemStoreToSupabase('handover_logs', state.handoverLogs).catch(() => {});
  res.json({ status: 'ok', record: updated, handoverLogs: state.handoverLogs });
});

app.post('/api/handover/logs/:id/send-whatsapp', requireAuth, async (req, res) => {
  const targetId = String(req.params.id || '').trim();
  const body = req.body || {};
  const targetRecipientId = typeof body.targetRecipientId === 'string' && body.targetRecipientId.trim()
    ? body.targetRecipientId.trim()
    : undefined;
  const targetRecipientIds = Array.isArray(body.targetRecipientIds) ? body.targetRecipientIds : undefined;
  const targetGroupJids = Array.isArray(body.targetGroupJids) ? body.targetGroupJids : undefined;
  const extraPhones = Array.isArray(body.extraPhones) ? body.extraPhones : undefined;

  const existing = Array.isArray(state.handoverLogs) ? state.handoverLogs : [];
  const idx = existing.findIndex((r: any) => r?.id === targetId);
  if (idx === -1) {
    res.status(404).json({ status: 'error', error: 'السجل غير موجود.' });
    return;
  }
  const current = existing[idx];
  const msg = current.formattedMessage || formatHandoverWhatsAppMessage(current);
  try {
    const result = await dispatchHandoverWhatsApp(msg, {
      targetRecipientId,
      targetRecipientIds,
      targetGroupJids,
      extraPhones,
    });
    const updated = {
      ...current,
      formattedMessage: msg,
      whatsappSent: result.sentCount > 0,
      whatsappSentAt: new Date().toISOString(),
      whatsappRecipientsCount: result.sentCount,
      whatsappPhonesCount: result.phonesSent,
      whatsappGroupsCount: result.groupsSent,
      whatsappTargetLabels: result.targetLabels.slice(0, 12),
      whatsappError: result.errors.length > 0 ? result.errors.join(' | ') : undefined,
    };
    existing[idx] = updated;
    state.handoverLogs = [...existing];
    saveDatabase();
    pushSystemStoreToSupabase('handover_logs', state.handoverLogs).catch(() => {});
    res.json({
      status: 'ok',
      record: updated,
      sentCount: result.sentCount,
      phonesSent: result.phonesSent,
      groupsSent: result.groupsSent,
      errors: result.errors,
      handoverLogs: state.handoverLogs,
    });
  } catch (err: any) {
    const updated = {
      ...current,
      whatsappError: err?.message || 'تعذر الإرسال عبر واتساب.',
    };
    existing[idx] = updated;
    state.handoverLogs = [...existing];
    saveDatabase();
    res.status(400).json({ status: 'error', error: updated.whatsappError, record: updated, handoverLogs: state.handoverLogs });
  }
});

app.post('/api/handover/send-digest-whatsapp', requireAuth, async (req, res) => {
  const message = String(req.body?.message || '').trim();
  if (!message || message.length > 8000) {
    res.status(400).json({ status: 'error', error: 'نص الملخص غير صالح أو طويل جداً.' });
    return;
  }
  const targetRecipientIds = Array.isArray(req.body?.targetRecipientIds)
    ? req.body.targetRecipientIds
    : undefined;
  const targetGroupJids = Array.isArray(req.body?.targetGroupJids)
    ? req.body.targetGroupJids
    : undefined;
  const extraPhones = Array.isArray(req.body?.extraPhones)
    ? req.body.extraPhones
    : undefined;

  try {
    const result = await dispatchHandoverWhatsApp(message, {
      targetRecipientIds,
      targetGroupJids,
      extraPhones,
    });
    res.json({
      status: 'ok',
      sentCount: result.sentCount,
      phonesSent: result.phonesSent,
      groupsSent: result.groupsSent,
      targetLabels: result.targetLabels.slice(0, 12),
      errors: result.errors,
    });
  } catch (err: any) {
    res.status(400).json({
      status: 'error',
      error: err?.message || 'تعذر إرسال ملخص الشفت عبر واتساب.',
    });
  }
});

app.post('/api/handover/send-digest-email', requireAuth, async (req, res) => {
  if (!isSmtpConfigured()) {
    res.json({
      status: 'smtp_not_configured',
      message: 'البريد الإلكتروني (SMTP) غير مضبوط بعد — يمكنك استخدام زر «فتح تطبيق البريد» أو «نسخ الرسالة».',
    });
    return;
  }

  const rawTo = req.body?.to;
  const list = Array.isArray(rawTo)
    ? rawTo
    : typeof rawTo === 'string'
    ? rawTo.split(/[,;\s]+/)
    : [];
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  const recipients = Array.from(
    new Set(
      list
        .map((e: any) => String(e || '').trim())
        .filter((e: string) => emailRegex.test(e))
    )
  ).slice(0, 20);

  if (recipients.length === 0) {
    res.status(400).json({
      status: 'error',
      error: 'يرجى إدخال بريد إلكتروني صحيح واحد على الأقل.',
    });
    return;
  }

  const subject = String(req.body?.subject || 'ملخص تسليم الشفت — AMAN Tool').trim().slice(0, 200);
  const textBody = String(req.body?.textBody || '').trim().slice(0, 12000);
  if (!textBody) {
    res.status(400).json({ status: 'error', error: 'نص الملخص فارغ.' });
    return;
  }

  const escapeHtml = (str: string) =>
    str
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');

  const htmlBody = `<div dir="rtl" style="font-family: 'Segoe UI', Tahoma, Arial, sans-serif; max-width: 680px; margin: 0 auto; padding: 20px; background: #f8fafc; color: #0f172a; border-radius: 14px; border: 1px solid #e2e8f0;">
    <div style="background: linear-gradient(135deg, #0077B6, #00A8C6); color: #ffffff; padding: 14px 18px; border-radius: 10px; font-size: 16px; font-weight: bold;">
      ${escapeHtml(subject)}
    </div>
    <pre style="white-space: pre-wrap; word-wrap: break-word; font-family: 'Segoe UI', Tahoma, Arial, sans-serif; font-size: 13px; line-height: 1.75; background: #ffffff; padding: 16px; border-radius: 10px; border: 1px solid #e2e8f0; margin: 14px 0 0 0;">${escapeHtml(textBody)}</pre>
  </div>`;

  try {
    const smtp = getEffectiveSmtp();
    const transporter = createSmtpTransporter();
    await transporter.sendMail({
      from: smtp.from || smtp.user,
      to: recipients.join(', '),
      subject,
      text: textBody,
      html: htmlBody,
    });
    res.json({
      status: 'ok',
      sentTo: recipients,
      message: `تم إرسال ملخص الشفت عبر البريد إلى ${recipients.length} مستلم بنجاح.`,
    });
  } catch (err: any) {
    res.status(502).json({
      status: 'error',
      error: err?.message || 'تعذر إرسال البريد الإلكتروني عبر SMTP.',
    });
  }
});

app.delete('/api/handover/logs/:id', requireAuth, (req, res) => {
  const authUser = (req as any).authUser as AuthSessionPayload;
  const targetId = String(req.params.id || '').trim();
  const existing = Array.isArray(state.handoverLogs) ? state.handoverLogs : [];
  const target = existing.find((r: any) => r?.id === targetId);
  if (!target) {
    res.status(404).json({ status: 'error', error: 'السجل غير موجود.' });
    return;
  }
  if (authUser.role !== 'Admin' && authUser.role !== 'Supervisor' && target.createdBy !== authUser.username) {
    res.status(403).json({ status: 'error', error: 'لا تملك صلاحية حذف هذا السجل.' });
    return;
  }
  state.handoverLogs = existing.filter((r: any) => r?.id !== targetId);
  saveDatabase();
  pushSystemStoreToSupabase('handover_logs', state.handoverLogs).catch(() => {});
  res.json({ status: 'ok', handoverLogs: state.handoverLogs });
});

app.get('/api/whatsapp-link/status', requireAdmin, (_req, res) => {
  const waRecipients = getEffectiveWhatsAppRecipients().map((r) => ({
    id: r.id,
    label: r.label || '',
    phone: r.phone,
  }));
  res.json({
    status: 'ok',
    bridge: whatsappBridge.getStatus(),
    recipients: waRecipients,
    nightlySchedule: getNightlyScheduleSummary(),
    weeklySchedule: getWeeklyScheduleSummary(),
    monthlySchedule: getMonthlyScheduleSummary(),
    publicDelivery: buildPublicDeliveryStatus(),
  });
});

app.post('/api/whatsapp-link/start', requireAdmin, async (_req, res) => {
  try {
    const bridge = await whatsappBridge.startPairing();
    res.json({
      status: 'ok',
      bridge,
      publicDelivery: buildPublicDeliveryStatus(),
    });
  } catch (err: any) {
    res.status(500).json({ status: 'error', error: err?.message || 'تعذر تشغيل ربط الواتساب.' });
  }
});

app.post('/api/whatsapp-link/logout', requireAdmin, async (_req, res) => {
  try {
    const bridge = await whatsappBridge.disconnectAndLogout();
    res.json({
      status: 'ok',
      bridge,
      publicDelivery: buildPublicDeliveryStatus(),
    });
  } catch (err: any) {
    res.status(500).json({ status: 'error', error: err?.message || 'تعذر فصل ربط الواتساب.' });
  }
});

app.post('/api/whatsapp-link/schedule', requireAdmin, (req, res) => {
  const body = req.body || {};
  const enabled = body.enabled !== false;
  const rawTime = String(body.time || '21:00').trim();
  if (!/^\d{2}:\d{2}$/.test(rawTime)) {
    res.status(400).json({ status: 'error', error: 'صيغة وقت التقرير اليومي غير صالحة.' });
    return;
  }

  const weeklyInput = body.weekly && typeof body.weekly === 'object' ? body.weekly : null;
  const monthlyInput = body.monthly && typeof body.monthly === 'object' ? body.monthly : null;

  if (weeklyInput) {
    const wTime = String(weeklyInput.time || '09:00').trim();
    if (!/^\d{2}:\d{2}$/.test(wTime)) {
      res.status(400).json({ status: 'error', error: 'صيغة وقت التقرير الأسبوعي غير صالحة.' });
      return;
    }
    const wDay = Number(weeklyInput.dayOfWeek);
    if (!Number.isFinite(wDay) || wDay < 0 || wDay > 6) {
      res.status(400).json({ status: 'error', error: 'اختر يوماً صحيحاً للتقرير الأسبوعي.' });
      return;
    }
  }

  if (monthlyInput) {
    const mTime = String(monthlyInput.time || '10:00').trim();
    if (!/^\d{2}:\d{2}$/.test(mTime)) {
      res.status(400).json({ status: 'error', error: 'صيغة وقت التقرير الشهري غير صالحة.' });
      return;
    }
    const mDate = Number(monthlyInput.dayOfMonth);
    if (!Number.isFinite(mDate) || mDate < 1 || mDate > 28) {
      res.status(400).json({ status: 'error', error: 'اختر يوماً بين 1 و 28 للتقرير الشهري.' });
      return;
    }
  }

  const prev: ReportDeliveryConfig = state.reportDeliveryConfig || {};
  const existingList = getEffectiveWhatsAppRecipients();
  const existingById = new Map<string, WhatsAppRecipient>();
  for (const ex of existingList) existingById.set(ex.id, ex);

  const sanitizedRecipients: WhatsAppRecipient[] = [];
  if (Array.isArray(body.recipients)) {
    for (let i = 0; i < Math.min(body.recipients.length, 20); i++) {
      const raw = body.recipients[i] || {};
      const phone = normalizeWhatsAppPhone(raw.phone);
      if (!phone) {
        if (String(raw.phone || '').trim()) {
          res.status(400).json({
            status: 'error',
            error: `رقم موبايل غير صالح (${raw.phone}). أدخل الرقم مع كود الدولة (مثال: 201012345678 أو 01012345678).`,
          });
          return;
        }
        continue;
      }
      const id =
        typeof raw.id === 'string' && raw.id.trim()
          ? raw.id.trim().slice(0, 64)
          : `wa-${Date.now()}-${i}`;
      const label = typeof raw.label === 'string' ? raw.label.trim().slice(0, 60) : '';
      const matched = existingById.get(id);
      if (!sanitizedRecipients.some((item) => item.phone === phone)) {
        sanitizedRecipients.push({
          id,
          label,
          phone,
          apiKey: matched?.apiKey || '',
        });
      }
    }
  }

  state.reportDeliveryConfig = {
    ...prev,
    whatsappRecipients: sanitizedRecipients,
    whatsappPhone: sanitizedRecipients[0]?.phone || '',
    whatsappApiKey: sanitizedRecipients[0]?.apiKey || '',
  };

  const currentSchedules = Array.isArray(state.scheduledReports) ? state.scheduledReports : [];
  const defaultEmail = prev.smtpUser || 'mohamedrabas520@gmail.com';

  // 1) Upsert Daily schedule (nightly-open-tickets)
  const existingNightly = currentSchedules.find((s: any) => s?.id === 'nightly-open-tickets');
  const updatedNightly = {
    id: 'nightly-open-tickets',
    title: 'التقرير اليومي التلقائي للتذاكر المفتوحة والمتأخرة عن SLA',
    frequency: 'daily',
    time: rawTime,
    recipients:
      Array.isArray(existingNightly?.recipients) && existingNightly.recipients.length > 0
        ? existingNightly.recipients
        : [defaultEmail],
    includeMttr: true,
    includeCsat: true,
    includeSla: true,
    includeCategories: true,
    status: enabled ? 'active' : 'paused',
    format: 'email_digest',
    lastRun: existingNightly?.lastRun,
    nextRun: buildNextDailyRunIso(rawTime),
    createdAt: existingNightly?.createdAt || new Date().toISOString(),
  };

  // 2) Upsert Weekly schedule (sched-1) if provided
  const existingWeekly =
    currentSchedules.find((s: any) => s?.id === 'sched-1') ||
    currentSchedules.find((s: any) => s?.frequency === 'weekly');
  const updatedWeekly = weeklyInput
    ? {
        id: existingWeekly?.id || 'sched-1',
        title: existingWeekly?.title || 'التقرير الأسبوعي للأداء التنفيذي و SLA',
        frequency: 'weekly',
        dayOfWeek: Math.round(Number(weeklyInput.dayOfWeek)),
        time: String(weeklyInput.time || '09:00').trim(),
        recipients:
          Array.isArray(existingWeekly?.recipients) && existingWeekly.recipients.length > 0
            ? existingWeekly.recipients
            : [defaultEmail],
        includeMttr: true,
        includeCsat: true,
        includeSla: true,
        includeCategories: true,
        status: weeklyInput.enabled !== false ? 'active' : 'paused',
        format: existingWeekly?.format || 'email_digest',
        lastRun: existingWeekly?.lastRun,
        nextRun: buildNextWeeklyRunIso(
          Math.round(Number(weeklyInput.dayOfWeek)),
          String(weeklyInput.time || '09:00').trim()
        ),
        createdAt: existingWeekly?.createdAt || new Date().toISOString(),
      }
    : existingWeekly;

  // 3) Upsert Monthly schedule (sched-2) if provided
  const existingMonthly =
    currentSchedules.find((s: any) => s?.id === 'sched-2') ||
    currentSchedules.find((s: any) => s?.frequency === 'monthly');
  const updatedMonthly = monthlyInput
    ? {
        id: existingMonthly?.id || 'sched-2',
        title: existingMonthly?.title || 'التقرير الشهري الشامل لرضا العملاء ومتوسط وقت الحل MTTR',
        frequency: 'monthly',
        dayOfMonth: Math.round(Number(monthlyInput.dayOfMonth)),
        time: String(monthlyInput.time || '10:00').trim(),
        recipients:
          Array.isArray(existingMonthly?.recipients) && existingMonthly.recipients.length > 0
            ? existingMonthly.recipients
            : [defaultEmail],
        includeMttr: true,
        includeCsat: true,
        includeSla: true,
        includeCategories: true,
        status: monthlyInput.enabled !== false ? 'active' : 'paused',
        format: existingMonthly?.format || 'pdf_summary',
        lastRun: existingMonthly?.lastRun,
        nextRun: buildNextMonthlyRunIso(
          Math.round(Number(monthlyInput.dayOfMonth)),
          String(monthlyInput.time || '10:00').trim()
        ),
        createdAt: existingMonthly?.createdAt || new Date().toISOString(),
      }
    : existingMonthly;

  const replacedIds = new Set<string>(['nightly-open-tickets']);
  if (updatedWeekly?.id) replacedIds.add(updatedWeekly.id);
  if (updatedMonthly?.id) replacedIds.add(updatedMonthly.id);

  state.scheduledReports = [
    updatedNightly,
    ...(updatedWeekly ? [updatedWeekly] : []),
    ...(updatedMonthly ? [updatedMonthly] : []),
    ...currentSchedules.filter((s: any) => s?.id && !replacedIds.has(s.id)),
  ];

  saveDatabase();
  pushSystemStoreToSupabase('scheduled_reports', state.scheduledReports).catch(() => {});

  const activeParts: string[] = [];
  if (enabled) activeParts.push(`يومي (${rawTime})`);
  if (updatedWeekly && updatedWeekly.status === 'active') {
    activeParts.push(`أسبوعي (${updatedWeekly.time})`);
  }
  if (updatedMonthly && updatedMonthly.status === 'active') {
    activeParts.push(`شهري (يوم ${updatedMonthly.dayOfMonth} - ${updatedMonthly.time})`);
  }

  res.json({
    status: 'ok',
    recipients: sanitizedRecipients.map((r) => ({ id: r.id, label: r.label || '', phone: r.phone })),
    nightlySchedule: getNightlyScheduleSummary(),
    weeklySchedule: getWeeklyScheduleSummary(),
    monthlySchedule: getMonthlyScheduleSummary(),
    scheduledReports: state.scheduledReports,
    publicDelivery: buildPublicDeliveryStatus(),
    message:
      activeParts.length > 0
        ? `تم الحفظ بنجاح! المواعيد المفعّلة: ${activeParts.join(' • ')}.`
        : 'تم حفظ الأرقام وإيقاف الجداول التلقائية مؤقتاً.',
  });
});

app.get('/api/whatsapp-link/export-excel', requireAdmin, async (_req, res) => {
  try {
    const report = await buildDailyTicketsReport(state, {
      title: 'التقرير اليومي للتذاكر',
    });
    res.setHeader('Content-Type', report.excelMimeType);
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="${report.fileName}"`
    );
    res.send(report.excelBuffer);
  } catch (err: any) {
    res.status(500).json({
      status: 'error',
      error: err?.message || 'تعذر تجهيز ملف Excel للتقرير.',
    });
  }
});

app.post('/api/whatsapp-link/send-now', requireAdmin, async (_req, res) => {
  try {
    if (!whatsappBridge.isConnected()) {
      res.status(400).json({
        status: 'error',
        error: 'الواتساب غير مربوط بعد. اضغط «إظهار كود QR للربط» وامسحه من موبايلك أولاً.',
      });
      return;
    }
    const report = await buildDailyTicketsReport(state, {
      title: 'التقرير اليومي للتذاكر',
    });
    const recipients = getEffectiveWhatsAppRecipients().map((r) => ({
      label: r.label || '',
      phone: r.phone,
    }));
    const result = await whatsappBridge.sendToMany(recipients, report.whatsappText, {
      buffer: report.excelBuffer,
      fileName: report.fileName,
      mimetype: report.excelMimeType,
      caption: report.documentCaption,
    });
    const partialNote = result.errors.length > 0 ? ` (تنبيه: ${result.errors.join(' • ')})` : '';
    res.json({
      status: 'ok',
      sentCount: result.sentCount,
      total: result.total,
      fileName: report.fileName,
      stats: report.stats,
      message: `تم إرسال التقرير المنظم + شيت Excel على الواتساب بنجاح (${result.sentCount}/${result.total})${partialNote}!`,
    });
  } catch (err: any) {
    res.status(502).json({
      status: 'error',
      error: err?.message || 'فشل إرسال التقرير على الواتساب.',
    });
  }
});

// API: Auto War-Room Composer — Persistence & Multi-Channel Emergency Broadcast
const isSafeHttpsUrl = (u: unknown): boolean => {
  if (typeof u !== 'string' || !u.trim()) return false;
  try {
    const parsed = new URL(u.trim());
    return parsed.protocol === 'https:';
  } catch {
    return false;
  }
};

app.get('/api/war-rooms', requireAuth, (_req, res) => {
  const list = Array.isArray(state.warRooms) ? state.warRooms : [];
  res.json({ status: 'ok', warRooms: list });
});

app.get('/api/war-rooms/channels', requireAuth, (_req, res) => {
  const waRecipients = getEffectiveWhatsAppRecipients();
  const waReadyCount = waRecipients.filter(
    (r) => /^\d{8,15}$/.test(r.phone) && Boolean(r.apiKey && r.apiKey.length >= 4)
  ).length;
  res.json({
    status: 'ok',
    channels: {
      whatsappConfigured: isWhatsAppConfigured(),
      whatsappReadyCount: waReadyCount,
      whatsappRecipients: waRecipients.map((r) => ({
        id: r.id,
        label: r.label || '',
        phone: r.phone,
        configured: Boolean(/^\d{8,15}$/.test(r.phone) && r.apiKey && r.apiKey.length >= 4),
      })),
      telegramConfigured: isTelegramConfigured(),
      ntfyConfigured: isNtfyConfigured(),
      smtpConfigured: isSmtpConfigured(),
    },
  });
});

app.post('/api/war-rooms', requireAuth, (req, res) => {
  const authUser = (req as any).authUser as AuthSessionPayload;
  const incoming = req.body?.warRoom;
  if (!incoming || typeof incoming !== 'object') {
    res.status(400).json({ status: 'error', error: 'بيانات غرفة العمليات مطلوبة.' });
    return;
  }
  const title = typeof incoming.title === 'string' ? incoming.title.trim().slice(0, 180) : '';
  if (!title) {
    res.status(400).json({ status: 'error', error: 'عنوان غرفة العمليات مطلوب.' });
    return;
  }
  const id =
    typeof incoming.id === 'string' && incoming.id.trim()
      ? incoming.id.trim().slice(0, 80)
      : `war-${Date.now()}`;
  const meetUrl = isSafeHttpsUrl(incoming.meetUrl) ? String(incoming.meetUrl).trim() : '';
  const calendarUrl = isSafeHttpsUrl(incoming.calendarUrl) ? String(incoming.calendarUrl).trim() : '';
  const nowIso = new Date().toISOString();

  const existingList = Array.isArray(state.warRooms) ? state.warRooms : [];
  const existing = existingList.find((r: any) => r.id === id);

  const sanitized = {
    id,
    title,
    severity: ['SEV-1', 'SEV-2', 'SEV-3'].includes(incoming.severity) ? incoming.severity : 'SEV-1',
    status: incoming.status === 'resolved' ? 'resolved' : 'active',
    sourceType: ['crisis', 'ticket', 'manual'].includes(incoming.sourceType) ? incoming.sourceType : 'manual',
    sourceId: typeof incoming.sourceId === 'string' ? incoming.sourceId.trim().slice(0, 80) : '',
    systemAffected: typeof incoming.systemAffected === 'string' ? incoming.systemAffected.trim().slice(0, 140) : '',
    impact: typeof incoming.impact === 'string' ? incoming.impact.trim().slice(0, 800) : '',
    owner: typeof incoming.owner === 'string' ? incoming.owner.trim().slice(0, 120) : '',
    attendees: Array.isArray(incoming.attendees)
      ? incoming.attendees.filter(isValidEmailAddress).slice(0, 40)
      : [],
    meetUrl,
    calendarUrl,
    meetCode: typeof incoming.meetCode === 'string' ? incoming.meetCode.trim().slice(0, 40) : '',
    sentChannels: Array.isArray(incoming.sentChannels)
      ? incoming.sentChannels.map((c: any) => String(c).slice(0, 60)).slice(0, 15)
      : existing?.sentChannels || [],
    checklist: Array.isArray(incoming.checklist)
      ? incoming.checklist.slice(0, 20).map((item: any, idx: number) => ({
          id: typeof item?.id === 'string' ? item.id.slice(0, 40) : `chk-${idx}`,
          label: String(item?.label || '').trim().slice(0, 140),
          done: Boolean(item?.done),
          doneAt: typeof item?.doneAt === 'string' ? item.doneAt : undefined,
        }))
      : existing?.checklist || [],
    timeline: Array.isArray(incoming.timeline)
      ? incoming.timeline.slice(0, 100).map((ev: any, idx: number) => ({
          id: typeof ev?.id === 'string' ? ev.id.slice(0, 40) : `ev-${idx}`,
          at: typeof ev?.at === 'string' ? ev.at : nowIso,
          author: String(ev?.author || authUser.username || 'النظام').slice(0, 80),
          text: String(ev?.text || '').trim().slice(0, 600),
          kind: ['system', 'update', 'alert', 'resolved'].includes(ev?.kind) ? ev.kind : 'update',
        }))
      : existing?.timeline || [],
    startedAt: typeof incoming.startedAt === 'string' ? incoming.startedAt : existing?.startedAt || nowIso,
    resolvedAt:
      incoming.status === 'resolved'
        ? typeof incoming.resolvedAt === 'string'
          ? incoming.resolvedAt
          : existing?.resolvedAt || nowIso
        : undefined,
    createdBy: existing?.createdBy || authUser.username || 'System',
    updatedAt: nowIso,
  };

  const nextList = [sanitized, ...existingList.filter((r: any) => r.id !== id)].slice(0, 100);
  state.warRooms = nextList;
  saveDatabase();
  res.json({ status: 'ok', warRoom: sanitized, warRooms: nextList });
});

app.delete('/api/war-rooms/:id', requireAuth, (req, res) => {
  const authUser = (req as any).authUser as AuthSessionPayload;
  if (authUser.role !== 'Admin' && authUser.role !== 'Supervisor') {
    res.status(403).json({ status: 'error', error: 'حذف سجلات غرفة العمليات متاح للمدير أو المشرف فقط.' });
    return;
  }
  const targetId = String(req.params.id || '').trim();
  const prev = Array.isArray(state.warRooms) ? state.warRooms : [];
  state.warRooms = prev.filter((r: any) => r.id !== targetId);
  saveDatabase();
  res.json({ status: 'ok', warRooms: state.warRooms });
});

app.post('/api/war-rooms/broadcast', requireAuth, async (req, res) => {
  try {
    const { title, severity, systemAffected, impact, meetUrl, message, channels, emailRecipients } = req.body || {};
    const safeTitle = String(title || 'غرفة عمليات طارئة').trim().slice(0, 180);
    const safeSeverity = ['SEV-1', 'SEV-2', 'SEV-3'].includes(severity) ? severity : 'SEV-1';
    const safeMeet = isSafeHttpsUrl(meetUrl) ? String(meetUrl).trim() : '';
    const customMsg = typeof message === 'string' ? message.trim().slice(0, 1200) : '';

    const textLines = [
      `[${safeSeverity}] ${safeTitle}`,
      systemAffected ? `• النظام المتأثر: ${String(systemAffected).trim().slice(0, 140)}` : '',
      impact ? `• الأثر: ${String(impact).trim().slice(0, 400)}` : '',
      customMsg ? `• التحديث: ${customMsg}` : '',
      safeMeet ? `• رابط غرفة Google Meet: ${safeMeet}` : '',
      `• التوقيت: ${new Date().toLocaleString('ar-EG')}`,
    ].filter(Boolean);
    const textBody = textLines.join('\n');

    const wantWa = channels?.whatsapp !== false;
    const wantTg = channels?.telegram !== false;
    const wantNtfy = channels?.ntfy !== false;
    const wantSmtp = Boolean(channels?.smtp);
    const validEmails = Array.isArray(emailRecipients)
      ? emailRecipients.map((e: any) => String(e).trim()).filter(isValidEmailAddress).slice(0, 40)
      : [];

    const sentChannels: string[] = [];
    const errors: string[] = [];

    if (wantWa && isWhatsAppConfigured()) {
      try {
        const waRes = await sendWhatsAppReport(textBody);
        sentChannels.push(`WhatsApp (${waRes.sentCount}/${waRes.totalReady})`);
        if (waRes.errors.length > 0) errors.push(`WhatsApp: ${waRes.errors.join(' • ')}`);
      } catch (err: any) {
        errors.push(`WhatsApp: ${err?.message || 'فشل'}`);
      }
    }

    if (wantTg && isTelegramConfigured()) {
      try {
        await sendTelegramReport(textBody);
        sentChannels.push('Telegram');
      } catch (err: any) {
        errors.push(`Telegram: ${err?.message || 'فشل'}`);
      }
    }

    if (wantNtfy && isNtfyConfigured()) {
      try {
        await sendNtfyReport(`[${safeSeverity}] ${safeTitle}`, textBody);
        sentChannels.push('ntfy');
      } catch (err: any) {
        errors.push(`ntfy: ${err?.message || 'فشل'}`);
      }
    }

    if (wantSmtp && isSmtpConfigured() && validEmails.length > 0) {
      try {
        const smtp = getEffectiveSmtp();
        const transporter = createSmtpTransporter();
        await transporter.sendMail({
          from: smtp.from || smtp.user,
          to: validEmails.join(', '),
          subject: `[${safeSeverity}] ${safeTitle}`,
          text: textBody,
        });
        sentChannels.push(`SMTP (${validEmails.length})`);
      } catch (err: any) {
        errors.push(`SMTP: ${err?.message || 'فشل'}`);
      }
    }

    if (sentChannels.length === 0 && errors.length === 0) {
      res.json({
        status: 'no_channels',
        sentChannels: [],
        errors: [],
        message: 'لا توجد قنوات بث تلقائية مفعّلة بعد على الخادم. يمكنك نسخ الرابط أو مشاركته فوراً عبر واتساب.',
      });
      return;
    }

    if (sentChannels.length === 0) {
      res.status(502).json({
        status: 'error',
        sentChannels,
        errors,
        message: `تعذر البث عبر القنوات: ${errors.join(' | ')}`,
      });
      return;
    }

    res.json({
      status: 'ok',
      sentChannels,
      errors,
      message: `تم بث تنبيه غرفة العمليات عبر: ${sentChannels.join(' + ')}`,
    });
  } catch (err: any) {
    res.status(500).json({ status: 'error', message: err?.message || 'فشل بث تنبيه غرفة العمليات.' });
  }
});

// API: Smart Meeting Notes — Audio Transcription (gemini-3.5-transcribe on v1beta)
app.post('/api/ai/meeting-notes/transcribe', requireAuth, async (req, res) => {
  try {
    const audioAi = getAudioGeminiClient();
    if (!audioAi) {
      res.status(503).json({
        status: 'error',
        error: 'خدمة الذكاء الاصطناعي غير مهيأة حالياً. تحقق من مفتاح API في إعدادات الأسرار.',
      });
      return;
    }

    const { audioBase64, mimeType } = req.body || {};
    if (!audioBase64 || typeof audioBase64 !== 'string') {
      res.status(400).json({ status: 'error', error: 'لم يتم إرسال أي تسجيل صوتي.' });
      return;
    }

    const baseMime = String(mimeType || 'audio/webm').split(';')[0].trim().toLowerCase();
    const allowedMimes = new Set([
      'audio/webm',
      'audio/mp4',
      'audio/m4a',
      'audio/x-m4a',
      'audio/mpeg',
      'audio/mp3',
      'audio/wav',
      'audio/x-wav',
      'audio/ogg',
      'audio/aac',
    ]);
    const safeMime = allowedMimes.has(baseMime) ? baseMime : 'audio/webm';
    const cleanBase64 = audioBase64.replace(/^data:[^;]+;base64,/, '').trim();
    if (cleanBase64.length < 32) {
      res.status(400).json({ status: 'error', error: 'التسجيل الصوتي قصير جداً أو فارغ.' });
      return;
    }

    const interaction = await audioAi.interactions.create({
      model: 'gemini-3.5-transcribe',
      input: [
        {
          type: 'audio',
          data: cleanBase64,
          mime_type: safeMime,
        },
        {
          type: 'text',
          text: 'فرّغ هذا التسجيل الصوتي لاجتماع عمل بدقة عالية وبنفس اللغة المنطوقة (العربية أو الإنجليزية) مع الحفاظ على أسماء الأشخاص والأنظمة وأرقام التذاكر، بدون أي تعليقات إضافية.',
        },
      ],
      store: false,
    });

    const transcript = (interaction.output_text || '').trim();
    res.json({ status: 'ok', transcript });
  } catch (err: any) {
    console.error('[MeetingNotes-Transcribe] Error:', err?.message || err);
    res.status(502).json({
      status: 'error',
      error: err?.message || 'تعذر تفريغ التسجيل الصوتي حالياً.',
    });
  }
});

// API: Smart Meeting Notes — Organize Raw Transcript/Notes into Structured Minutes (gemini-helium)
app.post('/api/ai/meeting-notes/organize', requireAuth, async (req, res) => {
  try {
    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        status: 'error',
        error: 'خدمة الذكاء الاصطناعي غير مهيأة حالياً. تحقق من مفتاح API في إعدادات الأسرار.',
      });
      return;
    }

    const { rawNotes, meetingTitle, language } = req.body || {};
    const cleanNotes = typeof rawNotes === 'string' ? rawNotes.trim() : '';
    if (!cleanNotes || cleanNotes.length < 5) {
      res.status(400).json({ status: 'error', error: 'يرجى كتابة أو تسجيل ملاحظات الاجتماع أولاً.' });
      return;
    }

    const outputLang = language === 'en' ? 'English' : 'Arabic';
    const prompt = [
      meetingTitle ? `Meeting Title Hint: ${String(meetingTitle).trim()}` : '',
      `Output language: ${outputLang} (keep technical names, ticket IDs, emails, and English terms as-is).`,
      'Raw meeting transcript or notes:',
      cleanNotes.slice(0, 40000),
    ]
      .filter(Boolean)
      .join('\n\n');

    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      system_instruction:
        'You are an executive IT & E-Payment operations meeting secretary. Transform messy meeting notes or transcripts into crisp, structured, accurately attributed meeting minutes. Never invent facts, names, dates, or decisions not present in the input. Keep action items concrete and clearly assigned (use "غير محدد" or "Unassigned" if no owner was named).',
      input: prompt,
      store: false,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            title: { type: 'string', description: 'Short clear meeting title.' },
            executiveSummary: { type: 'string', description: 'Concise 2-4 sentence summary of the meeting.' },
            keyPoints: {
              type: 'array',
              items: { type: 'string' },
              description: 'Ordered bullet list of main discussion points.',
            },
            decisions: {
              type: 'array',
              items: { type: 'string' },
              description: 'Clear decisions agreed upon during the meeting.',
            },
            actionItems: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  task: { type: 'string', description: 'Specific action item.' },
                  owner: { type: 'string', description: 'Person or team responsible.' },
                  dueHint: { type: 'string', description: 'Deadline or timeframe mentioned, or empty string.' },
                  priority: { type: 'string', description: 'High, Medium, or Low.' },
                },
                required: ['task', 'owner', 'dueHint', 'priority'],
              },
            },
            openQuestions: {
              type: 'array',
              items: { type: 'string' },
              description: 'Unresolved questions, blockers, or risks requiring follow-up.',
            },
          },
          required: ['title', 'executiveSummary', 'keyPoints', 'decisions', 'actionItems', 'openQuestions'],
        },
      },
    });

    const jsonText = (interaction.output_text || '').trim();
    if (!jsonText) {
      res.status(502).json({ status: 'error', error: 'لم يرجع النموذج نتيجة منظمة.' });
      return;
    }

    const minutes = JSON.parse(jsonText);
    res.json({ status: 'ok', minutes });
  } catch (err: any) {
    console.error('[MeetingNotes-Organize] Error:', err?.message || err);
    res.status(502).json({
      status: 'error',
      error: err?.message || 'تعذر تنظيم ملاحظات الاجتماع حالياً.',
    });
  }
});

// API: Per-User UI Preferences Cloud Sync (theme, skin, brightness, language)
app.get('/api/user-preferences/:userId', requireAuth, (req, res) => {
  const { userId } = req.params;
  const authUser = (req as any).authUser as AuthSessionPayload;
  if (!userId || userId.length > 120) {
    res.status(400).json({ status: 'error', error: 'Invalid userId' });
    return;
  }
  if (authUser.userId !== userId && authUser.role !== 'Admin') {
    res.status(403).json({ status: 'error', error: 'غير مصرح بالوصول لتفضيلات مستخدم آخر.' });
    return;
  }
  const prefs = state.userPreferences?.[userId] || null;
  res.json({ status: 'ok', preferences: prefs });
});

app.post('/api/user-preferences/:userId', requireAuth, (req, res) => {
  const { userId } = req.params;
  const authUser = (req as any).authUser as AuthSessionPayload;
  if (authUser.userId !== userId && authUser.role !== 'Admin') {
    res.status(403).json({ status: 'error', error: 'غير مصرح بتعديل تفضيلات مستخدم آخر.' });
    return;
  }
  const incoming = req.body?.preferences;
  if (!incoming || typeof incoming !== 'object') {
    res.status(400).json({ status: 'error', error: 'Invalid preferences object' });
    return;
  }
  const allowed: Record<string, any> = {};
  if (incoming.theme === 'dark' || incoming.theme === 'light') allowed.theme = incoming.theme;
  if (typeof incoming.appSkin === 'string') allowed.appSkin = incoming.appSkin.slice(0, 40);
  if (incoming.language === 'ar' || incoming.language === 'en') allowed.language = incoming.language;
  if (typeof incoming.systemBrightness === 'number' && Number.isFinite(incoming.systemBrightness)) {
    allowed.systemBrightness = Math.min(130, Math.max(85, Math.round(incoming.systemBrightness)));
  }
  if (typeof incoming.sidebarCollapsed === 'boolean') allowed.sidebarCollapsed = incoming.sidebarCollapsed;
  allowed.updatedAt = new Date().toISOString();

  if (!state.userPreferences) state.userPreferences = {};
  state.userPreferences[userId] = {
    ...(state.userPreferences[userId] || {}),
    ...allowed,
  };
  saveDatabase();
  pushSystemStoreToSupabase(`user_preferences_${userId}`, state.userPreferences[userId]).catch(() => {});
  res.json({ status: 'ok', preferences: state.userPreferences[userId] });
});

// API: Session check endpoint
app.get('/api/auth/session', (req, res) => {
  const session = getAuthenticatedUser(req);
  if (!session) {
    res.status(401).json({ status: 'error', authenticated: false });
    return;
  }
  res.json({ status: 'ok', authenticated: true, session });
});

// API: Authentication Verification against server state (rate-limited + anti-enumeration)
app.post('/api/auth/login', async (req, res) => {
  try {
    const clientIp = getClientIp(req);
    const ipCheck = loginIpLimiter.check(clientIp);
    if (!ipCheck.allowed) {
      res.setHeader('Retry-After', String(ipCheck.retryAfterSec));
      res.status(429).json({
        status: 'error',
        code: 'TOO_MANY_ATTEMPTS',
        error: 'تم تجاوز الحد المسموح لمحاولات تسجيل الدخول مؤقتاً. يرجى الانتظار بضع دقائق والمحاولة مجدداً.',
      });
      return;
    }

    const { identifier, password } = req.body || {};
    const cleanIdentifier = typeof identifier === 'string' ? identifier.trim().toLowerCase() : '';
    const cleanPassword = typeof password === 'string' ? password.trim() : '';

    if (!cleanIdentifier || !cleanPassword) {
      res.status(400).json({
        status: 'error',
        code: 'MISSING_FIELDS',
        error: 'يرجى إدخال اسم المستخدم وكلمة المرور.',
      });
      return;
    }

    const accountKey = `${clientIp}:${cleanIdentifier.slice(0, 80)}`;
    const acctCheck = loginIdentifierLimiter.check(accountKey);
    if (!acctCheck.allowed) {
      res.setHeader('Retry-After', String(acctCheck.retryAfterSec));
      res.status(429).json({
        status: 'error',
        code: 'TOO_MANY_ATTEMPTS',
        error: 'تم إيقاف محاولات الدخول لهذا الحساب مؤقتاً لحمايته. يرجى الانتظار بضع دقائق ثم المحاولة مجدداً.',
      });
      return;
    }

    const findMatchingUser = () =>
      (Array.isArray(state.users) ? state.users : []).find(
        (u) =>
          (typeof u.username === 'string' && u.username.trim().toLowerCase() === cleanIdentifier) ||
          (typeof u.email === 'string' && u.email.trim().toLowerCase() === cleanIdentifier)
      );

    let registeredUsers = Array.isArray(state.users) ? state.users : [];
    let matchedUser = findMatchingUser();

    // If not found locally (e.g. account just created in another browser/instance), sync from Supabase once
    if (!matchedUser) {
      try {
        await Promise.race([
          syncWithSupabase(false),
          new Promise((resolve) => setTimeout(resolve, 2500)),
        ]);
      } catch {}
      registeredUsers = Array.isArray(state.users) ? state.users : [];
      matchedUser = findMatchingUser();
    }

    if (registeredUsers.length === 0) {
      // Server state hasn't been seeded by a client yet — let client check its initial seed users
      res.json({ status: 'client_fallback' });
      return;
    }

    const passwordValid = matchedUser
      ? verifyStoredPassword(cleanPassword, matchedUser.password, matchedUser.role)
      : false;

    if (!matchedUser || !passwordValid) {
      loginIpLimiter.hit(clientIp);
      loginIdentifierLimiter.hit(accountKey);
      const afterHit = loginIdentifierLimiter.check(accountKey);
      if (!afterHit.allowed) {
        state.auditLogs = [
          {
            id: `a-${Date.now()}`,
            time: new Date().toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit' }),
            user: cleanIdentifier.slice(0, 80),
            action: 'حظر مؤقت لمحاولات دخول متكررة 🔒',
            details: `تم تجاوز حد محاولات الدخول الخاطئة للمعرف (${cleanIdentifier.slice(0, 80)}) وتم تفعيل القفل المؤقت.`,
          },
          ...(state.auditLogs || []).slice(0, 99),
        ];
        saveDatabase();
      }
      res.status(401).json({
        status: 'error',
        code: 'INVALID_CREDENTIALS',
        error: 'اسم المستخدم أو كلمة المرور غير صحيحة.',
      });
      return;
    }

    // Successful authentication clears per-account failed-attempt bucket
    loginIdentifierLimiter.reset(accountKey);

    const token = createSessionToken({
      id: matchedUser.id,
      username: matchedUser.username,
      role: matchedUser.role,
    });

    res.json({
      status: 'ok',
      token,
      user: sanitizeUserForAuthResponse(matchedUser),
    });
  } catch (err: any) {
    res.status(500).json({
      status: 'error',
      code: 'SERVER_ERROR',
      error: err?.message || 'Authentication server error.',
    });
  }
});

// API: One-time first-run Admin bootstrap (atomically locked permanently once state.users has any entry)
app.post('/api/auth/bootstrap', (req, res) => {
  try {
    const clientIp = getClientIp(req);
    const ipCheck = loginIpLimiter.check(clientIp);
    if (!ipCheck.allowed) {
      res.setHeader('Retry-After', String(ipCheck.retryAfterSec));
      res.status(429).json({
        status: 'error',
        code: 'TOO_MANY_ATTEMPTS',
        error: 'تم تجاوز الحد المسموح للمحاولات مؤقتاً. يرجى الانتظار قليلاً ثم المحاولة مجدداً.',
      });
      return;
    }

    if (Array.isArray(state.users) && state.users.length > 0) {
      res.status(409).json({
        status: 'error',
        code: 'ALREADY_INITIALIZED',
        error: 'تم تهيئة حسابات الخادم بالفعل، يرجى تسجيل الدخول بالطريقة الاعتيادية.',
      });
      return;
    }

    const { id, name, username, email, department, avatar, permissions, password } = req.body || {};
    const cleanUsername = typeof username === 'string' ? username.trim().slice(0, 80) : '';
    const cleanPassword = typeof password === 'string' ? password.trim() : '';

    if (!cleanUsername || cleanPassword.length < 4) {
      loginIpLimiter.hit(clientIp);
      res.status(400).json({
        status: 'error',
        code: 'INVALID_BOOTSTRAP_INPUT',
        error: 'يرجى إدخال اسم مستخدم وكلمة مرور صالحة (4 أحرف على الأقل).',
      });
      return;
    }

    const adminUser = {
      id: typeof id === 'string' && id.trim() ? id.trim().slice(0, 80) : `usr-admin-${Date.now()}`,
      name: typeof name === 'string' && name.trim() ? name.trim().slice(0, 120) : cleanUsername,
      username: cleanUsername,
      email: typeof email === 'string' ? email.trim().slice(0, 160) : '',
      role: 'Admin',
      department: typeof department === 'string' ? department.trim().slice(0, 120) : 'الإدارة العليا',
      avatar: typeof avatar === 'string' ? avatar.trim().slice(0, 300) : 'أ',
      permissions: Array.isArray(permissions) ? permissions.slice(0, 100) : [],
      password: hashServerPassword(cleanPassword),
    };

    state.users = [adminUser];
    saveDatabase();

    const token = createSessionToken({
      id: adminUser.id,
      username: adminUser.username,
      role: adminUser.role,
    });

    res.json({
      status: 'ok',
      token,
      user: sanitizeUserForAuthResponse(adminUser),
    });
  } catch (err: any) {
    res.status(500).json({
      status: 'error',
      code: 'SERVER_ERROR',
      error: err?.message || 'Bootstrap server error.',
    });
  }
});

// In-memory rate limit for old-password verification checks (max 10 attempts per 10 minutes per IP)
const verifyPwdAttempts = new Map<string, number[]>();

// API: Verify a user's current/old password without ever returning plaintext or hash
app.post('/api/auth/verify-user-password', requireAuth, (req, res) => {
  try {
    const authUser = (req as any).authUser as AuthSessionPayload;
    const clientIp = String(req.headers['x-forwarded-for'] || req.socket.remoteAddress || 'unknown').split(',')[0].trim();
    const now = Date.now();
    const recent = (verifyPwdAttempts.get(clientIp) || []).filter((t) => now - t < 10 * 60 * 1000);
    if (recent.length >= 10) {
      res.status(429).json({
        status: 'error',
        error: 'تم تجاوز عدد محاولات التحقق المسموح بها مؤقتاً. يرجى المحاولة لاحقاً.',
      });
      return;
    }
    recent.push(now);
    verifyPwdAttempts.set(clientIp, recent);

    const { userId, candidatePassword } = req.body || {};
    const cleanTargetId = typeof userId === 'string' ? userId.trim() : '';
    const cleanCandidate = typeof candidatePassword === 'string' ? candidatePassword.trim() : '';

    if (!cleanTargetId || !cleanCandidate) {
      res.status(400).json({ status: 'error', error: 'يرجى تحديد الموظف وإدخال كلمة المرور للتحقق.' });
      return;
    }

    if (authUser.role !== 'Admin' && authUser.userId !== cleanTargetId) {
      res.status(403).json({ status: 'error', error: 'غير مصرح لك بالتحقق من كلمة مرور هذا الحساب.' });
      return;
    }

    const targetUser = (Array.isArray(state.users) ? state.users : []).find((u) => u.id === cleanTargetId);
    if (!targetUser) {
      res.status(404).json({ status: 'error', error: 'لم يتم العثور على الحساب.' });
      return;
    }

    const valid = verifyStoredPassword(cleanCandidate, targetUser.password, targetUser.role);
    res.json({ status: 'ok', valid });
  } catch (err: any) {
    res.status(500).json({ status: 'error', error: err?.message || 'تعذر التحقق من كلمة المرور.' });
  }
});

// Dual in-memory rate limits for forgot-password requests (per IP & per identifier)
const forgotPwdAttempts = new Map<string, number[]>();
const forgotPwdIdAttempts = new Map<string, number[]>();
const FORGOT_PWD_WINDOW_MS = 10 * 60 * 1000;
const FORGOT_PWD_MAX_ATTEMPTS = 5;
const FORGOT_PWD_ID_WINDOW_MS = 15 * 60 * 1000;
const FORGOT_PWD_ID_MAX_ATTEMPTS = 3;

const sanitizeResetRequestsForCloud = (items: any[]) =>
  items.slice(0, 100).map((r) => ({
    id: r.id,
    refCode: r.refCode,
    identifier: r.identifier,
    matchedUserId: r.matchedUserId || null,
    matchedUserName: r.matchedUserName || null,
    matchedUsername: r.matchedUsername || null,
    contactInfo: r.contactInfo || '',
    reason: r.reason || '',
    channel: r.channel || 'both',
    status: r.status || 'pending',
    createdAt: r.createdAt,
    resolvedAt: r.resolvedAt || null,
    resolvedBy: r.resolvedBy || null,
    adminNote: r.adminNote || '',
    whatsappNotified: Boolean(r.whatsappNotified),
  }));

// API: Forgot Password Request (creates trackable request, alerts Admins & optional WhatsApp without leaking account existence)
app.post('/api/auth/forgot-password', async (req, res) => {
  try {
    const clientIp = getClientIp(req);
    const now = Date.now();
    const recent = (forgotPwdAttempts.get(clientIp) || []).filter((t) => now - t < FORGOT_PWD_WINDOW_MS);
    if (recent.length >= FORGOT_PWD_MAX_ATTEMPTS) {
      const oldest = recent[0] || now;
      res.setHeader('Retry-After', String(Math.max(1, Math.ceil((oldest + FORGOT_PWD_WINDOW_MS - now) / 1000))));
      res.status(429).json({
        status: 'error',
        code: 'RATE_LIMITED',
        error: 'تم إرسال عدة طلبات متتالية. يرجى الانتظار قليلاً قبل المحاولة مجدداً.',
      });
      return;
    }

    const { identifier, contactInfo, reason, channel } = req.body || {};
    const cleanIdentifier = typeof identifier === 'string' ? identifier.trim().slice(0, 120) : '';
    const cleanContact = typeof contactInfo === 'string' ? contactInfo.trim().slice(0, 120) : '';
    const cleanReason = typeof reason === 'string' ? reason.trim().slice(0, 300) : '';
    const cleanChannel: 'admin_panel' | 'whatsapp' | 'both' =
      channel === 'admin_panel' || channel === 'whatsapp' || channel === 'both' ? channel : 'both';

    if (!cleanIdentifier) {
      res.status(400).json({
        status: 'error',
        code: 'MISSING_IDENTIFIER',
        error: 'يرجى إدخال اسم المستخدم أو البريد الإلكتروني.',
      });
      return;
    }

    const idKey = cleanIdentifier.toLowerCase();
    const recentById = (forgotPwdIdAttempts.get(idKey) || []).filter((t) => now - t < FORGOT_PWD_ID_WINDOW_MS);
    if (recentById.length >= FORGOT_PWD_ID_MAX_ATTEMPTS) {
      const oldest = recentById[0] || now;
      res.setHeader('Retry-After', String(Math.max(1, Math.ceil((oldest + FORGOT_PWD_ID_WINDOW_MS - now) / 1000))));
      res.status(429).json({
        status: 'error',
        code: 'RATE_LIMITED_ID',
        error: 'تم إرسال طلب استعادة لهذا الحساب مؤخراً. يرجى الانتظار قليلاً أو التواصل مع المسؤول.',
      });
      return;
    }

    recent.push(now);
    forgotPwdAttempts.set(clientIp, recent);
    recentById.push(now);
    forgotPwdIdAttempts.set(idKey, recentById);

    const matchedUser = (state.users || []).find(
      (u) =>
        (typeof u.username === 'string' && u.username.toLowerCase() === idKey) ||
        (typeof u.email === 'string' && u.email.toLowerCase() === idKey)
    );

    const refSuffix = String(crypto.randomInt(1000, 9999));
    const refCode = `RST-${refSuffix}`;
    const requestId = `pwd-req-${now}-${refSuffix}`;
    const requestLabel = matchedUser ? `${matchedUser.name} (@${matchedUser.username})` : cleanIdentifier;

    const record = {
      id: requestId,
      refCode,
      identifier: cleanIdentifier,
      matchedUserId: matchedUser ? String(matchedUser.id) : null,
      matchedUserName: matchedUser ? String(matchedUser.name || '') : null,
      matchedUsername: matchedUser ? String(matchedUser.username || '') : null,
      contactInfo: cleanContact,
      reason: cleanReason,
      channel: cleanChannel,
      status: 'pending',
      createdAt: new Date(now).toISOString(),
      resolvedAt: null,
      resolvedBy: null,
      adminNote: '',
      whatsappNotified: false,
    };

    if (!Array.isArray(state.passwordResetRequests)) {
      state.passwordResetRequests = [];
    }
    state.passwordResetRequests = [record, ...state.passwordResetRequests].slice(0, 100);

    const newLog = {
      id: `a-${now}`,
      time: new Date(now).toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit' }),
      user: requestLabel,
      action: 'طلب إعادة تعيين كلمة المرور',
      details: `طلب رقم (${refCode}) لإعادة تعيين كلمة المرور للمستخدم (${requestLabel})${cleanReason ? ` — السبب: ${cleanReason}` : ''}.`,
    };
    state.auditLogs = [newLog, ...(state.auditLogs || []).slice(0, 99)];

    processAndBroadcastTeamAlert(
      {
        id: `pwd-reset-${now}`,
        title: `طلب استعادة كلمة مرور (${refCode}) 🔐`,
        desc: `المستخدم (${requestLabel}) يطلب إعادة تعيين كلمة المرور عبر مسؤول النظام.${cleanContact ? ` • للتواصل: ${cleanContact}` : ''}`,
        type: 'warning',
      },
      requestLabel
    );

    const waRecipients = getEffectiveWhatsAppRecipients();
    const waAvailable = whatsappBridge.isConnected() && waRecipients.length > 0;
    const shouldTryWhatsApp = (cleanChannel === 'whatsapp' || cleanChannel === 'both') && waAvailable;

    if (shouldTryWhatsApp) {
      const waText = [
        `🔐 *طلب استعادة كلمة مرور — AMAN TOOL*`,
        `🔖 رقم الطلب: *${refCode}*`,
        `👤 الحساب المطلوب: *${requestLabel}*`,
        matchedUser ? `✅ الحساب موجود بالمنظومة (${matchedUser.role || 'User'})` : `⚠️ لم يتم تطابق اسم الحساب تلقائياً — يُرجى المراجعة`,
        cleanContact ? `📞 وسيلة التواصل: ${cleanContact}` : null,
        cleanReason ? `📝 السبب: ${cleanReason}` : null,
        `🕒 الوقت: ${new Date(now).toLocaleString('ar-EG')}`,
        ``,
        `يمكنك معالجة الطلب مباشرة من لوحة الإدارة > المستخدمين.`,
      ]
        .filter(Boolean)
        .join('\n');

      whatsappBridge
        .sendToMany(
          waRecipients.map((r) => ({ label: r.label, phone: r.phone })),
          waText
        )
        .then((waRes) => {
          if (waRes.sentCount > 0) {
            record.whatsappNotified = true;
            saveDatabase();
            pushSystemStoreToSupabase(
              'password_reset_requests',
              sanitizeResetRequestsForCloud(state.passwordResetRequests || [])
            ).catch(() => {});
          }
        })
        .catch((err) => {
          console.error('[ForgotPwd] WhatsApp notification failed:', err?.message || err);
        });
    }

    saveDatabase();
    pushSystemStoreToSupabase(
      'password_reset_requests',
      sanitizeResetRequestsForCloud(state.passwordResetRequests)
    ).catch(() => {});

    // Always return a uniform response regardless of whether the account exists (anti-enumeration)
    res.json({
      status: 'ok',
      refCode,
      whatsappAvailable: waAvailable,
      message:
        'تم تسجيل طلب استعادة كلمة المرور بنجاح وإبلاغ مسؤولي النظام لمراجعته وتحديث بياناتك.',
    });
  } catch (err: any) {
    console.error('[ForgotPwd] Unexpected error:', err?.message || err);
    res.status(500).json({
      status: 'error',
      code: 'SERVER_ERROR',
      error: 'تعذر تسجيل الطلب حالياً على الخادم. يرجى المحاولة مرة أخرى.',
    });
  }
});

// Admin API: List password reset requests
app.get('/api/auth/password-reset-requests', requireAdmin, (_req, res) => {
  const list = Array.isArray(state.passwordResetRequests) ? state.passwordResetRequests : [];
  res.json({
    status: 'ok',
    whatsappConnected: whatsappBridge.isConnected(),
    requests: list,
  });
});

// Admin API: Resolve (reset password or dismiss) a password reset request
app.post('/api/auth/password-reset-requests/:id/resolve', requireAdmin, async (req, res) => {
  try {
    const targetId = String(req.params.id || '').trim();
    const { action, newPassword, adminNote, sendWhatsApp } = req.body || {};
    const list = Array.isArray(state.passwordResetRequests) ? state.passwordResetRequests : [];
    const idx = list.findIndex((r: any) => r?.id === targetId);
    if (idx === -1) {
      res.status(404).json({ status: 'error', error: 'لم يتم العثور على طلب الاستعادة.' });
      return;
    }

    const reqItem = list[idx];
    const cleanNote = typeof adminNote === 'string' ? adminNote.trim().slice(0, 250) : '';
    const adminActor = (req as any).authUser?.name || (req as any).authUser?.username || 'Admin';
    const nowIso = new Date().toISOString();

    if (action === 'dismiss') {
      const updated = {
        ...reqItem,
        status: 'dismissed',
        resolvedAt: nowIso,
        resolvedBy: adminActor,
        adminNote: cleanNote,
      };
      list[idx] = updated;
      state.passwordResetRequests = [...list];
      state.auditLogs = [
        {
          id: `a-${Date.now()}`,
          time: new Date().toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit' }),
          user: adminActor,
          action: 'إغلاق طلب استعادة كلمة المرور',
          details: `تم إغلاق طلب الاستعادة (${reqItem.refCode}) للحساب (${reqItem.identifier}).`,
        },
        ...(state.auditLogs || []).slice(0, 99),
      ];
      saveDatabase();
      pushSystemStoreToSupabase(
        'password_reset_requests',
        sanitizeResetRequestsForCloud(state.passwordResetRequests)
      ).catch(() => {});
      res.json({ status: 'ok', request: updated, requests: state.passwordResetRequests });
      return;
    }

    if (action !== 'reset') {
      res.status(400).json({ status: 'error', error: 'إجراء غير صالح.' });
      return;
    }

    const rawNewPass = typeof newPassword === 'string' ? newPassword.trim() : '';
    if (rawNewPass.length < 6) {
      res.status(400).json({
        status: 'error',
        error: 'يجب أن تتكون كلمة المرور الجديدة من 6 أحرف على الأقل.',
      });
      return;
    }

    const idLower = String(reqItem.identifier || '').toLowerCase();
    const userIdx = (state.users || []).findIndex(
      (u: any) =>
        (reqItem.matchedUserId && String(u.id) === String(reqItem.matchedUserId)) ||
        (typeof u.username === 'string' && u.username.toLowerCase() === idLower) ||
        (typeof u.email === 'string' && u.email.toLowerCase() === idLower)
    );

    if (userIdx === -1) {
      res.status(404).json({
        status: 'error',
        error: 'لم يتم العثور على حساب مطابق داخل المنظومة لهذا الطلب.',
      });
      return;
    }

    const targetUser = state.users[userIdx];
    const hashed = hashServerPassword(rawNewPass);
    state.users[userIdx] = {
      ...targetUser,
      password: hashed,
    };

    const updated = {
      ...reqItem,
      matchedUserId: String(targetUser.id),
      matchedUserName: String(targetUser.name || ''),
      matchedUsername: String(targetUser.username || ''),
      status: 'resolved',
      resolvedAt: nowIso,
      resolvedBy: adminActor,
      adminNote: cleanNote,
    };
    list[idx] = updated;
    state.passwordResetRequests = [...list];

    state.auditLogs = [
      {
        id: `a-${Date.now()}`,
        time: new Date().toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit' }),
        user: adminActor,
        action: 'إعادة تعيين كلمة مرور لمستخدم',
        details: `تم تنفيذ طلب الاستعادة (${reqItem.refCode}) وتحديث كلمة مرور الحساب (@${targetUser.username}).`,
      },
      ...(state.auditLogs || []).slice(0, 99),
    ];

    let whatsappReplySent = false;
    if (sendWhatsApp && whatsappBridge.isConnected()) {
      const candidatePhone = normalizeWhatsAppPhone(reqItem.contactInfo || '');
      if (candidatePhone) {
        const replyText = [
          `✅ *تم تحديث كلمة المرور — AMAN TOOL*`,
          `🔖 رقم الطلب: *${reqItem.refCode}*`,
          `👤 اسم المستخدم: *${targetUser.username}*`,
          `🔑 كلمة المرور المؤقتة: *${rawNewPass}*`,
          ``,
          `يُرجى تسجيل الدخول وتغييرها فوراً بعد الدخول لحماية حسابك.`,
        ].join('\n');
        try {
          const waRes = await whatsappBridge.sendToMany(
            [{ label: targetUser.name || '', phone: candidatePhone }],
            replyText
          );
          whatsappReplySent = waRes.sentCount > 0;
        } catch {
          whatsappReplySent = false;
        }
      }
    }

    saveDatabase();
    pushSystemStoreToSupabase(
      'password_reset_requests',
      sanitizeResetRequestsForCloud(state.passwordResetRequests)
    ).catch(() => {});

    res.json({
      status: 'ok',
      request: updated,
      updatedUserId: targetUser.id,
      hashedPassword: hashed,
      whatsappReplySent,
      requests: state.passwordResetRequests,
    });
  } catch (err: any) {
    console.error('[ForgotPwd Resolve] Error:', err?.message || err);
    res.status(500).json({ status: 'error', error: 'تعذر معالجة طلب الاستعادة.' });
  }
});

// Admin API: Delete a password reset request record
app.delete('/api/auth/password-reset-requests/:id', requireAdmin, (req, res) => {
  const targetId = String(req.params.id || '').trim();
  const list = Array.isArray(state.passwordResetRequests) ? state.passwordResetRequests : [];
  state.passwordResetRequests = list.filter((r: any) => r?.id !== targetId);
  saveDatabase();
  pushSystemStoreToSupabase(
    'password_reset_requests',
    sanitizeResetRequestsForCloud(state.passwordResetRequests)
  ).catch(() => {});
  res.json({ status: 'ok', requests: state.passwordResetRequests });
});

// Helper: Read Microsoft Entra ID OAuth config from server environment
const getMicrosoftEntraConfig = (req?: express.Request) => {
  const clientId = (process.env.MICROSOFT_CLIENT_ID || process.env.AZURE_AD_CLIENT_ID || '').trim();
  const clientSecret = (process.env.MICROSOFT_CLIENT_SECRET || process.env.AZURE_AD_CLIENT_SECRET || '').trim();
  const tenantId = (process.env.MICROSOFT_TENANT_ID || process.env.AZURE_AD_TENANT_ID || 'common').trim();
  const baseUrl = (
    process.env.APP_URL ||
    (req ? `${req.headers['x-forwarded-proto'] || req.protocol}://${req.headers.host}` : '')
  ).replace(/\/$/, '');
  const redirectUri = baseUrl ? `${baseUrl}/api/auth/microsoft/callback` : '';

  const missingVars: string[] = [];
  if (!clientId) missingVars.push('MICROSOFT_CLIENT_ID');
  if (!clientSecret) missingVars.push('MICROSOFT_CLIENT_SECRET');
  if (!process.env.MICROSOFT_TENANT_ID && !process.env.AZURE_AD_TENANT_ID) {
    missingVars.push('MICROSOFT_TENANT_ID');
  }

  return {
    configured: Boolean(clientId && clientSecret && redirectUri),
    clientId,
    clientSecret,
    tenantId,
    redirectUri,
    missingVars,
  };
};

// API: Check Microsoft Entra ID / OAuth integration readiness
app.get('/api/auth/microsoft/status', (req, res) => {
  const cfg = getMicrosoftEntraConfig(req);
  res.json({
    configured: cfg.configured,
    tenantId: cfg.tenantId,
    redirectUri: cfg.redirectUri,
    missingVars: cfg.missingVars,
  });
});

// Admin API: Non-Telegram Server Secrets & Integrations Readiness (booleans & names only — never returns secret values)
app.get('/api/system/integrations-status', requireAdmin, (req, res) => {
  const envSet = (name: string) => Boolean((process.env[name] || '').trim());
  const ms = getMicrosoftEntraConfig(req);
  const jira = getJiraServerConfig();
  const smtp = getEffectiveSmtp();
  const ntfy = getEffectiveNtfy();
  const waRecipients = getEffectiveWhatsAppRecipients();
  const hasDiskSessionSecret = fs.existsSync(path.join(process.cwd(), 'data', '.session_secret'));

  const jiraMissing: string[] = [];
  if (!envSet('JIRA_BASE_URL')) jiraMissing.push('JIRA_BASE_URL');
  if (!jira.email) jiraMissing.push('JIRA_EMAIL');
  if (!jira.apiToken) jiraMissing.push('JIRA_API_TOKEN');
  if (!envSet('JIRA_DEFAULT_JQL')) jiraMissing.push('JIRA_DEFAULT_JQL');

  const smtpMissing: string[] = [];
  if (!smtp.host) smtpMissing.push('SMTP_HOST');
  if (!envSet('SMTP_PORT') && !state?.reportDeliveryConfig?.smtpPort) smtpMissing.push('SMTP_PORT');
  if (!smtp.user) smtpMissing.push('SMTP_USER');
  if (!smtp.pass) smtpMissing.push('SMTP_PASS');
  if (!envSet('SMTP_FROM') && !state?.reportDeliveryConfig?.smtpFrom) smtpMissing.push('SMTP_FROM');

  const supabaseMissing: string[] = [];
  const supabaseServiceReady = hasSupabaseServiceRoleKey();
  const supabaseUrlEnvReady = envSet('SUPABASE_URL') || envSet('VITE_SUPABASE_URL');
  const supabaseEnvReady = supabaseUrlEnvReady && supabaseServiceReady;
  const supabaseSavedReady = Boolean(state?.supabaseConfig?.url && state?.supabaseConfig?.key);
  if (!envSet('SUPABASE_URL') && !envSet('VITE_SUPABASE_URL')) supabaseMissing.push('VITE_SUPABASE_URL');
  if (!envSet('VITE_SUPABASE_ANON_KEY')) supabaseMissing.push('VITE_SUPABASE_ANON_KEY');
  if (!supabaseServiceReady) supabaseMissing.push('SUPABASE_SERVICE_ROLE_KEY');

  const whatsappMissing: string[] = [];
  if (!envSet('WHATSAPP_PHONE') && !state?.reportDeliveryConfig?.whatsappPhone) {
    whatsappMissing.push('WHATSAPP_PHONE');
  }
  if (!envSet('WHATSAPP_API_KEY') && !state?.reportDeliveryConfig?.whatsappApiKey) {
    whatsappMissing.push('WHATSAPP_API_KEY');
  }

  const ntfyMissing: string[] = [];
  if (!envSet('NTFY_SERVER_URL') && !state?.reportDeliveryConfig?.ntfyServerUrl) {
    ntfyMissing.push('NTFY_SERVER_URL');
  }
  if (!ntfy.topic) ntfyMissing.push('NTFY_TOPIC');

  res.json({
    status: 'ok',
    checkedAt: new Date().toISOString(),
    items: [
      {
        key: 'session_secret',
        label: 'ثبات الجلسات (Session Security)',
        configured: envSet('SESSION_SECRET'),
        status: envSet('SESSION_SECRET') ? 'ready' : hasDiskSessionSecret ? 'partial' : 'missing',
        note: envSet('SESSION_SECRET')
          ? 'مضبوط من خلال إعدادات الأسرار على الخادم.'
          : hasDiskSessionSecret
          ? 'يعمل حالياً بمفتاح محلي مولّد تلقائياً — يُفضّل إضافة SESSION_SECRET ثابت قبل النشر.'
          : 'يُفضّل إضافة SESSION_SECRET لضمان بقاء جلسات الموظفين بعد إعادة التشغيل.',
        requiredVars: ['SESSION_SECRET'],
        missingVars: envSet('SESSION_SECRET') ? [] : ['SESSION_SECRET'],
      },
      {
        key: 'app_url',
        label: 'رابط المنظومة (APP_URL)',
        configured: envSet('APP_URL'),
        status: envSet('APP_URL') ? 'ready' : 'missing',
        note: envSet('APP_URL')
          ? 'مضبوط لاستخدامه في روابط المصادقة والنظام.'
          : 'أضف رابط النشر النهائي للتطبيق في APP_URL.',
        requiredVars: ['APP_URL'],
        missingVars: envSet('APP_URL') ? [] : ['APP_URL'],
      },
      {
        key: 'gemini',
        label: 'الذكاء الاصطناعي (Gemini AI)',
        configured: envSet('GEMINI_API_KEY'),
        status: envSet('GEMINI_API_KEY') ? 'ready' : 'missing',
        note: envSet('GEMINI_API_KEY')
          ? 'مفتاح Gemini AI مفعّل على الخادم.'
          : 'أضف GEMINI_API_KEY لتشغيل ميزات التحليل والتقارير الذكية.',
        requiredVars: ['GEMINI_API_KEY'],
        missingVars: envSet('GEMINI_API_KEY') ? [] : ['GEMINI_API_KEY'],
      },
      {
        key: 'microsoft',
        label: 'تسجيل الدخول الموحد (Microsoft Entra ID)',
        configured: ms.configured,
        status: ms.configured ? 'ready' : ms.clientId || ms.clientSecret ? 'partial' : 'missing',
        note: ms.configured
          ? 'مصادقة Microsoft مفعّلة وجاهزة.'
          : 'أضف بيانات تطبيق Azure Entra ID ثم سجّل رابط التحويل التالي.',
        redirectUri: ms.redirectUri,
        requiredVars: ['MICROSOFT_CLIENT_ID', 'MICROSOFT_CLIENT_SECRET', 'MICROSOFT_TENANT_ID'],
        missingVars: ms.missingVars,
      },
      {
        key: 'smtp',
        label: 'إرسال البريد الإلكتروني (SMTP)',
        configured: isSmtpConfigured(),
        status: isSmtpConfigured() ? 'ready' : smtp.host || smtp.user ? 'partial' : 'missing',
        note: isSmtpConfigured()
          ? 'خادم البريد جاهز لإرسال التقارير والتنبيهات.'
          : 'أضف بيانات خادم البريد لإرسال التقارير عبر الإيميل.',
        requiredVars: ['SMTP_HOST', 'SMTP_PORT', 'SMTP_USER', 'SMTP_PASS', 'SMTP_FROM'],
        missingVars: smtpMissing,
      },
      {
        key: 'jira',
        label: 'تكامل Jira (سحب التذاكر)',
        configured: jira.configured,
        status: jira.configured ? 'ready' : jira.email || jira.apiToken ? 'partial' : 'missing',
        note: jira.configured
          ? 'الاتصال بـ Jira مضبوط وجاهز.'
          : 'أضف بريد Jira ومفتاح الـ API Token (مع Base URL وJQL اختيارياً).',
        requiredVars: ['JIRA_BASE_URL', 'JIRA_EMAIL', 'JIRA_API_TOKEN', 'JIRA_DEFAULT_JQL'],
        missingVars: jiraMissing,
      },
      {
        key: 'whatsapp',
        label: 'واتساب (QR Bridge / API)',
        configured: isWhatsAppConfigured(),
        status: whatsappBridge.isConnected()
          ? 'ready'
          : isWhatsAppConfigured() || waRecipients.length > 0
          ? 'partial'
          : 'missing',
        note: whatsappBridge.isConnected()
          ? 'جسر واتساب متصل الآن عبر QR.'
          : 'اربط واتساب عبر QR من إعدادات التسليم، أو أضف WHATSAPP_PHONE وWHATSAPP_API_KEY كخيار إضافي.',
        requiredVars: ['WHATSAPP_PHONE', 'WHATSAPP_API_KEY'],
        missingVars: whatsappMissing,
      },
      {
        key: 'supabase',
        label: 'قاعدة البيانات السحابية والحماية (Supabase + RLS)',
        configured: supabaseEnvReady || supabaseSavedReady,
        status: supabaseEnvReady ? 'ready' : supabaseServiceReady || supabaseSavedReady ? 'partial' : 'missing',
        note: supabaseEnvReady
          ? 'وضع الحماية عبر الخادم نشط — يمكنك الآن تفعيل RLS من لوحة Supabase داخل الإدارة.'
          : supabaseSavedReady
          ? 'متصل مؤقتاً بمفتاح المتصفح؛ أضف SUPABASE_SERVICE_ROLE_KEY لتفعيل الحماية عبر الخادم ثم شغّل كود RLS.'
          : 'أضف رابط Supabase ومفتاح SUPABASE_SERVICE_ROLE_KEY لتفعيل المزامنة المحمية عبر الخادم.',
        requiredVars: ['VITE_SUPABASE_URL', 'VITE_SUPABASE_ANON_KEY', 'SUPABASE_SERVICE_ROLE_KEY'],
        missingVars: supabaseMissing,
      },
      {
        key: 'ntfy',
        label: 'إشعارات الدفع الفورية (Ntfy)',
        configured: isNtfyConfigured(),
        status: isNtfyConfigured() ? 'ready' : 'missing',
        note: isNtfyConfigured()
          ? 'قناة Ntfy مفعّلة.'
          : 'اختياري: أضف NTFY_TOPIC لاستقبال إشعارات فورية على الهاتف.',
        requiredVars: ['NTFY_SERVER_URL', 'NTFY_TOPIC'],
        missingVars: ntfyMissing,
      },
    ],
  });
});

// Short-lived OAuth CSRF state store for Microsoft Entra ID SSO
const msOAuthStates = new Map<string, number>();

// API: Start Microsoft Entra ID OAuth authorization flow
app.get('/api/auth/microsoft/login', (req, res) => {
  const cfg = getMicrosoftEntraConfig(req);
  if (!cfg.configured) {
    res.status(501).json({
      status: 'not_configured',
      error: 'Microsoft Entra ID OAuth is not configured on this environment yet.',
      missingVars: cfg.missingVars,
      redirectUri: cfg.redirectUri,
    });
    return;
  }

  const now = Date.now();
  for (const [k, exp] of msOAuthStates.entries()) {
    if (now > exp) msOAuthStates.delete(k);
  }
  const oauthState = crypto.randomBytes(24).toString('hex');
  msOAuthStates.set(oauthState, now + 10 * 60 * 1000);

  const params = new URLSearchParams({
    client_id: cfg.clientId,
    response_type: 'code',
    redirect_uri: cfg.redirectUri,
    response_mode: 'query',
    scope: 'openid profile email User.Read',
    prompt: 'select_account',
    state: oauthState,
  });

  res.redirect(`https://login.microsoftonline.com/${encodeURIComponent(cfg.tenantId)}/oauth2/v2.0/authorize?${params.toString()}`);
});

// API: Microsoft Entra ID OAuth callback handler
app.get('/api/auth/microsoft/callback', async (req, res) => {
  const cfg = getMicrosoftEntraConfig(req);
  const escapeHtml = (str: string) =>
    str.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

  if (!cfg.configured) {
    res.status(501).send('Microsoft Entra ID OAuth is not configured.');
    return;
  }

  const code = typeof req.query.code === 'string' ? req.query.code : '';
  const returnedState = typeof req.query.state === 'string' ? req.query.state : '';
  const stateExp = returnedState ? msOAuthStates.get(returnedState) : undefined;
  if (returnedState) msOAuthStates.delete(returnedState);

  if (!stateExp || Date.now() > stateExp) {
    res.status(400).send(`
      <!doctype html><html><body style="font-family:sans-serif;background:#00243A;color:#fff;padding:32px;text-align:center;">
        <h3>Microsoft Sign-In Session Expired</h3>
        <p>Invalid or expired sign-in state. Please try signing in again.</p>
        <script>
          if (window.opener) {
            window.opener.postMessage({ type: 'TOOL_MICROSOFT_AUTH_ERROR', error: 'Invalid or expired OAuth state.' }, window.location.origin);
          }
        </script>
      </body></html>
    `);
    return;
  }

  const oauthError = typeof req.query.error_description === 'string'
    ? req.query.error_description
    : typeof req.query.error === 'string'
    ? req.query.error
    : '';

  if (oauthError || !code) {
    const safeErr = escapeHtml(oauthError || 'Authorization code missing.');
    res.status(400).send(`
      <!doctype html><html><body style="font-family:sans-serif;background:#00243A;color:#fff;padding:32px;text-align:center;">
        <h3>Microsoft Sign-In Failed</h3>
        <p>${safeErr}</p>
        <script>
          if (window.opener) {
            window.opener.postMessage({ type: 'TOOL_MICROSOFT_AUTH_ERROR', error: ${JSON.stringify(oauthError || 'Authorization failed')} }, window.location.origin);
          }
        </script>
      </body></html>
    `);
    return;
  }

  try {
    const tokenRes = await fetch(`https://login.microsoftonline.com/${encodeURIComponent(cfg.tenantId)}/oauth2/v2.0/token`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        client_id: cfg.clientId,
        client_secret: cfg.clientSecret,
        code,
        redirect_uri: cfg.redirectUri,
        grant_type: 'authorization_code',
      }),
    });

    const tokenJson: any = await tokenRes.json();
    if (!tokenRes.ok || !tokenJson.access_token) {
      throw new Error(tokenJson.error_description || 'Token exchange failed');
    }

    const meRes = await fetch('https://graph.microsoft.com/v1.0/me', {
      headers: { Authorization: `Bearer ${tokenJson.access_token}` },
    });
    const meJson: any = await meRes.json();
    const msEmail = String(meJson.mail || meJson.userPrincipalName || '').trim().toLowerCase();

    const matchedUser = (state.users || []).find(
      (u) => typeof u.email === 'string' && u.email.trim().toLowerCase() === msEmail
    );

    if (!matchedUser) {
      res.status(403).send(`
        <!doctype html><html><body style="font-family:sans-serif;background:#00243A;color:#fff;padding:32px;text-align:center;">
          <h3>Account Not Registered in TOOL</h3>
          <p>No TOOL account matches ${escapeHtml(msEmail || 'this Microsoft account')}. Contact your system administrator.</p>
          <script>
            if (window.opener) {
              window.opener.postMessage({ type: 'TOOL_MICROSOFT_AUTH_ERROR', error: 'Microsoft account email is not registered in TOOL.' }, window.location.origin);
            }
          </script>
        </body></html>
      `);
      return;
    }

    const msToken = createSessionToken({
      id: matchedUser.id,
      username: matchedUser.username,
      role: matchedUser.role,
    });
    const safeUser = sanitizeUserForAuthResponse(matchedUser);

    res.send(`
      <!doctype html><html><body style="font-family:sans-serif;background:#00243A;color:#fff;padding:32px;text-align:center;">
        <h3>Microsoft Sign-In Complete</h3>
        <p>Returning to TOOL...</p>
        <script>
          if (window.opener) {
            window.opener.postMessage({ type: 'TOOL_MICROSOFT_AUTH_SUCCESS', token: ${JSON.stringify(msToken)}, user: ${JSON.stringify(safeUser)} }, window.location.origin);
            window.close();
          }
        </script>
      </body></html>
    `);
  } catch (err: any) {
    const safeMsg = escapeHtml(err?.message || 'OAuth verification failed.');
    res.status(500).send(`
      <!doctype html><html><body style="font-family:sans-serif;background:#00243A;color:#fff;padding:32px;text-align:center;">
        <h3>Microsoft Authentication Error</h3>
        <p>${safeMsg}</p>
        <script>
          if (window.opener) {
            window.opener.postMessage({ type: 'TOOL_MICROSOFT_AUTH_ERROR', error: ${JSON.stringify(err?.message || 'OAuth verification failed')} }, window.location.origin);
          }
        </script>
      </body></html>
    `);
  }
});

// Create HTTP server
const server = http.createServer(app);

// WebSocket Server on /ws
const wss = new WebSocketServer({ noServer: true });

// Dev server fallback WebSocket server to gracefully handle Vite HMR/module-runner websocket connections without errors
const viteHmrWss = new WebSocketServer({ noServer: true });
viteHmrWss.on('connection', (ws) => {
  ws.on('message', (msg) => {
    try {
      const data = JSON.parse(msg.toString());
      if (data.type === 'ping') {
        ws.send(JSON.stringify({ type: 'pong' }));
      }
    } catch {}
  });
});

server.on('upgrade', (request, socket, head) => {
  try {
    const host = request.headers.host || 'localhost';
    const parsedUrl = new URL(request.url || '', `http://${host}`);
    if (parsedUrl.pathname === '/ws' || parsedUrl.pathname === '/ws/') {
      wss.handleUpgrade(request, socket, head, (ws) => {
        wss.emit('connection', ws, request);
      });
    } else {
      // Gracefully handle Vite client / HMR module runner websocket upgrade requests
      viteHmrWss.handleUpgrade(request, socket, head, (ws) => {
        viteHmrWss.emit('connection', ws, request);
      });
    }
  } catch (err) {
    console.error('[WS Upgrade Error]', err);
    try {
      socket.destroy();
    } catch {}
  }
});

wss.on('connection', (ws, request) => {
  const clientId = `client-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`;
  const clientInfo: ConnectedClient = {
    ws,
    id: clientId,
    authenticated: false,
    authSession: null,
    joinedAt: new Date().toLocaleTimeString('ar-EG'),
    lastPing: Date.now(),
  };
  connectedClients.set(ws, clientInfo);

  // Ask client to identify with a valid Bearer session token before sending any workspace state
  ws.send(
    JSON.stringify({
      type: 'auth:challenge',
      authenticated: false,
    })
  );

  ws.on('message', (messageRaw) => {
    try {
      const data = JSON.parse(messageRaw.toString());
      if (!data || typeof data.type !== 'string') return;
      clientInfo.lastPing = Date.now();

      // Always allow lightweight latency ping even before authentication
      if (data.type === 'ping') {
        ws.send(JSON.stringify({
          type: 'pong',
          timestamp: Date.now(),
          clientTimestamp: data.clientTimestamp || data.timestamp,
        }));
        return;
      }

      // Token verification handshake
      if (data.type === 'auth:identify') {
        const verified = verifySessionToken(typeof data.token === 'string' ? data.token : null);
        if (verified) {
          const matchedUser = (state.users || []).find((u: any) => String(u.id) === String(verified.userId));
          clientInfo.authenticated = true;
          clientInfo.authSession = verified;
          clientInfo.userId = verified.userId;
          clientInfo.name = matchedUser?.name || verified.username;
          clientInfo.role = verified.role;
          clientInfo.department = matchedUser?.department || 'الدعم الفني';
          clientInfo.location = matchedUser?.department || 'فرع متصل';

          ws.send(
            JSON.stringify({
              type: 'init',
              state: sanitizeStateForClient(state),
              activeUsers: getActiveUsersList(),
              totalConnections: Array.from(connectedClients.values()).filter((c) => c.authenticated).length,
              collisions: getCollisionsMap(),
            })
          );
          broadcastPresence();
        } else {
          clientInfo.authenticated = false;
          clientInfo.authSession = null;
          clientInfo.userId = undefined;
          clientInfo.name = undefined;
          clientInfo.role = undefined;
          clientInfo.department = undefined;
          activeTicketViews.delete(ws);
          broadcastPresence();
          broadcastCollisions();
        }
        return;
      }

      // Zero-Trust Gate: reject all workspace reads/mutations until WS session token is verified & unexpired
      if (!clientInfo.authenticated || !clientInfo.authSession || Date.now() > clientInfo.authSession.exp) {
        clientInfo.authenticated = false;
        clientInfo.authSession = null;
        ws.send(
          JSON.stringify({
            type: 'auth:error',
            code: 'AUTH_REQUIRED',
            error: 'Authentication required before accessing realtime workspace.',
          })
        );
        return;
      }

      const isAdminWs = clientInfo.authSession.role === 'Admin';
      const requireWsAdmin = (): boolean => {
        if (isAdminWs) return true;
        ws.send(
          JSON.stringify({
            type: 'auth:error',
            code: 'ADMIN_REQUIRED',
            error: 'Admin privileges required for this operation.',
          })
        );
        return false;
      };

      switch (data.type) {
        case 'presence:join': {
          const matchedUser = (state.users || []).find((u: any) => String(u.id) === String(clientInfo.authSession!.userId));
          clientInfo.name = matchedUser?.name || data.user?.name || clientInfo.authSession.username;
          // Enforce server-verified role instead of trusting client payload
          clientInfo.role = clientInfo.authSession.role;
          clientInfo.department = matchedUser?.department || data.user?.department || 'الدعم الفني';
          clientInfo.location = data.user?.location || clientInfo.department || 'فرع متصل';
          broadcastPresence();
          break;
        }

        case 'presence:leave': {
          clientInfo.name = undefined;
          clientInfo.role = undefined;
          clientInfo.department = undefined;
          broadcastPresence();
          break;
        }

        case 'ticket:create': {
          const { issue, author, location } = data;
          if (issue && issue.id) {
            state.issues = [issue, ...(state.issues || []).filter((i) => i.id !== issue.id)];
            state.isSeeded = true;
            saveDatabase();
            // Broadcast to all other clients immediately!
            broadcast(
              {
                type: 'ticket:created',
                issue,
                author: author || clientInfo.name || 'عضو في الفريق',
                location: location || clientInfo.location || 'فرع آخر',
                timestamp: new Date().toISOString(),
              },
              ws
            );
          }
          break;
        }

        case 'ticket:update': {
          const { issue, actor, changeType, details } = data;
          if (issue && issue.id) {
            let found = false;
            state.issues = (state.issues || []).map((i) => {
              if (i.id === issue.id) {
                found = true;
                return { ...i, ...issue };
              }
              return i;
            });
            if (!found) {
              state.issues.unshift(issue);
            }
            state.isSeeded = true;
            saveDatabase();
            broadcast(
              {
                type: 'ticket:updated',
                issue,
                actor: actor || clientInfo.name || 'عضو في الفريق',
                changeType,
                details,
                timestamp: new Date().toISOString(),
              },
              ws
            );
          }
          break;
        }

        case 'ticket:comment': {
          const { issueId, comment, actor } = data;
          state.issues = (state.issues || []).map((i) => {
            if (i.id === issueId) {
              const updated = {
                ...i,
                comments: [...(i.comments || []), comment],
              };
              return updated;
            }
            return i;
          });
          saveDatabase();
          broadcast(
            {
              type: 'ticket:comment_added',
              issueId,
              comment,
              actor: actor || clientInfo.name || 'عضو في الفريق',
            },
            ws
          );
          break;
        }

        case 'cab:create': {
          const { activity, author } = data;
          if (activity && activity.id) {
            state.cabActivities = [activity, ...(state.cabActivities || []).filter((a) => a.id !== activity.id)];
            saveDatabase();
            broadcast(
              {
                type: 'cab:created',
                activity,
                author: author || clientInfo.name || 'عضو في الفريق',
                timestamp: new Date().toISOString(),
              },
              ws
            );
          }
          break;
        }

        case 'cab:update': {
          const { activity, author, details } = data;
          if (activity && activity.id) {
            state.cabActivities = (state.cabActivities || []).map((a) => (a.id === activity.id ? { ...a, ...activity } : a));
            saveDatabase();
            broadcast(
              {
                type: 'cab:updated',
                activity,
                author: author || clientInfo.name || 'عضو في الفريق',
                details,
                timestamp: new Date().toISOString(),
              },
              ws
            );
          }
          break;
        }

        case 'cab:delete': {
          const { activityId, author } = data;
          if (activityId) {
            state.cabActivities = (state.cabActivities || []).filter((a) => a.id !== activityId);
            saveDatabase();
            broadcast(
              {
                type: 'cab:deleted',
                activityId,
                author: author || clientInfo.name || 'مدير النظام',
              },
              ws
            );
          }
          break;
        }

        case 'notifications:clear_all': {
          state.notifications = [];
          saveDatabase();
          broadcast({
            type: 'notifications:cleared',
            actor: data.actor || clientInfo.name || 'عضو في الفريق',
          });
          break;
        }

        case 'notification:clear_single': {
          const targetId = data.id;
          if (targetId) {
            state.notifications = (state.notifications || []).filter((n: any) => n.id !== targetId);
            saveDatabase();
            broadcast({
              type: 'notification:cleared_single',
              id: targetId,
              actor: data.actor || clientInfo.name || 'عضو في الفريق',
            });
          }
          break;
        }

        case 'notification:add': {
          const { notification, actor } = data;
          processAndBroadcastNotification(notification, actor || clientInfo.name || 'عضو في الفريق', ws);
          break;
        }

        case 'ticket:delete': {
          const { issueId, actor } = data;
          if (issueId) {
            state.issues = (state.issues || []).filter((i) => i.id !== issueId);
            if (!state.deletedIssueIds) state.deletedIssueIds = [];
            if (!state.deletedIssueIds.includes(issueId)) state.deletedIssueIds.push(issueId);
            saveDatabase();
            deleteIssuesFromSupabase([issueId]).catch(() => {});
            broadcast(
              {
                type: 'ticket:deleted',
                issueId,
                actor: actor || clientInfo.name || 'مدير النظام',
              },
              ws
            );
          }
          break;
        }

        case 'ticket:bulk_delete': {
          if (!requireWsAdmin()) break;
          const { issueIds, actor } = data;
          if (Array.isArray(issueIds) && issueIds.length > 0) {
            const idsSet = new Set(issueIds);
            state.issues = (state.issues || []).filter((i) => !idsSet.has(i.id));
            if (!state.deletedIssueIds) state.deletedIssueIds = [];
            issueIds.forEach((id: string) => {
              if (!state.deletedIssueIds!.includes(id)) state.deletedIssueIds!.push(id);
            });
            saveDatabase();
            deleteIssuesFromSupabase(issueIds).catch(() => {});
            broadcast(
              {
                type: 'ticket:bulk_deleted',
                issueIds,
                actor: actor || clientInfo.name || 'مدير النظام',
              },
              ws
            );
          }
          break;
        }

        case 'tickets:clear': {
          if (!requireWsAdmin()) break;
          const { actor } = data;
          if (!state.deletedIssueIds) state.deletedIssueIds = [];
          (state.issues || []).forEach((i: any) => {
            if (i?.id && !state.deletedIssueIds!.includes(i.id)) {
              state.deletedIssueIds!.push(i.id);
            }
          });
          state.issues = [];
          state.isSeeded = true;
          saveDatabase();
          broadcast(
            {
              type: 'tickets:cleared',
              actor: actor || clientInfo.name || 'مدير النظام',
            },
            ws
          );
          break;
        }

        case 'system:reset_production': {
          if (!requireWsAdmin()) break;
          const { actor } = data;
          state.issues = [];
          state.deletedIssueIds = [];
          state.cabActivities = [];
          state.notifications = [];
          state.isSeeded = true;
          saveDatabase();
          broadcast(
            {
              type: 'system:reset_production',
              actor: actor || clientInfo.name || 'مدير النظام',
            },
            ws
          );
          broadcast({
            type: 'notifications:cleared',
            actor: actor || clientInfo.name || 'مدير النظام',
          });
          broadcast({
            type: 'state:synced',
            state: sanitizeStateForClient(state),
            actor: actor || clientInfo.name || 'مدير النظام',
          });
          break;
        }

        case 'supabase:config_update': {
          if (!requireWsAdmin()) break;
          const { config } = data;
          if (config) {
            if (config.url) {
              unreachableSupabaseUrls.delete(String(config.url).trim().replace(/\/+$/, ''));
            }
            state.supabaseConfig = config;
            saveDatabase();
            broadcast(
              {
                type: 'supabase:config_updated',
                supabaseConfig: state.supabaseConfig,
              },
              ws
            );
          }
          break;
        }

        case 'team:alert': {
          const { alert, actor } = data;
          processAndBroadcastTeamAlert(alert, actor, ws, clientInfo);
          break;
        }

        case 'system:resync_request': {
          ws.send(
            JSON.stringify({
              type: 'state:synced',
              state: sanitizeStateForClient(state),
              activeUsers: getActiveUsersList(),
              totalConnections: Array.from(connectedClients.values()).filter((c) => c.authenticated).length,
              collisions: getCollisionsMap(),
            })
          );
          break;
        }

        case 'external_vendors:update': {
          if (!requireWsAdmin()) break;
          const { externalVendors, action, vendor } = data;
          if (Array.isArray(externalVendors)) {
            state.externalVendors = externalVendors;
            saveDatabase();
            broadcast({
              type: 'external_vendors:updated',
              externalVendors: state.externalVendors,
              action,
              vendor,
            }, ws);
          }
          break;
        }

        case 'sla_settings:update': {
          if (!requireWsAdmin()) break;
          const { slaSettings } = data;
          if (slaSettings) {
            state.slaSettings = slaSettings;
            saveDatabase();
            broadcast({
              type: 'sla_settings:updated',
              slaSettings: state.slaSettings,
            }, ws);
          }
          break;
        }

        case 'ticket:focus': {
          const { ticketId, action, user } = data;
          if (ticketId) {
            activeTicketViews.set(ws, {
              ticketId,
              userId: user?.id || clientInfo.id,
              userName: user?.name || clientInfo.name || 'موظف في الفريق',
              userRole: user?.role || clientInfo.role || 'Agent',
              userAvatar: user?.avatar || 'م',
              action: action || 'viewing',
              timestamp: Date.now(),
            });
            broadcastCollisions();
          }
          break;
        }

        case 'ticket:blur': {
          activeTicketViews.delete(ws);
          broadcastCollisions();
          break;
        }

        default:
          break;
      }
    } catch (err) {
      console.error('[WS] Message processing error:', err);
    }
  });

  ws.on('close', () => {
    connectedClients.delete(ws);
    activeTicketViews.delete(ws);
    broadcastPresence();
    broadcastCollisions();
  });

  ws.on('error', (err) => {
    console.error('[WS] Connection error:', err);
    connectedClients.delete(ws);
    activeTicketViews.delete(ws);
    broadcastPresence();
    broadcastCollisions();
  });
});

// Heartbeat interval to clean up stale connections
setInterval(() => {
  const now = Date.now();
  for (const [ws, info] of connectedClients) {
    if (now - info.lastPing > 60000) {
      ws.terminate();
      connectedClients.delete(ws);
    }
  }
}, 30000);

// Automatic Scheduled Reports Runner (runs every 60s when SMTP, Telegram, or ntfy is configured)
let isRunningReportScheduler = false;
setInterval(async () => {
  if (isRunningReportScheduler || !isAnyReportDeliveryConfigured()) return;
  const activeSchedules = (state.scheduledReports || []).filter((s: any) => s && s.status === 'active' && s.nextRun);
  if (activeSchedules.length === 0) return;

  isRunningReportScheduler = true;
  try {
    const nowMs = Date.now();
    let changed = false;
    for (const sched of activeSchedules) {
      const nextMs = new Date(sched.nextRun).getTime();
      if (!isNaN(nextMs) && nextMs <= nowMs) {
        try {
          const result = await buildAndSendScheduledReport(sched);
          if (result.ok) {
            sched.lastRun = new Date().toISOString();
            sched.nextRun = computeNextRunIso(sched);
            changed = true;
            console.log(`[ScheduledReports] Automatically sent "${sched.title}"`);
          }
        } catch (err: any) {
          console.warn(`[ScheduledReports] Send warning for "${sched.title}":`, err?.message || err);
        }
      }
    }
    if (changed) {
      saveDatabase();
      pushSystemStoreToSupabase('scheduled_reports', state.scheduledReports).catch(() => {});
    }
  } finally {
    isRunningReportScheduler = false;
  }
}, 60000);

// Automatic Stale Ticket Radar (alerts team once per day per ticket open 3+ days without comments)
const runStaleTicketAlerts = (opts?: {
  thresholdDays?: number;
  ticketId?: string;
  forceManualSingle?: boolean;
  actor?: string;
}) => {
  const thresholdDays = Math.max(1, Math.min(30, Number(opts?.thresholdDays) || 2));
  const todayKey = new Date().toISOString().slice(0, 10);
  const allStale = getStaleTickets(state.issues || [], thresholdDays);
  const targets = opts?.ticketId
    ? allStale.filter((s) => String(s.issue.id) === String(opts.ticketId))
    : allStale;

  const existingIds = new Set((state.notifications || []).map((n: any) => String(n?.id || '')));
  let notifiedCount = 0;

  for (const item of targets.slice(0, 10)) {
    const alertId = opts?.forceManualSingle
      ? `stale-${item.issue.id}-${todayKey}-${Date.now()}`
      : `stale-${item.issue.id}-${todayKey}`;

    if (!opts?.forceManualSingle && existingIds.has(alertId)) {
      continue;
    }

    const ownerText = item.issue.owner ? ` | المسؤول: ${item.issue.owner}` : ' | غير مسندة';
    processAndBroadcastTeamAlert(
      {
        id: alertId,
        title: `متابعة مطلوبة: تذكرة #${item.issue.id} (${formatIdleDaysAr(item.idleDays)} بدون تعليق)`,
        desc: `${item.issue.client} — ${item.labelAr}${ownerText}. يرجى إضافة تحديث أو مراجعة الحالة.`,
        type: item.severity === 'danger' ? 'danger' : 'warning',
        ticketId: item.issue.id,
      },
      opts?.actor || 'نظام المتابعة الذكي'
    );
    existingIds.add(alertId);
    notifiedCount += 1;
  }

  return { totalStale: allStale.length, notifiedCount };
};

app.post('/api/stale-tickets/notify', requireAuth, (req, res) => {
  const authUser = (req as any).authUser as AuthSessionPayload;
  const thresholdDays = Number(req.body?.thresholdDays) || 2;
  const ticketId = req.body?.ticketId ? String(req.body.ticketId).trim() : undefined;

  const matchedUser = (state.users || []).find((u: any) => String(u.id) === String(authUser?.userId));
  const actorName = matchedUser?.name || authUser?.username || 'فريق العمل';

  const result = runStaleTicketAlerts({
    thresholdDays,
    ticketId,
    forceManualSingle: Boolean(ticketId),
    actor: actorName,
  });

  res.json({
    status: 'ok',
    ...result,
  });
});

// Check stale tickets shortly after server boot, then every 15 minutes
setTimeout(() => {
  try {
    const res = runStaleTicketAlerts({ thresholdDays: 2 });
    if (res.notifiedCount > 0) {
      console.log(`[StaleTickets] Sent ${res.notifiedCount} team reminder(s) for tickets idle 2+ days.`);
    }
  } catch (err: any) {
    console.warn('[StaleTickets] Initial check warning:', err?.message || err);
  }
}, 15000);

setInterval(() => {
  try {
    runStaleTicketAlerts({ thresholdDays: 2 });
  } catch (err: any) {
    console.warn('[StaleTickets] Periodic check warning:', err?.message || err);
  }
}, 15 * 60 * 1000);

// Setup frontend serving (Vite in development, static in production)
async function startServer() {
  app.use('/api', (_req, res) => {
    res.status(404).json({ status: 'error', error: 'API route not found' });
  });

  const isProduction = process.env.NODE_ENV === 'production';

  if (!isProduction) {
    // Serve a clean WebSocket-free @vite/client shim since HMR is disabled,
    // preventing failing ws://...:24678 connections and console errors in preview iframes.
    app.get('/@vite/client', (_req, res) => {
      res.type('application/javascript');
      res.send(`
export class ErrorOverlay {}
export const createHotContext = () => ({
  data: {},
  accept() {},
  acceptExports() {},
  dispose() {},
  prune() {},
  decline() {},
  invalidate() {},
  on() {},
  off() {},
  send() {},
});
export const injectQuery = (url) => url;
export const updateStyle = (id, content) => {
  if (typeof document === 'undefined') return;
  let style = document.querySelector('style[data-vite-dev-id="' + id + '"]');
  if (!style) {
    style = document.createElement('style');
    style.setAttribute('data-vite-dev-id', id);
    document.head.appendChild(style);
  }
  style.textContent = content;
};
export const removeStyle = (id) => {
  if (typeof document === 'undefined') return;
  const style = document.querySelector('style[data-vite-dev-id="' + id + '"]');
  if (style) style.remove();
};
`);
    });
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false, ws: false },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  server.listen(Number(PORT), '0.0.0.0', () => {
    console.log(`🚀 [Full-Stack Server] Real-Time Cloud Server running on http://0.0.0.0:${PORT}`);
    console.log(`📡 [Real-Time] Multi-region WebSockets active at ws://localhost:${PORT}/ws`);
    // Run Supabase initial sync in background so port 3000 is immediately ready on cold start
    syncWithSupabase(true).catch((err) => {
      console.warn('[Startup] Supabase initial sync warning:', err);
    });
    // Silently reconnect previously linked WhatsApp QR session if creds exist
    whatsappBridge.restoreSessionOnBoot();
  });
}

startServer().catch((err) => {
  console.error('[Server] Fatal startup error:', err);
});

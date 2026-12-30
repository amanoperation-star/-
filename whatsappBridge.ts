import fs from 'fs';
import path from 'path';
import pino from 'pino';
import QRCode from 'qrcode';
import makeWASocket, {
  Browsers,
  DisconnectReason,
  fetchLatestBaileysVersion,
  useMultiFileAuthState,
} from '@whiskeysockets/baileys';
import type { WASocket } from '@whiskeysockets/baileys';

export type WhatsAppLinkStatus =
  | 'disconnected'
  | 'connecting'
  | 'qr'
  | 'connected'
  | 'error';

export interface WhatsAppPublicState {
  status: WhatsAppLinkStatus;
  qrDataUrl: string | null;
  phone: string;
  name: string;
  lastError: string;
  lastConnectedAt: string | null;
  hasSavedSession: boolean;
}

export interface WhatsAppGroupInfo {
  id: string;
  name: string;
  participantsCount: number;
}

export const isValidWhatsAppGroupJid = (raw: unknown): boolean =>
  typeof raw === 'string' && /^[\d-]+@g\.us$/.test(raw.trim());

const AUTH_DIR = path.join(process.cwd(), 'data', 'whatsapp_auth');
const CREDS_FILE = path.join(AUTH_DIR, 'creds.json');
const silentLogger = pino({ level: 'silent' });

export const normalizeWhatsAppPhone = (raw: unknown): string => {
  let digits = String(raw || '').replace(/[^\d]/g, '');
  // Auto-normalize Egyptian local mobile numbers (e.g. 01012345678 -> 201012345678)
  if (/^01[0125]\d{8}$/.test(digits)) {
    digits = `20${digits.slice(1)}`;
  }
  return /^\d{8,15}$/.test(digits) ? digits : '';
};

const extractPhoneFromJid = (jid?: string | null): string => {
  if (!jid) return '';
  const userPart = jid.split('@')[0] || '';
  return userPart.split(':')[0].replace(/[^\d]/g, '');
};

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

class WhatsAppBridgeManager {
  private sock: WASocket | null = null;
  private status: WhatsAppLinkStatus = 'disconnected';
  private qrDataUrl: string | null = null;
  private phone = '';
  private name = '';
  private lastError = '';
  private lastConnectedAt: string | null = null;
  private intentionalDisconnect = false;
  private startingPromise: Promise<void> | null = null;
  private reconnectTimer: NodeJS.Timeout | null = null;
  private reconnectAttempts = 0;

  private hasSavedAuth(): boolean {
    try {
      return fs.existsSync(CREDS_FILE);
    } catch {
      return false;
    }
  }

  private clearAuthDir(): void {
    try {
      fs.rmSync(AUTH_DIR, { recursive: true, force: true });
    } catch {}
  }

  private clearReconnectTimer(): void {
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
  }

  getStatus(): WhatsAppPublicState {
    return {
      status: this.status,
      qrDataUrl: this.status === 'qr' ? this.qrDataUrl : null,
      phone: this.phone,
      name: this.name,
      lastError: this.lastError,
      lastConnectedAt: this.lastConnectedAt,
      hasSavedSession: this.hasSavedAuth(),
    };
  }

  isConnected(): boolean {
    return this.status === 'connected' && this.sock !== null;
  }

  private async createSocket(): Promise<void> {
    this.clearReconnectTimer();
    this.intentionalDisconnect = false;
    this.lastError = '';
    this.status = 'connecting';
    this.qrDataUrl = null;

    fs.mkdirSync(AUTH_DIR, { recursive: true });
    const { state, saveCreds } = await useMultiFileAuthState(AUTH_DIR);

    let waVersion: [number, number, number] | undefined;
    try {
      const latest = await Promise.race([
        fetchLatestBaileysVersion(),
        new Promise<null>((resolve) => setTimeout(() => resolve(null), 5000)),
      ]);
      if (latest && Array.isArray(latest.version)) {
        waVersion = latest.version;
      }
    } catch {}

    // Close previous socket safely if any
    if (this.sock) {
      try {
        this.sock.ev.removeAllListeners('connection.update');
        this.sock.ev.removeAllListeners('creds.update');
        this.sock.end(undefined);
      } catch {}
      this.sock = null;
    }

    const sock = makeWASocket({
      ...(waVersion ? { version: waVersion } : {}),
      logger: silentLogger,
      auth: state,
      printQRInTerminal: false,
      browser: Browsers.ubuntu('Chrome'),
      markOnlineOnConnect: false,
      connectTimeoutMs: 25000,
      defaultQueryTimeoutMs: 25000,
      syncFullHistory: false,
    });

    this.sock = sock;

    sock.ev.on('creds.update', async () => {
      try {
        await saveCreds();
      } catch {}
    });

    sock.ev.on('connection.update', async (update) => {
      if (this.sock !== sock) return;
      const { connection, lastDisconnect, qr } = update;

      if (qr) {
        try {
          const dataUrl = await QRCode.toDataURL(qr, {
            width: 300,
            margin: 2,
            color: {
              dark: '#0f172a',
              light: '#ffffff',
            },
          });
          this.qrDataUrl = dataUrl;
          this.status = 'qr';
          this.lastError = '';
        } catch {
          this.lastError = 'تعذر توليد صورة كود QR.';
        }
      }

      if (connection === 'open') {
        this.status = 'connected';
        this.qrDataUrl = null;
        this.lastError = '';
        this.reconnectAttempts = 0;
        this.phone = extractPhoneFromJid(sock.user?.id);
        this.name = String(sock.user?.name || '').trim();
        this.lastConnectedAt = new Date().toISOString();
        console.log('[WhatsAppBridge] Connected successfully.');
      }

      if (connection === 'close') {
        const statusCode = (lastDisconnect?.error as any)?.output?.statusCode;
        const loggedOut = statusCode === DisconnectReason.loggedOut;
        this.sock = null;
        this.qrDataUrl = null;

        if (this.intentionalDisconnect) {
          this.status = 'disconnected';
          this.phone = '';
          this.name = '';
          this.lastError = '';
          return;
        }

        if (loggedOut) {
          this.clearAuthDir();
          this.status = 'disconnected';
          this.phone = '';
          this.name = '';
          this.lastError = 'تم فصل الواتساب من الموبايل. اضغط إظهار كود QR للربط مرة أخرى.';
          return;
        }

        if (this.reconnectAttempts < 6) {
          this.reconnectAttempts += 1;
          const delayMs = Math.min(2500 * this.reconnectAttempts, 12000);
          this.status = 'connecting';
          this.reconnectTimer = setTimeout(() => {
            if (!this.intentionalDisconnect && !this.sock) {
              this.createSocket().catch((err: any) => {
                this.status = 'error';
                this.lastError = err?.message || 'تعذر إعادة الاتصال بواتساب.';
              });
            }
          }, delayMs);
        } else {
          this.status = 'error';
          this.lastError = 'تعذر الاتصال بخادم واتساب حالياً. حاول الضغط على «إظهار كود QR» مجدداً.';
        }
      }
    });
  }

  async startPairing(): Promise<WhatsAppPublicState> {
    if (this.isConnected()) {
      return this.getStatus();
    }
    if (this.status === 'qr' && this.qrDataUrl) {
      return this.getStatus();
    }
    if (!this.startingPromise) {
      this.reconnectAttempts = 0;
      this.startingPromise = this.createSocket()
        .catch((err: any) => {
          this.status = 'error';
          this.lastError = err?.message || 'تعذر بدء ربط الواتساب.';
        })
        .finally(() => {
          this.startingPromise = null;
        });
    }
    await this.startingPromise;

    // Wait briefly so the initial QR code is often returned on the very first response
    const deadline = Date.now() + 8000;
    while (
      Date.now() < deadline &&
      this.status === 'connecting' &&
      !this.qrDataUrl
    ) {
      await wait(250);
    }
    return this.getStatus();
  }

  restoreSessionOnBoot(): void {
    if (!this.hasSavedAuth()) return;
    if (this.sock || this.startingPromise) return;
    console.log('[WhatsAppBridge] Restoring saved WhatsApp session...');
    this.startingPromise = this.createSocket()
      .catch(() => {
        this.status = 'disconnected';
      })
      .finally(() => {
        this.startingPromise = null;
      });
  }

  async disconnectAndLogout(): Promise<WhatsAppPublicState> {
    this.intentionalDisconnect = true;
    this.clearReconnectTimer();
    const currentSock = this.sock;
    this.sock = null;
    if (currentSock) {
      try {
        await Promise.race([
          currentSock.logout(),
          wait(2500),
        ]);
      } catch {}
      try {
        currentSock.ev.removeAllListeners('connection.update');
        currentSock.ev.removeAllListeners('creds.update');
        currentSock.end(undefined);
      } catch {}
    }
    this.clearAuthDir();
    this.status = 'disconnected';
    this.qrDataUrl = null;
    this.phone = '';
    this.name = '';
    this.lastError = '';
    this.lastConnectedAt = null;
    this.reconnectAttempts = 0;
    return this.getStatus();
  }

  private async resolveTargetJid(rawPhone: string): Promise<{ cleanPhone: string; targetJid: string }> {
    if (!this.isConnected() || !this.sock) {
      throw new Error('الواتساب غير مربوط حالياً. امسح كود QR أولاً للربط.');
    }
    const cleanPhone = normalizeWhatsAppPhone(rawPhone);
    if (!cleanPhone) {
      throw new Error(`رقم موبايل غير صالح (${rawPhone || 'فارغ'}). أدخل الرقم مع كود الدولة مثل 201012345678.`);
    }

    const fallbackJid = `${cleanPhone}@s.whatsapp.net`;
    let targetJid = fallbackJid;
    try {
      const check = await this.sock.onWhatsApp(cleanPhone);
      if (Array.isArray(check) && check.length > 0 && check[0]?.exists && check[0]?.jid) {
        targetJid = check[0].jid;
      }
    } catch {}
    return { cleanPhone, targetJid };
  }

  async sendTextToPhone(
    rawPhone: string,
    text: string,
    attachment?: {
      buffer: Buffer;
      fileName: string;
      mimetype: string;
      caption?: string;
    }
  ): Promise<string> {
    const { cleanPhone, targetJid } = await this.resolveTargetJid(rawPhone);
    if (!this.sock) {
      throw new Error('الواتساب غير مربوط حالياً. امسح كود QR أولاً للربط.');
    }

    await this.sock.sendMessage(targetJid, {
      text: String(text || '').slice(0, 4000),
    });

    if (attachment && Buffer.isBuffer(attachment.buffer) && attachment.buffer.length > 0) {
      await wait(450);
      await this.sock.sendMessage(targetJid, {
        document: attachment.buffer,
        mimetype: attachment.mimetype,
        fileName: attachment.fileName,
        caption: attachment.caption ? String(attachment.caption).slice(0, 1000) : undefined,
      });
    }

    return cleanPhone;
  }

  async sendToMany(
    recipients: Array<{ label?: string; phone: string }>,
    text: string,
    attachment?: {
      buffer: Buffer;
      fileName: string;
      mimetype: string;
      caption?: string;
    }
  ): Promise<{ sentCount: number; total: number; errors: string[] }> {
    if (!this.isConnected()) {
      throw new Error('الواتساب غير مربوط حالياً. امسح كود QR أولاً.');
    }
    const validTargets = recipients
      .map((r) => ({
        label: String(r?.label || '').trim(),
        phone: normalizeWhatsAppPhone(r?.phone),
      }))
      .filter((r) => Boolean(r.phone));

    // Fall back to linked WhatsApp self number if user didn't add extra recipients
    if (validTargets.length === 0 && this.phone) {
      validTargets.push({ label: 'رقمي المربوط', phone: this.phone });
    }

    if (validTargets.length === 0) {
      throw new Error('أضف رقم موبايل واحد على الأقل لاستلام التقرير.');
    }

    let sentCount = 0;
    const errors: string[] = [];
    for (let i = 0; i < validTargets.length; i++) {
      const t = validTargets[i];
      try {
        await this.sendTextToPhone(t.phone, text, attachment);
        sentCount += 1;
        if (i < validTargets.length - 1) {
          await wait(700);
        }
      } catch (err: any) {
        const display = t.label ? `${t.label} (${t.phone})` : t.phone;
        errors.push(`${display}: ${err?.message || 'فشل الإرسال'}`);
      }
    }

    if (sentCount === 0) {
      throw new Error(errors.join(' | ') || 'فشل إرسال الرسالة عبر واتساب.');
    }
    return { sentCount, total: validTargets.length, errors };
  }

  async listGroups(): Promise<WhatsAppGroupInfo[]> {
    if (!this.isConnected() || !this.sock) {
      throw new Error('الواتساب غير مربوط حالياً. امسح كود QR أولاً لجلب الجروبات.');
    }
    const raw = await this.sock.groupFetchAllParticipating();
    const groups: WhatsAppGroupInfo[] = Object.values(raw || {})
      .filter((g: any) => g && isValidWhatsAppGroupJid(g.id))
      .map((g: any) => ({
        id: String(g.id).trim(),
        name: String(g.subject || 'جروب بدون اسم').trim(),
        participantsCount: Array.isArray(g.participants) ? g.participants.length : 0,
      }))
      .sort((a, b) => a.name.localeCompare(b.name, 'ar'));
    return groups;
  }

  async sendTextToGroup(
    rawGroupJid: string,
    text: string,
    attachment?: {
      buffer: Buffer;
      fileName: string;
      mimetype: string;
      caption?: string;
    }
  ): Promise<string> {
    if (!this.isConnected() || !this.sock) {
      throw new Error('الواتساب غير مربوط حالياً. امسح كود QR أولاً.');
    }
    const groupJid = String(rawGroupJid || '').trim();
    if (!isValidWhatsAppGroupJid(groupJid)) {
      throw new Error(`معرّف جروب واتساب غير صالح (${groupJid || 'فارغ'}).`);
    }

    await this.sock.sendMessage(groupJid, {
      text: String(text || '').slice(0, 4000),
    });

    if (attachment && Buffer.isBuffer(attachment.buffer) && attachment.buffer.length > 0) {
      await wait(450);
      await this.sock.sendMessage(groupJid, {
        document: attachment.buffer,
        mimetype: attachment.mimetype,
        fileName: attachment.fileName,
        caption: attachment.caption ? String(attachment.caption).slice(0, 1000) : undefined,
      });
    }

    return groupJid;
  }

  async sendToGroupsAndPhones(
    targets: {
      phones?: Array<{ label?: string; phone: string }>;
      groups?: Array<{ id: string; name?: string }>;
    },
    text: string,
    attachment?: {
      buffer: Buffer;
      fileName: string;
      mimetype: string;
      caption?: string;
    }
  ): Promise<{
    sentCount: number;
    phonesSent: number;
    groupsSent: number;
    total: number;
    errors: string[];
  }> {
    if (!this.isConnected()) {
      throw new Error('الواتساب غير مربوط حالياً. امسح كود QR أولاً.');
    }

    const phoneSeen = new Set<string>();
    const validPhones = (targets.phones || [])
      .map((r) => ({
        label: String(r?.label || '').trim(),
        phone: normalizeWhatsAppPhone(r?.phone),
      }))
      .filter((r) => {
        if (!r.phone || phoneSeen.has(r.phone)) return false;
        phoneSeen.add(r.phone);
        return true;
      });

    const groupSeen = new Set<string>();
    const validGroups = (targets.groups || [])
      .map((g) => ({
        id: String(g?.id || '').trim(),
        name: String(g?.name || '').trim(),
      }))
      .filter((g) => {
        if (!isValidWhatsAppGroupJid(g.id) || groupSeen.has(g.id)) return false;
        groupSeen.add(g.id);
        return true;
      });

    if (validPhones.length === 0 && validGroups.length === 0 && this.phone) {
      validPhones.push({ label: 'رقمي المربوط', phone: this.phone });
    }

    const total = validPhones.length + validGroups.length;
    if (total === 0) {
      throw new Error('اختر رقم موبايل أو جروب واتساب واحد على الأقل.');
    }

    let phonesSent = 0;
    let groupsSent = 0;
    const errors: string[] = [];

    for (let i = 0; i < validPhones.length; i++) {
      const p = validPhones[i];
      try {
        await this.sendTextToPhone(p.phone, text, attachment);
        phonesSent += 1;
        await wait(550);
      } catch (err: any) {
        const display = p.label ? `${p.label} (${p.phone})` : p.phone;
        errors.push(`${display}: ${err?.message || 'فشل الإرسال'}`);
      }
    }

    for (let i = 0; i < validGroups.length; i++) {
      const g = validGroups[i];
      try {
        await this.sendTextToGroup(g.id, text, attachment);
        groupsSent += 1;
        if (i < validGroups.length - 1) {
          await wait(600);
        }
      } catch (err: any) {
        const display = g.name ? `جروب ${g.name}` : g.id;
        errors.push(`${display}: ${err?.message || 'فشل الإرسال'}`);
      }
    }

    const sentCount = phonesSent + groupsSent;
    if (sentCount === 0) {
      throw new Error(errors.join(' | ') || 'فشل الإرسال للأرقام والجروبات المحددة.');
    }
    return { sentCount, phonesSent, groupsSent, total, errors };
  }
}

export const whatsappBridge = new WhatsAppBridgeManager();

import { CrisisIncident } from '../types';

export const INITIAL_CRISIS_INCIDENTS: CrisisIncident[] = [
  {
    id: 'CRISIS-2026-001',
    sender: 'Tech-IM \\ Severity 3 Yellow \\ Green.',
    systemAffected: 'E-Payment',
    startTime: '10/12/2026 03:10 AM',
    closureTime: '10/12/2026 03:40 AM',
    impact: 'Middle Egypt Electricity Prepaid.',
    description: 'Customers are facing issues while trying to recharge their Electricity cards.',
    rootCause: 'Due to an issue from biller side.',
    owner: 'Sahl',
    status: 'Closed',
    createdAt: '2026-12-10T03:40:00.000Z',
    updatedAt: '2026-12-10T03:40:00.000Z',
    createdBy: 'النظام',
  },
];

export const formatCrisisIncidentText = (incident: Partial<CrisisIncident>): string => {
  const withTrailingDot = (val?: string) => {
    const trimmed = (val || '').trim();
    if (!trimmed) return '';
    return trimmed.endsWith('.') ? trimmed : `${trimmed}.`;
  };

  const lines = [
    `Sender: ${withTrailingDot(incident.sender)}`,
    `System Affected: ${withTrailingDot(incident.systemAffected)}`,
    `Start Time: ${withTrailingDot(incident.startTime)}`,
    `Closure Time: ${withTrailingDot(incident.closureTime)}`,
    `Impact: ${withTrailingDot(incident.impact)}`,
    `Description: ${withTrailingDot(incident.description)}`,
    `Root cause: ${withTrailingDot(incident.rootCause)}`,
    `Owner: ${withTrailingDot(incident.owner)}`,
    `Status: ${withTrailingDot(incident.status)}`,
  ];

  return lines.join('\n');
};

/**
 * Parses pasted raw or OCR-extracted Crisis Management text (including wrapped multi-line fields)
 * into structured CrisisIncident fields.
 */
export const parseCrisisText = (rawText: string): Partial<CrisisIncident> => {
  const result: Partial<CrisisIncident> = {
    sender: '',
    systemAffected: '',
    startTime: '',
    closureTime: '',
    impact: '',
    description: '',
    rootCause: '',
    owner: '',
    status: '',
  };

  if (!rawText || !rawText.trim()) return result;

  // Normalize text and ensure headers start on their own line (helpful for OCR outputs)
  const normalizedRaw = rawText
    .replace(/\r\n/g, '\n')
    .replace(
      /(?!^)\s+((?:sender|system\s*affected|start\s*time|closure\s*time|close\s*time|end\s*time|impact|description|root\s*cause|owner|status)\s*[:;])/gi,
      '\n$1'
    );

  const keyMap: Array<{ key: keyof CrisisIncident; patterns: RegExp }> = [
    { key: 'sender', patterns: /^sender\s*[:;]\s*(.*)$/i },
    { key: 'systemAffected', patterns: /^system\s*affected\s*[:;]\s*(.*)$/i },
    { key: 'startTime', patterns: /^start\s*time\s*[:;]\s*(.*)$/i },
    { key: 'closureTime', patterns: /^(?:closure|close|end)\s*time\s*[:;]\s*(.*)$/i },
    { key: 'impact', patterns: /^impact\s*[:;]\s*(.*)$/i },
    { key: 'description', patterns: /^description\s*[:;]\s*(.*)$/i },
    { key: 'rootCause', patterns: /^root\s*cause\s*[:;]\s*(.*)$/i },
    { key: 'owner', patterns: /^owner\s*[:;]\s*(.*)$/i },
    { key: 'status', patterns: /^status\s*[:;]\s*(.*)$/i },
  ];

  const lines = normalizedRaw.split('\n');
  let activeKey: keyof CrisisIncident | null = null;

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) continue;

    let matchedKey = false;
    for (const entry of keyMap) {
      const m = line.match(entry.patterns);
      if (m) {
        activeKey = entry.key;
        const val = (m[1] || '').trim();
        result[activeKey] = val as any;
        matchedKey = true;
        break;
      }
    }

    if (!matchedKey && activeKey) {
      const existing = String(result[activeKey] || '').trim();
      result[activeKey] = (existing ? `${existing} ${line}` : line) as any;
    }
  }

  const cleanSingleToken = (val?: string) => (val || '').trim().replace(/[.:,;]+$/, '').trim();
  if (result.sender) {
    result.sender = result.sender
      .replace(/[,;]+$/, '.')
      .replace(/\s+/g, ' ')
      .trim();
  }
  if (result.systemAffected) result.systemAffected = cleanSingleToken(result.systemAffected);
  if (result.startTime) result.startTime = cleanSingleToken(result.startTime);
  if (result.closureTime) result.closureTime = cleanSingleToken(result.closureTime);
  if (result.owner) result.owner = cleanSingleToken(result.owner);
  if (result.status) result.status = cleanSingleToken(result.status);
  if (result.description) result.description = result.description.replace(/\s+/g, ' ').trim();
  if (result.rootCause) result.rootCause = result.rootCause.replace(/\s+/g, ' ').trim();
  if (result.impact) result.impact = result.impact.replace(/\s+/g, ' ').trim();

  return result;
};

const upscaleImageForOcr = (dataUrl: string): Promise<string> =>
  new Promise((resolve) => {
    if (typeof Image === 'undefined' || typeof document === 'undefined') {
      resolve(dataUrl);
      return;
    }
    const img = new Image();
    img.onload = () => {
      try {
        const scale = img.width > 0 && img.width < 1200 ? Math.min(3, Math.ceil(1200 / img.width)) : 1;
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, img.width * scale);
        canvas.height = Math.max(1, img.height * scale);
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(dataUrl);
          return;
        }
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL('image/png'));
      } catch {
        resolve(dataUrl);
      }
    };
    img.onerror = () => resolve(dataUrl);
    img.src = dataUrl;
  });

/**
 * Pure client-side OCR extractor using Tesseract.js.
 * Works even on static hosting (GitHub Pages / CDN / offline) where POST /api/* returns 405/404.
 */
export const extractCrisisFromImageLocally = async (dataUrl: string): Promise<Partial<CrisisIncident> | null> => {
  const preparedUrl = await upscaleImageForOcr(dataUrl);
  const tesseractModule: any = await import('tesseract.js');
  const recognizeFn = tesseractModule?.recognize || tesseractModule?.default?.recognize;
  if (typeof recognizeFn !== 'function') {
    throw new Error('Browser OCR engine failed to initialize.');
  }

  const countFilled = (parsed: Partial<CrisisIncident>) =>
    ['sender', 'systemAffected', 'startTime', 'closureTime', 'impact', 'description', 'rootCause', 'owner', 'status'].filter(
      (k) => Boolean(String((parsed as any)[k] || '').trim())
    ).length;

  const engRes = await recognizeFn(preparedUrl, 'eng');
  const engText = String(engRes?.data?.text || '');
  let parsed = parseCrisisText(engText);

  if (countFilled(parsed) < 2) {
    try {
      const multiRes = await recognizeFn(preparedUrl, 'eng+ara');
      const multiText = String(multiRes?.data?.text || '');
      const multiParsed = parseCrisisText(multiText);
      if (countFilled(multiParsed) > countFilled(parsed)) {
        parsed = multiParsed;
      }
    } catch {
      // ignore if ara traineddata fails to fetch offline
    }
  }

  return countFilled(parsed) > 0 ? parsed : null;
};

/**
 * Parses date strings like "10/12/2026 03:10 AM" (DD/MM/YYYY hh:mm AM/PM)
 * and returns readable duration like "30 دقيقة" or "30 min".
 */
export const computeCrisisDuration = (startTime: string, closureTime: string, isEn = false): string | null => {
  if (!startTime || !closureTime) return null;

  const parseDateTime = (str: string): number | null => {
    const clean = str.trim().replace(/\.+$/, '');
    const m = clean.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{2,4})\s+(\d{1,2}):(\d{2})(?:\s*(AM|PM))?$/i);
    if (!m) {
      const parsed = Date.parse(clean);
      return Number.isNaN(parsed) ? null : parsed;
    }
    const day = Number(m[1]);
    const month = Number(m[2]) - 1;
    let year = Number(m[3]);
    if (year < 100) year += 2000;
    let hour = Number(m[4]);
    const minute = Number(m[5]);
    const ampm = m[6]?.toUpperCase();
    if (ampm === 'PM' && hour < 12) hour += 12;
    if (ampm === 'AM' && hour === 12) hour = 0;

    const dt = new Date(year, month, day, hour, minute, 0, 0);
    return Number.isNaN(dt.getTime()) ? null : dt.getTime();
  };

  const s = parseDateTime(startTime);
  const c = parseDateTime(closureTime);
  if (s === null || c === null || c < s) return null;

  const diffMins = Math.round((c - s) / 60000);
  if (diffMins < 60) {
    return isEn ? `${diffMins} min` : `${diffMins} دقيقة`;
  }
  const hrs = Math.floor(diffMins / 60);
  const mins = diffMins % 60;
  if (mins === 0) return isEn ? `${hrs}h` : `${hrs} ساعة`;
  return isEn ? `${hrs}h ${mins}m` : `${hrs} ساعة و ${mins} دقيقة`;
};

export const isCrisisClosedStatus = (status?: string): boolean => {
  const lower = (status || '').trim().toLowerCase();
  return lower === 'closed' || lower === 'resolved';
};

export const formatCurrentCrisisDateTime = (date = new Date()): string => {
  const dd = String(date.getDate()).padStart(2, '0');
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const yyyy = date.getFullYear();
  const h24 = date.getHours();
  const ampm = h24 >= 12 ? 'PM' : 'AM';
  const h12 = String(h24 % 12 || 12).padStart(2, '0');
  const min = String(date.getMinutes()).padStart(2, '0');
  return `${dd}/${mm}/${yyyy} ${h12}:${min} ${ampm}`;
};

export const toDateTimeLocalInput = (displayStr?: string): string => {
  const raw = (displayStr || '').trim().replace(/\.+$/, '');
  if (!raw) return '';
  if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(raw)) return raw.slice(0, 16);
  const m = raw.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{2,4})\s+(\d{1,2}):(\d{2})(?:\s*(AM|PM))?$/i);
  if (!m) return '';
  const dd = m[1].padStart(2, '0');
  const mm = m[2].padStart(2, '0');
  let yyyy = m[3];
  if (yyyy.length === 2) yyyy = `20${yyyy}`;
  let hh = Number(m[4]);
  const min = m[5].padStart(2, '0');
  const ampm = m[6]?.toUpperCase();
  if (ampm === 'PM' && hh < 12) hh += 12;
  if (ampm === 'AM' && hh === 12) hh = 0;
  return `${yyyy}-${mm}-${dd}T${String(hh).padStart(2, '0')}:${min}`;
};

export const fromDateTimeLocalInput = (localVal: string): string => {
  if (!localVal) return '';
  const [datePart, timePart] = localVal.split('T');
  if (!datePart || !timePart) return '';
  const [yyyy, mm, dd] = datePart.split('-');
  const [hStr, minStr] = timePart.split(':');
  const h24 = Number(hStr);
  const ampm = h24 >= 12 ? 'PM' : 'AM';
  const h12 = String(h24 % 12 || 12).padStart(2, '0');
  return `${dd}/${mm}/${yyyy} ${h12}:${minStr} ${ampm}`;
};

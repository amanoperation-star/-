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
 * Parses pasted raw Crisis Management text (including wrapped multi-line fields)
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

  const keyMap: Array<{ key: keyof CrisisIncident; patterns: RegExp }> = [
    { key: 'sender', patterns: /^sender\s*:\s*(.*)$/i },
    { key: 'systemAffected', patterns: /^system\s*affected\s*:\s*(.*)$/i },
    { key: 'startTime', patterns: /^start\s*time\s*:\s*(.*)$/i },
    { key: 'closureTime', patterns: /^(?:closure|close|end)\s*time\s*:\s*(.*)$/i },
    { key: 'impact', patterns: /^impact\s*:\s*(.*)$/i },
    { key: 'description', patterns: /^description\s*:\s*(.*)$/i },
    { key: 'rootCause', patterns: /^root\s*cause\s*:\s*(.*)$/i },
    { key: 'owner', patterns: /^owner\s*:\s*(.*)$/i },
    { key: 'status', patterns: /^status\s*:\s*(.*)$/i },
  ];

  const lines = rawText.replace(/\r\n/g, '\n').split('\n');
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

  const cleanSingleToken = (val?: string) => (val || '').trim().replace(/\.+$/, '').trim();
  if (result.systemAffected) result.systemAffected = cleanSingleToken(result.systemAffected);
  if (result.startTime) result.startTime = cleanSingleToken(result.startTime);
  if (result.closureTime) result.closureTime = cleanSingleToken(result.closureTime);
  if (result.owner) result.owner = cleanSingleToken(result.owner);
  if (result.status) result.status = cleanSingleToken(result.status);

  return result;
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

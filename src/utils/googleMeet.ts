import { initializeApp, getApps, getApp } from 'firebase/app';
import {
  getAuth,
  signInWithPopup,
  GoogleAuthProvider,
  onAuthStateChanged,
  User,
} from 'firebase/auth';
import firebaseConfig from '../../firebase-applet-config.json';

export const SCOPES = [
  'https://www.googleapis.com/auth/meetings.space.created',
  'https://www.googleapis.com/auth/meetings.space.readonly',
  'https://www.googleapis.com/auth/calendar.events',
  'https://mail.google.com/',
  'https://www.googleapis.com/auth/gmail.addons.current.action.compose',
  'https://www.googleapis.com/auth/gmail.addons.current.message.action',
  'https://www.googleapis.com/auth/gmail.addons.current.message.metadata',
  'https://www.googleapis.com/auth/gmail.addons.current.message.readonly',
  'https://www.googleapis.com/auth/gmail.compose',
  'https://www.googleapis.com/auth/gmail.insert',
  'https://www.googleapis.com/auth/gmail.labels',
  'https://www.googleapis.com/auth/gmail.metadata',
  'https://www.googleapis.com/auth/gmail.modify',
  'https://www.googleapis.com/auth/gmail.readonly',
  'https://www.googleapis.com/auth/gmail.send',
  'https://www.googleapis.com/auth/gmail.settings.basic',
  'https://www.googleapis.com/auth/gmail.settings.sharing',
] as const;

export const DEFAULT_GOOGLE_MEET_EMAIL = 'ashraf.elsaqa520@gmail.com';
export const CORPORATE_GOOGLE_MEET_EMAIL = 'mohamed.abbas@aman.eg';

const app = getApps().length === 0 ? initializeApp(firebaseConfig) : getApp();
const auth = getAuth(app);

const provider = new GoogleAuthProvider();
for (const scope of SCOPES) {
  provider.addScope(scope);
}
provider.setCustomParameters({
  prompt: 'select_account',
  login_hint: DEFAULT_GOOGLE_MEET_EMAIL,
});

// Strict in-memory OAuth token caching (never written to localStorage or sessionStorage)
let isSigningIn = false;
let cachedAccessToken: string | null = null;

export class GoogleMeetUnauthorizedError extends Error {
  constructor(message = 'Google Meet authorization expired or missing.') {
    super(message);
    this.name = 'GoogleMeetUnauthorizedError';
  }
}

export interface MeetSpaceResponse {
  name: string; // e.g. spaces/jQCFfuBOdN5z
  meetingUri: string; // e.g. https://meet.google.com/abc-mnop-xyz
  meetingCode: string; // e.g. abc-mnop-xyz
  config?: {
    accessType?: 'ACCESS_TYPE_UNSPECIFIED' | 'OPEN' | 'TRUSTED' | 'RESTRICTED';
    entryPointAccess?: string;
  };
  activeConference?: {
    conferenceRecord?: string;
  };
}

export interface MeetConferenceRecord {
  name: string; // e.g. conferenceRecords/abc...
  startTime?: string;
  endTime?: string;
  expireTime?: string;
  space?: string;
}

export interface MeetParticipant {
  name: string;
  earliestStartTime?: string;
  latestEndTime?: string;
  signedinUser?: {
    user?: string;
    displayName?: string;
  };
  anonymousUser?: {
    displayName?: string;
  };
  phoneUser?: {
    displayName?: string;
  };
}

export interface MeetRecording {
  name: string;
  state?: string;
  startTime?: string;
  endTime?: string;
  driveDestination?: {
    file?: string;
    exportUri?: string;
  };
}

export const isSafeMeetUrl = (url?: string | null): boolean => {
  if (!url) return false;
  try {
    const parsed = new URL(url.trim());
    return (
      parsed.protocol === 'https:' &&
      (parsed.hostname === 'meet.google.com' || parsed.hostname.endsWith('.google.com'))
    );
  } catch {
    return false;
  }
};

export const initGoogleMeetAuth = (
  onAuthSuccess?: (user: User, token: string) => void,
  onAuthFailure?: () => void
) => {
  return onAuthStateChanged(auth, (user: User | null) => {
    if (user) {
      if (cachedAccessToken) {
        onAuthSuccess?.(user, cachedAccessToken);
      } else if (!isSigningIn) {
        cachedAccessToken = null;
        onAuthFailure?.();
      }
    } else {
      cachedAccessToken = null;
      onAuthFailure?.();
    }
  });
};

export const signInWithGoogleMeet = async (loginHint?: string): Promise<{
  user: User;
  accessToken: string;
} | null> => {
  try {
    isSigningIn = true;
    const hint = (loginHint === undefined ? DEFAULT_GOOGLE_MEET_EMAIL : loginHint).trim();
    provider.setCustomParameters({
      prompt: 'select_account',
      ...(hint ? { login_hint: hint } : {}),
    });
    const result = await signInWithPopup(auth, provider);
    const credential = GoogleAuthProvider.credentialFromResult(result);
    if (!credential?.accessToken) {
      throw new Error('لم يتم استلام رمز الوصول من Google. يرجى السماح بصلاحيات Google Meet والمحاولة مرة أخرى.');
    }
    cachedAccessToken = credential.accessToken;
    return { user: result.user, accessToken: cachedAccessToken };
  } finally {
    isSigningIn = false;
  }
};

export const getGoogleMeetAccessToken = async (): Promise<string | null> => {
  return cachedAccessToken;
};

export const signOutGoogleMeet = async (): Promise<void> => {
  cachedAccessToken = null;
  await auth.signOut();
};

const meetFetch = async <T>(
  path: string,
  accessToken: string,
  init?: RequestInit
): Promise<T> => {
  const cleanPath = path.startsWith('/') ? path.slice(1) : path;
  const resp = await fetch(`https://meet.googleapis.com/v2/${cleanPath}`, {
    ...init,
    headers: {
      Authorization: `Bearer ${accessToken}`,
      ...(init?.body ? { 'Content-Type': 'application/json' } : {}),
      ...(init?.headers || {}),
    },
  });

  if (resp.status === 401) {
    cachedAccessToken = null;
    throw new GoogleMeetUnauthorizedError('انتهت صلاحية جلسة Google Meet، يرجى إعادة ربط الحساب.');
  }

  const payload = await resp.json().catch(() => ({}));
  if (!resp.ok) {
    const msg =
      payload?.error?.message ||
      payload?.message ||
      `Google Meet API error (${resp.status})`;
    throw new Error(msg);
  }
  return payload as T;
};

export const createGoogleMeetSpace = async (
  accessToken: string,
  options?: { accessType?: 'OPEN' | 'TRUSTED' | 'RESTRICTED' }
): Promise<MeetSpaceResponse> => {
  const bodyPayload = options?.accessType
    ? { config: { accessType: options.accessType } }
    : {};

  try {
    return await meetFetch<MeetSpaceResponse>('spaces', accessToken, {
      method: 'POST',
      body: JSON.stringify(bodyPayload),
    });
  } catch (err: any) {
    // Fallback to empty config if org policy disallows explicit accessType override
    if (options?.accessType && !(err instanceof GoogleMeetUnauthorizedError)) {
      return await meetFetch<MeetSpaceResponse>('spaces', accessToken, {
        method: 'POST',
        body: JSON.stringify({}),
      });
    }
    throw err;
  }
};

export const getGoogleMeetSpace = async (
  accessToken: string,
  spaceName: string
): Promise<MeetSpaceResponse> => {
  const normalized = spaceName.startsWith('spaces/') ? spaceName : `spaces/${spaceName}`;
  return meetFetch<MeetSpaceResponse>(encodeURI(normalized), accessToken);
};

export const endGoogleMeetActiveConference = async (
  accessToken: string,
  spaceName: string
): Promise<void> => {
  const normalized = spaceName.startsWith('spaces/') ? spaceName : `spaces/${spaceName}`;
  await meetFetch<Record<string, unknown>>(
    `${encodeURI(normalized)}:endActiveConference`,
    accessToken,
    {
      method: 'POST',
      body: JSON.stringify({}),
    }
  );
};

export const listGoogleMeetConferenceRecords = async (
  accessToken: string,
  pageSize = 20
): Promise<MeetConferenceRecord[]> => {
  const data = await meetFetch<{ conferenceRecords?: MeetConferenceRecord[] }>(
    `conferenceRecords?pageSize=${Math.min(Math.max(pageSize, 1), 100)}`,
    accessToken
  );
  return Array.isArray(data.conferenceRecords) ? data.conferenceRecords : [];
};

export const listConferenceParticipants = async (
  accessToken: string,
  conferenceName: string
): Promise<MeetParticipant[]> => {
  const normalized = conferenceName.startsWith('conferenceRecords/')
    ? conferenceName
    : `conferenceRecords/${conferenceName}`;
  const data = await meetFetch<{ participants?: MeetParticipant[] }>(
    `${encodeURI(normalized)}/participants?pageSize=50`,
    accessToken
  );
  return Array.isArray(data.participants) ? data.participants : [];
};

export const listConferenceRecordings = async (
  accessToken: string,
  conferenceName: string
): Promise<MeetRecording[]> => {
  const normalized = conferenceName.startsWith('conferenceRecords/')
    ? conferenceName
    : `conferenceRecords/${conferenceName}`;
  const data = await meetFetch<{ recordings?: MeetRecording[] }>(
    `${encodeURI(normalized)}/recordings?pageSize=20`,
    accessToken
  );
  return Array.isArray(data.recordings) ? data.recordings : [];
};

// =============================================================================
// Shared Authorized Google API Helper (Calendar v3 & Gmail v1)
// =============================================================================

const googleApiFetch = async <T>(
  url: string,
  accessToken: string,
  serviceLabel: string,
  init?: RequestInit
): Promise<T> => {
  const resp = await fetch(url, {
    ...init,
    headers: {
      Authorization: `Bearer ${accessToken}`,
      ...(init?.body ? { 'Content-Type': 'application/json' } : {}),
      ...(init?.headers || {}),
    },
  });

  if (resp.status === 401) {
    cachedAccessToken = null;
    throw new GoogleMeetUnauthorizedError(
      `انتهت صلاحية جلسة Google (${serviceLabel})، يرجى إعادة ربط الحساب.`
    );
  }

  if (resp.status === 204) {
    return {} as T;
  }

  const payload = await resp.json().catch(() => ({}));
  if (!resp.ok) {
    const msg =
      payload?.error?.message ||
      payload?.message ||
      `${serviceLabel} API error (${resp.status})`;
    throw new Error(msg);
  }
  return payload as T;
};

// =============================================================================
// Google Calendar API v3
// =============================================================================

export interface GoogleCalendarEvent {
  id: string;
  summary?: string;
  description?: string;
  location?: string;
  htmlLink?: string;
  hangoutLink?: string;
  status?: string;
  start?: {
    dateTime?: string;
    date?: string;
    timeZone?: string;
  };
  end?: {
    dateTime?: string;
    date?: string;
    timeZone?: string;
  };
  attendees?: Array<{
    email?: string;
    displayName?: string;
    responseStatus?: string;
  }>;
  conferenceData?: {
    entryPoints?: Array<{
      entryPointType?: string;
      uri?: string;
      label?: string;
    }>;
  };
}

export interface CalendarEventInput {
  summary: string;
  description?: string;
  startDateTime: string; // ISO string
  endDateTime: string; // ISO string
  timeZone?: string;
  attendees?: string[];
  addGoogleMeet?: boolean;
  location?: string;
}

export const isSafeCalendarUrl = (url?: string | null): boolean => {
  if (!url) return false;
  try {
    const parsed = new URL(url.trim());
    return (
      parsed.protocol === 'https:' &&
      (parsed.hostname === 'calendar.google.com' ||
        parsed.hostname === 'meet.google.com' ||
        parsed.hostname.endsWith('.google.com'))
    );
  } catch {
    return false;
  }
};

export const getCalendarEventMeetLink = (event: GoogleCalendarEvent): string | null => {
  if (event.hangoutLink && isSafeMeetUrl(event.hangoutLink)) {
    return event.hangoutLink;
  }
  const videoEntry = event.conferenceData?.entryPoints?.find(
    (ep) => ep.entryPointType === 'video' && ep.uri && isSafeMeetUrl(ep.uri)
  );
  return videoEntry?.uri || null;
};

export const listCalendarEvents = async (
  accessToken: string,
  options?: { maxResults?: number; q?: string; timeMin?: string; timeMax?: string }
): Promise<GoogleCalendarEvent[]> => {
  const params = new URLSearchParams({
    singleEvents: 'true',
    orderBy: 'startTime',
    maxResults: String(Math.min(Math.max(options?.maxResults ?? 30, 1), 100)),
    timeMin: options?.timeMin || new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString(),
  });
  if (options?.timeMax) params.set('timeMax', options.timeMax);
  if (options?.q?.trim()) params.set('q', options.q.trim());

  const data = await googleApiFetch<{ items?: GoogleCalendarEvent[] }>(
    `https://www.googleapis.com/calendar/v3/calendars/primary/events?${params.toString()}`,
    accessToken,
    'Google Calendar'
  );
  return Array.isArray(data.items) ? data.items : [];
};

export const createCalendarEvent = async (
  accessToken: string,
  input: CalendarEventInput
): Promise<GoogleCalendarEvent> => {
  const tz = input.timeZone || Intl.DateTimeFormat().resolvedOptions().timeZone || 'Africa/Cairo';
  const body: Record<string, unknown> = {
    summary: input.summary.trim(),
    ...(input.description?.trim() ? { description: input.description.trim() } : {}),
    ...(input.location?.trim() ? { location: input.location.trim() } : {}),
    start: { dateTime: input.startDateTime, timeZone: tz },
    end: { dateTime: input.endDateTime, timeZone: tz },
    ...(input.attendees && input.attendees.length > 0
      ? {
          attendees: input.attendees
            .map((e) => e.trim())
            .filter((e) => e.includes('@'))
            .map((email) => ({ email })),
        }
      : {}),
    ...(input.addGoogleMeet
      ? {
          conferenceData: {
            createRequest: {
              requestId: `req-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
              conferenceSolutionKey: { type: 'hangoutsMeet' },
            },
          },
        }
      : {}),
  };

  const confQuery = input.addGoogleMeet ? '?conferenceDataVersion=1' : '';
  return googleApiFetch<GoogleCalendarEvent>(
    `https://www.googleapis.com/calendar/v3/calendars/primary/events${confQuery}`,
    accessToken,
    'Google Calendar',
    {
      method: 'POST',
      body: JSON.stringify(body),
    }
  );
};

export const updateCalendarEvent = async (
  accessToken: string,
  eventId: string,
  input: Partial<CalendarEventInput>
): Promise<GoogleCalendarEvent> => {
  const tz = input.timeZone || Intl.DateTimeFormat().resolvedOptions().timeZone || 'Africa/Cairo';
  const body: Record<string, unknown> = {};
  if (input.summary !== undefined) body.summary = input.summary.trim();
  if (input.description !== undefined) body.description = input.description.trim();
  if (input.location !== undefined) body.location = input.location.trim();
  if (input.startDateTime) body.start = { dateTime: input.startDateTime, timeZone: tz };
  if (input.endDateTime) body.end = { dateTime: input.endDateTime, timeZone: tz };
  if (input.attendees !== undefined) {
    body.attendees = input.attendees
      .map((e) => e.trim())
      .filter((e) => e.includes('@'))
      .map((email) => ({ email }));
  }

  return googleApiFetch<GoogleCalendarEvent>(
    `https://www.googleapis.com/calendar/v3/calendars/primary/events/${encodeURIComponent(eventId)}`,
    accessToken,
    'Google Calendar',
    {
      method: 'PATCH',
      body: JSON.stringify(body),
    }
  );
};

export const deleteCalendarEvent = async (
  accessToken: string,
  eventId: string
): Promise<void> => {
  await googleApiFetch<Record<string, unknown>>(
    `https://www.googleapis.com/calendar/v3/calendars/primary/events/${encodeURIComponent(eventId)}`,
    accessToken,
    'Google Calendar',
    { method: 'DELETE' }
  );
};

// =============================================================================
// Gmail API v1
// =============================================================================

export interface GmailHeader {
  name?: string;
  value?: string;
}

export interface GmailMessagePart {
  mimeType?: string;
  filename?: string;
  headers?: GmailHeader[];
  body?: {
    size?: number;
    data?: string;
  };
  parts?: GmailMessagePart[];
}

export interface GmailRawMessage {
  id: string;
  threadId?: string;
  labelIds?: string[];
  snippet?: string;
  internalDate?: string;
  payload?: GmailMessagePart;
}

export interface GmailMessageSummary {
  id: string;
  threadId?: string;
  subject: string;
  from: string;
  fromName: string;
  fromEmail: string;
  to: string;
  date: string;
  internalDateMs: number;
  snippet: string;
  bodyText: string;
  isUnread: boolean;
}

const decodeBase64UrlUtf8 = (input?: string): string => {
  if (!input) return '';
  try {
    const normalized = input.replace(/-/g, '+').replace(/_/g, '/');
    const padLen = (4 - (normalized.length % 4)) % 4;
    const padded = normalized + '='.repeat(padLen);
    const binary = atob(padded);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    return new TextDecoder('utf-8', { fatal: false }).decode(bytes);
  } catch {
    return '';
  }
};

const encodeBase64UrlUtf8 = (input: string): string => {
  const bytes = new TextEncoder().encode(input);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};

const encodeMimeHeaderUtf8 = (value: string): string => {
  const clean = value.replace(/[\r\n]+/g, ' ').trim();
  if (/^[\x20-\x7E]*$/.test(clean)) return clean;
  const bytes = new TextEncoder().encode(clean);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return `=?UTF-8?B?${btoa(binary)}?=`;
};

const stripHtmlToPlainText = (html: string): string => {
  if (!html) return '';
  try {
    const parser = new DOMParser();
    const doc = parser.parseFromString(html, 'text/html');
    doc.querySelectorAll('script, style, noscript').forEach((el) => el.remove());
    return (doc.body?.textContent || '').replace(/\s+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
  } catch {
    return html.replace(/<[^>]*>/g, ' ').replace(/\s{2,}/g, ' ').trim();
  }
};

const findBodyPart = (part?: GmailMessagePart, targetMime = 'text/plain'): string | null => {
  if (!part) return null;
  if (part.mimeType === targetMime && part.body?.data) {
    return decodeBase64UrlUtf8(part.body.data);
  }
  if (Array.isArray(part.parts)) {
    for (const child of part.parts) {
      const found = findBodyPart(child, targetMime);
      if (found) return found;
    }
  }
  return null;
};

export const extractGmailPlainTextBody = (msg: GmailRawMessage): string => {
  const plain = findBodyPart(msg.payload, 'text/plain');
  if (plain && plain.trim()) return plain.trim();
  const html = findBodyPart(msg.payload, 'text/html');
  if (html && html.trim()) return stripHtmlToPlainText(html);
  return (msg.snippet || '').trim();
};

export const parseEmailAddress = (rawHeader: string): { name: string; email: string } => {
  const trimmed = (rawHeader || '').trim();
  const angleMatch = trimmed.match(/^(.*?)<([^>]+)>$/);
  if (angleMatch) {
    const name = angleMatch[1].replace(/^["']|["']$/g, '').trim();
    const email = angleMatch[2].trim();
    return { name: name || email, email };
  }
  return { name: trimmed || 'غير معروف', email: trimmed.includes('@') ? trimmed : '' };
};

const getHeaderValue = (headers: GmailHeader[] | undefined, name: string): string => {
  const found = headers?.find((h) => (h.name || '').toLowerCase() === name.toLowerCase());
  return found?.value || '';
};

export const parseGmailMessageSummary = (raw: GmailRawMessage): GmailMessageSummary => {
  const headers = raw.payload?.headers || [];
  const fromRaw = getHeaderValue(headers, 'From');
  const { name: fromName, email: fromEmail } = parseEmailAddress(fromRaw);
  const internalDateMs = Number(raw.internalDate || 0) || Date.now();
  return {
    id: raw.id,
    threadId: raw.threadId,
    subject: getHeaderValue(headers, 'Subject') || '(بدون عنوان)',
    from: fromRaw,
    fromName,
    fromEmail,
    to: getHeaderValue(headers, 'To'),
    date: getHeaderValue(headers, 'Date') || new Date(internalDateMs).toISOString(),
    internalDateMs,
    snippet: raw.snippet || '',
    bodyText: extractGmailPlainTextBody(raw),
    isUnread: Array.isArray(raw.labelIds) && raw.labelIds.includes('UNREAD'),
  };
};

export const listGmailMessages = async (
  accessToken: string,
  options?: { maxResults?: number; q?: string }
): Promise<GmailMessageSummary[]> => {
  const params = new URLSearchParams({
    maxResults: String(Math.min(Math.max(options?.maxResults ?? 20, 1), 40)),
  });
  if (options?.q?.trim()) params.set('q', options.q.trim());

  const listData = await googleApiFetch<{ messages?: Array<{ id: string }> }>(
    `https://gmail.googleapis.com/gmail/v1/users/me/messages?${params.toString()}`,
    accessToken,
    'Gmail'
  );

  const ids = Array.isArray(listData.messages) ? listData.messages.map((m) => m.id) : [];
  if (ids.length === 0) return [];

  // Bounded parallel fetch (chunks of 6) for fast, gentle inbox loading
  const results: GmailMessageSummary[] = [];
  for (let i = 0; i < ids.length; i += 6) {
    const batch = ids.slice(i, i + 6);
    const fetched = await Promise.all(
      batch.map((id) =>
        googleApiFetch<GmailRawMessage>(
          `https://gmail.googleapis.com/gmail/v1/users/me/messages/${encodeURIComponent(id)}?format=full`,
          accessToken,
          'Gmail'
        )
          .then((raw) => parseGmailMessageSummary(raw))
          .catch((err) => {
            if (err instanceof GoogleMeetUnauthorizedError) throw err;
            return null;
          })
      )
    );
    for (const item of fetched) {
      if (item) results.push(item);
    }
  }
  return results;
};

export const sendGmailMessage = async (
  accessToken: string,
  input: { to: string; subject: string; body: string; threadId?: string }
): Promise<{ id: string; threadId?: string }> => {
  const cleanTo = input.to.replace(/[\r\n]+/g, '').trim();
  if (!cleanTo || !cleanTo.includes('@')) {
    throw new Error('يرجى إدخال بريد إلكتروني صحيح للمستلم.');
  }
  const lines = [
    `To: ${cleanTo}`,
    `Subject: ${encodeMimeHeaderUtf8(input.subject || '')}`,
    'MIME-Version: 1.0',
    'Content-Type: text/plain; charset=UTF-8',
    'Content-Transfer-Encoding: 8bit',
    '',
    input.body || '',
  ];
  const raw = encodeBase64UrlUtf8(lines.join('\r\n'));

  return googleApiFetch<{ id: string; threadId?: string }>(
    'https://gmail.googleapis.com/gmail/v1/users/me/messages/send',
    accessToken,
    'Gmail',
    {
      method: 'POST',
      body: JSON.stringify({
        raw,
        ...(input.threadId ? { threadId: input.threadId } : {}),
      }),
    }
  );
};


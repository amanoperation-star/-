import type { Issue } from '../types/index.ts';

export interface StaleTicketInfo {
  issue: Issue;
  lastActivityAt: string;
  lastActivityMs: number;
  hasComments: boolean;
  idleHours: number;
  idleDays: number;
  severity: 'warning' | 'danger';
  labelAr: string;
}

const parseTimestampMs = (raw?: string | null): number => {
  if (!raw || typeof raw !== 'string') return NaN;
  const trimmed = raw.trim();
  if (!trimmed) return NaN;
  const parsed = Date.parse(trimmed);
  return Number.isNaN(parsed) ? NaN : parsed;
};

export const formatIdleDaysAr = (days: number): string => {
  if (days <= 0) return 'اليوم';
  if (days === 1) return 'يوم واحد';
  if (days === 2) return 'يومين';
  if (days >= 3 && days <= 10) return `${days} أيام`;
  return `${days} يوماً`;
};

export const getLastCommentActivityMs = (issue: Issue): { ms: number; iso: string; hasComments: boolean } => {
  let latestMs = NaN;
  let latestIso = issue.createdAt || '';
  let hasComments = false;

  if (Array.isArray(issue.comments)) {
    for (const c of issue.comments) {
      const ms = parseTimestampMs(c?.time);
      if (!Number.isNaN(ms) && (Number.isNaN(latestMs) || ms > latestMs)) {
        latestMs = ms;
        latestIso = c.time;
        hasComments = true;
      } else if (c && (c.text || '').trim()) {
        hasComments = true;
      }
    }
  }

  if (Array.isArray(issue.timeline)) {
    for (const ev of issue.timeline) {
      if (ev?.type !== 'comment') continue;
      const ms = parseTimestampMs(ev.time);
      if (!Number.isNaN(ms) && (Number.isNaN(latestMs) || ms > latestMs)) {
        latestMs = ms;
        latestIso = ev.time;
        hasComments = true;
      }
    }
  }

  if (Number.isNaN(latestMs)) {
    const createdMs = parseTimestampMs(issue.createdAt);
    if (!Number.isNaN(createdMs)) {
      return { ms: createdMs, iso: issue.createdAt, hasComments };
    }
    return { ms: NaN, iso: issue.createdAt || '', hasComments };
  }

  return { ms: latestMs, iso: latestIso, hasComments };
};

export const getStaleTickets = (
  issues: Issue[],
  thresholdDays = 2,
  nowMs = Date.now()
): StaleTicketInfo[] => {
  if (!Array.isArray(issues) || issues.length === 0) return [];
  const thresholdMs = Math.max(1, thresholdDays) * 24 * 60 * 60 * 1000;

  const result: StaleTicketInfo[] = [];

  for (const issue of issues) {
    if (!issue) continue;
    if (issue.status === 'Resolved' || issue.status === 'Closed') continue;
    if (issue.mergedIntoTicketId) continue;

    const { ms, iso, hasComments } = getLastCommentActivityMs(issue);
    if (Number.isNaN(ms)) continue;

    const elapsedMs = nowMs - ms;
    if (elapsedMs < thresholdMs) continue;

    const idleHours = Math.floor(elapsedMs / (60 * 60 * 1000));
    const idleDays = Math.floor(elapsedMs / (24 * 60 * 60 * 1000));
    const severity: 'warning' | 'danger' = idleDays >= 4 ? 'danger' : 'warning';
    const labelAr = hasComments
      ? `بدون تعليق منذ ${formatIdleDaysAr(idleDays)}`
      : `مفتوحة بدون أي تعليق منذ ${formatIdleDaysAr(idleDays)}`;

    result.push({
      issue,
      lastActivityAt: iso,
      lastActivityMs: ms,
      hasComments,
      idleHours,
      idleDays,
      severity,
      labelAr,
    });
  }

  return result.sort((a, b) => b.idleHours - a.idleHours);
};

import { Issue } from '../types';

export interface SimilarTicketSuggestion {
  issue: Issue;
  score: number; // 0 - 100
  matchedKeywords: string[];
  bestSolution: string;
  serviceSystem: string;
  resolutionMinutes: number | null;
}

export interface PlaybookInsight {
  repeatCount: number;
  avgMinutes: number | null;
  topSystem: string;
  bestSolution: string;
  lastResolvedBy: string;
  lastResolvedTicketId: string;
}

export interface PlaybookCatalogEntry {
  key: string;
  title: string;
  system: string;
  category: string;
  repeatCount: number;
  avgMinutes: number | null;
  bestSolution: string;
  lastResolvedAt: string;
  lastResolvedBy: string;
  tickets: SimilarTicketSuggestion[];
}

export interface RankedCannedResponse {
  text: string;
  score: number; // 0 - 100
  matchedKeywords: string[];
}

const ARABIC_STOPWORDS = new Set([
  'في', 'من', 'على', 'الي', 'إلى', 'عن', 'مع', 'او', 'أو', 'ثم', 'تم', 'يتم',
  'هذا', 'هذه', 'ذلك', 'تلك', 'الذي', 'التي', 'الذين', 'كان', 'كانت', 'يكون',
  'هناك', 'هنا', 'ليس', 'غير', 'عند', 'بعد', 'قبل', 'بين', 'حتي', 'حتى',
  'كما', 'لأن', 'لان', 'لكن', 'ولكن', 'انه', 'إن', 'ان', 'أن', 'ما', 'لا', 'لم',
  'لن', 'قد', 'هل', 'هو', 'هي', 'هم', 'نحن', 'انا', 'أنت', 'انت',
  'مشكله', 'مشكلة', 'بلاغ', 'تذكره', 'تذكرة', 'عميل', 'العميل', 'طلب', 'ارجو',
  'أرجو', 'يرجي', 'يرجى', 'المشكله', 'المشكلة', 'عطل', 'خطا', 'خطأ', 'يوجد',
  'موجود', 'جديد', 'حاليا', 'حالياً', 'فقط', 'جدا', 'جداً', 'كل', 'بعض',
]);

const ENGLISH_STOPWORDS = new Set([
  'the', 'and', 'for', 'with', 'that', 'this', 'from', 'have', 'has', 'had',
  'not', 'but', 'are', 'was', 'were', 'been', 'will', 'would', 'can', 'could',
  'there', 'their', 'they', 'them', 'then', 'when', 'where', 'what', 'which',
  'issue', 'ticket', 'client', 'customer', 'problem', 'error', 'please', 'need',
  'getting', 'facing', 'unable', 'into', 'after', 'before', 'about',
]);

export function normalizeKbText(raw: string): string {
  if (!raw) return '';
  return raw
    .toLowerCase()
    .replace(/[\u064B-\u065F\u0670]/g, '') // strip Arabic diacritics
    .replace(/[أإآ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .replace(/[^\p{L}\p{N}\s/_-]/gu, ' ')
    .replace(/[/_-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function extractKbTokens(raw: string): string[] {
  const norm = normalizeKbText(raw);
  if (!norm) return [];
  const rawParts = norm.split(' ');
  const seen = new Set<string>();
  const out: string[] = [];

  for (const token of rawParts) {
    if (!token) continue;
    // Keep error codes / numbers of length >= 3 (e.g. 500, 404, 3ds) or words length >= 2
    if (/^\d+$/.test(token)) {
      if (token.length < 3) continue;
    } else if (token.length < 2) {
      continue;
    }
    if (ARABIC_STOPWORDS.has(token) || ENGLISH_STOPWORDS.has(token)) continue;
    if (!seen.has(token)) {
      seen.add(token);
      out.push(token);
    }
  }
  return out;
}

function getBestTicketSolution(issue: Issue): string {
  if (issue.resolutionReason && issue.resolutionReason.trim()) {
    return issue.resolutionReason.trim();
  }
  const comments = Array.isArray(issue.comments) ? issue.comments : [];
  for (let i = comments.length - 1; i >= 0; i--) {
    const c = comments[i];
    const userLower = (c.user || '').toLowerCase();
    const isClient =
      c.user === issue.client ||
      c.user === 'العميل' ||
      c.user === 'Customer' ||
      userLower.includes('client');
    if (!isClient && c.text && c.text.trim().length > 8) {
      return c.text.trim();
    }
  }
  return '';
}

function isDomainOrNumericBoostToken(token: string): boolean {
  if (/^\d{3,}$/.test(token)) return true;
  if (/^[a-z0-9]{2,14}$/i.test(token)) return true; // API, POS, OTP, PGW, 3DS, BM, SMS...
  return false;
}

export function resolveIssueServiceSystem(issue: Issue): string {
  const direct = (issue.serviceSystem || '').trim();
  if (direct && direct !== 'غير محدد') return direct;
  const tl = Array.isArray(issue.timeline) ? issue.timeline : [];
  for (let idx = 0; idx < tl.length; idx += 1) {
    const ev = tl[idx];
    if (ev?.title === 'تحديد الخدمة / النظام' && ev.details) {
      const val = ev.details.trim();
      if (val && val !== 'غير محدد') return val;
    }
  }
  return '';
}

export function getTicketResolutionMinutes(issue: Issue): number | null {
  if (issue.createdAt && issue.resolvedAt) {
    const start = new Date(issue.createdAt).getTime();
    const end = new Date(issue.resolvedAt).getTime();
    if (Number.isFinite(start) && Number.isFinite(end) && end >= start) {
      const mins = Math.round((end - start) / 60000);
      if (mins >= 1) return mins;
    }
  }
  if (typeof issue.workTime === 'number' && issue.workTime >= 60) {
    return Math.round(issue.workTime / 60);
  }
  return null;
}

export function formatResolutionTimeAr(minutes: number | null): string {
  if (minutes === null || !Number.isFinite(minutes) || minutes <= 0) return 'غير مسجّل';
  if (minutes < 60) {
    if (minutes === 1) return 'دقيقة واحدة';
    if (minutes === 2) return 'دقيقتين';
    return `${minutes} دقيقة`;
  }
  const hours = Math.floor(minutes / 60);
  const remMins = minutes % 60;
  if (hours < 24) {
    const hLabel = hours === 1 ? 'ساعة' : hours === 2 ? 'ساعتين' : `${hours} ساعات`;
    return remMins > 0 ? `${hLabel} و${remMins} د` : hLabel;
  }
  const days = Math.floor(hours / 24);
  const remHours = hours % 24;
  const dLabel = days === 1 ? 'يوم' : days === 2 ? 'يومين' : `${days} أيام`;
  return remHours > 0 ? `${dLabel} و${remHours} س` : dLabel;
}

export function findSimilarResolvedTickets(
  queryText: string,
  queryCategory: string | undefined,
  allIssues: Issue[],
  options?: { excludeIssueId?: string; limit?: number; serviceSystem?: string }
): SimilarTicketSuggestion[] {
  const limit = options?.limit ?? 3;
  const excludeId = options?.excludeIssueId;
  const querySystem = (options?.serviceSystem || '').trim();
  const querySystemNorm = normalizeKbText(querySystem);
  const queryNorm = normalizeKbText(`${queryText} ${querySystem}`);
  const queryTokens = extractKbTokens(`${queryText} ${querySystem}`);

  // Need at least 1 meaningful token or 6+ chars (or explicit service system)
  if (queryTokens.length === 0 && queryNorm.length < 4 && !querySystemNorm) return [];

  const querySet = new Set(queryTokens);
  const results: SimilarTicketSuggestion[] = [];

  for (const candidate of allIssues || []) {
    if (!candidate) continue;
    if (excludeId && candidate.id === excludeId) continue;
    if (candidate.status !== 'Resolved' && candidate.status !== 'Closed') continue;

    const solution = getBestTicketSolution(candidate);
    const candSystem = resolveIssueServiceSystem(candidate);
    const candSystemNorm = normalizeKbText(candSystem);
    if (!solution && !candidate.desc && !candSystem) continue;

    const candidateText = `${candSystem} ${candidate.desc || ''} ${candidate.tag || ''} ${solution}`;
    const candTokens = extractKbTokens(candidateText);

    const candSet = new Set(candTokens);
    const matchedKeywords: string[] = [];
    let weightedOverlap = 0;

    for (const qt of querySet) {
      if (candSet.has(qt)) {
        matchedKeywords.push(qt);
        weightedOverlap += isDomainOrNumericBoostToken(qt) ? 1.5 : 1.0;
      } else if (qt.length >= 4) {
        const partial = candTokens.some(
          (ct) => ct.length >= 4 && (ct.startsWith(qt.slice(0, 4)) || qt.startsWith(ct.slice(0, 4)))
        );
        if (partial) {
          matchedKeywords.push(qt);
          weightedOverlap += 0.6;
        }
      }
    }

    const exactSystemMatch = Boolean(
      querySystemNorm && candSystemNorm && (candSystemNorm === querySystemNorm || candSystemNorm.includes(querySystemNorm) || querySystemNorm.includes(candSystemNorm))
    );

    if (matchedKeywords.length === 0 && !exactSystemMatch) continue;

    const unionSize = new Set([...queryTokens, ...candTokens]).size || 1;
    const jaccard = matchedKeywords.length / unionSize;
    const queryCoverage = weightedOverlap / Math.max(queryTokens.length, 1);

    let rawScore = queryCoverage * 0.62 + jaccard * 0.38;

    if (exactSystemMatch) {
      rawScore += 0.22;
    }
    if (queryCategory && candidate.type && candidate.type === queryCategory) {
      rawScore += 0.12;
    }
    if (candidate.resolutionReason && candidate.resolutionReason.trim()) {
      rawScore += 0.08;
    }
    if (candidate.csat && candidate.csat >= 4) {
      rawScore += 0.04;
    }

    const percent = Math.min(99, Math.round(rawScore * 100));
    if (percent < 22 && !exactSystemMatch) continue;

    results.push({
      issue: candidate,
      score: Math.max(exactSystemMatch ? 45 : 0, percent),
      matchedKeywords: matchedKeywords.slice(0, 4),
      bestSolution: solution || candidate.desc,
      serviceSystem: candSystem,
      resolutionMinutes: getTicketResolutionMinutes(candidate),
    });
  }

  return results
    .sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      return (b.issue.csat || 0) - (a.issue.csat || 0);
    })
    .slice(0, limit);
}

export function buildPlaybookInsight(similarTickets: SimilarTicketSuggestion[]): PlaybookInsight | null {
  if (!similarTickets.length) return null;

  const timed = similarTickets
    .map((s) => s.resolutionMinutes)
    .filter((m): m is number => typeof m === 'number' && m > 0);
  const avgMinutes = timed.length > 0 ? Math.round(timed.reduce((sum, m) => sum + m, 0) / timed.length) : null;

  const systemCounts = new Map<string, number>();
  for (const s of similarTickets) {
    if (s.serviceSystem) {
      systemCounts.set(s.serviceSystem, (systemCounts.get(s.serviceSystem) || 0) + 1);
    }
  }
  const topSystem =
    Array.from(systemCounts.entries()).sort((a, b) => b[1] - a[1])[0]?.[0] || '';

  const best = similarTickets[0];
  return {
    repeatCount: similarTickets.length,
    avgMinutes,
    topSystem,
    bestSolution: best.bestSolution,
    lastResolvedBy: best.issue.owner || '',
    lastResolvedTicketId: best.issue.id,
  };
}

export function buildLivePlaybookCatalog(allIssues: Issue[]): PlaybookCatalogEntry[] {
  const groups = new Map<string, SimilarTicketSuggestion[]>();

  for (const issue of allIssues || []) {
    if (!issue || (issue.status !== 'Resolved' && issue.status !== 'Closed')) continue;
    const solution = getBestTicketSolution(issue);
    if (!solution && !issue.desc) continue;

    const system = resolveIssueServiceSystem(issue);
    const category = (issue.type || 'عام').trim();
    const key = system ? `srv::${normalizeKbText(system)}` : `cat::${normalizeKbText(category)}`;

    const entry: SimilarTicketSuggestion = {
      issue,
      score: 100,
      matchedKeywords: [],
      bestSolution: solution || issue.desc,
      serviceSystem: system,
      resolutionMinutes: getTicketResolutionMinutes(issue),
    };

    const existing = groups.get(key) || [];
    existing.push(entry);
    groups.set(key, existing);
  }

  const catalog: PlaybookCatalogEntry[] = [];
  for (const [key, tickets] of groups.entries()) {
    const sorted = [...tickets].sort((a, b) => {
      const ta = new Date(a.issue.resolvedAt || a.issue.createdAt).getTime() || 0;
      const tb = new Date(b.issue.resolvedAt || b.issue.createdAt).getTime() || 0;
      return tb - ta;
    });
    const latest = sorted[0];
    const timed = sorted
      .map((t) => t.resolutionMinutes)
      .filter((m): m is number => typeof m === 'number' && m > 0);
    const avgMinutes = timed.length > 0 ? Math.round(timed.reduce((sum, m) => sum + m, 0) / timed.length) : null;

    catalog.push({
      key,
      title: latest.serviceSystem || latest.issue.type || 'عام',
      system: latest.serviceSystem,
      category: latest.issue.type || 'عام',
      repeatCount: sorted.length,
      avgMinutes,
      bestSolution: latest.bestSolution,
      lastResolvedAt: latest.issue.resolvedAt || latest.issue.createdAt,
      lastResolvedBy: latest.issue.owner || '',
      tickets: sorted,
    });
  }

  return catalog.sort((a, b) => {
    if (b.repeatCount !== a.repeatCount) return b.repeatCount - a.repeatCount;
    return (new Date(b.lastResolvedAt).getTime() || 0) - (new Date(a.lastResolvedAt).getTime() || 0);
  });
}

export function rankCannedResponses(
  queryText: string,
  cannedResponses: string[],
  similarTickets: SimilarTicketSuggestion[] = [],
  limit = 3
): RankedCannedResponse[] {
  if (!Array.isArray(cannedResponses) || cannedResponses.length === 0) return [];

  const enrichedQuery = [
    queryText,
    ...similarTickets.slice(0, 2).map((s) => s.bestSolution),
  ]
    .filter(Boolean)
    .join(' ');

  const queryTokens = extractKbTokens(enrichedQuery);
  if (queryTokens.length === 0) return [];

  const querySet = new Set(queryTokens);
  const ranked: RankedCannedResponse[] = [];

  for (const text of cannedResponses) {
    if (!text || !text.trim()) continue;
    const respTokens = extractKbTokens(text);
    if (respTokens.length === 0) continue;

    const matched: string[] = [];
    for (const rt of respTokens) {
      if (querySet.has(rt)) {
        matched.push(rt);
      } else if (
        rt.length >= 4 &&
        queryTokens.some((qt) => qt.length >= 4 && (qt.startsWith(rt.slice(0, 4)) || rt.startsWith(qt.slice(0, 4))))
      ) {
        matched.push(rt);
      }
    }

    if (matched.length === 0) continue;

    const coverage = matched.length / Math.max(Math.min(respTokens.length, 6), 1);
    const score = Math.min(98, Math.round(coverage * 85 + matched.length * 6));
    if (score < 20) continue;

    ranked.push({
      text,
      score,
      matchedKeywords: matched.slice(0, 3),
    });
  }

  return ranked.sort((a, b) => b.score - a.score).slice(0, limit);
}

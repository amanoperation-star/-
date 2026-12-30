import { Issue } from '../types';

export interface SimilarTicketSuggestion {
  issue: Issue;
  score: number; // 0 - 100
  matchedKeywords: string[];
  bestSolution: string;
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

export function findSimilarResolvedTickets(
  queryText: string,
  queryCategory: string | undefined,
  allIssues: Issue[],
  options?: { excludeIssueId?: string; limit?: number }
): SimilarTicketSuggestion[] {
  const limit = options?.limit ?? 3;
  const excludeId = options?.excludeIssueId;
  const queryNorm = normalizeKbText(queryText);
  const queryTokens = extractKbTokens(queryText);

  // Need at least 2 meaningful tokens or 6+ chars to avoid noisy suggestions
  if (queryTokens.length === 0 && queryNorm.length < 6) return [];

  const querySet = new Set(queryTokens);
  const results: SimilarTicketSuggestion[] = [];

  for (const candidate of allIssues || []) {
    if (!candidate) continue;
    if (excludeId && candidate.id === excludeId) continue;
    if (candidate.status !== 'Resolved' && candidate.status !== 'Closed') continue;

    const solution = getBestTicketSolution(candidate);
    if (!solution && !candidate.desc) continue;

    const candidateText = `${candidate.desc || ''} ${candidate.tag || ''} ${solution}`;
    const candTokens = extractKbTokens(candidateText);
    if (candTokens.length === 0) continue;

    const candSet = new Set(candTokens);
    const matchedKeywords: string[] = [];
    let weightedOverlap = 0;

    for (const qt of querySet) {
      if (candSet.has(qt)) {
        matchedKeywords.push(qt);
        weightedOverlap += isDomainOrNumericBoostToken(qt) ? 1.5 : 1.0;
      } else if (qt.length >= 4) {
        // Prefix / stem match for Arabic/English words (e.g. محفظه / محافظ)
        const partial = candTokens.some(
          (ct) => ct.length >= 4 && (ct.startsWith(qt.slice(0, 4)) || qt.startsWith(ct.slice(0, 4)))
        );
        if (partial) {
          matchedKeywords.push(qt);
          weightedOverlap += 0.6;
        }
      }
    }

    if (matchedKeywords.length === 0) continue;

    const unionSize = new Set([...queryTokens, ...candTokens]).size || 1;
    const jaccard = matchedKeywords.length / unionSize;
    const queryCoverage = weightedOverlap / Math.max(queryTokens.length, 1);

    let rawScore = queryCoverage * 0.62 + jaccard * 0.38;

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
    if (percent < 22) continue;

    results.push({
      issue: candidate,
      score: percent,
      matchedKeywords: matchedKeywords.slice(0, 4),
      bestSolution: solution || candidate.desc,
    });
  }

  return results
    .sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      return (b.issue.csat || 0) - (a.issue.csat || 0);
    })
    .slice(0, limit);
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

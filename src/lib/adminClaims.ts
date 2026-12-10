import type { ClaimAnswer, ItemMatch } from '../types/app';

export interface PendingClaimView {
  id: string;
  source: 'matches' | 'claims';
  itemName: string;
  lostItemName?: string;
  foundItemName?: string;
  category?: string;
  location?: string;
  keptLocation?: string;
  ownerId?: string;
  ownerName?: string;
  finderId?: string;
  score?: number;
  reason?: string;
  status: string;
  submittedAt?: unknown;
  claimAnswers: ClaimAnswer[];
  match?: ItemMatch;
}

const PENDING_CLAIM_STATUSES = new Set(['pending', 'claim_submitted', 'submitted']);

export function isPendingClaimStatus(status: unknown): boolean {
  if (typeof status !== 'string' || !status.trim()) return false;
  return PENDING_CLAIM_STATUSES.has(status.trim().toLowerCase());
}

function parseClaimAnswers(raw: unknown): ClaimAnswer[] {
  if (!Array.isArray(raw)) return [];
  const parsed: ClaimAnswer[] = [];
  for (let i = 0; i < raw.length; i += 1) {
    const entry = raw[i];
    if (typeof entry === 'string' && entry.trim()) {
      parsed.push({ question: `Question ${i + 1}`, answer: entry.trim() });
    } else if (entry && typeof entry === 'object') {
      const obj = entry as Record<string, unknown>;
      const q = typeof obj.question === 'string' ? obj.question.trim() : `Question ${i + 1}`;
      const a = typeof obj.answer === 'string' ? obj.answer.trim() : '';
      if (a) {
        parsed.push({ question: q, answer: a });
      }
    }
  }
  return parsed;
}

export function toTimestampMillis(value: unknown): number {
  if (!value) return 0;
  if (typeof value === 'object' && value !== null) {
    const maybeTs = value as { toMillis?: () => number; seconds?: number };
    if (typeof maybeTs.toMillis === 'function') {
      return maybeTs.toMillis();
    }
    if (typeof maybeTs.seconds === 'number') {
      return maybeTs.seconds * 1000;
    }
  }
  if (typeof value === 'string' || typeof value === 'number') {
    const parsed = new Date(value).getTime();
    return Number.isNaN(parsed) ? 0 : parsed;
  }
  return 0;
}

export function normalizeMatchPendingClaim(match: ItemMatch): PendingClaimView | null {
  if (!isPendingClaimStatus(match.status) || match.status === 'pending') {
    return null;
  }

  return {
    id: match.id,
    source: 'matches',
    itemName: match.foundItemName || match.lostItemName,
    lostItemName: match.lostItemName,
    foundItemName: match.foundItemName,
    category: match.foundCategory,
    location: match.foundLocation,
    keptLocation: match.foundKeptLocation,
    ownerId: match.lostOwnerId,
    finderId: match.finderId,
    score: match.score,
    reason: match.reason,
    status: match.status,
    submittedAt: match.updatedAt ?? match.createdAt,
    claimAnswers: match.claimAnswers ?? [],
    match,
  };
}

export function normalizeLegacyClaimDoc(
  id: string,
  data: Record<string, unknown>
): PendingClaimView | null {
  const status = typeof data.status === 'string' && data.status.trim() ? data.status.trim() : 'pending';
  if (!isPendingClaimStatus(status)) {
    return null;
  }

  const foundItemName =
    typeof data.foundItemName === 'string'
      ? data.foundItemName
      : typeof data.itemName === 'string'
        ? data.itemName
        : undefined;
  const lostItemName =
    typeof data.lostItemName === 'string' ? data.lostItemName : undefined;
  const itemName =
    foundItemName ||
    lostItemName ||
    (typeof data.title === 'string' ? data.title : '') ||
    'Claimed Item';

  const claimAnswers = parseClaimAnswers(
    data.claimAnswers ?? data.claim_answers ?? data.answers
  );

  return {
    id,
    source: 'claims',
    itemName,
    lostItemName,
    foundItemName,
    category:
      typeof data.category === 'string'
        ? data.category
        : typeof data.foundCategory === 'string'
          ? data.foundCategory
          : undefined,
    location:
      typeof data.location === 'string'
        ? data.location
        : typeof data.foundLocation === 'string'
          ? data.foundLocation
          : undefined,
    keptLocation:
      typeof data.keptLocation === 'string'
        ? data.keptLocation
        : typeof data.foundKeptLocation === 'string'
          ? data.foundKeptLocation
          : undefined,
    ownerId:
      typeof data.claimantId === 'string'
        ? data.claimantId
        : typeof data.ownerId === 'string'
          ? data.ownerId
          : typeof data.userId === 'string'
            ? data.userId
            : undefined,
    ownerName:
      typeof data.claimantName === 'string'
        ? data.claimantName
        : typeof data.ownerName === 'string'
          ? data.ownerName
          : undefined,
    finderId: typeof data.finderId === 'string' ? data.finderId : undefined,
    score: typeof data.score === 'number' ? data.score : undefined,
    reason: typeof data.reason === 'string' ? data.reason : undefined,
    status,
    submittedAt: data.submittedAt ?? data.updatedAt ?? data.createdAt,
    claimAnswers,
  };
}

export function sortClaimsNewestFirst(claims: PendingClaimView[]): PendingClaimView[] {
  return [...claims].sort(
    (a, b) => toTimestampMillis(b.submittedAt) - toTimestampMillis(a.submittedAt)
  );
}

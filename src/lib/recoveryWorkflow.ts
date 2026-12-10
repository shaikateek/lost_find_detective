import type { FoundItem, ItemMatch, LostReport, RecoveryRecord } from '../types/app';
import {
  buildRecoveryApprovedNotifications,
  toNotificationDocumentPayload,
} from './notifications';

export class RecoveryValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'RecoveryValidationError';
  }
}

export function isLostReportRecovered(
  item: Pick<LostReport, 'status' | 'active'>
): boolean {
  const normalized = (item.status || '').toLowerCase();
  return normalized === 'recovered' || item.active === false;
}

export function isLostReportActive(
  item: Pick<LostReport, 'status' | 'active' | 'isPublic'>
): boolean {
  const normalized = (item.status || '').toLowerCase();
  return (
    item.active !== false &&
    item.isPublic !== false &&
    normalized !== 'recovered' &&
    normalized !== 'archived'
  );
}

export function isFoundItemReturned(
  item: Pick<FoundItem, 'status' | 'active'>
): boolean {
  const normalized = (item.status || '').toLowerCase();
  return normalized === 'returned' || normalized === 'recovered' || item.active === false;
}

export function isFoundItemActive(
  item: Pick<FoundItem, 'status' | 'active' | 'isPublic'>
): boolean {
  const normalized = (item.status || '').toLowerCase();
  return (
    item.active !== false &&
    item.isPublic !== false &&
    normalized !== 'returned' &&
    normalized !== 'recovered' &&
    normalized !== 'archived'
  );
}

export function filterActiveLostReports<
  T extends Pick<LostReport, 'status' | 'active' | 'isPublic'>,
>(reports: T[]): T[] {
  return reports.filter((r) => isLostReportActive(r));
}

export function filterActiveFoundItems<
  T extends Pick<FoundItem, 'status' | 'active' | 'isPublic'>,
>(items: T[]): T[] {
  return items.filter((f) => isFoundItemActive(f));
}

export function filterMatchableFoundItems<
  T extends Pick<FoundItem, 'status' | 'active' | 'isPublic'>,
>(items: T[]): T[] {
  return items.filter((f) => isFoundItemActive(f));
}

export function filterServerMatchInputs<
  TLost extends { status?: string; active?: boolean },
  TFound extends { status?: string; active?: boolean },
>(lostItem: TLost, foundItems: TFound[]): TFound[] {
  const lostStatus = (lostItem.status || '').toLowerCase();
  if (
    lostItem.active === false ||
    lostStatus === 'recovered' ||
    lostStatus === 'archived'
  ) {
    return [];
  }

  return foundItems.filter((f) => {
    const s = (f.status || '').toLowerCase();
    return (
      f.active !== false &&
      s !== 'recovered' &&
      s !== 'returned' &&
      s !== 'archived'
    );
  });
}

export function isMatchClosedByRecovery(
  match: Pick<ItemMatch, 'id' | 'lostId' | 'foundId'>,
  recoveries: Array<Pick<RecoveryRecord, 'matchId' | 'lostId' | 'foundId' | 'stage'>>,
  lostReports: Array<Pick<LostReport, 'id' | 'status' | 'active'>>,
  foundItems: Array<Pick<FoundItem, 'id' | 'status' | 'active'>>
): boolean {
  if (
    recoveries.some(
      (r) =>
        r.stage === 'completed' &&
        (r.matchId === match.id || r.lostId === match.lostId || r.foundId === match.foundId)
    )
  ) {
    return true;
  }

  const lostDoc = lostReports.find((l) => l.id === match.lostId);
  if (lostDoc && isLostReportRecovered(lostDoc)) {
    return true;
  }

  const foundDoc = foundItems.find((f) => f.id === match.foundId);
  if (foundDoc && isFoundItemReturned(foundDoc)) {
    return true;
  }

  return false;
}

export function filterActiveMatches<T extends Pick<ItemMatch, 'id' | 'lostId' | 'foundId'>>(
  matches: T[],
  recoveries: Array<Pick<RecoveryRecord, 'matchId' | 'lostId' | 'foundId' | 'stage'>>,
  lostReports: Array<Pick<LostReport, 'id' | 'status' | 'active'>>,
  foundItems: Array<Pick<FoundItem, 'id' | 'status' | 'active'>>
): T[] {
  return matches.filter(
    (m) => !isMatchClosedByRecovery(m, recoveries, lostReports, foundItems)
  );
}

export interface RecoveryConfirmInput {
  matchId: string;
  lostId: string;
  foundId: string;
  ownerId: string;
  finderId: string;
  itemName: string;
  pickupLocation?: string;
  notes?: string;
}

export interface RecoveryTxSnapshot<T> {
  exists: boolean;
  data: T | undefined;
}

export interface RecoveryTxAdapter<TTimestamp = unknown> {
  adminUser: { uid: string; email?: string | null } | null;
  nowTimestamp: () => TTimestamp;
  getLost: (lostId: string) => Promise<RecoveryTxSnapshot<Pick<LostReport, 'status' | 'active'>>>;
  getFound: (foundId: string) => Promise<RecoveryTxSnapshot<Pick<FoundItem, 'status' | 'active'>>>;
  getMatch: (matchId: string) => Promise<RecoveryTxSnapshot<Pick<ItemMatch, 'status'>>>;
  getRecovery: (
    recoveryId: string
  ) => Promise<RecoveryTxSnapshot<Pick<RecoveryRecord, 'stage' | 'pickupLocation'>>>;
  updateLost: (lostId: string, patch: Record<string, unknown>) => void;
  updateFound: (foundId: string, patch: Record<string, unknown>) => void;
  updateMatch: (matchId: string, patch: Record<string, unknown>) => void;
  updateRecovery: (recoveryId: string, patch: Record<string, unknown>) => void;
  createRecovery: (recoveryId: string, payload: Record<string, unknown>) => void;
  createNotification: (notificationId: string, payload: Record<string, unknown>) => void;
}

function clampText(val: string | undefined | null, max: number): string {
  return (val ?? '').trim().slice(0, max);
}

/**
 * Pure, atomic recovery workflow executed inside a Firestore runTransaction.
 * Guarantees:
 * - Requires authenticated admin user (enforced server-side by firestore.rules isAdmin()).
 * - Requires owner match confirmation (match status must be 'claim_submitted' or 'claimed', never 'pending'/'rejected').
 * - Prevents duplicate recoveries across lost_reports, found_items, and recoveries.
 * - Updates lost report -> status: 'RECOVERED', active: false, isPublic: false, recoveredAt.
 * - Updates found item -> status: 'RETURNED', active: false, isPublic: false, recoveredAt.
 * - Creates or finalizes deterministic recoveries/rec_{matchId} record.
 * - Preserves all documents (never deletes).
 * - Notifies both owner and finder.
 */
export async function executeRecoveryTransaction<TTimestamp>(
  tx: RecoveryTxAdapter<TTimestamp>,
  input: RecoveryConfirmInput
): Promise<string> {
  if (!tx.adminUser || !tx.adminUser.uid) {
    throw new RecoveryValidationError('Administrator authentication is required.');
  }

  const recoveryId = `rec_${input.matchId}`.slice(0, 128);

  const [lostSnap, foundSnap, matchSnap, recoverySnap] = await Promise.all([
    tx.getLost(input.lostId),
    tx.getFound(input.foundId),
    tx.getMatch(input.matchId),
    tx.getRecovery(recoveryId),
  ]);

  if (!lostSnap.exists || !foundSnap.exists || !lostSnap.data || !foundSnap.data) {
    throw new RecoveryValidationError(
      'Cannot finalize recovery: one or both item reports do not exist.'
    );
  }

  if (!matchSnap.exists || !matchSnap.data) {
    throw new RecoveryValidationError(
      'Cannot finalize recovery: no verified match record exists for these items.'
    );
  }

  if (matchSnap.data.status !== 'claim_submitted' && matchSnap.data.status !== 'claimed') {
    throw new RecoveryValidationError(
      'Owner confirmation of the match is required before an administrator can confirm final recovery.'
    );
  }

  if (
    isLostReportRecovered(lostSnap.data) ||
    isFoundItemReturned(foundSnap.data) ||
    (recoverySnap.exists && recoverySnap.data?.stage === 'completed')
  ) {
    throw new RecoveryValidationError(
      'Recovery has already been confirmed for this item. Duplicate recovery prevented.'
    );
  }

  const now = tx.nowTimestamp();

  // 1. Update lost report -> RECOVERED, active: false, isPublic: false, recoveredAt
  tx.updateLost(input.lostId, {
    status: 'RECOVERED',
    active: false,
    isPublic: false,
    recoveredAt: now,
    updatedAt: now,
  });

  // 2. Update found item -> RETURNED, active: false, isPublic: false, recoveredAt
  tx.updateFound(input.foundId, {
    status: 'RETURNED',
    active: false,
    isPublic: false,
    recoveredAt: now,
    updatedAt: now,
  });

  // 3. Mark match claimed if still claim_submitted
  if (matchSnap.data.status !== 'claimed') {
    tx.updateMatch(input.matchId, {
      status: 'claimed',
      updatedAt: now,
    });
  }

  const cleanItemName = clampText(input.itemName, 120) || 'Recovered Item';
  const cleanPickup =
    clampText(input.pickupLocation, 160) ||
    clampText(recoverySnap.data?.pickupLocation, 160) ||
    'Campus Lost & Found Desk';
  const cleanNotes = clampText(input.notes, 500);
  const adminEmail = clampText(tx.adminUser.email || 'admin@campus.edu', 180);

  // 4. Create or update deterministic recovery record
  if (recoverySnap.exists) {
    const recUpdate: Record<string, unknown> = {
      pickupLocation: cleanPickup,
      stage: 'completed',
      recoveredAt: now,
      confirmedByAdminId: tx.adminUser.uid,
      confirmedByAdminEmail: adminEmail,
      updatedAt: now,
    };
    if (cleanNotes) recUpdate.notes = cleanNotes;
    tx.updateRecovery(recoveryId, recUpdate);
  } else {
    const recCreate: Record<string, unknown> = {
      matchId: input.matchId,
      lostId: input.lostId,
      foundId: input.foundId,
      ownerId: input.ownerId,
      finderId: input.finderId,
      itemName: cleanItemName,
      pickupLocation: cleanPickup,
      ...(cleanNotes ? { notes: cleanNotes } : {}),
      stage: 'completed',
      recoveredAt: now,
      confirmedByAdminId: tx.adminUser.uid,
      confirmedByAdminEmail: adminEmail,
      createdAt: now,
      updatedAt: now,
    };
    tx.createRecovery(recoveryId, recCreate);
  }

  // 5. Notify both owner and finder atomically with deterministic IDs
  const notifInputs = buildRecoveryApprovedNotifications({
    recoveryId,
    ownerId: input.ownerId,
    finderId: input.finderId,
    itemName: cleanItemName,
    adminUid: tx.adminUser.uid,
  });

  for (const notif of notifInputs) {
    tx.createNotification(notif.id, toNotificationDocumentPayload(notif, now));
  }

  return recoveryId;
}

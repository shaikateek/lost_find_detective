import type { ItemMatch, NotificationItem, RecoveryStage } from '../types/app';

export interface NotificationCreateInput {
  id: string;
  dedupeKey: string;
  userId: string;
  senderId: string;
  title: string;
  message: string;
  type: NotificationItem['type'];
  relatedId?: string;
}

export interface NotificationStoreAdapter<TTimestamp = unknown> {
  nowTimestamp: () => TTimestamp;
  exists: (notificationId: string) => Promise<boolean>;
  create: (notificationId: string, payload: Record<string, unknown>) => Promise<void>;
}

function clampText(val: string | undefined | null, max: number): string {
  return (val ?? '').trim().slice(0, max);
}

function sanitizeIdPart(raw: string): string {
  return raw.replace(/[^a-zA-Z0-9_-]/g, '_').replace(/_+/g, '_');
}

function fnv1aHex(input: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16).padStart(8, '0');
}

/**
 * Generates a deterministic, Firestore-safe ID (^[a-zA-Z0-9_\-]+$, max 128 chars)
 * so duplicate events map to the exact same notification document ID.
 */
export function buildNotificationId(
  prefix: string,
  eventId: string,
  recipientId: string
): string {
  const full = `${sanitizeIdPart(prefix)}_${sanitizeIdPart(eventId)}_${sanitizeIdPart(recipientId)}`;
  if (full.length <= 128) {
    return full;
  }
  const suffix = fnv1aHex(full);
  return `${full.slice(0, 119)}_${suffix}`;
}

export function buildMatchNotificationPayloads(params: {
  match: Pick<
    ItemMatch,
    'id' | 'lostOwnerId' | 'finderId' | 'lostItemName' | 'foundItemName' | 'foundLocation' | 'score'
  >;
  actorUid: string;
}): NotificationCreateInput[] {
  const { match, actorUid } = params;
  const lostName = clampText(match.lostItemName, 60) || 'Lost Item';
  const foundName = clampText(match.foundItemName, 60) || 'Found Item';
  const foundLoc = clampText(match.foundLocation, 60) || 'campus';
  const score = Math.max(0, Math.min(100, Math.round(match.score)));

  const ownerNotifId = buildNotificationId('notif_match', match.id, match.lostOwnerId);
  const list: NotificationCreateInput[] = [
    {
      id: ownerNotifId,
      dedupeKey: ownerNotifId,
      userId: match.lostOwnerId,
      senderId: actorUid,
      title: clampText(`AI Match Found (${score}%)`, 120),
      message: clampText(
        `"${foundName}" found near ${foundLoc} matches your lost "${lostName}".`,
        500
      ),
      type: 'match',
      relatedId: match.id,
    },
  ];

  if (match.finderId && match.finderId !== match.lostOwnerId) {
    const finderNotifId = buildNotificationId('notif_match', match.id, match.finderId);
    list.push({
      id: finderNotifId,
      dedupeKey: finderNotifId,
      userId: match.finderId,
      senderId: actorUid,
      title: clampText(`Potential Match Detected (${score}%)`, 120),
      message: clampText(
        `"${foundName}" you logged matches a lost "${lostName}" report. Owner verification may follow.`,
        500
      ),
      type: 'match',
      relatedId: match.id,
    });
  }

  return list;
}

export function buildClaimSubmittedNotificationPayload(params: {
  match: Pick<ItemMatch, 'id' | 'finderId' | 'foundItemName'>;
  actorUid: string;
}): NotificationCreateInput {
  const { match, actorUid } = params;
  const foundName = clampText(match.foundItemName, 80) || 'Found Item';
  const id = buildNotificationId('notif_claim_sub', match.id, match.finderId);

  return {
    id,
    dedupeKey: id,
    userId: match.finderId,
    senderId: actorUid,
    title: 'Ownership Claim Submitted',
    message: clampText(
      `Someone answered verification questions for "${foundName}". Review and confirm in Ownership Verification.`,
      500
    ),
    type: 'claim',
    relatedId: match.id,
  };
}

export function buildClaimReviewedNotificationPayload(params: {
  match: Pick<ItemMatch, 'id' | 'lostOwnerId' | 'foundItemName'>;
  outcome: 'approved' | 'rejected';
  recoveryId?: string;
  actorUid: string;
}): NotificationCreateInput {
  const { match, outcome, recoveryId, actorUid } = params;
  const foundName = clampText(match.foundItemName, 80) || 'Item';

  if (outcome === 'approved') {
    const id = buildNotificationId('notif_claim_ok', match.id, match.lostOwnerId);
    return {
      id,
      dedupeKey: id,
      userId: match.lostOwnerId,
      senderId: actorUid,
      title: 'Claim Approved',
      message: clampText(
        `Your ownership claim for "${foundName}" was approved! Track pickup details in Recovery Tracking.`,
        500
      ),
      type: 'confirmed',
      relatedId: recoveryId || match.id,
    };
  }

  const id = buildNotificationId('notif_claim_rej', match.id, match.lostOwnerId);
  return {
    id,
    dedupeKey: id,
    userId: match.lostOwnerId,
    senderId: actorUid,
    title: 'Claim Not Verified',
    message: clampText(
      `The finder reviewed your answers and could not verify ownership for "${foundName}".`,
      500
    ),
    type: 'claim',
    relatedId: match.id,
  };
}

export function buildRecoveryApprovedNotifications(params: {
  recoveryId: string;
  ownerId: string;
  finderId: string;
  itemName: string;
  adminUid: string;
}): NotificationCreateInput[] {
  const cleanItemName = clampText(params.itemName, 120) || 'Recovered Item';
  const ownerNotifId = buildNotificationId('notif_rec_done', params.recoveryId, params.ownerId);

  const items: NotificationCreateInput[] = [
    {
      id: ownerNotifId,
      dedupeKey: ownerNotifId,
      userId: params.ownerId,
      senderId: params.adminUid,
      title: 'Item Marked RECOVERED',
      message: clampText(
        `Campus admin confirmed hand-back for "${cleanItemName}". Status is now RECOVERED.`,
        500
      ),
      type: 'recovery',
      relatedId: params.recoveryId,
    },
  ];

  if (params.finderId && params.finderId !== params.ownerId) {
    const finderNotifId = buildNotificationId('notif_rec_done', params.recoveryId, params.finderId);
    items.push({
      id: finderNotifId,
      dedupeKey: finderNotifId,
      userId: params.finderId,
      senderId: params.adminUid,
      title: 'Found Item Marked RETURNED',
      message: clampText(
        `Campus admin confirmed "${cleanItemName}" was returned to its owner. Thank you!`,
        500
      ),
      type: 'recovery',
      relatedId: params.recoveryId,
    });
  }

  return items;
}

export function buildRecoveryProgressNotificationPayload(params: {
  recoveryId: string;
  recipientId: string;
  actorUid: string;
  itemName: string;
  stage: Exclude<RecoveryStage, 'completed'>;
  pickupLocation: string;
}): NotificationCreateInput {
  const cleanItemName = clampText(params.itemName, 80) || 'Item';
  const cleanPickup = clampText(params.pickupLocation, 120) || 'Campus Desk';
  const stageLabel = params.stage.replace('_', ' ');
  const id = buildNotificationId(
    `notif_rec_prog_${params.stage}`,
    params.recoveryId,
    params.recipientId
  );

  return {
    id,
    dedupeKey: id,
    userId: params.recipientId,
    senderId: params.actorUid,
    title: clampText(`Recovery Updated: ${stageLabel}`, 120),
    message: clampText(
      `"${cleanItemName}" handover is now at stage "${stageLabel}" (${cleanPickup}).`,
      500
    ),
    type: 'recovery',
    relatedId: params.recoveryId,
  };
}

export function toNotificationDocumentPayload<TTimestamp>(
  input: NotificationCreateInput,
  createdAt: TTimestamp
): Record<string, unknown> {
  const payload: Record<string, unknown> = {
    userId: input.userId,
    senderId: input.senderId,
    title: clampText(input.title, 120),
    message: clampText(input.message, 500),
    type: input.type,
    dedupeKey: input.dedupeKey,
    read: false,
    createdAt,
  };
  const rel = clampText(input.relatedId, 128);
  if (rel) {
    payload.relatedId = rel;
  }
  return payload;
}

/**
 * Idempotently writes a notification only if a record with the same deterministic
 * ID does not already exist, preventing duplicate notifications across retries.
 */
export async function sendNotificationIdempotent<TTimestamp>(
  adapter: NotificationStoreAdapter<TTimestamp>,
  input: NotificationCreateInput
): Promise<{ created: boolean; id: string }> {
  const alreadyExists = await adapter.exists(input.id);
  if (alreadyExists) {
    return { created: false, id: input.id };
  }

  const payload = toNotificationDocumentPayload(input, adapter.nowTimestamp());
  await adapter.create(input.id, payload);
  return { created: true, id: input.id };
}

export function countUnreadNotifications(
  notifications: ReadonlyArray<Pick<NotificationItem, 'read'>>
): number {
  let count = 0;
  for (const n of notifications) {
    if (!n.read) count += 1;
  }
  return count;
}

export function dedupeNotifications<T extends Pick<NotificationItem, 'id' | 'dedupeKey'>>(
  notifications: readonly T[]
): T[] {
  const seen = new Set<string>();
  const result: T[] = [];
  for (const item of notifications) {
    const key = item.dedupeKey || item.id;
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(item);
  }
  return result;
}

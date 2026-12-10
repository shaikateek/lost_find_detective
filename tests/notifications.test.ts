import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import {
  buildClaimReviewedNotificationPayload,
  buildClaimSubmittedNotificationPayload,
  buildMatchNotificationPayloads,
  buildNotificationId,
  buildRecoveryApprovedNotifications,
  buildRecoveryProgressNotificationPayload,
  countUnreadNotifications,
  dedupeNotifications,
  sendNotificationIdempotent,
  type NotificationStoreAdapter,
} from '../src/lib/notifications.ts';
import type { NotificationItem } from '../src/types/app.ts';

function createMemoryNotificationAdapter() {
  const docs = new Map<string, Record<string, unknown>>();
  let createCalls = 0;

  const adapter: NotificationStoreAdapter<string> = {
    nowTimestamp: () => 'SERVER_TIME',
    exists: async (id) => docs.has(id),
    create: async (id, payload) => {
      createCalls += 1;
      docs.set(id, payload);
    },
  };

  return {
    docs,
    adapter,
    getCreateCalls: () => createCalls,
  };
}

test('potential match detection notifies both lost owner and finder without self-duplication', async () => {
  const { docs, adapter } = createMemoryNotificationAdapter();

  const notifications = buildMatchNotificationPayloads({
    match: {
      id: 'lost_1_found_1',
      lostOwnerId: 'owner_1',
      finderId: 'finder_2',
      lostItemName: 'Silver MacBook Pro',
      foundItemName: 'Apple Laptop 14"',
      foundLocation: 'Engineering Hall',
      score: 94,
    },
    actorUid: 'owner_1',
  });

  assert.equal(notifications.length, 2);
  for (const n of notifications) {
    const res = await sendNotificationIdempotent(adapter, n);
    assert.equal(res.created, true);
  }

  const ownerDoc = docs.get(notifications[0].id);
  const finderDoc = docs.get(notifications[1].id);
  assert.equal(ownerDoc?.userId, 'owner_1');
  assert.equal(ownerDoc?.type, 'match');
  assert.equal(ownerDoc?.read, false);
  assert.equal(finderDoc?.userId, 'finder_2');
  assert.equal(finderDoc?.type, 'match');
  assert.equal(finderDoc?.relatedId, 'lost_1_found_1');

  // Same user testing lost + found only generates 1 notification
  const selfOnly = buildMatchNotificationPayloads({
    match: {
      id: 'lost_self_found_self',
      lostOwnerId: 'user_same',
      finderId: 'user_same',
      lostItemName: 'Keys',
      foundItemName: 'Keys',
      foundLocation: 'Quad',
      score: 88,
    },
    actorUid: 'user_same',
  });
  assert.equal(selfOnly.length, 1);
  assert.equal(selfOnly[0].userId, 'user_same');
});

test('claim submission and claim review (approved and rejected) create correct targeted notifications', async () => {
  const { docs, adapter } = createMemoryNotificationAdapter();

  const claimSubmitted = buildClaimSubmittedNotificationPayload({
    match: {
      id: 'm_10',
      finderId: 'finder_2',
      foundItemName: 'Leather Wallet',
    },
    actorUid: 'owner_1',
  });
  await sendNotificationIdempotent(adapter, claimSubmitted);
  assert.equal(docs.get(claimSubmitted.id)?.userId, 'finder_2');
  assert.equal(docs.get(claimSubmitted.id)?.type, 'claim');

  const claimApproved = buildClaimReviewedNotificationPayload({
    match: {
      id: 'm_10',
      lostOwnerId: 'owner_1',
      foundItemName: 'Leather Wallet',
    },
    outcome: 'approved',
    recoveryId: 'rec_m_10',
    actorUid: 'finder_2',
  });
  await sendNotificationIdempotent(adapter, claimApproved);
  assert.equal(docs.get(claimApproved.id)?.userId, 'owner_1');
  assert.equal(docs.get(claimApproved.id)?.type, 'confirmed');
  assert.equal(docs.get(claimApproved.id)?.relatedId, 'rec_m_10');

  const claimRejected = buildClaimReviewedNotificationPayload({
    match: {
      id: 'm_11',
      lostOwnerId: 'owner_1',
      foundItemName: 'Black Backpack',
    },
    outcome: 'rejected',
    actorUid: 'finder_2',
  });
  await sendNotificationIdempotent(adapter, claimRejected);
  assert.equal(docs.get(claimRejected.id)?.userId, 'owner_1');
  assert.equal(docs.get(claimRejected.id)?.type, 'claim');
  assert.equal(docs.get(claimRejected.id)?.relatedId, 'm_11');
});

test('recovery approval notifies both owner and finder with deterministic recovery IDs', async () => {
  const { docs, adapter } = createMemoryNotificationAdapter();

  const approvalNotifs = buildRecoveryApprovedNotifications({
    recoveryId: 'rec_m_10',
    ownerId: 'owner_1',
    finderId: 'finder_2',
    itemName: 'Leather Wallet',
    adminUid: 'admin_99',
  });

  assert.equal(approvalNotifs.length, 2);
  for (const n of approvalNotifs) {
    await sendNotificationIdempotent(adapter, n);
  }

  assert.equal(docs.get(approvalNotifs[0].id)?.userId, 'owner_1');
  assert.equal(docs.get(approvalNotifs[0].id)?.type, 'recovery');
  assert.match(String(docs.get(approvalNotifs[0].id)?.title), /RECOVERED/);

  assert.equal(docs.get(approvalNotifs[1].id)?.userId, 'finder_2');
  assert.equal(docs.get(approvalNotifs[1].id)?.type, 'recovery');
  assert.match(String(docs.get(approvalNotifs[1].id)?.title), /RETURNED/);
});

test('prevents duplicate notifications when identical events fire multiple times', async () => {
  const { docs, adapter, getCreateCalls } = createMemoryNotificationAdapter();

  const matchNotifs = buildMatchNotificationPayloads({
    match: {
      id: 'm_dup_1',
      lostOwnerId: 'owner_1',
      finderId: 'finder_2',
      lostItemName: 'ID Card',
      foundItemName: 'Student ID Card',
      foundLocation: 'Cafeteria',
      score: 97,
    },
    actorUid: 'owner_1',
  });

  // First fire creates 2 notifications
  for (const n of matchNotifs) {
    const res = await sendNotificationIdempotent(adapter, n);
    assert.equal(res.created, true);
  }
  assert.equal(getCreateCalls(), 2);

  // Repeated/concurrent trigger skips duplicates without writing
  for (const n of matchNotifs) {
    const res = await sendNotificationIdempotent(adapter, n);
    assert.equal(res.created, false);
  }
  assert.equal(getCreateCalls(), 2);
  assert.equal(docs.size, 2);

  // Progress notification deduplication for same stage
  const prog = buildRecoveryProgressNotificationPayload({
    recoveryId: 'rec_m_dup_1',
    recipientId: 'owner_1',
    actorUid: 'finder_2',
    itemName: 'ID Card',
    stage: 'pickup_scheduled',
    pickupLocation: 'Main Library Desk',
  });
  assert.equal((await sendNotificationIdempotent(adapter, prog)).created, true);
  assert.equal((await sendNotificationIdempotent(adapter, prog)).created, false);

  // Long notification IDs stay <= 128 chars and match Firestore ID regex
  const longId = buildNotificationId('notif_match', 'a'.repeat(120), 'u'.repeat(40));
  assert.ok(longId.length <= 128);
  assert.match(longId, /^[a-zA-Z0-9_\-]+$/);
});

test('tracks unread notification counts and deduplicates list items cleanly', () => {
  const list: NotificationItem[] = [
    {
      id: 'n1',
      dedupeKey: 'k1',
      userId: 'u1',
      senderId: 'u2',
      title: 'Match',
      message: 'Match detected',
      type: 'match',
      read: false,
    },
    {
      id: 'n1_dup',
      dedupeKey: 'k1',
      userId: 'u1',
      senderId: 'u2',
      title: 'Match',
      message: 'Match detected',
      type: 'match',
      read: false,
    },
    {
      id: 'n2',
      dedupeKey: 'k2',
      userId: 'u1',
      senderId: 'u2',
      title: 'Claim Approved',
      message: 'Approved',
      type: 'confirmed',
      read: true,
    },
    {
      id: 'n3',
      dedupeKey: 'k3',
      userId: 'u1',
      senderId: 'admin',
      title: 'Recovered',
      message: 'Done',
      type: 'recovery',
      read: false,
    },
  ];

  const deduped = dedupeNotifications(list);
  assert.equal(deduped.length, 3);
  assert.equal(countUnreadNotifications(deduped), 2);

  // Marking n1 read reduces unread count to 1
  const afterSingleRead = deduped.map((item) =>
    item.id === 'n1' ? { ...item, read: true } : item
  );
  assert.equal(countUnreadNotifications(afterSingleRead), 1);

  // Marking all read reduces unread count to 0
  const afterAllRead = afterSingleRead.map((item) => ({ ...item, read: true }));
  assert.equal(countUnreadNotifications(afterAllRead), 0);
});

test('firestore.rules enforces strict user-specific notification permissions and participant-scoped creation', () => {
  const rulesPath = path.resolve(process.cwd(), 'firestore.rules');
  const rules = fs.readFileSync(rulesPath, 'utf8');

  assert.match(
    rules,
    /allow get: if isValidId\(notificationId\) && isSignedIn\(\) && existing\(\)\.userId == request\.auth\.uid;/
  );
  assert.match(
    rules,
    /allow list: if isSignedIn\(\) && resource\.data\.userId == request\.auth\.uid;/
  );
  assert.match(rules, /function isMatchParticipantNotification\(data\)/);
  assert.match(rules, /function isRecoveryParticipantNotification\(data\)/);
  assert.match(
    rules,
    /incoming\(\)\.diff\(existing\(\)\)\.affectedKeys\(\)\.hasOnly\(\['read'\]\)/
  );
  assert.match(
    rules,
    /allow delete: if isValidId\(notificationId\) && isVerifiedEmail\(\) && existing\(\)\.userId == request\.auth\.uid;/
  );
});

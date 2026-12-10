import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import {
  RecoveryValidationError,
  executeRecoveryTransaction,
  filterActiveFoundItems,
  filterActiveLostReports,
  filterActiveMatches,
  filterMatchableFoundItems,
  filterServerMatchInputs,
  isFoundItemActive,
  isFoundItemReturned,
  isLostReportActive,
  isLostReportRecovered,
  isMatchClosedByRecovery,
  type RecoveryTxAdapter,
} from '../src/lib/recoveryWorkflow.ts';
import type { FoundItem, ItemMatch, LostReport, RecoveryRecord } from '../src/types/app.ts';

interface InMemoryStore {
  lost: Map<string, LostReport & Record<string, unknown>>;
  found: Map<string, FoundItem & Record<string, unknown>>;
  matches: Map<string, ItemMatch & Record<string, unknown>>;
  recoveries: Map<string, RecoveryRecord & Record<string, unknown>>;
  notifications: Array<Record<string, unknown>>;
}

function createSeedStore(): InMemoryStore {
  return {
    lost: new Map([
      [
        'lost_1',
        {
          id: 'lost_1',
          ownerId: 'owner_uid_1',
          ownerName: 'Alex Rivera',
          itemName: 'Navy Herschel Backpack',
          category: 'bag',
          color: 'Navy',
          description: 'Has brass zipper pull and laptop sleeve',
          location: 'Science Library',
          lastSeenAt: '2026-12-09T14:00:00Z',
          status: 'open',
          active: true,
          isPublic: true,
        },
      ],
    ]),
    found: new Map([
      [
        'found_1',
        {
          id: 'found_1',
          finderId: 'finder_uid_2',
          finderName: 'Maya Chen',
          itemName: 'Blue Canvas Backpack',
          category: 'bag',
          color: 'Navy Blue',
          description: 'Left near library study carrels',
          location: 'Science Library 2F',
          keptLocation: 'Student Union Security Desk',
          status: 'available',
          active: true,
          isPublic: true,
        },
      ],
    ]),
    matches: new Map([
      [
        'lost_1_found_1',
        {
          id: 'lost_1_found_1',
          lostId: 'lost_1',
          lostOwnerId: 'owner_uid_1',
          lostItemName: 'Navy Herschel Backpack',
          foundId: 'found_1',
          finderId: 'finder_uid_2',
          foundItemName: 'Blue Canvas Backpack',
          foundCategory: 'bag',
          foundLocation: 'Science Library 2F',
          foundKeptLocation: 'Student Union Security Desk',
          score: 91,
          reason: 'Color, category, and Science Library location match closely.',
          distinguishingQuestions: ['What keychain is attached inside the front pocket?'],
          status: 'pending',
        },
      ],
    ]),
    recoveries: new Map(),
    notifications: [],
  };
}

/**
 * Simulates Firestore runTransaction semantics:
 * stages all mutations and commits atomically at the end (or rolls back on any error).
 */
async function runSimulatedTransaction(
  store: InMemoryStore,
  adminUser: { uid: string; email?: string | null } | null,
  input: {
    matchId: string;
    lostId: string;
    foundId: string;
    ownerId: string;
    finderId: string;
    itemName: string;
    pickupLocation?: string;
    notes?: string;
  },
  options?: { failOnWriteStep?: 'createRecovery' | 'createNotification' }
): Promise<string> {
  const stagedOps: Array<() => void> = [];
  const txTimestamp = 'SERVER_TIMESTAMP_2026_12_10T05_00_00Z';

  const adapter: RecoveryTxAdapter<string> = {
    adminUser,
    nowTimestamp: () => txTimestamp,
    getLost: async (id) => {
      const doc = store.lost.get(id);
      return { exists: Boolean(doc), data: doc };
    },
    getFound: async (id) => {
      const doc = store.found.get(id);
      return { exists: Boolean(doc), data: doc };
    },
    getMatch: async (id) => {
      const doc = store.matches.get(id);
      return { exists: Boolean(doc), data: doc };
    },
    getRecovery: async (id) => {
      const doc = store.recoveries.get(id);
      return { exists: Boolean(doc), data: doc };
    },
    updateLost: (id, patch) => {
      stagedOps.push(() => {
        const cur = store.lost.get(id);
        if (!cur) throw new Error('Missing lost doc');
        store.lost.set(id, { ...cur, ...patch } as LostReport & Record<string, unknown>);
      });
    },
    updateFound: (id, patch) => {
      stagedOps.push(() => {
        const cur = store.found.get(id);
        if (!cur) throw new Error('Missing found doc');
        store.found.set(id, { ...cur, ...patch } as FoundItem & Record<string, unknown>);
      });
    },
    updateMatch: (id, patch) => {
      stagedOps.push(() => {
        const cur = store.matches.get(id);
        if (!cur) throw new Error('Missing match doc');
        store.matches.set(id, { ...cur, ...patch } as ItemMatch & Record<string, unknown>);
      });
    },
    updateRecovery: (id, patch) => {
      stagedOps.push(() => {
        const cur = store.recoveries.get(id);
        if (!cur) throw new Error('Missing recovery doc');
        store.recoveries.set(id, { ...cur, ...patch } as RecoveryRecord & Record<string, unknown>);
      });
    },
    createRecovery: (id, payload) => {
      stagedOps.push(() => {
        if (options?.failOnWriteStep === 'createRecovery') {
          throw new Error('Simulated Firestore write failure on recovery creation');
        }
        store.recoveries.set(
          id,
          { id, ...payload } as unknown as RecoveryRecord & Record<string, unknown>
        );
      });
    },
    createNotification: (notificationId, payload) => {
      stagedOps.push(() => {
        if (options?.failOnWriteStep === 'createNotification') {
          throw new Error('Simulated Firestore write failure on notification');
        }
        store.notifications.push({ id: notificationId, ...payload });
      });
    },
  };

  const recoveryId = await executeRecoveryTransaction(adapter, input);

  // Atomic commit: if any write throws, restore snapshot (transaction rollback)
  const snapshotLost = structuredClone(store.lost);
  const snapshotFound = structuredClone(store.found);
  const snapshotMatches = structuredClone(store.matches);
  const snapshotRecoveries = structuredClone(store.recoveries);
  const snapshotNotifications = structuredClone(store.notifications);

  try {
    for (const op of stagedOps) {
      op();
    }
    return recoveryId;
  } catch (err) {
    store.lost = snapshotLost;
    store.found = snapshotFound;
    store.matches = snapshotMatches;
    store.recoveries = snapshotRecoveries;
    store.notifications = snapshotNotifications;
    throw err;
  }
}

test('rejects recovery when only AI match exists and owner has not confirmed', async () => {
  const store = createSeedStore();

  await assert.rejects(
    () =>
      runSimulatedTransaction(
        store,
        { uid: 'admin_1', email: 'shaikateek08@gmail.com' },
        {
          matchId: 'lost_1_found_1',
          lostId: 'lost_1',
          foundId: 'found_1',
          ownerId: 'owner_uid_1',
          finderId: 'finder_uid_2',
          itemName: 'Navy Herschel Backpack',
          pickupLocation: 'Student Union Security Desk',
        }
      ),
    (err: unknown) =>
      err instanceof RecoveryValidationError &&
      err.message.includes('Owner confirmation of the match is required')
  );

  // Verify nothing mutated or became recovered
  assert.equal(store.lost.get('lost_1')?.status, 'open');
  assert.equal(store.lost.get('lost_1')?.active, true);
  assert.equal(store.found.get('found_1')?.status, 'available');
  assert.equal(store.found.get('found_1')?.active, true);
  assert.equal(store.recoveries.size, 0);
});

test('rejects recovery confirmation when caller is not authenticated as admin', async () => {
  const store = createSeedStore();
  store.matches.get('lost_1_found_1')!.status = 'claimed';

  await assert.rejects(
    () =>
      runSimulatedTransaction(store, null, {
        matchId: 'lost_1_found_1',
        lostId: 'lost_1',
        foundId: 'found_1',
        ownerId: 'owner_uid_1',
        finderId: 'finder_uid_2',
        itemName: 'Navy Herschel Backpack',
      }),
    (err: unknown) => err instanceof RecoveryValidationError
  );

  assert.equal(store.lost.get('lost_1')?.status, 'open');
  assert.equal(store.found.get('found_1')?.status, 'available');
});

test('atomically marks lost RECOVERED, found RETURNED, sets active: false, creates recovery record, preserves docs, and notifies both users', async () => {
  const store = createSeedStore();
  // Owner confirmed match & finder verified ownership
  store.matches.get('lost_1_found_1')!.status = 'claimed';

  const recoveryId = await runSimulatedTransaction(
    store,
    { uid: 'admin_uid_1', email: 'shaikateek08@gmail.com' },
    {
      matchId: 'lost_1_found_1',
      lostId: 'lost_1',
      foundId: 'found_1',
      ownerId: 'owner_uid_1',
      finderId: 'finder_uid_2',
      itemName: 'Navy Herschel Backpack',
      pickupLocation: 'Student Union Security Desk',
      notes: 'Student ID checked at desk hand-back',
    }
  );

  assert.equal(recoveryId, 'rec_lost_1_found_1');

  // Requirement 4: Lost report updated with RECOVERED, recoveredAt, active: false
  const lostAfter = store.lost.get('lost_1');
  assert.ok(lostAfter, 'Lost report document must be preserved, not deleted');
  assert.equal(lostAfter.status, 'RECOVERED');
  assert.equal(lostAfter.active, false);
  assert.equal(lostAfter.isPublic, false);
  assert.equal(lostAfter.recoveredAt, 'SERVER_TIMESTAMP_2026_12_10T05_00_00Z');

  // Requirement 5: Found item updated with RETURNED and active: false
  const foundAfter = store.found.get('found_1');
  assert.ok(foundAfter, 'Found item document must be preserved, not deleted');
  assert.equal(foundAfter.status, 'RETURNED');
  assert.equal(foundAfter.active, false);
  assert.equal(foundAfter.isPublic, false);
  assert.equal(foundAfter.recoveredAt, 'SERVER_TIMESTAMP_2026_12_10T05_00_00Z');

  // Requirement 7: Recovery record created in recoveries with IDs & confirmation details
  const recAfter = store.recoveries.get('rec_lost_1_found_1');
  assert.ok(recAfter);
  assert.equal(recAfter.matchId, 'lost_1_found_1');
  assert.equal(recAfter.lostId, 'lost_1');
  assert.equal(recAfter.foundId, 'found_1');
  assert.equal(recAfter.ownerId, 'owner_uid_1');
  assert.equal(recAfter.finderId, 'finder_uid_2');
  assert.equal(recAfter.stage, 'completed');
  assert.equal(recAfter.confirmedByAdminId, 'admin_uid_1');
  assert.equal(recAfter.confirmedByAdminEmail, 'shaikateek08@gmail.com');
  assert.equal(recAfter.recoveredAt, 'SERVER_TIMESTAMP_2026_12_10T05_00_00Z');

  // Both users notified
  assert.equal(store.notifications.length, 2);
  assert.deepEqual(
    store.notifications.map((n) => n.userId),
    ['owner_uid_1', 'finder_uid_2']
  );

  // Requirement 6: Both items are excluded from active lists and AI matching
  assert.equal(isLostReportRecovered(lostAfter), true);
  assert.equal(isLostReportActive(lostAfter), false);
  assert.equal(isFoundItemReturned(foundAfter), true);
  assert.equal(isFoundItemActive(foundAfter), false);
  assert.equal(filterActiveLostReports(Array.from(store.lost.values())).length, 0);
  assert.equal(filterActiveFoundItems(Array.from(store.found.values())).length, 0);
  assert.equal(filterMatchableFoundItems(Array.from(store.found.values())).length, 0);
});

test('allows admin confirmation when owner submitted match claim (claim_submitted) and transitions match to claimed', async () => {
  const store = createSeedStore();
  store.matches.get('lost_1_found_1')!.status = 'claim_submitted';

  await runSimulatedTransaction(
    store,
    { uid: 'admin_uid_1', email: 'shaikateek08@gmail.com' },
    {
      matchId: 'lost_1_found_1',
      lostId: 'lost_1',
      foundId: 'found_1',
      ownerId: 'owner_uid_1',
      finderId: 'finder_uid_2',
      itemName: 'Navy Herschel Backpack',
    }
  );

  assert.equal(store.matches.get('lost_1_found_1')?.status, 'claimed');
  assert.equal(store.lost.get('lost_1')?.status, 'RECOVERED');
  assert.equal(store.found.get('found_1')?.status, 'RETURNED');
});

test('prevents duplicate recovery confirmations once already recovered', async () => {
  const store = createSeedStore();
  store.matches.get('lost_1_found_1')!.status = 'claimed';

  await runSimulatedTransaction(
    store,
    { uid: 'admin_uid_1', email: 'shaikateek08@gmail.com' },
    {
      matchId: 'lost_1_found_1',
      lostId: 'lost_1',
      foundId: 'found_1',
      ownerId: 'owner_uid_1',
      finderId: 'finder_uid_2',
      itemName: 'Navy Herschel Backpack',
    }
  );

  await assert.rejects(
    () =>
      runSimulatedTransaction(
        store,
        { uid: 'admin_uid_1', email: 'shaikateek08@gmail.com' },
        {
          matchId: 'lost_1_found_1',
          lostId: 'lost_1',
          foundId: 'found_1',
          ownerId: 'owner_uid_1',
          finderId: 'finder_uid_2',
          itemName: 'Navy Herschel Backpack',
        }
      ),
    (err: unknown) =>
      err instanceof RecoveryValidationError && err.message.includes('Duplicate recovery prevented')
  );

  assert.equal(store.recoveries.size, 1);
  assert.equal(store.notifications.length, 2);
});

test('rolls back all document updates if transactional write fails mid-flight (no partial updates)', async () => {
  const store = createSeedStore();
  store.matches.get('lost_1_found_1')!.status = 'claimed';

  await assert.rejects(
    () =>
      runSimulatedTransaction(
        store,
        { uid: 'admin_uid_1', email: 'shaikateek08@gmail.com' },
        {
          matchId: 'lost_1_found_1',
          lostId: 'lost_1',
          foundId: 'found_1',
          ownerId: 'owner_uid_1',
          finderId: 'finder_uid_2',
          itemName: 'Navy Herschel Backpack',
        },
        { failOnWriteStep: 'createRecovery' }
      ),
    /Simulated Firestore write failure/
  );

  // Lost report and found item must remain untouched because transaction rolled back
  assert.equal(store.lost.get('lost_1')?.status, 'open');
  assert.equal(store.lost.get('lost_1')?.active, true);
  assert.equal(store.found.get('found_1')?.status, 'available');
  assert.equal(store.found.get('found_1')?.active, true);
  assert.equal(store.recoveries.size, 0);
  assert.equal(store.notifications.length, 0);
});

test('filter helpers exclude RECOVERED, RETURNED, archived, and active:false items while keeping open/available items', () => {
  const lostItems: Array<Pick<LostReport, 'id' | 'status' | 'active' | 'isPublic'>> = [
    { id: 'l1', status: 'open', active: true, isPublic: true },
    { id: 'l2', status: 'RECOVERED', active: false, isPublic: false },
    { id: 'l3', status: 'open', active: false, isPublic: true },
    { id: 'l4', status: 'archived', active: true, isPublic: true },
  ];
  const foundItems: Array<Pick<FoundItem, 'id' | 'status' | 'active' | 'isPublic'>> = [
    { id: 'f1', status: 'available', active: true, isPublic: true },
    { id: 'f2', status: 'RETURNED', active: false, isPublic: false },
    { id: 'f3', status: 'available', active: false, isPublic: true },
    { id: 'f4', status: 'recovered', active: false, isPublic: false },
  ];

  assert.deepEqual(
    filterActiveLostReports(lostItems).map((i) => i.id),
    ['l1']
  );
  assert.deepEqual(
    filterActiveFoundItems(foundItems).map((i) => i.id),
    ['f1']
  );
  assert.deepEqual(
    filterMatchableFoundItems(foundItems).map((i) => i.id),
    ['f1']
  );
});

test('firestore.rules enforces server-side admin role, owner match confirmation, timestamps, and record preservation', () => {
  const rulesPath = path.resolve(process.cwd(), 'firestore.rules');
  const rules = fs.readFileSync(rulesPath, 'utf8');

  // Server-side admin check (not frontend-supplied role)
  assert.match(rules, /function isAdmin\(\)/);
  assert.match(rules, /admins\/\$\(request\.auth\.uid\)/);

  // Lost report RECOVERED transition enforcement
  assert.match(
    rules,
    /incoming\(\)\.status == 'RECOVERED' && incoming\(\)\.active == false && incoming\(\)\.isPublic == false && 'recoveredAt' in incoming\(\) && incoming\(\)\.recoveredAt == request\.time/
  );
  assert.match(
    rules,
    /allow delete: if isValidId\(reportId\) && isVerifiedEmail\(\) && !\(existing\(\)\.status in \['RECOVERED', 'recovered'\]\)/
  );

  // Found item RETURNED transition enforcement
  assert.match(
    rules,
    /incoming\(\)\.status == 'RETURNED' && incoming\(\)\.active == false && incoming\(\)\.isPublic == false && 'recoveredAt' in incoming\(\) && incoming\(\)\.recoveredAt == request\.time/
  );
  assert.match(
    rules,
    /allow delete: if isValidId\(itemId\) && isVerifiedEmail\(\) && !\(existing\(\)\.status in \['RETURNED', 'RECOVERED', 'recovered'\]\)/
  );

  // Recoveries completion requires admin + verified owner match + preserved forever
  assert.match(
    rules,
    /get\(\/databases\/\$\(database\)\/documents\/matches\/\$\(incoming\(\)\.matchId\)\)\.data\.status in \['claim_submitted', 'claimed'\]/
  );
  assert.match(rules, /allow delete: if false;/);

  // Match creation and non-admin updates require active lost & found documents
  assert.match(rules, /function isActiveLostDoc\(lostId\)/);
  assert.match(rules, /function isActiveFoundDoc\(foundId\)/);
  assert.match(rules, /isActiveLostDoc\(incoming\(\)\.lostId\)/);
  assert.match(rules, /isActiveFoundDoc\(incoming\(\)\.foundId\)/);
});

test('server-side AI matching exclusion excludes RECOVERED, RETURNED, archived, and active:false items', () => {
  const candidates = [
    { id: 'f_active', status: 'available', active: true },
    { id: 'f_returned', status: 'RETURNED', active: false },
    { id: 'f_recovered', status: 'recovered', active: false },
    { id: 'f_inactive', status: 'available', active: false },
    { id: 'f_archived', status: 'archived', active: true },
  ];

  // Active lost item only sees active candidate
  const filtered = filterServerMatchInputs({ status: 'open', active: true }, candidates);
  assert.deepEqual(
    filtered.map((c) => c.id),
    ['f_active']
  );

  // Recovered or inactive lost item receives zero candidates
  assert.deepEqual(filterServerMatchInputs({ status: 'RECOVERED', active: false }, candidates), []);
  assert.deepEqual(filterServerMatchInputs({ status: 'open', active: false }, candidates), []);
});

test('filterActiveMatches excludes secondary pending matches once a lost or found item is recovered', () => {
  const matches = [
    { id: 'lost_1_found_1', lostId: 'lost_1', foundId: 'found_1' },
    { id: 'lost_1_found_2', lostId: 'lost_1', foundId: 'found_2' },
    { id: 'lost_3_found_3', lostId: 'lost_3', foundId: 'found_3' },
  ];
  const recoveries = [
    { matchId: 'lost_1_found_1', lostId: 'lost_1', foundId: 'found_1', stage: 'completed' as const },
  ];
  const lostReports = [
    { id: 'lost_1', status: 'RECOVERED' as const, active: false },
    { id: 'lost_3', status: 'open' as const, active: true },
  ];
  const foundItems = [
    { id: 'found_1', status: 'RETURNED' as const, active: false },
    { id: 'found_2', status: 'available' as const, active: true },
    { id: 'found_3', status: 'available' as const, active: true },
  ];

  assert.equal(isMatchClosedByRecovery(matches[1], recoveries, lostReports, foundItems), true);
  assert.equal(isMatchClosedByRecovery(matches[2], recoveries, lostReports, foundItems), false);
  assert.deepEqual(
    filterActiveMatches(matches, recoveries, lostReports, foundItems).map((m) => m.id),
    ['lost_3_found_3']
  );
});

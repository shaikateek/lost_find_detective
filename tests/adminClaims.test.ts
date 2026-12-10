import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import {
  isPendingClaimStatus,
  normalizeLegacyClaimDoc,
  normalizeMatchPendingClaim,
  sortClaimsNewestFirst,
} from '../src/lib/adminClaims.ts';
import type { ItemMatch } from '../src/types/app.ts';

test('normalizes claim_submitted matches with item metadata, submission timestamp, and answers', () => {
  const match: ItemMatch = {
    id: 'lost_9_found_4',
    lostId: 'lost_9',
    lostOwnerId: 'owner_9',
    lostItemName: 'Silver MacBook Air',
    foundId: 'found_4',
    finderId: 'finder_4',
    foundItemName: 'Apple Laptop 13-inch',
    foundCategory: 'laptop',
    foundLocation: 'Engineering Hall 204',
    foundKeptLocation: 'Campus Security Office',
    score: 95,
    reason: 'Model, color, and building match.',
    distinguishingQuestions: ['What sticker is on the lid?'],
    claimAnswers: [
      {
        question: 'What sticker is on the lid?',
        answer: 'Blue NASA hexagon sticker in the bottom-left corner',
      },
    ],
    status: 'claim_submitted',
    createdAt: { seconds: 1700000000 },
    updatedAt: { seconds: 1700003600 },
  };

  const pending = normalizeMatchPendingClaim(match);
  assert.ok(pending);
  assert.equal(pending.source, 'matches');
  assert.equal(pending.foundItemName, 'Apple Laptop 13-inch');
  assert.equal(pending.lostItemName, 'Silver MacBook Air');
  assert.equal(pending.category, 'laptop');
  assert.equal(pending.keptLocation, 'Campus Security Office');
  assert.equal(pending.status, 'claim_submitted');
  assert.equal(pending.claimAnswers.length, 1);
  assert.deepEqual(pending.submittedAt, { seconds: 1700003600 });

  // Non-submitted match ('pending', 'claimed', 'rejected') is excluded from pending claims
  assert.equal(normalizeMatchPendingClaim({ ...match, status: 'pending' }), null);
  assert.equal(normalizeMatchPendingClaim({ ...match, status: 'claimed' }), null);
  assert.equal(normalizeMatchPendingClaim({ ...match, status: 'rejected' }), null);
});

test('normalizes legacy claims collection docs across field variants and filters pending statuses', () => {
  assert.equal(isPendingClaimStatus('pending'), true);
  assert.equal(isPendingClaimStatus('claim_submitted'), true);
  assert.equal(isPendingClaimStatus('submitted'), true);
  assert.equal(isPendingClaimStatus('approved'), false);
  assert.equal(isPendingClaimStatus('rejected'), false);

  const legacy = normalizeLegacyClaimDoc('claim_abc', {
    itemName: 'Hydro Flask Bottle',
    category: 'other',
    location: 'Main Gym',
    status: 'pending',
    submittedAt: '2026-12-10T03:00:00Z',
    answers: [{ question: 'Sticker?', answer: 'Green mountain decal' }],
  });

  assert.ok(legacy);
  assert.equal(legacy.source, 'claims');
  assert.equal(legacy.itemName, 'Hydro Flask Bottle');
  assert.equal(legacy.location, 'Main Gym');
  assert.equal(legacy.claimAnswers[0]?.answer, 'Green mountain decal');

  const resolvedLegacy = normalizeLegacyClaimDoc('claim_done', {
    itemName: 'Keys',
    status: 'claimed',
  });
  assert.equal(resolvedLegacy, null);
});

test('sorts pending claims newest submission first', () => {
  const older = normalizeLegacyClaimDoc('c1', {
    itemName: 'Old Claim',
    status: 'pending',
    createdAt: '2026-12-09T10:00:00Z',
  });
  const newer = normalizeLegacyClaimDoc('c2', {
    itemName: 'New Claim',
    status: 'claim_submitted',
    updatedAt: { seconds: Math.floor(new Date('2026-12-10T05:00:00Z').getTime() / 1000) },
  });

  assert.ok(older && newer);
  const sorted = sortClaimsNewestFirst([older, newer]);
  assert.equal(sorted[0].id, 'c2');
  assert.equal(sorted[1].id, 'c1');
});

test('firestore.rules restricts /claims strictly to admins and blocks public/unrelated reads on matches', () => {
  const rulesPath = path.resolve(process.cwd(), 'firestore.rules');
  const rules = fs.readFileSync(rulesPath, 'utf8');

  assert.match(rules, /match \/claims\/\{claimId\}/);
  assert.match(rules, /allow get: if isValidId\(claimId\) && isSignedIn\(\) && isAdmin\(\);/);
  assert.match(rules, /allow list: if isAdmin\(\);/);
  assert.match(rules, /allow create, update, delete: if false;/);
});

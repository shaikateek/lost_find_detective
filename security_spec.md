# Security Specification — Lost & Found Detective

## 1. Data Invariants
1. **Identity Integrity**: Every user-owned document (`lost_reports.ownerId`, `found_items.finderId`, `notifications.senderId`) must strictly equal `request.auth.uid` on creation and remain immutable on update.
2. **PII Isolation**: User emails, phone numbers, and student ID numbers live exclusively in `/users/{userId}/private/profile`, readable and writable only by the owner (`userId == request.auth.uid`) or a verified admin (`isAdmin()`).
3. **Referential Integrity on Matches & Recoveries**: Creating a match in `/matches/{matchId}` requires `exists()` on both `lost_reports/$(lostId)` and `found_items/$(foundId)`, and the creator must be `lostOwnerId` or `finderId` (or admin). Creating a recovery in `/recoveries/{recoveryId}` requires `exists()` on `matches/$(matchId)` and `ownerId`/`finderId` matching the match participants.
4. **Tiered Claim & Confirmation Workflow**:
   - Only `lostOwnerId` can submit `claimAnswers` on a match (`status` transitions `pending` -> `claim_submitted`).
   - Only `finderId` (or `isAdmin()`) can confirm (`status` transitions to `claimed`) or reject (`status` transitions to `rejected`) a match.
   - Once a match reaches terminal state `claimed` or `rejected`, non-admin users cannot overwrite `status` or `claimAnswers`.
5. **Terminal State Locking on Recoveries**: Once `recoveries/{recoveryId}.stage` reaches `'completed'`, non-admin users cannot modify the document.
6. **Temporal Integrity & Bounded Payloads**: `createdAt` must equal `request.time` on create and never change; `updatedAt` must equal `request.time` on create/update. All strings and arrays enforce strict size limits.
7. **Verified Users & Admin RBAC**: Standard writes require `request.auth.token.email_verified == true`. Admin checks require either `exists(/databases/$(database)/documents/admins/$(request.auth.uid))` or verified `email == "shaikateek08@gmail.com" && email_verified == true`.

## 2. Dirty Dozen Adversarial Payloads (Must Return `PERMISSION_DENIED`)
1. **Identity Spoofing on Lost Report**: Creating `/lost_reports/r1` with `ownerId: "victim-uid"` while authenticated as `"attacker-uid"`.
2. **Shadow Field Injection on Found Item**: Creating `/found_items/f1` with extra ghost field `isAdminApproved: true`.
3. **PII Blanket Read**: Authenticated user `"student-b"` calling `get(/users/student-a/private/profile)`.
4. **Unverified Email Spoofing**: Request where `token.email == "shaikateek08@gmail.com"` and `token.email_verified == false` attempting admin list on `/lost_reports`.
5. **ID Poisoning**: Creating `/lost_reports/<200-char-invalid-id-with-$$>` violating `isValidId()`.
6. **Self-Assigned Admin Escalation**: Non-admin user creating `/admins/<attacker-uid>`.
7. **Orphan Match Creation**: Creating `/matches/m1` referencing non-existent `lostId: "fake-lost-id"`.
8. **Finder-Only Confirm Bypass**: `lostOwnerId` updating `/matches/m1` `status` directly to `'claimed'`.
9. **Terminal State Overwrite**: Non-admin updating `/matches/m1` after `status == 'claimed'`.
10. **Immutable Field Tampering**: Updating `/lost_reports/r1` to change `ownerId` or `createdAt`.
11. **Oversized Array / String Attack**: Sending `distinguishingQuestions` with 20 elements or a 5,000-char `description`.
12. **Client-Spoofed Timestamp**: Creating `/notifications/n1` with `createdAt` set to a past client timestamp instead of `request.time`.

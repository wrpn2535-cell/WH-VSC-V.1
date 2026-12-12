# Firestore Security Specification — FM-WH-002 Backups

## 1. Data Invariants
1. All Firestore reads and writes require an authenticated user (`request.auth != null`) and verified email (`request.auth.token.email_verified == true`) for standard operations.
2. Document IDs across `/users/{userId}`, `/admins/{userId}`, `/backups/{backupId}`, and `/backups/{backupId}/chunks/{chunkId}` must match `^[a-zA-Z0-9_\-]+$` with length <= 128.
3. Users creating `/users/{userId}` can only create their own document (`userId == request.auth.uid`) with `role == 'member'` and cannot self-promote to `'admin'`.
4. PII (`email`) in `/users/{userId}` is never readable by arbitrary signed-in users—strictly owner (`userId == request.auth.uid`) or `isAdmin()`.
5. `/backups/{backupId}` documents require `ownerId == request.auth.uid` on creation, immutable `ownerId`/`backupId`/`createdAt`, server timestamps (`request.time`), and bounded string/int sizes.
6. `/backups/{backupId}/chunks/{chunkId}` chunks enforce Master Gate validation against the parent `/backups/{backupId}` document (`existsAfter` / `getAfter` on atomic batch create; `get` on read/delete) so orphaned chunks cannot be written to another user's backup, and each `payloadPart` is bounded to `<= 600000` characters.
7. List queries on `/users`, `/admins`, and `/backups` enforce `resource.data` or `isAdmin()` directly in `allow list` without relying on client-only filters.

## 2. Adversarial "Dirty Dozen" Payloads (Expected: PERMISSION_DENIED)
1. Unauthenticated read or write to `/backups/bkp_001` (`request.auth == null`).
2. Unverified email account writing to `/backups/bkp_002` (`email_verified == false`).
3. Creating `/users/{uid}` with `role: "admin"` (privilege escalation).
4. Updating `/users/{uid}` to add an undocumented ghost field (`isVerified: true`).
5. Non-admin reading another user's `/users/{otherUid}` PII (`email` leakage).
6. Creating `/backups/bad id with spaces` (ID poisoning regex bypass).
7. Creating `/backups/bkp_003` with `ownerId: "victim-uid"` (identity spoofing).
8. Creating `/backups/bkp_004` with a forged past/future `createdAt` instead of `request.time`.
9. Updating `/backups/bkp_004` to change `ownerId` or `createdAt` (immutable field overwrite).
10. Writing `/backups/bkp_004/chunks/c0` where parent `/backups/bkp_004` belongs to another user (Master Gate violation).
11. Writing `/backups/bkp_004/chunks/c0` without creating/having parent `/backups/bkp_004` (orphaned chunk write).
12. Executing unfiltered `list` query on `/backups` as a non-admin (`resource.data.ownerId != request.auth.uid`).

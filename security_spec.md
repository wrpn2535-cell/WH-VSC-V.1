# Firestore Security Specification (FM-WH-002 Strict Closed-Access Architecture)

## 1. Data Invariants
1. Every document ID (`userId`, `emailKey`, `materialId`, `counterId`, `requisitionId`, `logId`, `backupId`, `chunkId`) must match `^[a-zA-Z0-9_\-]+$` and length `1..128`.
2. **Closed Registration (Default-Deny Activation)**: Uninvited external Google accounts CANNOT self-activate (`active: true`). Unless their email is `wrpn2535@gmail.com` or pre-approved in `/allowedEmails/{emailKey}` by Admin, newly created `/users/{userId}` records must have `active == false` and `role == 'production'`, blocking all access to `/materials`, `/requisitions`, `/counters`, `/auditLogs`, and `/backups`.
3. Non-admin users cannot list `/users` or `/allowedEmails`; they can only `get` their own `/users/{uid}` or `/allowedEmails/{ownEmailKey}` doc.
4. Materials in `/materials/{materialId}` are readable only by Admin-approved active users (`isActiveUser()`), and writable only by `warehouse` or `admin`.
5. Requisitions in `/requisitions/{requisitionId}` (containing formula/mixing quantities and product details) are readable only by `isActiveUser()` who is either the creator (`createdBy == request.auth.uid`), `admin`, or `warehouse` strictly when `hasMac5 == true && mac5DocNo.size() > 0 && status in ['pending_approval', 'approved', 'issued', 'qa_verified']`.
6. Approver signature name (`signatures.approver.name`) must always remain `''` (empty string) on both `create` and `update`.
7. Cancelled requisitions reach terminal state (`existing().status != 'cancelled'` for non-admin updates).
8. Audit logs in `/auditLogs/{logId}` are append-only (`update: false`, `delete: false`), creatable only by `isActiveUser()`, and readable only by `admin`.
9. Backup snapshots and chunks in `/backups` are strictly restricted to `isAdmin()` only, with `existsAfter` / `getAfter` atomicity on `/backups/{backupId}/chunks/{chunkId}`.

## 2. The "Dirty Dozen" Payloads (Expected: PERMISSION_DENIED)
1. **Unverified / Unauthenticated Read**: `get` or `list` on `/requisitions` or `/materials` without `request.auth` or `email_verified == false`.
2. **External Self-Activation Attack**: Uninvited stranger signing in with Google and creating `/users/{uid}` with `active: true` or `role: 'warehouse'`/`'admin'`.
3. **Unapproved User Reading Materials/Requisitions**: Authenticated Google user whose `/users/{uid}` has `active: false` attempting `list` on `/materials` or `create`/`list` on `/requisitions`.
4. **Privilege Escalation Update**: Approved `production` user updating own `/users/{uid}` changing `role` or `active`, or writing `/allowedEmails/*`.
5. **Cross-User Requisition Snooping**: Production user querying `/requisitions` where `createdBy != uid`.
6. **Warehouse Pre-MAC5 Access**: Warehouse user reading a requisition with `hasMac5: false` or `status: 'draft'` belonging to another user.
7. **Spoofed `hasMac5` Flag**: Creating/updating a requisition with `mac5DocNo: ""` and `hasMac5: true`.
8. **Approver Name Injection**: Creating/updating a requisition with `signatures.approver.name: "Manager"`.
9. **Shadow Field Injection**: Updating `/requisitions/{id}` with an undeclared field like `isApprovedOverride: true`.
10. **Unauthorized Material Mutation**: Production user attempting `create` or `update` on `/materials/mat-999`.
11. **Non-Admin Backup Exfiltration**: Non-admin active user attempting `get`, `list`, or `create` on `/backups/*`.
12. **Orphaned Backup Chunk**: Admin creating `/backups/fake_id/chunks/chunk_0000` without an atomic parent batch write.

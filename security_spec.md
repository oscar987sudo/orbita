# Security Spec — Órbita Firestore Rules

## 1. Data Invariants
1. Every document under `/users/{userId}/...` belongs strictly to `userId` (`ownerId == request.auth.uid`).
2. `planId` on `/users/{userId}` can only be initialized to `'gratis'` and cannot be altered by the user.
3. `/users/{userId}/usage/{periodId}` is strictly read-only for clients (no client writes allowed).
4. PII (`email`) is isolated in `/users/{userId}/private/account`, readable only by its owner or a verified admin.
5. Every write requires `request.auth != null && request.auth.token.email_verified == true`.
6. All document IDs match `^[a-zA-Z0-9_\-]+$` with length `<= 128`.
7. `createdAt` and `updatedAt` must equal server `request.time`. `createdAt` and `ownerId` are immutable on update.
8. Shared links (`/sharedLinks/{shareId}`) allow public `get` ONLY when `revoked == false`. Listing is restricted strictly to `resource.data.ownerId == request.auth.uid`.
9. Shared messages (`/sharedLinks/{shareId}/messages/{messageId}`) use the Master Gate (`get()` on parent link) so revoked links immediately block message reads.
10. `/admins/{userId}` is never writable from client SDKs.

## 2. "Dirty Dozen" Adversarial Payloads (Must All Be Denied)
1. **Self-upgrade plan on create**: `POST /users/u1` with `{ planId: "ultra", ... }` -> DENIED (`planId == 'gratis'`).
2. **Self-upgrade plan on update**: `PATCH /users/u1` with `{ planId: "pro" }` -> DENIED (`affectedKeys` excludes `planId`).
3. **Tamper server usage counter**: `POST /users/u1/usage/2026-12` with `{ flashLiteUsed: 0 }` -> DENIED (`allow write: if false`).
4. **Shadow field injection**: `POST /users/u1/folders/f1` adding `{ isAdmin: true }` -> DENIED (`hasOnly`).
5. **Cross-user folder read**: User `u2` reads `/users/u1/folders/f1` -> DENIED (`ownerId` / path check).
6. **Cross-user ownerId spoof**: User `u2` writes `/users/u2/tasks/t1` with `{ ownerId: "u1" }` -> DENIED.
7. **Unverified email write**: User `u1` (`email_verified: false`) writes `/users/u1/notes/n1` -> DENIED.
8. **ID poisoning**: `POST /users/u1/folders/bad$$id!!` -> DENIED (`isValidId`).
9. **Client-spoofed timestamp**: `POST /users/u1/prompts/p1` with `createdAt: "2020-01-01"` -> DENIED (`request.time`).
10. **PII blanket read**: User `u2` reads `/users/u1/private/account` -> DENIED.
11. **Scraping sharedLinks list**: User `u2` runs `list /sharedLinks` without `ownerId == u2` filter -> DENIED (`resource.data.ownerId == request.auth.uid`).
12. **Reading messages of revoked link**: Any non-owner reads `/sharedLinks/s1/messages/m1` when `s1.revoked == true` -> DENIED (Master Gate).

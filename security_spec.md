# Firestore Security Specification

## 1. Data Invariants
- Every document in `/users/{userId}` belongs strictly to the authenticated user whose `request.auth.uid == userId`.
- Document IDs must match `^[a-zA-Z0-9_\-]+$` and be at most 128 characters.
- No user can list `/users` (`allow list: if false`) or read another user's PII (`email`, `displayName`).
- Writes require `request.auth.token.email_verified == true`.
- `uid` and `createdAt` are immutable once created; `createdAt` and `updatedAt` must equal `request.time`.
- Only allowlisted keys (`uid`, `email`, `displayName`, `authProvider`, `lastPasswordResetRequestedAt`, `createdAt`, `updatedAt`) may exist on `/users/{userId}`.

## 2. Dirty Dozen Attack Payloads (Expected: PERMISSION_DENIED)
1. Unauthenticated `get` on `/users/u1`.
2. Signed-in user `u2` attempting `get` on `/users/u1`.
3. Any user attempting `list` on `/users`.
4. Unverified email user (`email_verified: false`) attempting `create` on `/users/u1`.
5. Identity spoofing: `u1` creating `/users/u1` with `uid: "u2"`.
6. Path mismatch: `u1` creating `/users/u2` with `uid: "u1"`.
7. Shadow field injection: `u1` creating `/users/u1` with extra ghost field `isAdmin: true`.
8. Oversized string poisoning: `u1` creating `/users/u1` with 2KB `displayName`.
9. Client-forged timestamp: `u1` creating `/users/u1` with `createdAt` != `request.time`.
10. Immutable field mutation: `u1` updating `/users/u1` to change `createdAt` or `uid`.
11. Unallowlisted update action: `u1` updating `email` and `lastPasswordResetRequestedAt` together in an unapproved combination or invalid `authProvider` value.
12. Unverified or cross-user `delete` on `/users/u1`.

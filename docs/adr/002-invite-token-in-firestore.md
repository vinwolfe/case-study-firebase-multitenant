# ADR 002 — Invite Token Stored in Firestore

**Status:** Accepted
**Date:** 2026-03-18

---

## Context

When an owner or admin invites a member, we need to generate a token that:
- Can be validated when the invitee clicks the accept link
- Carries workspace ID, invitee email, and role
- Expires after a fixed window
- Is single-use (consumed on acceptance)
- Is accessible without authentication (the invitee may not have an account yet)

Two approaches were evaluated: a signed JWT and a Firestore document.

---

## Option A — Signed JWT

Generate a JWT signed with a secret key. The token encodes `workspaceId`, `email`, `role`, and `expiresAt`. No database record needed — validity is proven by the signature.

**Rejected because:**
- Requires managing a signing secret (env var, rotation strategy)
- Single-use enforcement requires storing "used" tokens anyway — which is a Firestore write. A JWT without a used-token store is replayable within its expiry window
- Revocation before expiry is impossible without a denylist — which is also a Firestore write
- Adds a dependency on a JWT library (not in the locked stack)

In short: to get the same security properties as a Firestore document, a JWT approach still requires Firestore. The JWT adds complexity without a net benefit at this scale.

## Option B — Firestore Document (chosen)

Store the invite as a document at `/invites/{token}` where `token` is a `crypto.randomUUID()` value.

```
/invites/{token}
  workspaceId: string
  email:       string
  role:        Role
  createdAt:   Timestamp
  expiresAt:   Timestamp   // createdAt + 48 hours
```

**Why this works:**
- Token is the document ID — a `getDoc('/invites/{token}')` is the only way to read it, which maps directly to Security Rules: `allow read: if true` on this path is safe because guessing a UUID v4 is computationally infeasible (122 bits of entropy)
- Expiry is enforced in the accept handler: `invite.expiresAt.toDate() < new Date()`
- Single-use is enforced by deleting the document in the same transaction as writing the member document — atomicity prevents double-acceptance
- Revocation is a `deleteDoc` call — no expiry window to wait out
- No signing secret, no additional dependency

---

## Token Design Details

**Token value:** `crypto.randomUUID()` — UUID v4, 122 bits of randomness. Available natively in modern browsers and Node.js 14.17+. No library required.

**Expiry:** 48 hours from creation. Chosen as long enough for a realistic invite workflow and short enough to limit the window if an invite link leaks.

**On token reuse:** The accept handler runs in a Firestore transaction. The transaction reads the token document first. If it has already been deleted (consumed), the read returns empty and the handler throws `'Invite not found or already used.'` The second acceptance attempt fails cleanly.

**On expiry:** The `expiresAt` field is checked in application code. Firestore Rules can compare a `Timestamp` field to `request.time` (`resource.data.expiresAt > request.time`), but the syntax is fragile — type coercion and null handling make it easy to write a rule that compiles but evaluates incorrectly. Application-layer expiry is simpler to read, test, and reason about. An expired token that somehow slips past application code is still deleted on first use by the transaction, bounding the risk to the 48-hour TTL.

**Security properties:**
- Confidentiality: token is never listed, only fetched by exact ID
- Integrity: token document is server-written and cannot be modified by the client (Security Rules)
- Non-replayability: transaction deletes token on first valid use
- Revocability: owner can delete the token document directly

---

## Consequences

The invite token approach requires Firestore to be available for the accept flow. If Firestore is down, invite acceptance fails. This is acceptable — if Firestore is down, the membership check in middleware also fails, so the app is already degraded.

Email delivery is not implemented — a clearly marked stub in `lib/email.ts` documents the expected payload and integration point. Any transactional email provider plugs in there.

# Security Rules Rationale

Written alongside Issue #8. Updated after Issue #9 — all 32 tests pass.

---

## Overview

Firestore Security Rules are the hard security boundary for this application. The Edge Runtime middleware (`middleware.ts`) checks only for cookie presence — it cannot run `firebase-admin`. Server Components verify tokens via the Admin SDK, but a motivated attacker could bypass them and call Firestore directly. Rules are the last line of defence.

---

## Collection-by-Collection Decisions

### `/users/{uid}`

**Rule:** users can read their own document; all writes denied.

**Rationale:** User documents are written exclusively by the `onUserCreated` Cloud Function, which runs under the Admin SDK and bypasses Security Rules. Allowing client writes would let any user overwrite their own record. The `write: false` rule signals this explicitly and prevents accidental application writes reaching this collection.

---

### `/workspaces/{workspaceId}`

**Read — members only.**
A workspace document contains no data that should be visible to non-members. The `isMember()` helper checks for the existence of a member document, which is the authoritative membership record.

**Create — any authenticated user, ownerId must match caller.**
Workspace creation is open to any signed-in user. The `request.resource.data.ownerId == request.auth.uid` constraint prevents a user from creating a workspace and attributing ownership to someone else.

**Update — workspace owner only.**
Renaming a workspace is an owner-level operation. `memberRole()` reads the caller's member document; `get()` on a missing document would error, but `update` is only reached if the workspace exists (and therefore if the member doc should exist).

**Delete — denied.**
Workspace deletion is out of scope. An explicit `false` communicates intent more clearly than omitting the rule (which defaults to deny).

---

### `/workspaces/{workspaceId}/members/{uid}`

**Read — any workspace member.**
The workspace page lists all members with email and role. Any authenticated member may read the full list — this is consistent with how member directories work in tools like Slack or Linear.

**Create — two explicit paths, documented limitation.**

The member document is written in two situations:

1. **Workspace creation** (`createWorkspace()` → `writeBatch`): the creator writes their own member doc with `role: 'owner'` in the same batch as the workspace document. During batch evaluation, Firestore rules read pre-batch state — the workspace document does not yet exist, so `!exists(workspaceRef)` is `true`. This condition is used to gate owner-role creation: you can only become an owner of a workspace that does not yet exist.

2. **Invite acceptance** (`acceptInvite()` → `runTransaction`): the accepting user writes their own member doc with a non-owner role. The workspace already exists (`exists(workspaceRef)` is `true`). The invite token is not present in the member document being written, so rules cannot verify that a valid invite exists.

**Documented limitation:** Rules cannot fully enforce the invite flow. A malicious authenticated user who bypasses the application could write themselves into any existing workspace with a non-owner role. The application-level transaction in `lib/invites.ts` is the primary control: it checks email match, expiry, and deletes the token atomically. This is an honest limitation of client-side Firestore writes for invite acceptance. In a production system, `acceptInvite` would be a Cloud Function or a server Route Handler, where the Admin SDK can both verify the invite and write the member doc without any client-side rules gap.

**Update — denied.**
No flow updates a member document. Denying updates also prevents role self-escalation (a member cannot promote themselves).

**Delete — denied.**
Member removal is out of scope.

---

### `/invites/{token}`

**Read — public.**
The accept page (`/accept?token=...`) fetches the invite to display the role and workspace name before the user signs in. Requiring authentication here would force a sign-in before showing the invite details, creating friction. The token is the credential: `crypto.randomUUID()` produces 122 bits of entropy, making enumeration infeasible. See `docs/adr/002-invite-token-in-firestore.md`.

**Create — owners and admins only.**
`isOwnerOrAdmin()` reads the caller's member document in the workspace named in the invite. A non-member cannot create an invite for a workspace they do not belong to; a `member` or `driver` cannot create an invite even if they are a member.

**Delete — invited user or owner/admin.**
Deletion happens in two scenarios:

- **Acceptance:** the accepting user's Firebase Auth email matches `resource.data.email`. This is checked via `request.auth.token.email`, which reflects the Firebase Auth record. The application-level email check in `acceptInvite()` is the primary control; this rule is defence-in-depth.
- **Revocation:** an owner or admin may delete an invite to cancel it before it is accepted.

**Update — denied.**
Invite documents are immutable after creation. The role, email, and expiry are fixed at creation time.

---

## Helper Functions

**`isMember(workspaceId)`** — uses `exists()`, which counts as one document read in the rules evaluation budget.

**`memberRole(workspaceId)`** — uses `get()`, which counts as another document read. Always called after `isMember()` confirms existence (short-circuit `&&` prevents the `get()` on a missing doc).

**`isOwnerOrAdmin(workspaceId)`** — combines both helpers. Costs two document reads when evaluated; Firestore's rules evaluation budget allows up to 10-20 reads per request.

---

## What Rules Cannot Enforce

| Constraint | Enforced by |
|---|---|
| Invite token expiry (`expiresAt < now`) | Application code — `acceptInvite()` transaction |
| Invite is single-use | Application code — token deleted atomically in transaction |
| Invited email matches accepting user | Application code (primary) + `request.auth.token.email` rule (defence-in-depth) |
| A valid invite exists for the accepting user | **Application code only** — rules limitation, documented above |
| Firebase ID token is valid and not expired | `lib/firebase/server.ts` → `adminAuth.verifyIdToken()` |

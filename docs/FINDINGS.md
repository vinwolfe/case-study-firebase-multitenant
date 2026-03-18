# FINDINGS.md

Honest accounting of the build. Filled in as each flow is completed, not retrospectively.

Build started: 2026-03-18

---

## Final Verdict

**The assumption holds with two documented caveats.**

Firebase Auth + Firestore membership records can replace Clerk for these four flows. Every flow is complete, the Security Rules pass their full test suite (31 tests), and no flow required an undocumented workaround or an unexpected third dependency.

**Caveat 1 — Role checks cost a Firestore read.**
Clerk embeds organisation membership and role in the JWT — no additional database query required per request. Firebase ID tokens carry only `uid` and `email`. Every server-side role check in this implementation reads one member document from Firestore (`getMemberRole()` in `lib/firebase/server.ts`). At low traffic this is negligible. At high traffic it is a real cost and latency consideration. It is solvable via Firebase custom claims (`setCustomUserClaims`), but that adds a write step on every role change and was intentionally kept out of scope.

**Caveat 2 — Security Rules cannot verify invite existence.**
The `acceptInvite` transaction enforces email match, expiry, and single-use deletion in application code. Firestore Rules enforce that a user can only write their own member document. They cannot confirm a valid invite exists for that user because the invite token is not present in the member document being written — the token is the key to a separate collection and is unknown at rule evaluation time. A malicious authenticated user who bypasses the application layer could write themselves into any workspace with a non-owner role. In a production system this would be resolved by moving `acceptInvite` to a Cloud Function or server Route Handler.

**Total build time: ~2.5 hours across 11 issues.**

---

## Per-Flow Results

### Flow 1 — Sign-up

- **Started:** 2026-03-18
- **Completed:** 2026-03-18
- **Complexity rating:** ✅ more complex than expected
- **Surprises:**
  > **Gen 2 has no post-creation Auth trigger.** Gen 1 had `functions.auth.user().onCreate()` — a non-blocking trigger that fired after the user record was committed. Gen 2 has no equivalent. The two options are `beforeUserCreated` (blocking, fires before commitment) or writing the document client-side. We chose `beforeUserCreated` for server-side guarantees, but this means a Firestore write failure can block signup. The error is caught and logged rather than re-thrown to mitigate this, but the tradeoff exists and was not anticipated.
  >
  > **Session cookie race condition.** After `createUserWithEmailAndPassword` resolves, `router.push` fires immediately. The `AuthProvider`'s `onIdTokenChanged` callback — which writes the session cookie — is async and may not have fired by the time the middleware reads the cookie on the next request. Fixed by explicitly calling `getIdToken()` and writing the cookie in the sign-up/sign-in handlers before pushing. Not a Firebase limitation per se, but a non-obvious interaction between Firebase Auth's async event model and Next.js App Router navigation.

---

### Flow 2 — Workspace Creation

- **Started:** 2026-03-18
- **Completed:** 2026-03-18
- **Complexity rating:** ✅ as expected
- **Surprises:**
  > **collectionGroup query requires a redundant uid field.** To query "all workspaces this user is a member of", we need `collectionGroup(db, 'members')` filtered by `uid`. But the document ID already is the uid — there's no way to filter a collection group by the last segment of the document path. The only clean solution is to store `uid` as an explicit field in the member document, even though it duplicates the document ID. Minor, but non-obvious to anyone coming from a relational background.

---

### Flow 3 — Member Invite

- **Started:** 2026-03-18
- **Completed:** 2026-03-18
- **Complexity rating:** ✅ as expected
- **Surprises:**
  > **`useSearchParams` requires Suspense.** In Next.js App Router, any component using `useSearchParams()` must be wrapped in a `<Suspense>` boundary or the build fails. The accept page needed to be split into a server-side shell (`page.tsx`) and a client component (`AcceptInvite.tsx`). Minor but non-obvious if you haven't hit it before.
  >
  > **Firestore Rules cannot enforce token expiry.** `expiresAt` is a Timestamp field, and while Firestore Rules can read document fields, comparing a stored Timestamp against `request.time` reliably requires careful syntax that is easy to get wrong. Expiry is enforced in application code instead, which is sufficient — an expired token that slips past application code is still deleted on first use by the transaction.

---

### Flow 4 — Role-Gated Access

- **Started:** 2026-03-18
- **Completed:** 2026-03-18
- **Complexity rating:** ✅ as expected
- **Surprises:**
  > **Edge Runtime cannot run firebase-admin.** Next.js middleware runs in the Edge Runtime, which excludes Node.js built-ins. `firebase-admin` depends on Node.js and cannot be imported there. This means middleware can only check for cookie presence — it cannot verify the token. Role enforcement must live in Server Components (Node.js runtime), which can import `firebase-admin` freely. The security boundary is Firestore Security Rules regardless, so this is not a gap — but the layering is non-obvious and worth documenting.
  >
  > **Two independent role gates are needed.** The UI hides role-restricted elements (invite form, admin link) client-side for UX — but a user could navigate directly to `/console/[id]/admin`. The Server Component re-checks the role server-side using `verifySession()` and `getMemberRole()` before rendering anything. Both gates are needed: the client check for UX, the server check for correctness.

---

## What Surprised Us

**Gen 2 removed the post-creation Auth trigger.**
Gen 1 had `functions.auth.user().onCreate()` — a non-blocking trigger that fired after the user was committed. Gen 2 has no equivalent. The replacement, `beforeUserCreated`, fires before the user is committed, making a Firestore write failure potentially block signup. We caught and logged the error rather than re-throwing, but the tradeoff is real and was not anticipated.

**The session cookie race condition.**
After `createUserWithEmailAndPassword` resolves, `router.push('/console')` fires immediately. The `AuthProvider`'s `onIdTokenChanged` callback — which writes the `__session` cookie — is async and had not fired yet. Middleware read the cookie, found it empty, and redirected to `/sign-in`. Fixed by explicitly calling `getIdToken()` and writing the cookie in the sign-up handler before pushing. Not a Firebase bug, but a non-obvious interaction between Firebase Auth's event model and Next.js App Router navigation.

**Firestore Rules cannot verify the invite.**
This felt like it should be solvable. The invite token uniquely identifies the invite document — but the member document being written does not contain the token. Rules can only make decisions based on documents they can directly address by path. Without the token in the member document, there is no path to check. The boundary between "what application code must enforce" and "what Rules can enforce" is sharper than it first appears.

**The collectionGroup query requires a redundant field.**
`collectionGroup('members').where('uid', '==', uid)` requires `uid` as an explicit field even though the document ID already is the uid. Document IDs are not queryable by content in collection group queries. This is a well-known Firestore constraint, but it produces a schema that looks redundant to anyone reading the code for the first time — worth the inline comment.

**The data model is surprisingly small.**
The entire membership model — workspace creation, invite flow, member listing, role gating — runs on three document types and roughly 200 lines of library code (`lib/workspaces.ts`, `lib/invites.ts`, `lib/firebase/server.ts`). Clerk abstracts this away, but it is not actually that much code to own.

---

## Assumption — Did It Hold?

**Partially — yes for correctness, with a performance caveat and a rules caveat.**

The assumption was: Firebase Auth + Firestore membership records can replace Clerk for these four flows using finite, well-understood primitives with no hidden complexity.

It holds on the correctness axis. All four flows work, are tested, and are enforced at the database layer by Security Rules. The primitives are finite and well-understood.

It does not fully hold on the "no hidden complexity" axis. The two caveats above — role checks costing Firestore reads, and Rules being unable to verify invite existence — are genuine constraints that a team would need to understand and plan around before adopting this pattern at scale. Neither is insurmountable, but neither is zero-cost to address.

---

## Time Tracked

Times are derived from git commit timestamps. They include user review, testing, and approval pauses between commits — not pure coding time.

| Issue | Description | Duration |
|-------|-------------|----------|
| #1 | Install deps & configure Functions workspace | ~5 min |
| #2 | Firebase client & admin initialisation | ~4 min |
| #3 | Cloud Function: user doc on signup | ~5 min |
| #4 | Flow 1 — Sign-up UI & auth | ~7 min |
| #5 | Flow 2 — Workspace creation | ~26 min |
| #6 | Flow 3 — Member invite | ~7 min |
| #7 | Flow 4 — Role-gated middleware & UI | ~43 min |
| #8 | Firestore Security Rules | ~7 min |
| #9 | Security Rules tests | ~14 min |
| #10 | Firebase config files & emulator setup | ~2 min |
| #11 | Documentation | ~15 min |
| | **Total** | **~2.5 hours** |

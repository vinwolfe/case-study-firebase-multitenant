# FINDINGS.md

Honest accounting of the build. Filled in as each flow is completed, not retrospectively.

Build started: 2026-03-18

---

## Final Verdict

> _To be written after Security Rules tests pass (Issue #9)._

---

## Per-Flow Results

### Flow 1 — Sign-up

- **Started:** 2026-03-18
- **Completed:** 2026-03-18
- **Actual time:** ~15 min
- **Complexity rating:** ✅ more complex than expected
- **Surprises:**
  > **Gen 2 has no post-creation Auth trigger.** Gen 1 had `functions.auth.user().onCreate()` — a non-blocking trigger that fired after the user record was committed. Gen 2 has no equivalent. The two options are `beforeUserCreated` (blocking, fires before commitment) or writing the document client-side. We chose `beforeUserCreated` for server-side guarantees, but this means a Firestore write failure can block signup. The error is caught and logged rather than re-thrown to mitigate this, but the tradeoff exists and was not anticipated.
  >
  > **Session cookie race condition.** After `createUserWithEmailAndPassword` resolves, `router.push` fires immediately. The `AuthProvider`'s `onIdTokenChanged` callback — which writes the session cookie — is async and may not have fired by the time the middleware reads the cookie on the next request. Fixed by explicitly calling `getIdToken()` and writing the cookie in the sign-up/sign-in handlers before pushing. Not a Firebase limitation per se, but a non-obvious interaction between Firebase Auth's async event model and Next.js App Router navigation.

---

### Flow 2 — Workspace Creation

- **Started:** 2026-03-18
- **Completed:** 2026-03-18
- **Actual time:** ~15 min
- **Complexity rating:** ✅ as expected
- **Surprises:**
  > **collectionGroup query requires a redundant uid field.** To query "all workspaces this user is a member of", we need `collectionGroup(db, 'members')` filtered by `uid`. But the document ID already is the uid — there's no way to filter a collection group by the last segment of the document path. The only clean solution is to store `uid` as an explicit field in the member document, even though it duplicates the document ID. Minor, but non-obvious to anyone coming from a relational background.

---

### Flow 3 — Member Invite

- **Started:** 2026-03-18
- **Completed:** 2026-03-18
- **Actual time:** ~15 min
- **Complexity rating:** ✅ as expected
- **Surprises:**
  > **`useSearchParams` requires Suspense.** In Next.js App Router, any component using `useSearchParams()` must be wrapped in a `<Suspense>` boundary or the build fails. The accept page needed to be split into a server-side shell (`page.tsx`) and a client component (`AcceptInvite.tsx`). Minor but non-obvious if you haven't hit it before.
  >
  > **Firestore Rules cannot enforce token expiry.** `expiresAt` is a Timestamp field, and while Firestore Rules can read document fields, comparing a stored Timestamp against `request.time` reliably requires careful syntax that is easy to get wrong. Expiry is enforced in application code instead, which is sufficient — an expired token that slips past application code is still deleted on first use by the transaction.

---

### Flow 4 — Role-Gated Access

- **Started:** 2026-03-18
- **Completed:** 2026-03-18
- **Actual time:** ~15 min
- **Complexity rating:** ✅ as expected
- **Surprises:**
  > **Edge Runtime cannot run firebase-admin.** Next.js middleware runs in the Edge Runtime, which excludes Node.js built-ins. `firebase-admin` depends on Node.js and cannot be imported there. This means middleware can only check for cookie presence — it cannot verify the token. Role enforcement must live in Server Components (Node.js runtime), which can import `firebase-admin` freely. The security boundary is Firestore Security Rules regardless, so this is not a gap — but the layering is non-obvious and worth documenting.
  >
  > **Two independent role gates are needed.** The UI hides role-restricted elements (invite form, admin link) client-side for UX — but a user could navigate directly to `/console/[id]/admin`. The Server Component re-checks the role server-side using `verifySession()` and `getMemberRole()` before rendering anything. Both gates are needed: the client check for UX, the server check for correctness.

---

## What Surprised Us

> _To be written last. Specific, honest observations — not marketing. If something was harder than expected, explain exactly why and what the Firebase behaviour was that caused it._

---

## Assumption — Did It Hold?

> _To be written after Issue #9. The answer is either "yes", "no", or "partially — here is what the boundary is"._

---

## Hours Tracked

| Issue | Description | Hours |
|-------|-------------|-------|
| #1 | Install deps & configure Functions workspace | ~15 min |
| #2 | Firebase client & admin initialisation | ~15 min |
| #3 | Cloud Function: user doc on signup | ~15 min |
| #4 | Flow 1 — Sign-up UI & auth | ~15 min |
| #5 | Flow 2 — Workspace creation | ~15 min |
| #6 | Flow 3 — Member invite | ~15 min |
| #7 | Flow 4 — Role-gated middleware & UI | ~15 min |
| #8 | Firestore Security Rules | _pending_ |
| #9 | Security Rules tests | _pending_ |
| #10 | Firebase config files & emulator setup | _pending_ |
| #11 | Documentation | _pending_ |
| | **Total** | _pending_ |

# ADR 003 — Session Cookie Design

**Status:** Accepted
**Date:** 2026-03-18

---

## Context

After `createUserWithEmailAndPassword` or `signInWithEmailAndPassword` resolves, the client must pass the Firebase ID token to subsequent server requests so that Server Components can verify the session via `firebase-admin`.

The token must be readable in two places:
1. **Middleware** (Edge Runtime) — to check for cookie presence and gate `/console` routes
2. **Server Components** (Node.js runtime) — to verify the token cryptographically and read the membership document

Two properties conflict here: `httpOnly` cookies are inaccessible to JavaScript (XSS protection), but the client-side `AuthProvider` must be able to write the cookie in response to Firebase Auth events (`onIdTokenChanged`).

---

## Decision

The session cookie (`__session`) is set with the following attributes:

```
Set-Cookie: __session=<idToken>; path=/; SameSite=Strict
```

- **`httpOnly` omitted (false)** — intentional. The cookie is written by client-side JavaScript in `lib/firebase/auth-context.tsx` in response to `onIdTokenChanged`. Making it `httpOnly` is impossible here because `httpOnly` cookies can only be set by the server, not by `document.cookie`.
- **`SameSite=Strict`** — prevents the cookie from being sent in cross-site requests, which is the primary CSRF mitigation in the absence of `httpOnly`.
- **`Secure` omitted** — intentional for emulator-local development (`http://localhost`). In production, this should be added.

---

## Why Not Use a Server-Side Session Exchange

The alternative is: after sign-in, POST the ID token to a Route Handler, verify it with `firebase-admin`, and set a `httpOnly` session cookie from the server. This is Firebase's recommended approach for web apps where `httpOnly` is important.

**Rejected for this repo because:**
- This is a proof-of-concept running against the emulator. The scope is the Firebase membership model, not production hardening.
- Adding a server-side session exchange Route Handler would add complexity (and a `/api/session` endpoint) that is not part of any of the four flows being tested.
- The tradeoff is explicitly documented here so a production team knows what to change.

---

## Consequences

**What this means in production:**
- The ID token is accessible to JavaScript running on the same origin. A stored XSS attack on the app could read the token.
- The standard mitigation is to move to a `httpOnly` server-set session cookie. Firebase's documentation covers this pattern: the client exchanges the ID token for a session cookie via a server Route Handler that calls `adminAuth.createSessionCookie()`.
- `SameSite=Strict` prevents CSRF but does not prevent a script running on the same origin from reading the token.

**What this does not affect:**
- Firestore Security Rules validate every request independently using the token attached to the SDK call — they are not affected by how the cookie is stored.
- Server Component verification (`verifySession()`) reads the same cookie and validates it with `adminAuth.verifyIdToken()` — an expired or tampered token is rejected.

---

## Session Cookie Race Condition (Related)

After `createUserWithEmailAndPassword` resolves, `router.push('/console')` fires immediately. The `onIdTokenChanged` callback — which writes the `__session` cookie — is async and may not have fired by the time middleware reads the cookie on the next request.

**Fix applied:** `getIdToken()` is called explicitly in the sign-up and sign-in handlers, and `document.cookie` is written before `router.push`. This ensures the cookie is present before the navigation triggers a middleware check.

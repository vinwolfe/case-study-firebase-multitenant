# ADR 001 — Firestore Membership Records over Firebase Auth Multi-tenancy

**Status:** Accepted
**Date:** 2026-03-18

---

## Context

Firebase Auth ships with a feature called Identity Platform Multi-tenancy. It allows you to create named tenants inside a single Firebase project — each tenant is an isolated authentication domain with its own user pool. This appears to be the native Firebase answer to multi-tenant SaaS.

Before choosing Firestore membership records, we evaluated whether Identity Platform Multi-tenancy could serve as the workspace layer.

---

## What Firebase Auth Multi-tenancy Provides

- Isolated user pools per tenant (users can only sign in within their tenant)
- Tenant ID embedded in the ID token — no additional Firestore read needed for tenant context
- SDK support: `auth.tenantManager().authForTenant(tenantId)`
- Firestore Security Rules can read `request.auth.token.firebase.tenant` to scope access

## Why It Was Rejected for This Use Case

**1. Tenant = auth boundary, not workspace**

Identity Platform tenants are authentication domains. A user belongs to exactly one tenant. This maps cleanly to enterprise SSO scenarios (one company = one tenant = one IdP), but breaks for B2B SaaS where:
- A user can be a member of multiple workspaces
- A user can hold different roles in different workspaces
- Workspace membership changes at runtime without re-authenticating

Changing a user's workspace in Identity Platform requires re-signing them in under a different tenant. That is not a workspace switcher — it is a full re-authentication.

**2. Identity Platform is a paid upgrade**

Firebase Authentication (free tier) does not include multi-tenancy. Identity Platform requires enabling and is billed separately. This adds a vendor dependency and cost variable that Firestore membership records do not.

**3. Security Rules integration is limited**

`request.auth.token.firebase.tenant` carries the tenant ID but not the user's role within that tenant. Role enforcement still requires a Firestore read — the same read we would make with membership records. The tenant ID in the token eliminates one read for workspace identification but not the role check.

**4. This assumption is already being tested**

This repo exists to test whether Firestore primitives are sufficient. Using Identity Platform Multi-tenancy would replace one of the primitives being evaluated. The result would tell us less.

---

## Decision

Use Firestore membership records:

```
/workspaces/{workspaceId}/members/{uid}
  role: 'owner' | 'admin' | 'member'
  joinedAt: Timestamp
```

The active workspace is stored in a client-side cookie set when the user selects or enters a workspace. Middleware reads this cookie to determine which workspace's member document to check.

---

## Consequences

**What we gain:**
- No paid Identity Platform upgrade required
- Users can belong to multiple workspaces with different roles without re-authentication
- The membership document is the single source of truth — Security Rules and application code read the same record
- Full data ownership and portability

**What we give up:**
- Workspace context is not embedded in the ID token — every role-gated request requires a Firestore read to resolve the membership document
- No built-in tenant isolation at the auth layer — isolation is enforced by Security Rules (see `docs/security-rules-rationale.md`)

**The cost of the read:**
One `getDoc` call per role-gated Server Component render is the price of this approach. (Middleware runs in the Edge Runtime and cannot import `firebase-admin`, so it only checks for cookie presence — the actual membership read happens in Server Components via `lib/firebase/server.ts`.) At Firestore's pricing ($0.06 per 100k reads), this is negligible at early SaaS scale. At enterprise scale, a caching layer (e.g. Firebase custom claims embedding role in the ID token, refreshed on membership change) would eliminate the per-request read. That optimisation is out of scope here.

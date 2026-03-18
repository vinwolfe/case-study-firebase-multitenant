# Firebase Auth + Firestore vs Clerk

Written after all four flows were built and tested. This is a factual comparison, not a recommendation. The right choice depends on your constraints.

---

## What Each Provides for Multi-Tenant B2B SaaS

| Capability | Clerk | Firebase approach (this repo) |
|---|---|---|
| Email/password auth | ✅ Built-in | ✅ Firebase Auth |
| Social login (Google, GitHub, etc.) | ✅ 20+ providers, minimal config | ⚠️ Separate SDK config per provider |
| Multi-factor authentication | ✅ Built-in | ⚠️ Firebase Auth MFA — separate setup |
| Organisation (workspace) model | ✅ Organizations API | ✅ Firestore membership records |
| Member invite by email | ✅ Built-in | ✅ Custom — `/invites/{token}` in Firestore |
| Default roles (Admin + Member) | ✅ Included on all plans | ✅ Included |
| Custom roles beyond Admin + Member | ⚠️ Requires B2B Enhanced add-on: **+$100/month** on top of base plan | ✅ Free — one-line change to the `Role` type |
| Role embedded in session token | ✅ Org claims in JWT — no DB read | ❌ Requires Firestore read per request |
| Pre-built UI components | ✅ `<OrganizationSwitcher>`, `<OrganizationProfile>` | ❌ DIY |
| Admin dashboard | ✅ Clerk dashboard | ⚠️ Firebase Console (lower-level) |
| Audit logs, session management | ✅ Paid tiers | ❌ Out of scope |
| Webhook on user events | ✅ HTTP webhooks via Clerk Dashboard | ✅ Cloud Functions event triggers |
| Database-layer access control | ❌ Application-layer only | ✅ Firestore Security Rules |
| Free MAU tier | [Hobby: 10,000 MAU; Pro: 10,000 MAU included](https://clerk.com/pricing) | [50,000 MAU free on Spark and Blaze](https://firebase.google.com/pricing) |
| Per-MAU charge beyond free tier | [$0.02/MAU (Pro)](https://clerk.com/pricing) | [$0.0025/MAU (50k–999k), $0.0015/MAU (1M+) on Blaze — email/password only](https://firebase.google.com/pricing). SAML/OIDC: $0.015/MAU |
| User data export | ✅ CSV with hashed passwords via Dashboard or API | ✅ Firebase Auth export via Admin SDK; Firestore JSON export |
| Data ownership | User records hosted by Clerk | User records in your GCP project |
| Vendor lock-in | Clerk-specific APIs (exportable) | Google Cloud + Firebase SDK (exportable) |

---

## Custom Roles Are a Paid Feature in Clerk

Clerk's free B2B tier provides two roles: **Admin** and **Member**. Custom roles — any role beyond those two — require the **B2B Authentication Enhanced add-on**, priced at **$100/month** (or $85/month billed annually), on top of whatever base plan you are already paying for.

From the [official Clerk documentation on roles and permissions](https://clerk.com/docs/organizations/roles-permissions):

> "This feature requires a paid plan for production use, but all features are free to use in development mode."

This is a non-trivial cost for applications that need even a single additional role (e.g. a `viewer`, a `billing` manager, or an `operator`). The gating is per application, not per workspace — so the cost applies even if only a fraction of your workspaces use the custom role.

In the Firebase approach, roles are a string field on the member document. Adding a role is one line in `lib/firebase/types.ts`:

```typescript
export type Role = 'owner' | 'admin' | 'member' | 'billing'  // one line change
```

Security Rules, invite forms, and role-gated Server Components all pick it up automatically. There is no additional cost, no plan upgrade, and no limit on the number of custom roles.

---

## The Key Operational Difference

**Clerk embeds organisation membership in the JWT.** When a user signs in, Clerk's session token includes their org ID, role, and permissions. A role check on the server is a JWT decode — no database query.

**Firebase ID tokens carry only `uid` and `email`.** Membership lives in Firestore. Every server-side role check in this implementation reads a member document (`getMemberRole()` in `lib/firebase/server.ts`). This is one Firestore read per protected page render.

At low traffic this is negligible. At high traffic, under Firebase's free tier limits or at scale, it is a real cost and latency addition per request. The standard mitigation is Firebase custom claims (`admin.auth().setCustomUserClaims(uid, { role })`), which embeds the role in the ID token — but custom claims must be updated every time a role changes, which adds a write step to role management.

---

## Code That Clerk Replaces

The following files in this repo implement what Clerk's Organizations API provides out of the box:

| File | What it does | Clerk equivalent |
|---|---|---|
| `lib/workspaces.ts` | Create workspaces, list memberships, list members | `clerkClient.organizations.createOrganization`, `getUserOrganizationMembershipList` |
| `lib/invites.ts` | Create, fetch, and accept invite tokens | [`clerkClient.organizations.createOrganizationInvitation()`](https://clerk.com/docs/references/backend/organization/create-organization-invitation) |
| `lib/firebase/server.ts` | Verify session, fetch member role | `auth()` from `@clerk/nextjs/server` |
| `firestore.rules` | Enforce workspace isolation at DB layer | Clerk API authorization (application layer) |
| `firestore.rules.test.ts` | Prove the rules are correct | No equivalent — Clerk's enforcement is opaque |

Rough line count for the Firebase implementation of just the membership layer: ~250 lines across `lib/workspaces.ts`, `lib/invites.ts`, and `lib/firebase/server.ts`. With Clerk, this collapses to API calls.

---

## Security Model Difference

Clerk enforces authorization at the API layer — their servers validate the session token and return the appropriate org data. You trust Clerk's enforcement.

Firebase enforces authorization at the database layer — Firestore Security Rules reject any request carrying an invalid token or accessing a document the caller is not permitted to read, regardless of what your application code does. You own the rules and can read and test them.

This is a genuine architectural difference. Firestore Rules provide a hard guarantee that a misconfigured Server Component or Route Handler cannot accidentally expose cross-workspace data. Clerk provides a guarantee that their API is correctly implemented and that your application uses it correctly.

Neither is strictly better. Teams with a security requirement to own and audit their access control layer will prefer the Firestore approach. Teams who want to move faster and trust a managed product will prefer Clerk.

---

## When Firebase + Firestore Is the Right Choice

- You are already committed to Firebase / GCP
- You need data-layer enforcement (Security Rules) rather than application-layer convention
- You expect to exceed 50,000 MAU and want to avoid Clerk's per-MAU charges
- You need custom roles without paying for the B2B Enhanced add-on
- You want auth data in your own GCP project rather than a third-party service
- The additional code (~250 lines) is acceptable for what it buys you

## When Clerk Is the Right Choice

- You want to ship multi-tenancy in the shortest possible time
- You need social login, MFA, or SSO with minimal configuration
- Role checks happen on every request and you cannot afford the Firestore read overhead
- You don't need or want the complexity of Firestore Security Rules
- You are under 50,000 MAU and want a fully managed, low-maintenance solution

---

## On Vendor Lock-in

Both platforms have it. Clerk exports users as CSV (including hashed passwords) via the Dashboard or Backend API. Firebase Auth and Firestore are both exportable but deeply tied to Google Cloud infrastructure. Neither is lock-in-free. The real question is which vendor's constraints better fit your situation — Clerk's per-MAU pricing model or Google Cloud's infrastructure dependency.

---

## The Honest Summary

Firebase can replace Clerk for these four flows. It is not a drop-in replacement — it is a lower-level set of primitives that require you to build the membership layer yourself. The result is more code, more decisions, and more surface area to test. What you get in return is data in your own GCP project, better economics at scale, free custom roles, and database-layer access control that can be read, audited, and tested.

Clerk is a product. Firebase is a platform. Both solve the problem. The question is how much of the solution you want to own.

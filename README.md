# case-study-firebase-multitenant

## The Assumption

Firebase Authentication + Firestore membership records can replace Clerk for multi-tenant B2B SaaS workspace management — covering signup, workspace creation, member invite, and role-gated access — using finite, well-understood primitives with no hidden complexity.

## The Hypothesis

The four core flows map cleanly onto Firebase primitives. Firestore Security Rules enforce workspace isolation at the database layer. No flow requires an undocumented workaround or an unexpected third dependency.

## The Result

**The assumption holds with two documented caveats.**

All four flows are complete, the Security Rules pass their full test suite (31 tests), and no flow required an undocumented workaround or an unexpected third dependency. Total build time: ~2.5 hours across 11 issues.

**Caveat 1 — Role checks cost a Firestore read.** Clerk embeds org membership in the JWT. Firebase ID tokens carry only `uid` and `email`. Every server-side role check reads one member document from Firestore. Solvable with custom claims, but that adds complexity not tested here.

**Caveat 2 — Security Rules cannot verify invite existence.** The invite token is unknown at rule evaluation time, so Rules cannot confirm a valid invite exists for the accepting user. Enforced by application code instead. A production system would move `acceptInvite` to a server Route Handler or Cloud Function.

See [docs/FINDINGS.md](./docs/FINDINGS.md) for the per-flow breakdown and full verdict.

## What Surprised Us

**Gen 2 removed the post-creation Auth trigger.** Gen 1 had a non-blocking `onCreate` trigger. Gen 2 only has `beforeUserCreated` (blocking). A Firestore write failure in the trigger can now block signup — mitigated by catching and logging rather than re-throwing, but the tradeoff was not anticipated.

**The session cookie race condition.** After sign-up, `router.push` fires before `onIdTokenChanged` writes the cookie, causing middleware to redirect back to `/sign-in`. Fixed by explicitly writing the cookie before navigating. Non-obvious interaction between Firebase Auth's async event model and Next.js App Router navigation.

**Firestore Rules cannot verify the invite.** This felt solvable. It is not. The token is the path to the invite document, but it is not present in the member document being written. Without it, there is no path to check. The boundary between what Rules can enforce and what application code must enforce is sharper than it first appears.

**The data model is surprisingly small.** The entire membership layer — workspaces, invites, role gating — is ~250 lines across three files. Clerk abstracts this, but it is not much code to own.

---

## The Four Flows

### 1. Sign-up
User registers with email and password via Firebase Auth. A Cloud Function trigger (`beforeUserCreated`) writes a `/users/{uid}` document to Firestore atomically before the user record is committed.

```
User → Sign-up form → Firebase Auth (createUserWithEmailAndPassword)
                             ↓
                    Cloud Function trigger
                             ↓
                    /users/{uid} written to Firestore
```

### 2. Workspace Creation
Authenticated user creates a workspace. They become the owner. A `/workspaces/{workspaceId}` document and a `/workspaces/{workspaceId}/members/{uid}` document (role: `owner`) are written in a Firestore batch.

```
User → Create workspace form → Firestore batch write
                                      ↓
                          /workspaces/{id}          (name, createdAt, ownerId)
                          /workspaces/{id}/members/{uid}   (role: owner)
```

### 3. Member Invite
Owner or admin enters an email and selects a role. An invite token document is written to `/invites/{token}` with a 48-hour expiry. Email sending is a clearly marked stub — see `lib/email.ts`. The invitee visits `/accept?token=...`, the token is validated, their uid is added to the workspace members subcollection, and the invite document is deleted.

```
Owner → Invite form → /invites/{token} written (email, workspaceId, role, expiresAt)
                              ↓
                   [EMAIL STUB — see lib/email.ts]
                              ↓
Invitee → /accept?token=...  → token validated → member doc written → token deleted
```

### 4. Role-Gated Access
Middleware checks for session cookie presence (Edge Runtime cannot run `firebase-admin`). Server Components call `verifySession()` and `getMemberRole()` to read the membership document and enforce:

| Role | Access |
|------|--------|
| `owner` | Full console including admin settings |
| `admin` | Full console including admin settings |
| `member` | Console — no invite or admin access |
| unauthenticated | Redirect to sign-in |

---

## Quickstart

No real Firebase project needed. Everything runs locally against the Firebase Emulator Suite.

### Prerequisites

| Requirement | Install |
|---|---|
| Node.js 20+ | [nodejs.org](https://nodejs.org) |
| pnpm | `npm install -g pnpm` |
| Java 11+ | `brew install --cask temurin` |

Java is required by the Firebase Emulator Suite (Firestore and Functions emulators run on the JVM). The emulator will not start without it.

### Setup

```bash
# 1. Install dependencies (includes Firebase CLI)
pnpm install

# 2. Build Cloud Functions
pnpm functions:build

# 3. Start the emulator suite (terminal 1)
pnpm emulator

# 4. Start the Next.js dev server (terminal 2)
pnpm dev

# 5. Open the app
open http://localhost:3000
```

The emulator UI is available at `http://localhost:4000`.

### Running the Security Rules tests

```bash
pnpm test:rules
```

This starts a fresh Firestore emulator, runs 31 tests against `firestore.rules`, then shuts down.

---

## Manual Acceptance Criteria

Steps to verify all four flows work end-to-end against the emulator.

### Flow 1 — Sign-up

1. Visit `http://localhost:3000` — unauthenticated home page shows Sign in / Sign up links
2. Click **Sign up**, enter any email and password, submit
3. You should be redirected to `/console`
4. Open the Emulator UI at `http://localhost:4000`:
   - **Authentication** → the new user should appear
   - **Firestore** → `/users/{uid}` document should exist with `email` and `createdAt`

### Flow 2 — Workspace Creation

1. From `/console`, click **New workspace**
2. Enter a workspace name, submit
3. You should be redirected to `/console/{workspaceId}`
4. In the Emulator UI → **Firestore**:
   - `/workspaces/{id}` should exist with `name`, `ownerId`, `createdAt`
   - `/workspaces/{id}/members/{uid}` should exist with `role: "owner"`

### Flow 3 — Member Invite

1. From the workspace page, fill in the invite form with a **new email address** and role **member**, submit
2. Open the browser console — the accept URL is logged (email is a stub; see `lib/email.ts`)
3. Copy the accept URL
4. Sign out
5. Sign up with the **invited email address**
6. Visit the copied accept URL
7. Click **Accept invite** — you should be redirected to the workspace
8. In the Emulator UI → **Firestore**:
   - `/workspaces/{id}/members/{uid}` should exist for the new user with `role: "member"`
   - The `/invites/{token}` document should be **deleted** (single-use enforcement)

### Flow 4 — Role-Gated Access

1. Sign in as the **owner** — the invite form and **Admin settings →** link should be visible
2. Click **Admin settings →** — the page should load, showing your role
3. Sign out, sign in as the **member** invited in Flow 3:
   - The invite form should not be visible
   - The **Admin settings →** link should not be visible
4. Manually navigate to `/console/{workspaceId}/admin` — you should be **redirected** back to the workspace page (server-side enforcement, not client-side)
5. Sign out, attempt to visit `/console` directly — you should be redirected to `/sign-in`
6. While signed out, attempt to visit `/sign-in` after signing in — you should be redirected to `/console`

---

## Firebase vs Clerk — What Each Provides

See [docs/clerk-comparison.md](./docs/clerk-comparison.md) for the full comparison. Summary:


**What this implementation also provides:**
- Email/password auth
- Workspace (org) creation
- Member invite by email
- Role-based access control

**What Clerk provides that this does not:**
- Pre-built UI components (`OrganizationProfile`, `OrganizationSwitcher`)
- Google / GitHub / SSO with zero additional code
- Session token that carries org context — no Firestore read required per request
- Automatic JWT-based role propagation
- Audit logs, session management, device tracking (paid tiers)

**What this provides that Clerk does not:**
- Auth data lives in your own GCP project — no third-party holds your user records
- Firebase Auth is free up to 50,000 MAU; standard email/password auth has no per-MAU charge beyond that on the Blaze plan. Clerk charges $0.02/MAU after 50,000
- Custom roles beyond Admin + Member at no extra cost (Clerk charges +$100/month for this)
- Security Rules enforcement at the database layer, not application-layer convention

> **On lock-in:** both platforms have it. Clerk exports users as CSV (including hashed passwords) via the Dashboard. Firebase Auth and Firestore are both exportable but tied to Google Cloud infrastructure. Neither is lock-in-free — the tradeoff is which vendor you trust with a core platform primitive.

---

## Repository Structure

```
/
├── app/                        # Next.js App Router
│   ├── (auth)/                 # Sign-up, sign-in pages
│   ├── (console)/              # Workspace console (owner, admin, member)
│   └── accept/                 # Invite accept route
├── lib/
│   ├── firebase/               # Client + admin SDK initialisation
│   └── email.ts                # Email sending stub — integration point
├── functions/                  # Cloud Functions Gen 2
├── firestore.rules             # Firestore Security Rules
├── firestore.rules.test.ts     # Security Rules test suite
├── firebase.json               # Emulator configuration
└── docs/
    ├── adr/                    # Architecture Decision Records
    ├── clerk-comparison.md     # Firebase vs Clerk — factual comparison
    ├── security-rules-rationale.md
    ├── SCOPE.md                # What this repo tests and why exclusions were made
    └── FINDINGS.md             # Actual hours, surprises, and the final verdict
```

---

## Security

Firestore Security Rules enforce workspace isolation at the database layer. Application-level filtering is not sufficient — a motivated user with direct Firestore access cannot read another workspace's documents. See [docs/security-rules-rationale.md](./docs/security-rules-rationale.md) for the rule-by-rule explanation and [firestore.rules.test.ts](./firestore.rules.test.ts) for the proof.

> Full scope and exclusion rationale: [docs/SCOPE.md](./docs/SCOPE.md)

---

## Stack

| Layer | Choice | Reason |
|-------|--------|--------|
| Framework | Next.js App Router | App Router middleware is the natural place for role gating |
| Auth | Firebase Authentication | Subject of the assumption being tested |
| Database | Cloud Firestore | Membership records, invite tokens |
| Functions | Cloud Functions Gen 2 | User doc creation trigger on signup |
| Deployment | Firebase Local Emulator Suite | Emulator-only — change one string in `.firebaserc` to deploy |
| UI | Tailwind CSS + shadcn/ui | Minimal — exists only to exercise the flows |
| Package manager | pnpm | Workspace support for Functions monorepo |
| Language | TypeScript strict mode | No `any`, no untyped assertions |

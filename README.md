# firebase-multitenant-starter

## The Assumption

Firebase Authentication + Firestore membership records can replace Clerk for multi-tenant B2B SaaS workspace management — covering signup, workspace creation, member invite, and role-gated access — using finite, well-understood primitives with no hidden complexity.

## The Hypothesis

The four core flows map cleanly onto Firebase primitives. Firestore Security Rules enforce workspace isolation at the database layer. The total implementation fits in roughly three focused days of work. No flow requires an undocumented workaround or an unexpected third dependency.

## The Result

> _To be filled in after the build is complete. See [docs/FINDINGS.md](./docs/FINDINGS.md)._

## What Surprised Us

> _To be filled in honestly after the build. Not marketing — specific moments of unexpected complexity or unexpected simplicity._

---

## The Four Flows

### 1. Sign-up
User registers with email and password via Firebase Auth. A Cloud Function trigger (`onDocumentCreated` on the Auth user record) writes a `/users/{uid}` document to Firestore on first sign-in.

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
Middleware reads the authenticated user's membership document for the active workspace and enforces:

| Role | Access |
|------|--------|
| `owner` | Full console |
| `admin` | Full console |
| `member` | Console with restricted actions |
| `driver` | Driver portal only — no console |
| unauthenticated | Redirect to sign-in |

---

## Running Locally

No real Firebase project needed. All development runs against the Firebase Local Emulator Suite using project ID `demo-firebase-multitenant`.

```bash
# 1. Install dependencies
pnpm install

# 2. Install Firebase CLI (if not already installed)
npm install -g firebase-tools

# 3. Start the emulator suite
pnpm emulator

# 4. In a second terminal, start the Next.js dev server
pnpm dev

# 5. Open the app
open http://localhost:3000
```

The emulator UI is available at `http://localhost:4000`.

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
- Full ownership of auth data
- No per-MAU pricing
- Data in your chosen GCP region
- Security Rules enforcement at the database layer, not application-layer convention
- No vendor lock-in on a core platform primitive

---

## Repository Structure

```
/
├── app/                        # Next.js App Router
│   ├── (auth)/                 # Sign-up, sign-in pages
│   ├── (console)/              # Workspace console (owner, admin, member)
│   ├── (driver)/               # Driver portal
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
| Deployment | Firebase App Hosting (`asia-southeast1`) | Co-located with Firestore |
| UI | Tailwind CSS + shadcn/ui | Minimal — exists only to exercise the flows |
| Package manager | pnpm | Workspace support for Functions monorepo |
| Language | TypeScript strict mode | No `any`, no untyped assertions |

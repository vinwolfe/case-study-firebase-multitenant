# SCOPE.md

This file states exactly what this repository tests, what it does not test, and why each exclusion was made. It is written before the build begins so that scope decisions are deliberate, not retrospective.

---

## What This Repo Tests

One architectural assumption:

> Firebase Authentication + Firestore membership records can replace Clerk for multi-tenant B2B SaaS workspace management, covering exactly these four flows:

1. **Sign-up** — email/password registration, user document written to Firestore via Cloud Function trigger on first sign-up
2. **Workspace creation** — authenticated user creates a workspace, becomes the owner, membership written to Firestore
3. **Member invite** — owner or admin invites by email with a role; invite token stored in Firestore; invitee accepts via a URL; member document written; token deleted
4. **Role-gated access** — Server Components read the user's membership document and enforce three roles: `owner`, `admin`, `member`

The Security Rules are part of the scope. Workspace isolation enforced at the database layer — not just in application code — is required for the assumption to hold.

---

## What This Repo Does Not Test

### UI and onboarding
**Excluded because:** the flows can be exercised with minimal UI. Polish is noise for the architectural question. A reader evaluating Firebase vs Clerk is not evaluating design systems.

### Email delivery
**Excluded because:** email sending is infrastructure, not a Firebase primitive. The integration point is a clearly marked stub in `lib/email.ts` with the exact payload it expects documented in a comment. Any transactional email provider can plug in there.

### Password reset and account management
**Excluded because:** Firebase Auth provides `sendPasswordResetEmail` out of the box. This is not a point of architectural uncertainty and does not affect the membership model.

### Social login (Google, GitHub, SSO)
**Excluded because:** auth provider choice does not affect the membership model. The invite and role-gating flows are identical regardless of how the user authenticated. Adding OAuth would add surface area with no new architectural signal.

### Multiple workspaces per user / workspace switcher
**Excluded because:** the data model supports it (a user can appear in multiple workspace member subcollections), but the UI flow for switching workspaces does not test anything that workspace creation and role-gating do not already test. This is a UI concern, not a Firebase primitive concern.

### Profile management
**Excluded because:** out of scope for the membership model. Firebase Auth handles display name and email. Extending the user document is a product decision, not an architectural one.

### Member management (role updates, removal)
**Excluded because:** the data model supports it (a member document write for role update, a delete for removal), but neither operation introduces new architectural uncertainty. The invite and role-gating flows already prove that Firestore membership records are the correct primitive. Adding a management UI would be product work, not a new architectural signal.

### Deployment to a real Firebase project
**Excluded because:** the assumption is about the programming model, not the deployment target. All development runs against the Firebase Local Emulator Suite with project ID `demo-firebase-multitenant`. Deployment is one string change in `.firebaserc`.

### Audit logs, session management, device tracking
**Excluded because:** these are Clerk paid-tier features. Comparing them is fair (they are listed in the Clerk comparison doc as things this implementation does not provide), but implementing them is out of scope for the assumption being tested.

### Billing, usage limits, rate limiting
**Excluded because:** operational concerns. Not relevant to whether the four flows can be implemented with Firebase primitives.

---

## What Counts as Done

The assumption holds and this repo is complete when:
- All four flows work end-to-end against the emulator
- `firestore.rules.test.ts` passes: workspace A member cannot read workspace B, non-member cannot read any workspace, invite accept works unauthenticated
- `FINDINGS.md` has honest per-flow complexity ratings and a final verdict
- `README.md` result section is filled in

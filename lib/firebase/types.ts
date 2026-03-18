import type { Timestamp } from 'firebase/firestore'

// The four roles enforced throughout the application.
// Defined once here so Security Rules, middleware, and UI all use the same set.
export type Role = 'owner' | 'admin' | 'member' | 'driver'

// /users/{uid}
// Written by the Cloud Function on first sign-in (Issue #3).
export interface UserDoc {
  email: string
  createdAt: Timestamp
}

// /workspaces/{workspaceId}
// Written by the workspace creation flow (Issue #5).
export interface WorkspaceDoc {
  name: string
  ownerId: string
  createdAt: Timestamp
}

// /workspaces/{workspaceId}/members/{uid}
// Written by workspace creation (owner) and invite accept (all other roles).
export interface MemberDoc {
  role: Role
  joinedAt: Timestamp
}

// /invites/{token}
// Written by the invite flow (Issue #6). Publicly readable by token value only.
// Deleted on successful accept.
export interface InviteDoc {
  workspaceId: string
  email: string
  role: Role
  createdAt: Timestamp
  expiresAt: Timestamp
}

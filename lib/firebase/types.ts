import type { Timestamp } from 'firebase/firestore'

// The three roles enforced throughout the application.
// Defined once here so Security Rules, middleware, and UI all use the same set.
// Adding a new role is a one-line change here — the type propagates everywhere.
export type Role = 'owner' | 'admin' | 'member'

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
// uid is stored as a field (redundant with the document ID) to enable a
// collectionGroup query: "find all workspaces this user is a member of".
// Without this field there is no clean client-side query across workspaces.
// email is denormalised here to avoid N+1 user lookups when rendering the
// members list — fetching /users/{uid} per member would be expensive.
export interface MemberDoc {
  uid: string
  email: string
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

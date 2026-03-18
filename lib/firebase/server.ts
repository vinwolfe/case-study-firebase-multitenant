// Server-only. Import only in Server Components and Route Handlers.
// firebase-admin depends on Node.js built-ins and will break in the browser
// or the Edge Runtime.

import { cookies } from 'next/headers'
import { adminAuth, adminDb } from './admin'
import type { MemberDoc } from './types'

const SESSION_COOKIE = '__session'

// verifySession reads the __session cookie and verifies the Firebase ID token
// using the Admin SDK. Returns { uid, email } on success, null if the cookie
// is absent or the token is invalid/expired.
//
// Called at the top of every role-gated Server Component before any data fetch.
export async function verifySession(): Promise<{ uid: string; email: string } | null> {
  const cookieStore = await cookies()
  const token = cookieStore.get(SESSION_COOKIE)?.value
  if (!token) return null

  try {
    const decoded = await adminAuth.verifyIdToken(token)
    return { uid: decoded.uid, email: decoded.email ?? '' }
  } catch {
    // Expired, revoked, or malformed token.
    return null
  }
}

// getMemberRole returns the user's role within a workspace, or null if they
// are not a member. Used by Server Components to gate access before rendering.
export async function getMemberRole(
  workspaceId: string,
  uid: string,
): Promise<MemberDoc['role'] | null> {
  const snap = await adminDb
    .collection('workspaces')
    .doc(workspaceId)
    .collection('members')
    .doc(uid)
    .get()
  return snap.exists ? (snap.data() as MemberDoc).role : null
}

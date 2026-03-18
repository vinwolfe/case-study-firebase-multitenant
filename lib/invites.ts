import {
  collection,
  doc,
  getDoc,
  getDocs,
  runTransaction,
  serverTimestamp,
  setDoc,
  Timestamp,
} from 'firebase/firestore'
import { db } from './firebase/client'
import type { InviteDoc, MemberDoc, Role } from './firebase/types'

// Roles that can be assigned via invite. Owner is excluded — ownership
// is assigned only at workspace creation and cannot be transferred via invite.
export type InvitableRole = Exclude<Role, 'owner'>

// createInvite writes the token document and returns the token string.
// The caller is responsible for sending the email via lib/email.ts.
//
// Token design: see docs/adr/002-invite-token-in-firestore.md
export async function createInvite(
  workspaceId: string,
  email: string,
  role: InvitableRole,
): Promise<string> {
  // Enforce membership check server-side. The UI disables the button, but
  // that is cosmetic — a user can remove the disabled attribute via DevTools.
  const membersSnap = await getDocs(collection(db, 'workspaces', workspaceId, 'members'))
  const alreadyMember = membersSnap.docs.some(
    (d) => (d.data().email as string | undefined)?.toLowerCase() === email.toLowerCase(),
  )
  if (alreadyMember) {
    throw new Error('This person is already a member of this workspace.')
  }

  const token = crypto.randomUUID()
  const expiresAt = Timestamp.fromDate(new Date(Date.now() + 48 * 60 * 60 * 1000))

  await setDoc(doc(db, 'invites', token), {
    workspaceId,
    email,
    role,
    createdAt: serverTimestamp(),
    expiresAt,
  } satisfies Omit<InviteDoc, 'createdAt'> & { createdAt: ReturnType<typeof serverTimestamp> })

  return token
}

// getInvite fetches an invite token document for display on the accept page.
// Public read — no authentication required (by Security Rules design).
export async function getInvite(token: string): Promise<InviteDoc | null> {
  const snap = await getDoc(doc(db, 'invites', token))
  return snap.exists() ? (snap.data() as InviteDoc) : null
}

// acceptInvite runs as a transaction to enforce single-use semantics.
// The token document is read and deleted in the same transaction as the
// member document write — if either fails, neither is committed.
//
// Returns the workspaceId so the caller can redirect after acceptance.
export async function acceptInvite(token: string, uid: string, userEmail: string): Promise<string> {
  const tokenRef = doc(db, 'invites', token)

  return runTransaction(db, async (txn) => {
    const tokenSnap = await txn.get(tokenRef)

    if (!tokenSnap.exists()) {
      throw new Error('Invite not found or already used.')
    }

    const invite = tokenSnap.data() as InviteDoc

    if (invite.expiresAt.toDate() < new Date()) {
      throw new Error('This invite has expired.')
    }

    // Enforce email match server-side. The token URL is the distribution
    // mechanism but not the access control — only the intended recipient
    // should be able to accept. Case-insensitive to handle email normalisation.
    if (invite.email.toLowerCase() !== userEmail.toLowerCase()) {
      throw new Error('This invite was sent to a different email address.')
    }

    const memberRef = doc(db, 'workspaces', invite.workspaceId, 'members', uid)
    const existingMember = await txn.get(memberRef)

    if (existingMember.exists()) {
      // User is already a member. Consume the token so it cannot be reused,
      // but do not overwrite their existing role — an invite should not be
      // used to silently downgrade or alter an existing member's permissions.
      txn.delete(tokenRef)
      return invite.workspaceId
    }

    txn.set(memberRef, {
      uid,
      email: invite.email,
      role: invite.role,
      joinedAt: serverTimestamp(),
    } satisfies Omit<MemberDoc, 'joinedAt'> & { joinedAt: ReturnType<typeof serverTimestamp> })

    txn.delete(tokenRef)

    return invite.workspaceId
  })
}

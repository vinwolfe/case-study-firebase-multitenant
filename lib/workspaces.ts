import {
  collection,
  doc,
  documentId,
  getDocs,
  query,
  collectionGroup,
  serverTimestamp,
  where,
  writeBatch,
  orderBy,
} from 'firebase/firestore'
import { db } from './firebase/client'
import type { MemberDoc, WorkspaceDoc } from './firebase/types'

export interface WorkspaceSummary {
  id: string
  name: string
  role: MemberDoc['role']
}

// createWorkspace writes two documents atomically:
//   /workspaces/{id}              — the workspace record
//   /workspaces/{id}/members/{uid} — the creator as owner
//
// A writeBatch is used instead of a transaction because there is no
// read-before-write: we only need atomic writes, not optimistic concurrency.
export async function createWorkspace(name: string, uid: string, email: string): Promise<string> {
  const workspaceRef = doc(collection(db, 'workspaces'))
  const memberRef = doc(db, 'workspaces', workspaceRef.id, 'members', uid)

  const batch = writeBatch(db)

  batch.set(workspaceRef, {
    name,
    ownerId: uid,
    createdAt: serverTimestamp(),
  } satisfies Omit<WorkspaceDoc, 'createdAt'> & { createdAt: ReturnType<typeof serverTimestamp> })

  batch.set(memberRef, {
    uid,
    email,
    role: 'owner',
    joinedAt: serverTimestamp(),
  } satisfies Omit<MemberDoc, 'joinedAt'> & { joinedAt: ReturnType<typeof serverTimestamp> })

  await batch.commit()
  return workspaceRef.id
}

// getWorkspacesForUser fetches all workspaces the user is a member of.
//
// Approach: collectionGroup query on 'members' filtered by uid field, then
// batch-fetch the parent workspace documents.
//
// The uid field on MemberDoc exists specifically for this query — see types.ts.
//
// NOTE: this does two round-trips (members query + workspace docs fetch).
// At the scale this POC targets this is acceptable. For larger scale, consider
// caching workspace IDs on the user document to avoid the collectionGroup query.
export async function getWorkspacesForUser(uid: string): Promise<WorkspaceSummary[]> {
  const memberSnap = await getDocs(
    query(collectionGroup(db, 'members'), where('uid', '==', uid))
  )

  if (memberSnap.empty) return []

  const workspaceIds = memberSnap.docs.map((d) => d.ref.parent.parent!.id)

  // Firestore 'in' queries support up to 30 values.
  // A single user joining more than 30 workspaces is out of scope for this POC.
  const workspaceSnap = await getDocs(
    query(collection(db, 'workspaces'), where(documentId(), 'in', workspaceIds))
  )

  const roleByWorkspaceId = new Map(
    memberSnap.docs.map((d) => [d.ref.parent.parent!.id, d.data().role as MemberDoc['role']])
  )

  return workspaceSnap.docs.map((d) => ({
    id: d.id,
    name: d.data().name as string,
    role: roleByWorkspaceId.get(d.id)!,
  }))
}

export interface MemberSummary {
  uid: string
  email: string
  role: MemberDoc['role']
}

// getMembersForWorkspace fetches all members of a workspace.
// email is available directly on the member document (denormalised) — no
// additional user lookups required. See types.ts for the rationale.
export async function getMembersForWorkspace(workspaceId: string): Promise<MemberSummary[]> {
  const snap = await getDocs(
    query(collection(db, 'workspaces', workspaceId, 'members'), orderBy('joinedAt'))
  )
  return snap.docs.map((d) => ({
    uid: d.data().uid as string,
    email: d.data().email as string,
    role: d.data().role as MemberDoc['role'],
  }))
}

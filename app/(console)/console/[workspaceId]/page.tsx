'use client'

// Workspace detail — placeholder expanded by Issues #6 (invite) and #7 (role-gating).
// Sets the active workspace cookie so middleware (Issue #7) knows which workspace
// to check membership against.

import { useEffect, useState } from 'react'
import { doc, getDoc } from 'firebase/firestore'
import Link from 'next/link'
import { useParams } from 'next/navigation'
import { useAuth } from '@/lib/firebase/auth-context'
import { db } from '@/lib/firebase/client'
import type { MemberDoc, WorkspaceDoc } from '@/lib/firebase/types'

// ACTIVE_WORKSPACE_COOKIE is read by middleware in Issue #7 to determine which
// workspace membership document to check for role-based routing.
const ACTIVE_WORKSPACE_COOKIE = 'workspace'

export default function WorkspacePage() {
  const { workspaceId } = useParams<{ workspaceId: string }>()
  const { user, signOut } = useAuth()
  const [workspace, setWorkspace] = useState<WorkspaceDoc | null>(null)
  const [member, setMember] = useState<MemberDoc | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    if (!user || !workspaceId) return

    // Set the active workspace cookie so middleware knows the current context.
    document.cookie = `${ACTIVE_WORKSPACE_COOKIE}=${workspaceId}; path=/; SameSite=Strict`

    async function load() {
      const [wsSnap, memberSnap] = await Promise.all([
        getDoc(doc(db, 'workspaces', workspaceId)),
        getDoc(doc(db, 'workspaces', workspaceId, 'members', user!.uid)),
      ])
      if (wsSnap.exists()) setWorkspace(wsSnap.data() as WorkspaceDoc)
      if (memberSnap.exists()) setMember(memberSnap.data() as MemberDoc)
      setLoading(false)
    }

    load()
  }, [user, workspaceId])

  if (loading) {
    return (
      <main className="min-h-screen flex items-center justify-center bg-gray-50">
        <p className="text-sm text-gray-500">Loading…</p>
      </main>
    )
  }

  if (!workspace || !member) {
    return (
      <main className="min-h-screen flex items-center justify-center bg-gray-50">
        <div className="text-center space-y-2">
          <p className="text-sm text-gray-600">Workspace not found or you are not a member.</p>
          <Link href="/console" className="text-sm text-gray-500 hover:text-gray-900">← Back to console</Link>
        </div>
      </main>
    )
  }

  return (
    <main className="min-h-screen bg-gray-50 p-8">
      <div className="max-w-xl mx-auto space-y-6">
        <div className="flex items-center justify-between">
          <div>
            <p className="text-xs text-gray-500 uppercase tracking-wide">Workspace</p>
            <h1 className="text-xl font-semibold">{workspace.name}</h1>
          </div>
          <button onClick={signOut} className="text-sm text-gray-500 hover:text-gray-900">
            Sign out
          </button>
        </div>

        <div className="bg-white border border-gray-200 rounded-lg p-4 text-sm space-y-1">
          <p><span className="text-gray-500">Signed in as</span> {user?.email}</p>
          <p><span className="text-gray-500">Role</span> <span className="capitalize font-medium">{member.role}</span></p>
        </div>

        <div className="space-y-2">
          <Link
            href="/console"
            className="block text-sm text-gray-500 hover:text-gray-900"
          >
            ← All workspaces
          </Link>
        </div>
      </div>
    </main>
  )
}

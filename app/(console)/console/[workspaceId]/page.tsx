'use client'

import { useEffect, useState } from 'react'
import { doc, getDoc } from 'firebase/firestore'
import Link from 'next/link'
import { useParams } from 'next/navigation'
import { useAuth } from '@/lib/firebase/auth-context'
import { db } from '@/lib/firebase/client'
import { createInvite, type InvitableRole } from '@/lib/invites'
import { sendInviteEmail } from '@/lib/email'
import { getMembersForWorkspace, type MemberSummary } from '@/lib/workspaces'
import type { MemberDoc, WorkspaceDoc } from '@/lib/firebase/types'

const ACTIVE_WORKSPACE_COOKIE = 'workspace'

const INVITABLE_ROLES: InvitableRole[] = ['admin', 'member', 'driver']

export default function WorkspacePage() {
  const { workspaceId } = useParams<{ workspaceId: string }>()
  const { user, signOut } = useAuth()
  const [workspace, setWorkspace] = useState<WorkspaceDoc | null>(null)
  const [member, setMember] = useState<MemberDoc | null>(null)
  const [members, setMembers] = useState<MemberSummary[]>([])
  const [loading, setLoading] = useState(true)

  // Invite form state
  const [inviteEmail, setInviteEmail] = useState('')
  const [inviteRole, setInviteRole] = useState<InvitableRole>('member')
  const [inviteLoading, setInviteLoading] = useState(false)
  const [inviteError, setInviteError] = useState<string | null>(null)
  const [inviteSuccess, setInviteSuccess] = useState<string | null>(null)

  useEffect(() => {
    if (!user || !workspaceId) return
    document.cookie = `${ACTIVE_WORKSPACE_COOKIE}=${workspaceId}; path=/; SameSite=Strict`

    async function load() {
      const [wsSnap, memberSnap, memberList] = await Promise.all([
        getDoc(doc(db, 'workspaces', workspaceId)),
        getDoc(doc(db, 'workspaces', workspaceId, 'members', user!.uid)),
        getMembersForWorkspace(workspaceId),
      ])
      if (wsSnap.exists()) setWorkspace(wsSnap.data() as WorkspaceDoc)
      if (memberSnap.exists()) setMember(memberSnap.data() as MemberDoc)
      setMembers(memberList)
      setLoading(false)
    }

    load()
  }, [user, workspaceId])

  async function handleInvite(e: React.FormEvent) {
    e.preventDefault()
    if (!workspace) return
    setInviteLoading(true)
    setInviteError(null)
    setInviteSuccess(null)

    try {
      const token = await createInvite(workspaceId, inviteEmail, inviteRole)
      const acceptUrl = `${window.location.origin}/accept?token=${token}`

      // Email delivery is stubbed — see lib/email.ts for the integration point.
      await sendInviteEmail({
        to: inviteEmail,
        workspaceName: workspace.name,
        role: inviteRole,
        acceptUrl,
      })

      setInviteSuccess(`Invite created. Accept URL logged to console (email stub).`)
      setInviteEmail('')
    } catch (err) {
      setInviteError(err instanceof Error ? err.message : 'Failed to create invite.')
    } finally {
      setInviteLoading(false)
    }
  }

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

  const canInvite = member.role === 'owner' || member.role === 'admin'
  const isAlreadyMember = (email: string) =>
    members.some((m) => m.email.toLowerCase() === email.toLowerCase())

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

        <div className="bg-white border border-gray-200 rounded-lg p-4 space-y-3">
          <h2 className="text-sm font-medium">Members</h2>
          <ul className="divide-y divide-gray-100">
            {members.map((m) => (
              <li key={m.uid} className="flex items-center justify-between py-2 text-sm">
                <span className="text-gray-800">{m.email}</span>
                <span className="text-xs text-gray-500 capitalize">{m.role}</span>
              </li>
            ))}
          </ul>
        </div>

        {canInvite && (
          <div className="bg-white border border-gray-200 rounded-lg p-4 space-y-3">
            <h2 className="text-sm font-medium">Invite a member</h2>
            <form onSubmit={handleInvite} className="space-y-3">
              <input
                type="email"
                required
                placeholder="colleague@example.com"
                value={inviteEmail}
                onChange={(e) => {
                  setInviteEmail(e.target.value)
                  setInviteError(null)
                  setInviteSuccess(null)
                }}
                className="w-full px-3 py-2 border border-gray-300 rounded-md text-sm focus:outline-none focus:ring-2 focus:ring-gray-900"
              />
              {inviteEmail && isAlreadyMember(inviteEmail) && (
                <p className="text-sm text-amber-600">This person is already a member.</p>
              )}
              <select
                value={inviteRole}
                onChange={(e) => setInviteRole(e.target.value as InvitableRole)}
                className="w-full px-3 py-2 border border-gray-300 rounded-md text-sm focus:outline-none focus:ring-2 focus:ring-gray-900"
              >
                {INVITABLE_ROLES.map((r) => (
                  <option key={r} value={r} className="capitalize">{r}</option>
                ))}
              </select>
              {inviteError && <p className="text-sm text-red-600">{inviteError}</p>}
              {inviteSuccess && <p className="text-sm text-green-600">{inviteSuccess}</p>}
              <button
                type="submit"
                disabled={inviteLoading || isAlreadyMember(inviteEmail)}
                className="w-full py-2 px-4 bg-gray-900 text-white text-sm font-medium rounded-md hover:bg-gray-700 disabled:opacity-50"
              >
                {inviteLoading ? 'Sending…' : 'Send invite'}
              </button>
            </form>
          </div>
        )}

        {canInvite && (
          <Link
            href={`/console/${workspaceId}/admin`}
            className="block text-sm text-gray-500 hover:text-gray-900"
          >
            Admin settings →
          </Link>
        )}

        <Link href="/console" className="block text-sm text-gray-500 hover:text-gray-900">
          ← All workspaces
        </Link>
      </div>
    </main>
  )
}

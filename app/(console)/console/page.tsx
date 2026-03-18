'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { useAuth } from '@/lib/firebase/auth-context'
import { getWorkspacesForUser, type WorkspaceSummary } from '@/lib/workspaces'

export default function ConsolePage() {
  const { user, signOut } = useAuth()
  const [workspaces, setWorkspaces] = useState<WorkspaceSummary[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    if (!user) return
    getWorkspacesForUser(user.uid)
      .then(setWorkspaces)
      .finally(() => setLoading(false))
  }, [user])

  return (
    <main className="min-h-screen bg-gray-50 p-8">
      <div className="max-w-xl mx-auto space-y-6">
        <div className="flex items-center justify-between">
          <h1 className="text-xl font-semibold">Workspaces</h1>
          <button
            onClick={signOut}
            className="text-sm text-gray-500 hover:text-gray-900"
          >
            Sign out
          </button>
        </div>

        {loading ? (
          <p className="text-sm text-gray-500">Loading…</p>
        ) : workspaces.length === 0 ? (
          <div className="bg-white border border-gray-200 rounded-lg p-8 text-center space-y-3">
            <p className="text-sm text-gray-600">You are not a member of any workspace.</p>
            <Link
              href="/console/new"
              className="inline-block px-4 py-2 bg-gray-900 text-white text-sm font-medium rounded-md hover:bg-gray-700"
            >
              Create workspace
            </Link>
          </div>
        ) : (
          <ul className="space-y-2">
            {workspaces.map((ws) => (
              <li key={ws.id}>
                <Link
                  href={`/console/${ws.id}`}
                  className="flex items-center justify-between bg-white border border-gray-200 rounded-lg px-4 py-3 hover:border-gray-400 transition-colors"
                >
                  <span className="font-medium text-sm">{ws.name}</span>
                  <span className="text-xs text-gray-500 capitalize">{ws.role}</span>
                </Link>
              </li>
            ))}
            <li>
              <Link
                href="/console/new"
                className="block text-center px-4 py-2 border border-dashed border-gray-300 rounded-lg text-sm text-gray-500 hover:border-gray-400 hover:text-gray-700"
              >
                + New workspace
              </Link>
            </li>
          </ul>
        )}
      </div>
    </main>
  )
}

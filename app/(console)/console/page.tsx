'use client'

// Placeholder — replaced by Issues #5, #6, #7.
// Exists now so the sign-up → /console redirect chain is walkable.

import { useAuth } from '@/lib/firebase/auth-context'

export default function ConsolePage() {
  const { user, signOut } = useAuth()

  return (
    <main className="min-h-screen flex items-center justify-center bg-gray-50">
      <div className="bg-white border border-gray-200 rounded-lg p-8 shadow-sm text-center space-y-4">
        <h1 className="text-xl font-semibold">Console</h1>
        <p className="text-sm text-gray-600">Signed in as <strong>{user?.email}</strong></p>
        <button
          onClick={signOut}
          className="px-4 py-2 border border-gray-300 text-sm font-medium rounded-md hover:bg-gray-50"
        >
          Sign out
        </button>
      </div>
    </main>
  )
}

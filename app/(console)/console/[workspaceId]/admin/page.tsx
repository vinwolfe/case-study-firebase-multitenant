import { redirect } from 'next/navigation'
import Link from 'next/link'
import { getMemberRole, verifySession } from '@/lib/firebase/server'

// This page is a Server Component. Role enforcement runs on the server using
// firebase-admin — it is not possible to bypass by manipulating client state.
//
// Flow:
//   1. verifySession()  — verifies the Firebase ID token via Admin SDK
//   2. getMemberRole()  — reads the member document from Firestore
//   3. redirect()       — bounces anyone who is not owner or admin
export default async function AdminPage({
  params,
}: {
  params: Promise<{ workspaceId: string }>
}) {
  const { workspaceId } = await params

  const session = await verifySession()
  if (!session) redirect('/sign-in')

  const role = await getMemberRole(workspaceId, session.uid)
  if (role !== 'owner' && role !== 'admin') redirect(`/console/${workspaceId}`)

  return (
    <main className="min-h-screen bg-gray-50 p-8">
      <div className="max-w-xl mx-auto space-y-6">
        <div>
          <p className="text-xs text-gray-500 uppercase tracking-wide">Admin</p>
          <h1 className="text-xl font-semibold">Workspace settings</h1>
        </div>

        <div className="bg-white border border-gray-200 rounded-lg p-4 text-sm space-y-2">
          <p>
            <span className="text-gray-500">Your role</span>{' '}
            <span className="capitalize font-medium">{role}</span>
          </p>
          <p className="text-xs text-gray-400">
            This page is server-rendered. The role check runs in a Server Component via
            firebase-admin — the browser never receives this page if the role is insufficient.
          </p>
        </div>

        <Link
          href={`/console/${workspaceId}`}
          className="block text-sm text-gray-500 hover:text-gray-900"
        >
          ← Back to workspace
        </Link>
      </div>
    </main>
  )
}

import { Suspense } from 'react'
import AcceptInvite from './AcceptInvite'

// The accept route is public — no authentication required to view invite details.
// Authentication is required to *accept* the invite (to obtain the uid).
// The middleware matcher does not include /accept, so this page is never redirected.
export default function AcceptPage() {
  return (
    <main className="min-h-screen flex items-center justify-center bg-gray-50">
      <div className="w-full max-w-sm">
        {/* Suspense is required when a child component uses useSearchParams() */}
        <Suspense fallback={<p className="text-sm text-gray-500 text-center">Loading…</p>}>
          <AcceptInvite />
        </Suspense>
      </div>
    </main>
  )
}

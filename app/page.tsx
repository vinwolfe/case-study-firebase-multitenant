'use client'

import Link from 'next/link'
import { useAuth } from '@/lib/firebase/auth-context'

export default function HomePage() {
  const { user, loading } = useAuth()

  return (
    <main className="min-h-screen flex items-center justify-center bg-gray-50">
      <div className="text-center space-y-4">
        <h1 className="text-2xl font-semibold">case-study-firebase-multitenant</h1>
        <p className="text-gray-600 text-sm max-w-sm mx-auto">
          A proof-of-concept for multi-tenant B2B SaaS using Firebase Auth and Firestore.
        </p>
        {!loading && (
          <div className="flex gap-3 justify-center">
            {user ? (
              <Link
                href="/console"
                className="px-4 py-2 bg-gray-900 text-white text-sm font-medium rounded-md hover:bg-gray-700"
              >
                Go to console
              </Link>
            ) : (
              <>
                <Link
                  href="/sign-in"
                  className="px-4 py-2 bg-gray-900 text-white text-sm font-medium rounded-md hover:bg-gray-700"
                >
                  Sign in
                </Link>
                <Link
                  href="/sign-up"
                  className="px-4 py-2 border border-gray-300 text-sm font-medium rounded-md hover:bg-gray-50"
                >
                  Sign up
                </Link>
              </>
            )}
          </div>
        )}
      </div>
    </main>
  )
}

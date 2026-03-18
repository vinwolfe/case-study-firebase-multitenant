'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { useRouter, useSearchParams } from 'next/navigation'
import { useAuth } from '@/lib/firebase/auth-context'
import { acceptInvite, getInvite } from '@/lib/invites'
import type { InviteDoc } from '@/lib/firebase/types'

export default function AcceptInvite() {
  const searchParams = useSearchParams()
  const token = searchParams.get('token')
  const { user } = useAuth()
  const router = useRouter()

  const [invite, setInvite] = useState<InviteDoc | null>(null)
  const [status, setStatus] = useState<'loading' | 'ready' | 'invalid' | 'accepting' | 'error'>('loading')
  const [errorMessage, setErrorMessage] = useState<string | null>(null)

  useEffect(() => {
    // Async function inside useEffect avoids calling setState synchronously
    // within the effect body, which triggers a React warning in strict mode.
    async function load() {
      if (!token) {
        setStatus('invalid')
        return
      }

      try {
        const data = await getInvite(token)
        if (!data) {
          setStatus('invalid')
          return
        }
        if (data.expiresAt.toDate() < new Date()) {
          setErrorMessage('This invite has expired.')
          setStatus('invalid')
          return
        }
        setInvite(data)
        setStatus('ready')
      } catch {
        setStatus('invalid')
      }
    }

    load()
  }, [token])

  async function handleAccept() {
    if (!token || !user || !user.email) return
    setStatus('accepting')

    try {
      const workspaceId = await acceptInvite(token, user.uid, user.email)
      router.push(`/console/${workspaceId}`)
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Failed to accept invite.')
      setStatus('error')
    }
  }

  // Surface email mismatch before the user clicks Accept.
  const emailMismatch =
    user && invite && user.email?.toLowerCase() !== invite.email.toLowerCase()

  if (status === 'loading') {
    return <p className="text-sm text-gray-500 text-center">Loading…</p>
  }

  if (status === 'invalid') {
    return (
      <div className="bg-white border border-gray-200 rounded-lg p-8 text-center space-y-3">
        <p className="text-sm text-gray-600">{errorMessage ?? 'This invite link is invalid or has already been used.'}</p>
        <Link href="/" className="text-sm text-gray-500 hover:text-gray-900">Go home</Link>
      </div>
    )
  }

  return (
    <div className="bg-white border border-gray-200 rounded-lg p-8 shadow-sm space-y-4">
      <h1 className="text-xl font-semibold">You have been invited</h1>
      {invite && (
        <div className="text-sm text-gray-600 space-y-1">
          <p>Role: <span className="font-medium capitalize">{invite.role}</span></p>
        </div>
      )}

      {status === 'error' && (
        <p className="text-sm text-red-600">{errorMessage}</p>
      )}

      {user ? (
        emailMismatch ? (
          <p className="text-sm text-red-600">
            This invite was sent to <strong>{invite?.email}</strong>. You are signed in as{' '}
            <strong>{user.email}</strong>. Sign in with the correct account to accept.
          </p>
        ) : (
          <button
            onClick={handleAccept}
            disabled={status === 'accepting'}
            className="w-full py-2 px-4 bg-gray-900 text-white text-sm font-medium rounded-md hover:bg-gray-700 disabled:opacity-50"
          >
            {status === 'accepting' ? 'Accepting…' : 'Accept invite'}
          </button>
        )
      ) : (
        <div className="space-y-2">
          <p className="text-sm text-gray-600">Sign in to accept this invite.</p>
          <Link
            href={`/sign-in?redirect=/accept?token=${token}`}
            className="block w-full py-2 px-4 bg-gray-900 text-white text-sm font-medium rounded-md hover:bg-gray-700 text-center"
          >
            Sign in
          </Link>
          <Link
            href={`/sign-up?redirect=/accept?token=${token}`}
            className="block w-full py-2 px-4 border border-gray-300 text-sm font-medium rounded-md hover:bg-gray-50 text-center"
          >
            Create account
          </Link>
        </div>
      )}
    </div>
  )
}

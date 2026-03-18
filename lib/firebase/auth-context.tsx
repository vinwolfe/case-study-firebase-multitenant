'use client'

import { onIdTokenChanged, signOut as firebaseSignOut, type User } from 'firebase/auth'
import { useRouter } from 'next/navigation'
import { createContext, useContext, useEffect, useState } from 'react'
import { auth } from './client'

// SESSION_COOKIE is read by the Next.js middleware to verify the user server-side.
// Firebase App Hosting reserves __session as its auth cookie name — we follow
// that convention so the setup is compatible with App Hosting deployment.
const SESSION_COOKIE = '__session'

interface AuthContextValue {
  user: User | null
  loading: boolean
  signOut: () => Promise<void>
}

const AuthContext = createContext<AuthContextValue | null>(null)

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null)
  const [loading, setLoading] = useState(true)
  const router = useRouter()

  useEffect(() => {
    // onIdTokenChanged fires on sign-in, sign-out, AND on automatic token
    // refresh (every ~1 hour). Using this instead of onAuthStateChanged
    // ensures the session cookie stays valid across long sessions.
    const unsubscribe = onIdTokenChanged(auth, async (nextUser) => {
      if (nextUser) {
        const token = await nextUser.getIdToken()
        // SameSite=Strict prevents the cookie from being sent on cross-site
        // requests. Not httpOnly because it must be written from client-side JS.
        document.cookie = `${SESSION_COOKIE}=${token}; path=/; SameSite=Strict`
      } else {
        document.cookie = `${SESSION_COOKIE}=; path=/; max-age=0`
      }
      setUser(nextUser)
      setLoading(false)
    })

    return unsubscribe
  }, [])

  async function signOut() {
    await firebaseSignOut(auth)
    document.cookie = `${SESSION_COOKIE}=; path=/; max-age=0`
    router.push('/sign-in')
  }

  return (
    <AuthContext.Provider value={{ user, loading, signOut }}>
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used within AuthProvider')
  return ctx
}

// Server-only. Do not import this file in client components.
// The firebase-admin SDK depends on Node.js built-ins and will break in the browser.
// Next.js will not catch this at build time — the import boundary is enforced by convention.

import { getApp, getApps, initializeApp } from 'firebase-admin/app'
import { getAuth } from 'firebase-admin/auth'
import { getFirestore } from 'firebase-admin/firestore'

// Route Admin SDK traffic to the local emulator before initializeApp() is called.
// The Admin SDK reads these environment variables once at initialisation time —
// setting them here (rather than in .env.local) means the repo works out of the
// box with no environment setup required for emulator development.
if (process.env.NODE_ENV !== 'production') {
  process.env.FIREBASE_AUTH_EMULATOR_HOST = '127.0.0.1:9099'
  process.env.FIRESTORE_EMULATOR_HOST = '127.0.0.1:8080'
}

// getApps() tracks initialised apps within the Node.js process.
// In Next.js dev mode the process persists across hot reloads, so this guard
// prevents "app already exists" errors on re-import.
const app = getApps().length === 0
  ? initializeApp({ projectId: 'demo-firebase-multitenant' })
  : getApp()

export const adminAuth = getAuth(app)
export const adminDb = getFirestore(app)

'use client'

import { getApps, initializeApp } from 'firebase/app'
import { connectAuthEmulator, getAuth } from 'firebase/auth'
import { connectFirestoreEmulator, getFirestore } from 'firebase/firestore'

// The demo- prefix is recognised by the Firebase emulator as emulator-only mode.
// The SDK will refuse to make real network calls to Google's servers.
// apiKey and authDomain are required fields for initializeApp even in emulator
// mode — these placeholder values are never transmitted to real Firebase services.
const FIREBASE_CONFIG = {
  projectId: 'demo-firebase-multitenant',
  apiKey: 'demo-api-key',
  authDomain: 'demo-firebase-multitenant.firebaseapp.com',
}

// getApps() guard prevents re-initialisation on Next.js hot reload.
const app = getApps().length === 0 ? initializeApp(FIREBASE_CONFIG) : getApps()[0]

export const auth = getAuth(app)
export const db = getFirestore(app)

// connectAuthEmulator and connectFirestoreEmulator throw if called more than once
// on the same instance. This module-level flag prevents double-connection on
// Next.js hot reload where module code can re-execute within the same process.
let emulatorsConnected = false

if (process.env.NODE_ENV !== 'production' && !emulatorsConnected) {
  connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true })
  connectFirestoreEmulator(db, '127.0.0.1', 8080)
  emulatorsConnected = true
}

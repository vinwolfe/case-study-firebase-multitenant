import { initializeApp, getApps } from 'firebase-admin/app'
import { FieldValue, getFirestore } from 'firebase-admin/firestore'
import { beforeUserCreated } from 'firebase-functions/v2/identity'

// initializeApp() with no arguments picks up credentials from the runtime
// environment — in the emulator this is handled automatically by the Functions
// emulator; in production it uses the service account attached to the function.
if (getApps().length === 0) {
  initializeApp()
}

// onUserCreated — write /users/{uid} when a new Auth user is registered.
//
// WHY beforeUserCreated (blocking) rather than a post-creation trigger:
//   Firebase Auth Gen 2 has no non-blocking post-creation hook equivalent to
//   Gen 1's functions.auth.user().onCreate(). The two Gen 2 options are:
//     - beforeUserCreated: blocking, runs before the user record is committed
//     - client-side: write the document in the sign-up handler after signup
//
//   beforeUserCreated is chosen because:
//     1. Creation logic stays server-side and is not skippable by the client
//     2. The document is guaranteed to exist before the user receives their
//        ID token — no race condition between signup and first Firestore read
//
// TRADEOFF: this is a blocking function. A Firestore write failure will fail
//   the entire signup. We catch and log errors rather than re-throwing so
//   that a transient Firestore failure does not permanently block registration.
//   In production, add alerting on these caught errors.
export const onUserCreated = beforeUserCreated(async (event) => {
  const { uid, email } = event.data

  // Email is always present for email/password signup — the only auth method
  // in scope for this repo. Guard defensively in case this function is ever
  // triggered by an auth method added later.
  if (!email) return

  try {
    await getFirestore().collection('users').doc(uid).set({
      email,
      createdAt: FieldValue.serverTimestamp(),
    })
  } catch (err) {
    // Log but do not re-throw. A Firestore write failure should not permanently
    // prevent a user from creating an account — the document can be backfilled.
    console.error(`onUserCreated: failed to write /users/${uid}`, err)
  }
})

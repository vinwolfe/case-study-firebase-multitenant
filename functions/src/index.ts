// Cloud Functions entry point.
// Issue #3 implements the only function in this repo:
//   onUserCreated — writes /users/{uid} to Firestore when a new Auth user is created.
//
// No other Cloud Functions are used. All other flows (workspace creation, invite,
// role-gating) run in the Next.js app using the client SDK and Admin SDK directly.
//
// Constraint: Gen 2 functions use firebase-functions/v2. The Auth user creation
// trigger uses beforeUserCreated from firebase-functions/v2/identity (a blocking
// function that runs before the user record is committed). See Issue #3 for the
// implementation and the rationale for choosing blocking over event-driven.

export {};

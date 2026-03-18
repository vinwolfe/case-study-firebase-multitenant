/**
 * Security Rules tests for firestore.rules.
 *
 * Run with: pnpm test:rules
 * (Starts the Firestore emulator, runs tests, then stops it.)
 *
 * Test IDs used throughout:
 *   user-owner  — uid of the workspace owner
 *   user-admin  — uid of a workspace admin
 *   user-member — uid of a workspace member
 *   user-driver — uid of a workspace driver
 *   user-other  — authenticated user who has no membership in the workspace
 *
 * Workspace ID: ws-1
 * Invite token: invite-token-1
 */

import { readFileSync } from 'node:fs'
import { after, before, describe, it } from 'node:test'
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
  type RulesTestEnvironment,
} from '@firebase/rules-unit-testing'
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  setDoc,
  updateDoc,
} from 'firebase/firestore'

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

const PROJECT_ID = 'demo-firebase-multitenant-test'
const WORKSPACE_ID = 'ws-1'
const INVITE_TOKEN = 'invite-token-1'

const OWNER = { uid: 'user-owner', email: 'owner@test.com' }
const ADMIN = { uid: 'user-admin', email: 'admin@test.com' }
const MEMBER = { uid: 'user-member', email: 'member@test.com' }
const DRIVER = { uid: 'user-driver', email: 'driver@test.com' }
const OTHER = { uid: 'user-other', email: 'other@test.com' }

// ---------------------------------------------------------------------------
// Environment setup
// ---------------------------------------------------------------------------

let testEnv: RulesTestEnvironment

before(async () => {
  testEnv = await initializeTestEnvironment({
    projectId: PROJECT_ID,
    firestore: {
      rules: readFileSync('firestore.rules', 'utf8'),
      host: '127.0.0.1',
      port: 8080,
    },
  })

  // Seed the database with pre-existing workspace and members.
  // withSecurityRulesDisabled bypasses rules — used only for test setup.
  await testEnv.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore()

    // Workspace document
    await setDoc(doc(db, 'workspaces', WORKSPACE_ID), {
      name: 'Test Workspace',
      ownerId: OWNER.uid,
      createdAt: new Date(),
    })

    // Member documents
    await setDoc(doc(db, 'workspaces', WORKSPACE_ID, 'members', OWNER.uid), {
      uid: OWNER.uid, email: OWNER.email, role: 'owner', joinedAt: new Date(),
    })
    await setDoc(doc(db, 'workspaces', WORKSPACE_ID, 'members', ADMIN.uid), {
      uid: ADMIN.uid, email: ADMIN.email, role: 'admin', joinedAt: new Date(),
    })
    await setDoc(doc(db, 'workspaces', WORKSPACE_ID, 'members', MEMBER.uid), {
      uid: MEMBER.uid, email: MEMBER.email, role: 'member', joinedAt: new Date(),
    })
    await setDoc(doc(db, 'workspaces', WORKSPACE_ID, 'members', DRIVER.uid), {
      uid: DRIVER.uid, email: DRIVER.email, role: 'driver', joinedAt: new Date(),
    })

    // User documents (written by Cloud Function in production)
    await setDoc(doc(db, 'users', OWNER.uid), { email: OWNER.email, createdAt: new Date() })
    await setDoc(doc(db, 'users', ADMIN.uid), { email: ADMIN.email, createdAt: new Date() })

    // Invite token for MEMBER (not yet accepted)
    await setDoc(doc(db, 'invites', INVITE_TOKEN), {
      workspaceId: WORKSPACE_ID,
      email: MEMBER.email,
      role: 'member',
      createdAt: new Date(),
      expiresAt: new Date(Date.now() + 48 * 60 * 60 * 1000),
    })
  })
})

after(async () => {
  await testEnv.clearFirestore()
  await testEnv.cleanup()
})

// ---------------------------------------------------------------------------
// /users/{uid}
// ---------------------------------------------------------------------------

describe('users collection', () => {
  it('allows a user to read their own document', async () => {
    const ctx = testEnv.authenticatedContext(OWNER.uid)
    await assertSucceeds(getDoc(doc(ctx.firestore(), 'users', OWNER.uid)))
  })

  it('denies reading another user\'s document', async () => {
    const ctx = testEnv.authenticatedContext(OWNER.uid)
    await assertFails(getDoc(doc(ctx.firestore(), 'users', ADMIN.uid)))
  })

  it('denies unauthenticated reads', async () => {
    const ctx = testEnv.unauthenticatedContext()
    await assertFails(getDoc(doc(ctx.firestore(), 'users', OWNER.uid)))
  })

  it('denies client writes', async () => {
    const ctx = testEnv.authenticatedContext(OWNER.uid)
    await assertFails(
      setDoc(doc(ctx.firestore(), 'users', OWNER.uid), { email: OWNER.email, createdAt: new Date() }),
    )
  })
})

// ---------------------------------------------------------------------------
// /workspaces/{workspaceId}
// ---------------------------------------------------------------------------

describe('workspaces collection', () => {
  it('allows a member to read the workspace', async () => {
    const ctx = testEnv.authenticatedContext(MEMBER.uid)
    await assertSucceeds(getDoc(doc(ctx.firestore(), 'workspaces', WORKSPACE_ID)))
  })

  it('denies a non-member reading the workspace', async () => {
    const ctx = testEnv.authenticatedContext(OTHER.uid)
    await assertFails(getDoc(doc(ctx.firestore(), 'workspaces', WORKSPACE_ID)))
  })

  it('denies unauthenticated reads', async () => {
    const ctx = testEnv.unauthenticatedContext()
    await assertFails(getDoc(doc(ctx.firestore(), 'workspaces', WORKSPACE_ID)))
  })

  it('allows an authenticated user to create a workspace with their own ownerId', async () => {
    const ctx = testEnv.authenticatedContext(OTHER.uid)
    await assertSucceeds(
      setDoc(doc(ctx.firestore(), 'workspaces', 'ws-new'), {
        name: 'New Workspace',
        ownerId: OTHER.uid,
        createdAt: new Date(),
      }),
    )
  })

  it('denies creating a workspace with a mismatched ownerId', async () => {
    const ctx = testEnv.authenticatedContext(OTHER.uid)
    await assertFails(
      setDoc(doc(ctx.firestore(), 'workspaces', 'ws-bad'), {
        name: 'Bad Workspace',
        ownerId: OWNER.uid, // claims ownership on behalf of another user
        createdAt: new Date(),
      }),
    )
  })

  it('allows the owner to update the workspace', async () => {
    const ctx = testEnv.authenticatedContext(OWNER.uid)
    await assertSucceeds(
      updateDoc(doc(ctx.firestore(), 'workspaces', WORKSPACE_ID), { name: 'Renamed' }),
    )
  })

  it('denies an admin updating the workspace', async () => {
    const ctx = testEnv.authenticatedContext(ADMIN.uid)
    await assertFails(
      updateDoc(doc(ctx.firestore(), 'workspaces', WORKSPACE_ID), { name: 'Renamed by admin' }),
    )
  })

  it('denies deletes', async () => {
    const ctx = testEnv.authenticatedContext(OWNER.uid)
    await assertFails(deleteDoc(doc(ctx.firestore(), 'workspaces', WORKSPACE_ID)))
  })
})

// ---------------------------------------------------------------------------
// /workspaces/{workspaceId}/members/{uid}
// ---------------------------------------------------------------------------

describe('members subcollection', () => {
  it('allows a member to read the members list', async () => {
    const ctx = testEnv.authenticatedContext(DRIVER.uid)
    await assertSucceeds(
      getDocs(collection(ctx.firestore(), 'workspaces', WORKSPACE_ID, 'members')),
    )
  })

  it('denies a non-member reading the members list', async () => {
    const ctx = testEnv.authenticatedContext(OTHER.uid)
    await assertFails(
      getDocs(collection(ctx.firestore(), 'workspaces', WORKSPACE_ID, 'members')),
    )
  })

  it('allows a user to create their own owner member doc when the workspace does not exist (workspace creation path)', async () => {
    // ws-new was created above without a member doc — workspace exists but
    // we use a fresh workspace ID here to simulate the creation batch.
    const ctx = testEnv.authenticatedContext(OTHER.uid)
    await assertSucceeds(
      setDoc(doc(ctx.firestore(), 'workspaces', 'ws-for-member-test', 'members', OTHER.uid), {
        uid: OTHER.uid, email: OTHER.email, role: 'owner', joinedAt: new Date(),
      }),
    )
  })

  it('denies creating an owner member doc when the workspace already exists', async () => {
    // WORKSPACE_ID already exists — claiming owner role should be denied.
    const ctx = testEnv.authenticatedContext(OTHER.uid)
    await assertFails(
      setDoc(doc(ctx.firestore(), 'workspaces', WORKSPACE_ID, 'members', OTHER.uid), {
        uid: OTHER.uid, email: OTHER.email, role: 'owner', joinedAt: new Date(),
      }),
    )
  })

  it('allows a user to create their own non-owner member doc on an existing workspace (invite acceptance path)', async () => {
    const ctx = testEnv.authenticatedContext(OTHER.uid)
    await assertSucceeds(
      setDoc(doc(ctx.firestore(), 'workspaces', WORKSPACE_ID, 'members', OTHER.uid), {
        uid: OTHER.uid, email: OTHER.email, role: 'member', joinedAt: new Date(),
      }),
    )
  })

  it('denies creating a member doc for a different uid', async () => {
    const ctx = testEnv.authenticatedContext(OTHER.uid)
    await assertFails(
      setDoc(doc(ctx.firestore(), 'workspaces', WORKSPACE_ID, 'members', OWNER.uid), {
        uid: OWNER.uid, email: OWNER.email, role: 'member', joinedAt: new Date(),
      }),
    )
  })

  it('denies uid field mismatch (uid in doc differs from document ID)', async () => {
    const ctx = testEnv.authenticatedContext(OTHER.uid)
    await assertFails(
      setDoc(doc(ctx.firestore(), 'workspaces', WORKSPACE_ID, 'members', OTHER.uid), {
        uid: OWNER.uid, // uid field does not match auth.uid
        email: OTHER.email,
        role: 'member',
        joinedAt: new Date(),
      }),
    )
  })

  it('denies updating a member document', async () => {
    const ctx = testEnv.authenticatedContext(OWNER.uid)
    await assertFails(
      updateDoc(doc(ctx.firestore(), 'workspaces', WORKSPACE_ID, 'members', MEMBER.uid), {
        role: 'admin',
      }),
    )
  })

  it('denies deleting a member document', async () => {
    const ctx = testEnv.authenticatedContext(OWNER.uid)
    await assertFails(
      deleteDoc(doc(ctx.firestore(), 'workspaces', WORKSPACE_ID, 'members', MEMBER.uid)),
    )
  })
})

// ---------------------------------------------------------------------------
// /invites/{token}
// ---------------------------------------------------------------------------

describe('invites collection', () => {
  it('allows unauthenticated reads (token is the credential)', async () => {
    const ctx = testEnv.unauthenticatedContext()
    await assertSucceeds(getDoc(doc(ctx.firestore(), 'invites', INVITE_TOKEN)))
  })

  it('allows authenticated non-member reads', async () => {
    const ctx = testEnv.authenticatedContext(OTHER.uid)
    await assertSucceeds(getDoc(doc(ctx.firestore(), 'invites', INVITE_TOKEN)))
  })

  it('allows an owner to create an invite', async () => {
    const ctx = testEnv.authenticatedContext(OWNER.uid)
    await assertSucceeds(
      setDoc(doc(ctx.firestore(), 'invites', 'invite-by-owner'), {
        workspaceId: WORKSPACE_ID,
        email: 'new@test.com',
        role: 'member',
        createdAt: new Date(),
        expiresAt: new Date(Date.now() + 48 * 60 * 60 * 1000),
      }),
    )
  })

  it('allows an admin to create an invite', async () => {
    const ctx = testEnv.authenticatedContext(ADMIN.uid)
    await assertSucceeds(
      setDoc(doc(ctx.firestore(), 'invites', 'invite-by-admin'), {
        workspaceId: WORKSPACE_ID,
        email: 'another@test.com',
        role: 'member',
        createdAt: new Date(),
        expiresAt: new Date(Date.now() + 48 * 60 * 60 * 1000),
      }),
    )
  })

  it('denies a member creating an invite', async () => {
    const ctx = testEnv.authenticatedContext(MEMBER.uid)
    await assertFails(
      setDoc(doc(ctx.firestore(), 'invites', 'invite-by-member'), {
        workspaceId: WORKSPACE_ID,
        email: 'yet@test.com',
        role: 'member',
        createdAt: new Date(),
        expiresAt: new Date(Date.now() + 48 * 60 * 60 * 1000),
      }),
    )
  })

  it('denies a driver creating an invite', async () => {
    const ctx = testEnv.authenticatedContext(DRIVER.uid)
    await assertFails(
      setDoc(doc(ctx.firestore(), 'invites', 'invite-by-driver'), {
        workspaceId: WORKSPACE_ID,
        email: 'etc@test.com',
        role: 'member',
        createdAt: new Date(),
        expiresAt: new Date(Date.now() + 48 * 60 * 60 * 1000),
      }),
    )
  })

  it('denies a non-member creating an invite', async () => {
    const ctx = testEnv.authenticatedContext(OTHER.uid)
    await assertFails(
      setDoc(doc(ctx.firestore(), 'invites', 'invite-by-other'), {
        workspaceId: WORKSPACE_ID,
        email: 'outsider@test.com',
        role: 'member',
        createdAt: new Date(),
        expiresAt: new Date(Date.now() + 48 * 60 * 60 * 1000),
      }),
    )
  })

  it('allows the invited user (email match) to delete the invite', async () => {
    // Authenticate with the email that matches the invite doc.
    const ctx = testEnv.authenticatedContext(MEMBER.uid, { email: MEMBER.email })
    await assertSucceeds(deleteDoc(doc(ctx.firestore(), 'invites', INVITE_TOKEN)))
  })

  it('allows an owner to delete an invite (revocation)', async () => {
    // Re-seed the invite token deleted in the previous test.
    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore(), 'invites', INVITE_TOKEN), {
        workspaceId: WORKSPACE_ID,
        email: MEMBER.email,
        role: 'member',
        createdAt: new Date(),
        expiresAt: new Date(Date.now() + 48 * 60 * 60 * 1000),
      })
    })
    const ctx = testEnv.authenticatedContext(OWNER.uid)
    await assertSucceeds(deleteDoc(doc(ctx.firestore(), 'invites', INVITE_TOKEN)))
  })

  it('denies a non-invited user deleting an invite', async () => {
    // Re-seed the invite token deleted in the previous test.
    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore(), 'invites', INVITE_TOKEN), {
        workspaceId: WORKSPACE_ID,
        email: MEMBER.email,
        role: 'member',
        createdAt: new Date(),
        expiresAt: new Date(Date.now() + 48 * 60 * 60 * 1000),
      })
    })
    const ctx = testEnv.authenticatedContext(OTHER.uid, { email: OTHER.email })
    await assertFails(deleteDoc(doc(ctx.firestore(), 'invites', INVITE_TOKEN)))
  })

  it('denies updating an invite', async () => {
    const ctx = testEnv.authenticatedContext(OWNER.uid)
    await assertFails(
      updateDoc(doc(ctx.firestore(), 'invites', INVITE_TOKEN), { role: 'admin' }),
    )
  })
})

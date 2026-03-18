import { type NextRequest, NextResponse } from 'next/server'

// SESSION_COOKIE must match the constant in lib/firebase/auth-context.tsx.
const SESSION_COOKIE = '__session'

// Routes that require authentication.
const PROTECTED_PREFIXES = ['/console']

// Routes that authenticated users should not see.
const AUTH_ROUTES = ['/sign-in', '/sign-up']

// IMPORTANT — this middleware checks for cookie *presence* only.
// It does not verify the token cryptographically. That is intentional:
// the Edge Runtime cannot run firebase-admin, so full token verification
// is delegated to Server Components via lib/firebase/server.ts.
//
// Role-gated routes (e.g. /console/[workspaceId]/admin) call verifySession()
// and getMemberRole() at the top of the Server Component and redirect if the
// role is insufficient. The middleware ensures the /console prefix always has
// a session cookie before any Server Component runs.
//
// The hard security boundary is Firestore Security Rules, which reject any
// request carrying an invalid or expired token regardless of what middleware
// allows through.
export function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl
  const session = request.cookies.get(SESSION_COOKIE)
  const isAuthenticated = !!session?.value

  if (PROTECTED_PREFIXES.some((p) => pathname.startsWith(p)) && !isAuthenticated) {
    return NextResponse.redirect(new URL('/sign-in', request.url))
  }

  if (AUTH_ROUTES.includes(pathname) && isAuthenticated) {
    return NextResponse.redirect(new URL('/console', request.url))
  }

  return NextResponse.next()
}

export const config = {
  matcher: ['/console/:path*', '/sign-in', '/sign-up'],
}

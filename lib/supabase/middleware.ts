import { createServerClient } from '@supabase/ssr'
import { SUPABASE_PUBLISHABLE_KEY, SUPABASE_URL } from '@/lib/supabase/env'
import { NextResponse, type NextRequest } from 'next/server'

export async function updateSession(request: NextRequest) {
  // Cloudflare serves the site over plain HTTP too. Pocket ID sign-in only
  // returns to https://links.harshmuriki.com (Supabase's redirect allowlist),
  // so an http:// page would send people to Supabase's own site instead.
  // Only trust Cloudflare's own scheme header: Next marks every plain local
  // request (e.g. the container health check) as x-forwarded-proto http.
  // Build the target from Host, since nextUrl carries the server's bind
  // address (0.0.0.0) once its protocol is changed.
  const cfScheme = request.headers.get('cf-visitor')?.match(/"scheme":"(\w+)"/)?.[1]
  const host = request.headers.get('host')
  if (cfScheme === 'http' && host) {
    const { pathname, search } = request.nextUrl
    return NextResponse.redirect(`https://${host}${pathname}${search}`, 308)
  }

  let supabaseResponse = NextResponse.next({
    request,
  })

  const supabase = createServerClient(
    SUPABASE_URL,
    SUPABASE_PUBLISHABLE_KEY,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll()
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) =>
            request.cookies.set(name, value),
          )
          supabaseResponse = NextResponse.next({
            request,
          })
          cookiesToSet.forEach(({ name, value, options }) =>
            supabaseResponse.cookies.set(name, value, options),
          )
        },
      },
    },
  )

  const {
    data: { user },
  } = await supabase.auth.getUser()

  // The site root has no page of its own: go to the links or to sign-in.
  if (request.nextUrl.pathname === '/') {
    const url = request.nextUrl.clone()
    url.pathname = user ? '/dashboard' : '/auth/login'
    return NextResponse.redirect(url)
  }

  // Protect dashboard routes - redirect to login if not authenticated
  if (
    request.nextUrl.pathname.startsWith('/dashboard') &&
    !user
  ) {
    const url = request.nextUrl.clone()
    url.pathname = '/auth/login'
    return NextResponse.redirect(url)
  }

  // Redirect authenticated users away from auth pages
  if (request.nextUrl.pathname.startsWith('/auth/login') && user) {
    const url = request.nextUrl.clone()
    url.pathname = '/dashboard'
    return NextResponse.redirect(url)
  }

  return supabaseResponse
}

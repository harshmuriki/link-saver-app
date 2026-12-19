import { createAdminClient } from '@/lib/supabase/admin'
import { createClient } from '@/lib/supabase/server'
import { NextRequest, NextResponse } from 'next/server'

// The public origin the browser used. Behind the Cloudflare tunnel the
// standalone server sees its own bind address (https://0.0.0.0:3000) in
// request.nextUrl, so take the host and scheme from the forwarded headers.
function publicOrigin(request: NextRequest): string {
  const host =
    request.headers.get('x-forwarded-host')?.split(',')[0].trim() ||
    request.headers.get('host')
  if (!host) return request.nextUrl.origin
  const proto =
    request.headers.get('x-forwarded-proto')?.split(',')[0].trim() ||
    request.nextUrl.protocol.replace(/:$/, '')
  return `${proto}://${host}`
}

export async function GET(request: NextRequest) {
  const { searchParams } = request.nextUrl
  const origin = publicOrigin(request)
  const code = searchParams.get('code')
  const rawNext = searchParams.get('next') ?? '/dashboard'
  // Only allow same-site paths, so the callback can't be used as an open redirect.
  const next = rawNext.startsWith('/') && !rawNext.startsWith('//') ? rawNext : '/dashboard'

  if (code) {
    const supabase = await createClient()
    const { data, error } = await supabase.auth.exchangeCodeForSession(code)
    if (!error && data.user) {
      // The auth users table is shared with other apps on this Supabase, so
      // LinkSaver's profile row (which holds the API key) is created here on
      // first sign-in instead of by a trigger on auth.users.
      const { error: profileError } = await createAdminClient()
        .from('linksaver_users')
        .upsert(
          { id: data.user.id, email: data.user.email ?? '' },
          { onConflict: 'id', ignoreDuplicates: true }
        )
      if (!profileError) {
        return NextResponse.redirect(`${origin}${next}`)
      }
    }
  }

  return NextResponse.redirect(`${origin}/auth/login?error=signin`)
}

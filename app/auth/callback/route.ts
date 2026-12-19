import { createAdminClient } from '@/lib/supabase/admin'
import { createClient } from '@/lib/supabase/server'
import { NextRequest, NextResponse } from 'next/server'

export async function GET(request: NextRequest) {
  const { searchParams, origin } = request.nextUrl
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

  return NextResponse.redirect(`${origin}/auth/error`)
}

import { authenticateApiRequest } from '@/lib/api-auth'
import { DigestError, digestLink, type DigestErrorCode } from '@/lib/digest'
import { createAdminClient } from '@/lib/supabase/admin'
import { Link } from '@/lib/types'
import { NextRequest, NextResponse } from 'next/server'

// Fetching the page plus one model call can take a while.
export const maxDuration = 60

interface RouteParams {
  params: Promise<{ id: string }>
}

const STATUS: Record<DigestErrorCode, number> = {
  not_configured: 503,
  no_column: 503,
  refused: 422,
  failed: 502,
}

// POST /api/links/:id/digest - Generate (or regenerate) the AI digest for a link
export async function POST(request: NextRequest, { params }: RouteParams) {
  const auth = await authenticateApiRequest(request)
  if ('error' in auth) return auth.error

  const { id } = await params
  const supabase = createAdminClient()

  const { data: link, error } = await supabase
    .from('linksaver_links')
    .select('*')
    .eq('id', id)
    .eq('user_id', auth.user.id)
    .maybeSingle()

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 })
  }
  if (!link) {
    return NextResponse.json({ error: 'Link not found' }, { status: 404 })
  }

  try {
    const data = await digestLink(link as Link)
    return NextResponse.json({ data })
  } catch (err) {
    if (err instanceof DigestError) {
      return NextResponse.json(
        { error: err.message, code: err.code },
        { status: STATUS[err.code] }
      )
    }
    console.error('digest failed', err)
    return NextResponse.json({ error: 'Could not summarize this link.' }, { status: 500 })
  }
}

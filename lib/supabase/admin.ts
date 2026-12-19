import { createClient } from '@supabase/supabase-js'
import { SUPABASE_URL } from '@/lib/supabase/env'

// Admin client with service role key - bypasses RLS
// Only use in server-side API routes for API key authentication
export function createAdminClient() {
  return createClient(
    SUPABASE_URL,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    {
      auth: {
        autoRefreshToken: false,
        persistSession: false,
      },
    }
  )
}

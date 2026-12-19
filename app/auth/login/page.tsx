'use client'

import { Button } from '@/components/ui/button'
import { createClient } from '@/lib/supabase/client'
import { Loader2 } from 'lucide-react'
import { LogoMark } from '@/components/logo'
import { useState } from 'react'

// Sign-in goes through the self-hosted Supabase's custom OIDC provider, which
// is backed by Pocket ID (id.harshmuriki.com). There is no email/password or
// sign-up form: the first Pocket ID sign-in creates the account.
const POCKET_ID_PROVIDER = 'custom:pocket-id'

export default function LoginPage() {
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)

  const handleLogin = async () => {
    setError(null)
    setLoading(true)

    const supabase = createClient()
    const { error } = await supabase.auth.signInWithOAuth({
      // Custom providers aren't in supabase-js's Provider union.
      provider: POCKET_ID_PROVIDER as Parameters<
        typeof supabase.auth.signInWithOAuth
      >[0]['provider'],
      options: { redirectTo: `${window.location.origin}/auth/callback` },
    })

    // On success the browser navigates to Pocket ID, so only errors land here.
    if (error) {
      setError(error.message)
      setLoading(false)
    }
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-background px-4">
      <div className="w-full max-w-sm">
        <div className="flex flex-col items-center mb-8">
          <div className="flex items-center gap-2 mb-2">
            <LogoMark className="h-8 w-8" />
            <span className="text-2xl font-semibold text-foreground">LinkSaver</span>
          </div>
          <p className="text-muted-foreground text-sm">Sign in to your account</p>
        </div>

        <div className="space-y-4">
          {error && (
            <div className="text-sm text-destructive bg-destructive/10 px-3 py-2 rounded-md">
              {error}
            </div>
          )}

          <Button type="button" className="w-full" disabled={loading} onClick={handleLogin}>
            {loading ? (
              <>
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                Redirecting...
              </>
            ) : (
              'Sign in with Pocket ID'
            )}
          </Button>
        </div>
      </div>
    </div>
  )
}

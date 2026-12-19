'use client'

import { LogoMark } from '@/components/logo'
import { Button } from '@/components/ui/button'
import { createClient } from '@/lib/supabase/client'
import { AlertCircle, KeyRound, Loader2, Network, Smartphone, Sparkles } from 'lucide-react'
import { useEffect, useState } from 'react'

// Sign-in goes through the self-hosted Supabase's custom OIDC provider, which
// is backed by Pocket ID (id.harshmuriki.com). There is no email/password or
// sign-up form: the first Pocket ID sign-in creates the account.
const POCKET_ID_PROVIDER = 'custom:pocket-id'

const HIGHLIGHTS = [
  { icon: Smartphone, text: 'Save from any app with the iPhone share sheet' },
  { icon: Sparkles, text: 'Short summaries so you know what to read first' },
  { icon: Network, text: 'A map of how everything you save connects' },
]

export default function LoginPage() {
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)

  // The auth callback sends people back here with ?error=… when sign-in fails.
  useEffect(() => {
    if (new URLSearchParams(window.location.search).has('error')) {
      setError('Sign-in didn’t finish. Please try again.')
    }
  }, [])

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
    <main className="relative flex min-h-screen items-center justify-center overflow-hidden bg-background px-6 pt-safe pb-safe">
      {/* Soft brand glow behind the card. */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute left-1/2 top-1/3 h-[28rem] w-[28rem] -translate-x-1/2 -translate-y-1/2 rounded-full bg-primary/10 blur-3xl"
      />

      <div className="relative w-full max-w-sm">
        <div className="flex flex-col items-center text-center">
          <div className="mb-5 flex h-16 w-16 items-center justify-center rounded-2xl border border-border bg-card shadow-lg shadow-black/40">
            <LogoMark className="h-9 w-9" />
          </div>
          <h1 className="text-3xl font-semibold tracking-tight text-foreground">LinkSaver</h1>
          <p className="mt-2 text-muted-foreground">Everything you save, in one place.</p>
        </div>

        <div className="mt-8 space-y-3">
          {error && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              {error}
            </div>
          )}

          <Button
            type="button"
            size="lg"
            className="h-12 w-full text-base"
            disabled={loading}
            onClick={handleLogin}
            autoFocus
          >
            {loading ? (
              <>
                <Loader2 className="mr-2 h-5 w-5 animate-spin" />
                Opening Pocket ID…
              </>
            ) : (
              <>
                <KeyRound className="mr-2 h-5 w-5" />
                Continue with Pocket ID
              </>
            )}
          </Button>
          <p className="text-center text-xs text-muted-foreground">
            Uses your passkey at id.harshmuriki.com
          </p>
        </div>

        <ul className="mt-10 space-y-3 border-t border-border pt-6">
          {HIGHLIGHTS.map(({ icon: Icon, text }) => (
            <li key={text} className="flex items-center gap-3 text-sm text-muted-foreground">
              <Icon className="h-4 w-4 shrink-0 text-primary" />
              {text}
            </li>
          ))}
        </ul>
      </div>
    </main>
  )
}

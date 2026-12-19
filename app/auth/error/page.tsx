import { redirect } from 'next/navigation'

// Sign-in errors are shown on the sign-in page now; keep old links working.
export default function AuthErrorPage() {
  redirect('/auth/login?error=signin')
}

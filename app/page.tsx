import { redirect } from 'next/navigation'

// The middleware sends `/` to /dashboard or /auth/login before this renders;
// this is only a fallback.
export default function Home() {
  redirect('/auth/login')
}

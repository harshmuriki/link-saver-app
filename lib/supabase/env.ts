// Public Supabase settings. Both are inlined into the browser bundle at build
// time, so each must be referenced as a literal `process.env.NEXT_PUBLIC_*`.
export const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL!

// Self-hosted Supabase issues a publishable key; the legacy anon key still
// works and is accepted as a fallback for older deployments.
export const SUPABASE_PUBLISHABLE_KEY =
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ??
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!

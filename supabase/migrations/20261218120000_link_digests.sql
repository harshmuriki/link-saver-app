-- Per-link AI digest, generated server-side when a link is saved (see lib/digest.ts).
-- Shape is LinkDigest in lib/types.ts; null means not generated yet.
ALTER TABLE public.links
  ADD COLUMN IF NOT EXISTS digest JSONB,
  ADD COLUMN IF NOT EXISTS digest_at TIMESTAMPTZ;

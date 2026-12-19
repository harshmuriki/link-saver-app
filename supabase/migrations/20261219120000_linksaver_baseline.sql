-- LinkSaver schema for the self-hosted Supabase at supabase.harshmuriki.com.
--
-- That database is shared with other apps, so every LinkSaver object is
-- prefixed `linksaver_`, and nothing here touches auth.users: the profile row
-- in linksaver_users is created by app/auth/callback on first sign-in.
--
-- Replaces the earlier unprefixed schema (README SQL + three migrations). It
-- creates objects only and is safe to re-run.

CREATE EXTENSION IF NOT EXISTS pgcrypto WITH SCHEMA extensions;

-- Mirror of auth.users for LinkSaver accounts, holding the API key used by
-- Apple Shortcuts, the MCP clients and the dashboard.
CREATE TABLE IF NOT EXISTS public.linksaver_users (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email TEXT NOT NULL,
  api_key TEXT UNIQUE NOT NULL DEFAULT encode(extensions.gen_random_bytes(32), 'hex'),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.linksaver_links (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.linksaver_users(id) ON DELETE CASCADE,
  url TEXT NOT NULL,
  title TEXT,
  description TEXT,
  image_url TEXT,
  domain TEXT,
  is_read BOOLEAN NOT NULL DEFAULT FALSE,
  is_favorite BOOLEAN NOT NULL DEFAULT FALSE,
  -- Lowercase slug (see lib/categories.ts); null means uncategorized.
  category TEXT CHECK (category IS NULL OR category ~ '^[a-z0-9_]{1,64}$'),
  -- AI triage digest (LinkDigest in lib/types.ts); null until generated.
  digest JSONB,
  digest_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (user_id, url)
);

CREATE INDEX IF NOT EXISTS linksaver_links_user_created_idx
  ON public.linksaver_links (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS linksaver_links_user_domain_idx
  ON public.linksaver_links (user_id, domain);

-- Catalog of custom category slugs, so they show in pickers before any link uses them.
CREATE TABLE IF NOT EXISTS public.linksaver_user_categories (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.linksaver_users(id) ON DELETE CASCADE,
  slug TEXT NOT NULL CHECK (slug ~ '^[a-z0-9_]{1,64}$'),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (user_id, slug)
);

-- Nightly knowledge-graph snapshot, one row per user (upserted by the local exporter).
CREATE TABLE IF NOT EXISTS public.linksaver_graph_snapshots (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL UNIQUE REFERENCES public.linksaver_users(id) ON DELETE CASCADE,
  data JSONB NOT NULL,
  generated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- updated_at maintenance.
CREATE OR REPLACE FUNCTION public.linksaver_touch_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS linksaver_users_touch_updated_at ON public.linksaver_users;
CREATE TRIGGER linksaver_users_touch_updated_at
  BEFORE UPDATE ON public.linksaver_users
  FOR EACH ROW EXECUTE FUNCTION public.linksaver_touch_updated_at();

DROP TRIGGER IF EXISTS linksaver_links_touch_updated_at ON public.linksaver_links;
CREATE TRIGGER linksaver_links_touch_updated_at
  BEFORE UPDATE ON public.linksaver_links
  FOR EACH ROW EXECUTE FUNCTION public.linksaver_touch_updated_at();

-- Row Level Security. The API-key routes use the service-role client (which
-- bypasses RLS and scopes by user_id in code); these policies cover the
-- session-cookie routes and any direct browser access.
ALTER TABLE public.linksaver_users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.linksaver_links ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.linksaver_user_categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.linksaver_graph_snapshots ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "linksaver_users_select_own" ON public.linksaver_users;
CREATE POLICY "linksaver_users_select_own" ON public.linksaver_users
  FOR SELECT TO authenticated USING ((select auth.uid()) = id);

-- Lets a signed-in user regenerate their own API key (POST /api/user/api-key).
DROP POLICY IF EXISTS "linksaver_users_update_own" ON public.linksaver_users;
CREATE POLICY "linksaver_users_update_own" ON public.linksaver_users
  FOR UPDATE TO authenticated
  USING ((select auth.uid()) = id) WITH CHECK ((select auth.uid()) = id);

DROP POLICY IF EXISTS "linksaver_links_own" ON public.linksaver_links;
CREATE POLICY "linksaver_links_own" ON public.linksaver_links
  FOR ALL TO authenticated
  USING ((select auth.uid()) = user_id) WITH CHECK ((select auth.uid()) = user_id);

DROP POLICY IF EXISTS "linksaver_user_categories_own" ON public.linksaver_user_categories;
CREATE POLICY "linksaver_user_categories_own" ON public.linksaver_user_categories
  FOR ALL TO authenticated
  USING ((select auth.uid()) = user_id) WITH CHECK ((select auth.uid()) = user_id);

-- Snapshots are written only through the service-role client.
DROP POLICY IF EXISTS "linksaver_graph_snapshots_select_own" ON public.linksaver_graph_snapshots;
CREATE POLICY "linksaver_graph_snapshots_select_own" ON public.linksaver_graph_snapshots
  FOR SELECT TO authenticated USING ((select auth.uid()) = user_id);

# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## What this is

LinkSaver: an API-first link-saving app (Next.js 16 App Router, React 19, Supabase, shadcn/ui + Tailwind v4). Self-hosted at **links.harshmuriki.com**: a Docker container behind its own Cloudflare tunnel, using the self-hosted Supabase at supabase.harshmuriki.com and Pocket ID sign-in. Links are saved from Apple Shortcuts via a REST API and managed from a dashboard. Originally scaffolded with v0.

## Commands

Package manager is **pnpm**.

```bash
pnpm install
pnpm dev      # next dev  (http://localhost:3000)
pnpm build    # next build
pnpm start
```

- `dev`/`build`/`start` are wrapped by `scripts/with-website-conda.sh`, which activates the conda env `website` (for Node) if conda is found and otherwise falls back to the system PATH (this fallback is what makes Vercel builds work — keep it).
- **`pnpm lint` does not work**: the script calls `eslint .` but ESLint is not a dependency and there is no ESLint config.
- **There is no test suite** and no test runner installed.
- **`next build` does not type-check** (`typescript.ignoreBuildErrors: true` in `next.config.mjs`). To type-check, run `pnpm exec tsc --noEmit` explicitly.
- One-off import scripts (need `NEXT_PUBLIC_SUPABASE_URL` + `SUPABASE_SERVICE_ROLE_KEY` in the environment): `pnpm exec tsx scripts/import-csv.ts <user_id>` reads `scripts/notion-links.csv`.

Env vars: `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` (falls back to the legacy `NEXT_PUBLIC_SUPABASE_ANON_KEY`; see `lib/supabase/env.ts`), `SUPABASE_SERVICE_ROLE_KEY`, and `OPENAI_API_KEY` (optional; enables digests). Production values live in the Sigillo project `link-saver` (id `01MA6PDZR5XKHN102WSB4PBW7H`, env `prod`); for local dev put them in `.env.local`.

### Deploy

```bash
sigillo run -p 01MA6PDZR5XKHN102WSB4PBW7H --env prod -- scripts/deploy.sh        # app + tunnel
sigillo run -p 01MA6PDZR5XKHN102WSB4PBW7H --env prod -- scripts/deploy.sh web    # app only, http://127.0.0.1:8176
```

`scripts/deploy.sh` builds the committed `main` HEAD into `link-saver:<sha>` (`Dockerfile`, Next `output: 'standalone'`) and starts `docker/compose.yaml` (`link-saver-web` + `link-saver-cloudflared`). The `NEXT_PUBLIC_*` values are baked in at build time. The Cloudflare tunnel's public hostname must point at `http://link-saver-web:3000`.

## Architecture

### Two auth paths — know which one a route uses

1. **API key (most routes)** — `/api/links/**` and `/api/graph-snapshot`. Each handler starts with `authenticateApiRequest(request)` (`lib/api-auth.ts`), which reads `x-api-key` header or `?api_key=` and looks the user up in `linksaver_users` using the **service-role admin client** (`lib/supabase/admin.ts`). The admin client **bypasses RLS**, so every query in these routes must scope by `.eq('user_id', auth.user.id)` by hand.
2. **Supabase session cookie** — `/api/user/api-key` and `/api/user/categories`. These use the cookie-based server client (`lib/supabase/server.ts`) and `supabase.auth.getUser()`; RLS applies.

Sign-in is Pocket ID only: `/auth/login` calls `signInWithOAuth({ provider: 'custom:pocket-id' })` (a custom OIDC provider configured in the shared self-hosted Supabase Auth); there is no email/password or sign-up page. `app/auth/callback` exchanges the code and creates the `linksaver_users` row (with its API key) on first sign-in. The app origin must be in Supabase Auth's redirect allow list (`ADDITIONAL_REDIRECT_URLS`).

`middleware.ts` → `lib/supabase/middleware.ts` refreshes the session and guards `/dashboard/*` (redirect to `/auth/login`). Its matcher **excludes `/api/`**, so API routes get no middleware protection and must authenticate themselves.

### The dashboard is a client of its own public API

Dashboard pages (`app/dashboard/**`) are client components. They first call `GET /api/user/api-key` (session auth) to get the user's API key, then call the same `/api/links/*` endpoints Shortcuts uses, passing `?api_key=...`. There are no server actions or direct Supabase queries for link data in the UI. Consequences:

- Changing an API response shape changes the dashboard *and* external Shortcuts clients.
- Mutations in `app/dashboard/page.tsx` are optimistic (update state, fire request, roll back on failure).
- Data-fetching callbacks are split across separate `useEffect`s on purpose so that search/filter/page changes don't refetch the (large) graph snapshot.

### Data model

The Supabase database is **shared with other apps** (role-radar etc.), so every LinkSaver table is prefixed `linksaver_` and nothing may hook `auth.users`. Tables: `linksaver_users` (one row per LinkSaver account + `api_key`, created by the auth callback), `linksaver_links` (unique on `(user_id, url)`; `POST /api/links` upserts on that), `linksaver_user_categories`, `linksaver_graph_snapshots`.

The whole schema is in `supabase/migrations/` (baseline: `20261219120000_linksaver_baseline.sql`, idempotent). Apply migrations with `docker exec -i supabase-db psql -U postgres -d postgres -v ON_ERROR_STOP=1 --single-transaction < <file>`, then `NOTIFY pgrst, 'reload schema'`. Never run destructive SQL against that database without a backup.

### Categories

A category is a lowercase slug (`^[a-z0-9_]{1,64}$`) stored on `links.category` (null = uncategorized). All slug logic is in `lib/categories.ts`: two built-in slugs (`general_info`, `try_implementing`) that are stable API values for Shortcuts, `slugifyCategory`, and `mergeAndSortCategorySlugs` (built-ins first, then custom alphabetically). `user_categories` is only a catalog of custom slugs so they appear in pickers before any link uses them. Code tolerates that table being absent (`lib/user-categories-table.ts`) — preserve that graceful fallback.

### Knowledge graph / enrichment

`linksaver_graph_snapshots` holds **one JSONB row per user**, produced by an external local "exporter" (not in this repo) that POSTs a full `GraphSnapshot` (`lib/types.ts`, `version: 1`, max 5 MB) to `/api/graph-snapshot`; each upload overwrites the previous one. The app only reads it:

- `/dashboard/map` renders nodes/edges with `react-force-graph-2d` (`components/memory-graph.tsx`). The force engine mutates node/link objects in place, so always pass fresh copies.
- The main links list joins `snapshot.enrichment` onto links client-side — by link id, falling back to matching a source node's `canonical_url` to `link.url`.

### Link types and digests

Two separate axes describe a link: its **category** (what the user intends to do with it, above) and its **type** (what it is: `paper`, `article`, `codebase`, `video`, `other`). Type is never stored on its own; `detectLinkType(url)` in `lib/link-types.ts` derives it from the URL, and that file also defines, per type, the triage questions ("points") and model guidance. To handle a new kind of link differently, add a type there and a source function in `lib/digest.ts`.

`lib/digest.ts` (server only) writes a triage digest per link with one OpenAI call (`openai` SDK, Responses API, structured output via `zodTextFormat`). The user chose OpenAI over Anthropic for this; keep it. Each type reads from a different source: arXiv API abstract for papers, GitHub API + README for codebases, title/description/oEmbed for videos (no transcript, so always `partial`), stripped page text otherwise. The result is stored in `linksaver_links.digest` (JSONB, shape `LinkDigest`).

- `POST /api/links` schedules the digest with `after()` so Shortcuts gets its response first; `POST /api/links/:id/digest` generates one on demand (the card's Summarize button).
- It degrades on purpose: without `OPENAI_API_KEY` or before the digest columns exist, saving links still works and the on-demand route returns 503 with a `code`. Keep the digest write separate from the link upsert so capture can never fail because of it.
- Optional env: `OPENAI_DIGEST_MODEL` (defaults to the `MODEL` constant), `DIGEST_READER_PROFILE` (a sentence about the reader, used for the "why" line), `GITHUB_TOKEN` (higher GitHub API rate limit).
- The card prefers `link.digest` over the older graph-snapshot `enrichment` summary.

### UI conventions

- `components/ui/` is generated shadcn/ui (style `new-york`, see `components.json`); app-specific components sit directly in `components/`.
- `app/globals.css` is the stylesheet actually imported; `styles/globals.css` is an unused v0 leftover.
- The logo is `components/logo.tsx` (`LogoMark` / `Logo`, an SVG bookmark with a node hole, drawn in `currentColor`). The PNG icons in `public/` are generated from the same path by `scripts/render-icons.sh`; rerun it after changing the mark.
- Scraped titles and descriptions can contain HTML entities. `decodeEntities` (`lib/text.ts`) runs when metadata is saved and again when cards render (older rows are still encoded); use it for any new place that shows scraped text.
- Import alias `@/*` maps to the repo root.
- The site is used as an iOS home-screen app ("Add to Home Screen"): `app/manifest.ts` + `appleWebApp`/`viewport` in `app/layout.tsx`, icons in `public/`. It runs full-screen under the status bar, so fixed/sticky chrome must pad with the `pt-safe` / `pb-safe` utilities (`app/globals.css`). Below `sm`, navigation is the bottom tab bar in `components/dashboard-nav.tsx`; design phone-first. There is no reload button in that mode, so the links page refetches on `visibilitychange`.

## Gotchas

- The API reference in `README.md` has drifted from the code. Actual behavior: list uses `page`/`limit` (default 20) with `sort_by`/`sort_order`, successful responses are `{ data: ... }` (list adds `pagination`), not `{ success, link }`. Trust the route handlers, and update the README when changing the API.
- `POST /api/links` awaits `fetchUrlMetadata` (5 s timeout) before writing; the link is saved even if metadata fetch fails.

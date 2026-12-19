#!/usr/bin/env bash
# Build the committed HEAD into a Docker image and (re)start LinkSaver at
# links.harshmuriki.com. Secrets come from Sigillo; run it as:
#
#   sigillo run -p <link-saver project id> --env prod -- scripts/deploy.sh
#
# Pass `web` to start only the app on http://127.0.0.1:8176 (no tunnel), e.g.
# for a first local check before the Cloudflare tunnel exists.
set -euo pipefail
cd "$(dirname "$0")/.."

only=${1:-}
: "${NEXT_PUBLIC_SUPABASE_URL:?set NEXT_PUBLIC_SUPABASE_URL}"
: "${NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY:?set NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY}"
: "${SUPABASE_SERVICE_ROLE_KEY:?set SUPABASE_SERVICE_ROLE_KEY}"
if [[ "$only" != "web" ]]; then
  : "${CLOUDFLARE_LINKSAVER_TUNNEL_TOKEN:?set CLOUDFLARE_LINKSAVER_TUNNEL_TOKEN (or pass 'web' to skip the tunnel)}"
fi

branch=$(git rev-parse --abbrev-ref HEAD)
if [[ "$branch" != "main" && "${DEPLOY_ANY_BRANCH:-}" != "1" ]]; then
  echo "On branch '$branch', not main. Set DEPLOY_ANY_BRANCH=1 to deploy it anyway." >&2; exit 1
fi
if ! git diff --quiet HEAD; then
  echo "Warning: uncommitted changes are NOT included; deploying $(git rev-parse --short HEAD)." >&2
fi

# Build from the committed tree only, so stray local files never ship.
tag=$(git rev-parse --short HEAD)
mkdir -p "${XDG_CACHE_HOME:-$HOME/.cache}"
build_dir=$(mktemp -d -p "${XDG_CACHE_HOME:-$HOME/.cache}" link-saver-build.XXXXXX)
trap 'rm -rf "$build_dir"' EXIT
git archive HEAD | tar -x -C "$build_dir"
docker build -t "link-saver:$tag" -t link-saver:latest \
  --build-arg NEXT_PUBLIC_SUPABASE_URL \
  --build-arg NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY \
  "$build_dir"

previous=$(docker inspect link-saver-web --format '{{.Config.Image}}' 2>/dev/null || true)
LINKSAVER_IMAGE_TAG=$tag docker compose -f docker/compose.yaml up -d --wait ${only:+"$only"}

echo "Deployed link-saver:$tag."
if [[ -n "$previous" && "$previous" != "link-saver:$tag" ]]; then
  echo "Roll back (under the same sigillo run): LINKSAVER_IMAGE_TAG=${previous#link-saver:} docker compose -f docker/compose.yaml up -d"
fi

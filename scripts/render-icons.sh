#!/usr/bin/env bash
# Regenerate the app icons in public/ from the logo in components/logo.tsx:
# the mark in the brand green, centred on a full-bleed dark tile (works as a
# regular, Apple touch and maskable icon). Needs a headless Chromium (set
# CHROME, default: Playwright's cached chrome-headless-shell) and Python Pillow.
set -euo pipefail
cd "$(dirname "$0")/.."
CHROME=${CHROME:-$(ls -d "$HOME"/.cache/ms-playwright/chromium_headless_shell-*/chrome-headless-shell-linux64/chrome-headless-shell 2>/dev/null | sort -V | tail -1)}
[[ -x "$CHROME" ]] || { echo "Set CHROME to a headless Chromium binary." >&2; exit 1; }

path=$(sed -n "/LOGO_PATH =/,/^$/p" components/logo.tsx | grep -o "'[^']*'" | tr -d "'" | tr -d '\n')
work=$(mktemp -d); trap 'rm -rf "$work"' EXIT
cat > "$work/icon.html" <<HTML
<!doctype html><html><body style="margin:0;background:#060606">
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" width="1024" height="1024" style="display:block">
  <rect width="64" height="64" fill="#060606"/>
  <g transform="translate(32 32) scale(0.7) translate(-32 -32.5)">
    <path d="$path" fill="#00c483" fill-rule="evenodd"/>
  </g>
</svg></body></html>
HTML
"$CHROME" --no-sandbox --hide-scrollbars --window-size=1024,1024 --screenshot="$work/icon.png" "file://$work/icon.html" >/dev/null 2>&1
python3 -I - "$work/icon.png" <<'PY'
import sys
from PIL import Image
src = Image.open(sys.argv[1]).convert('RGB').crop((0, 0, 1024, 1024))
for name, size in [('icon-32.png', 32), ('apple-icon.png', 180), ('icon-192.png', 192), ('icon-512.png', 512)]:
    src.resize((size, size), Image.LANCZOS).save(f'public/{name}', optimize=True)
    print('wrote', f'public/{name}', size)
PY

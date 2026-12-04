#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(git rev-parse --show-toplevel)"
cd "$ROOT_DIR"

rm -rf public
mkdir -p public

while IFS= read -r -d '' file; do
  case "$file" in
    .git/*|.github/*|.wrangler/*|node_modules/*|public/*|supabase/*|scripts/*|tests/*|docs/*|worker.js|worker.mjs|vercel.json|wrangler.toml) continue ;;
    .env|.env.*|*.sql|*.md|.gitignore|.assetsignore|package.json|package-lock.json|pnpm-lock.yaml|yarn.lock) continue ;;
  esac
  mkdir -p "public/$(dirname "$file")"
  cp "$file" "public/$file"
done < <(git ls-files -z)

for required in index.html x7k9m2p4q8w1n5v3.html config.js service-worker.js; do
  test -f "public/$required" || {
    echo "Required static asset missing: $required" >&2
    exit 1
  }
done

echo "Prepared $(find public -type f | wc -l | tr -d ' ') static assets in public/."

#!/usr/bin/env bash
# Stamps a new build id (this is what makes the in-app "Update" button appear) and publishes to GitHub Pages.
set -euo pipefail
cd "$(dirname "$0")"
sed -i -E "s/const BUILD='[^']*'/const BUILD='$(date -u +%Y%m%d%H%M%S)'/" index.html
git add -A
git commit -q -m "${1:-Update AllGlobe}"
git push -q
echo "Pushed. GitHub Pages usually updates within a minute."

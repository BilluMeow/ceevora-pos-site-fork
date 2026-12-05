#!/usr/bin/env bash
# Deploy ceevora.com to Netlify with the visitor-stats functions.
# One-time: netlify login (an account in the Ceevora Netlify team), then
#   netlify link --name <ceevora-site-name>       (in ~/ceevora-deploy after the first run)
#   netlify env:set STATS_PASSWORD '<a long password>'
# Then every release:  bash deploy.sh
set -euo pipefail
cd "$(dirname "$0")"
python build.py && python pages.py
node --test netlify/lib/stats.test.mjs
OUT="$HOME/ceevora-deploy"
mkdir -p "$OUT"
find "$OUT" -mindepth 1 -maxdepth 1 ! -name .netlify ! -name node_modules -exec rm -rf {} +
git archive HEAD | tar -x -C "$OUT"
( cd "$OUT" && rm -rf build.py pages.py deploy.sh _src .impeccable ad-kit/*.py ad-kit/*.html README.md && npm install --omit=dev --no-audit --no-fund )
cd "$OUT" && netlify deploy --prod --dir . --functions netlify/functions

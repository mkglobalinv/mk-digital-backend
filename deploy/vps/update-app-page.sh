#!/usr/bin/env bash
# Updates only the reseller "Mobile App" page (frontend) and rebuilds it.
set -euo pipefail
APP="${1:-/root/9jasub-release/mk-digital-backend}"
HERE="$(cd "$(dirname "$0")/../.." && pwd)"
F=mk-vtu-frontend/src/reseller/pages/ResellerApp.jsx
cp "$APP/$F" "/root/ResellerApp.jsx.bak-$(date +%s)"
cp "$HERE/$F" "$APP/$F"
for B in services/appAssetService.js; do cp "$APP/$B" "/root/$(basename $B).bak-$(date +%s)"; cp "$HERE/$B" "$APP/$B"; node --check "$APP/$B"; done
( cd "$APP/mk-vtu-frontend" && npm run build 2>&1 | tail -3 )
pm2 restart all --update-env >/dev/null
echo "DONE - refresh the Mobile App page (pull down to reload)."

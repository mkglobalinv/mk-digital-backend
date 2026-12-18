#!/usr/bin/env bash
# Applies the Premium App Builder to the running backend as a patch (safe: dry-run first, backup, no blind overwrite).
# Usage: bash install-app-builder.sh [/path/to/mk-digital-backend]
set -euo pipefail
APP="${1:-/root/9jasub-release/mk-digital-backend}"
HERE="$(cd "$(dirname "$0")" && pwd)"
PATCH="$HERE/premium-app-builder.patch"
command -v git >/dev/null || apt-get install -y git
cd "$APP"
[ -f services/appAssetService.js ] || { echo "Backend not found at $APP"; exit 1; }

FILES=$(grep '^+++ b/' "$PATCH" | sed 's|^+++ b/||' | grep -v '^/dev/null')
BK="/root/app-builder-backup-$(date +%Y%m%d-%H%M%S).tar.gz"
tar czf "$BK" $(for f in $FILES; do [ -f "$f" ] && echo "$f"; done) 2>/dev/null || true
echo "Backup: $BK"

if ! git apply --check "$PATCH"; then
  echo "The patch does not fit cleanly (your server copy differs). Nothing was changed. Send the output above to support."
  exit 1
fi
git apply "$PATCH"
echo "Patch applied."
for f in services/appAssetService.js services/appSigningService.js services/appDocsService.js services/jobQueueService.js controllers/resellerController.js routes/resellerRoutes.js; do node --check "$f"; done
echo "Rebuilding frontend..."
( cd mk-vtu-frontend && npm run build >/dev/null )
pm2 restart all --update-env
echo "Done. Next: run install-android-toolchain.sh once, then add the printed lines to .env and restart."

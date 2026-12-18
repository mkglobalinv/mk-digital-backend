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

FILES="routes/resellerRoutes.js $(grep '^+++ b/' "$PATCH" | sed 's|^+++ b/||' | grep -v '^/dev/null')"

BK="/root/app-builder-backup-$(date +%Y%m%d-%H%M%S).tar.gz"
tar czf "$BK" $(for f in $FILES; do [ -f "$f" ] && echo "$f"; done) 2>/dev/null || true
echo "Backup: $BK"

if ! git apply --check "$PATCH"; then
  echo "The patch does not fit cleanly (your server copy differs). Nothing was changed. Send the output above to support."
  exit 1
fi
git apply "$PATCH"
R=routes/resellerRoutes.js
if ! grep -q restrictToAppBuilder "$R"; then
  sed -i 's|restrictToPremium, restrictToBasicOrPremium } from "../middlewares/tierMiddleware.js"|restrictToPremium, restrictToBasicOrPremium, restrictToAppBuilder } from "../middlewares/tierMiddleware.js"|' "$R"
  sed -i 's|^\(\s*\)getBuildHistory,|\1getBuildHistory,\n\1downloadAppArtifact,\n\1autoBuildApp,\n\1getAppBuildPreview,|' "$R"
  sed -i -E '/"\/(app-settings|app-status|generate-assets|build-status|build-history|app-request)"/ s/restrictToPremium|restrictToBasicOrPremium/restrictToAppBuilder/' "$R"
  sed -i '/router.get("\/build-history"/a router.post("/app-build", restrictToAppBuilder, autoBuildApp);\nrouter.get("/app-build/preview", restrictToAppBuilder, getAppBuildPreview);\nrouter.get("/app-build/download/:kind", restrictToAppBuilder, downloadAppArtifact);' "$R"
fi
node --check "$R"
echo "Patch applied."
for f in services/appAssetService.js services/appSigningService.js services/appDocsService.js services/jobQueueService.js controllers/resellerController.js routes/resellerRoutes.js; do node --check "$f"; done
echo "Rebuilding frontend..."
( cd mk-vtu-frontend && npm run build >/dev/null )
pm2 restart all --update-env
bash "$HERE/install-android-toolchain.sh"

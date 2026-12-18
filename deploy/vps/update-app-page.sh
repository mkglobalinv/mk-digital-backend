#!/usr/bin/env bash
# Updates only the reseller "Mobile App" page (frontend) and rebuilds it.
set -euo pipefail
APP="${1:-/root/9jasub-release/mk-digital-backend}"
HERE="$(cd "$(dirname "$0")/../.." && pwd)"
F=mk-vtu-frontend/src/reseller/pages/ResellerApp.jsx
cp "$APP/$F" "/root/ResellerApp.jsx.bak-$(date +%s)"
cp "$HERE/$F" "$APP/$F"
for B in services/appAssetService.js services/appDocsService.js controllers/resellerController.js; do cp "$APP/$B" "/root/$(basename $B).bak-$(date +%s)"; cp "$HERE/$B" "$APP/$B"; node --check "$APP/$B"; done
rm -rf "$APP/templates/android-base" && cp -r "$HERE/templates/android-base" "$APP/templates/android-base"
R="$APP/routes/resellerRoutes.js"
if ! grep -q createAppDownloadLink "$R"; then
  cp "$R" "/root/resellerRoutes.js.bak-$(date +%s)"
  sed -i 's|^\(\s*\)downloadAppArtifact,|\1downloadAppArtifact,\n\1createAppDownloadLink,\n\1downloadAppArtifactByToken,|' "$R"
  sed -i 's|^router.use(auth);|router.get("/app-build/file", downloadAppArtifactByToken);\nrouter.use(auth);|' "$R"
  sed -i '/router.get("\/app-build\/download\/:kind"/a router.get("/app-build/link/:kind", restrictToAppBuilder, createAppDownloadLink);' "$R"
fi
node --check "$R"
( cd "$APP/mk-vtu-frontend" && npm run build 2>&1 | tail -3 )
pm2 restart all --update-env >/dev/null
echo "DONE - refresh the Mobile App page (pull down to reload)."

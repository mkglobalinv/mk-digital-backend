#!/usr/bin/env bash
# Adds "Add domain for reseller" to the admin dashboard (backend route + UI), rebuilds the frontend, restarts.
# Usage: bash install-admin-add-domain.sh [/path/to/mk-digital-backend]
set -euo pipefail
APP="${1:-/root/9jasub-release/mk-digital-backend}"
SRC="$(cd "$(dirname "$0")/../.." && pwd)"
cd "$APP"
FE=mk-vtu-frontend/src/admin/pages/AdminDomainRequests.jsx
[ -f "$FE" ] && [ -f routes/adminRoutes.js ] || { echo "Wrong path: $APP"; exit 1; }

BK="/root/admin-add-domain-backup-$(date +%Y%m%d-%H%M%S)"
mkdir -p "$BK"; cp routes/adminRoutes.js "$FE" "$BK"/
echo "Backup saved in $BK"

install -m 644 "$SRC/controllers/adminDomainController.js" controllers/adminDomainController.js
install -m 644 "$SRC/$FE" "$FE"

if ! grep -q adminCreateDomainRequest routes/adminRoutes.js; then
  sed -i '0,/^import express from "express";/s||import express from "express";\nimport { adminCreateDomainRequest } from "../controllers/adminDomainController.js";|' routes/adminRoutes.js
  sed -i 's|^\(router.post("/domain-requests/:id/deploy", requireOwner, approveDomainDeployment);\)|router.post("/domain-requests", requireOwner, adminCreateDomainRequest);\n\1|' routes/adminRoutes.js
fi
grep -q 'router.post("/domain-requests", requireOwner, adminCreateDomainRequest)' routes/adminRoutes.js || { echo "Route patch failed - restoring"; cp "$BK/adminRoutes.js" routes/adminRoutes.js; exit 1; }
node --check routes/adminRoutes.js && node --check controllers/adminDomainController.js
echo "Backend patched. Building frontend (1-3 min)..."
( cd mk-vtu-frontend && npm run build )
pm2 restart all --update-env && echo "Done. Hard-refresh the admin page."

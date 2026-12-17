#!/usr/bin/env bash
# Installs the VPS custom-domain provider into the running backend.
# Usage: bash install-vps-provider.sh [/path/to/mk-digital-backend]
set -euo pipefail
APP="${1:-/root/9jasub-release/mk-digital-backend}"
SRC="$(cd "$(dirname "$0")/../.." && pwd)"
VPS_IP="${VPS_PUBLIC_IP:-187.126.25.156}"

[ -d "$APP/services" ] || { echo "Backend not found at $APP"; exit 1; }
[ -x /usr/local/sbin/9jasub-domainctl ] || { echo "9jasub-domainctl is not installed"; exit 1; }
cd "$APP"

BK="/root/vps-provider-backup-$(date +%Y%m%d-%H%M%S)"
mkdir -p "$BK"
cp services/deploymentProvider.js controllers/adminController.js "$BK"/
[ -f .env ] && cp .env "$BK"/env.bak
echo "Backup saved in $BK"

install -m 644 "$SRC/services/vpsDomainService.js" services/vpsDomainService.js
install -m 644 "$SRC/services/deploymentProvider.js" services/deploymentProvider.js
# only the provider name line changes in the controller (keeps your other edits)
sed -i "s|request.provider = 'railway'; // Future proof|request.provider = deploymentProvider.providerName;|" controllers/adminController.js

touch .env
grep -q '^DEPLOY_PROVIDER=' .env || echo "DEPLOY_PROVIDER=vps" >> .env
grep -q '^VPS_PUBLIC_IP='  .env || echo "VPS_PUBLIC_IP=$VPS_IP" >> .env

node --check services/vpsDomainService.js
node --check services/deploymentProvider.js
node --check controllers/adminController.js
echo "Files installed and syntax OK."

if command -v pm2 >/dev/null && pm2 list 2>/dev/null | grep -q online; then
  pm2 restart all --update-env && echo "Backend restarted."
else
  echo "Restart your backend now (pm2/systemd) to apply."
fi

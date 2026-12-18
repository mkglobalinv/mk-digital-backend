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
# ---- Landing page designer (each reseller's front page can look different) ----
backup() { [ -f "$1" ] && cp "$1" "/root/$(basename "$1").bak-$(date +%s)" || true; }
mkdir -p "$APP/mk-vtu-frontend/src/pages/storefront"
cp "$HERE"/mk-vtu-frontend/src/pages/storefront/* "$APP/mk-vtu-frontend/src/pages/storefront/"
cp "$HERE/services/storefrontService.js" "$APP/services/storefrontService.js"
for B in mk-vtu-frontend/src/pages/ResellerMarketingHome.jsx mk-vtu-frontend/src/pages/StorefrontPreview.jsx models/User.js; do
  backup "$APP/$B"; cp "$HERE/$B" "$APP/$B"
done
node --check "$APP/models/User.js"
WL="$APP/middlewares/whiteLabel.js"
if grep -q "storefront: reseller.branding" "$WL"; then :; elif grep -q "footerText: reseller.branding?.footerText" "$WL"; then
  backup "$WL"
  sed -i 's|footerText: reseller.branding?.footerText$|footerText: reseller.branding?.footerText,\n                    storefront: reseller.branding?.storefront|' "$WL"
  node --check "$WL"
else echo "WARNING: could not update middlewares/whiteLabel.js - custom landing pages will not show on live sites. Send this line to support."; fi
RB="$APP/mk-vtu-frontend/src/reseller/pages/ResellerBranding.jsx"
if ! grep -q StorefrontEditor "$RB"; then
  backup "$RB"
  RB="$RB" node -e '
    const fs=require("fs");const p=process.env.RB;let s=fs.readFileSync(p,"utf8");
    const imp="import \x27./Reseller.css\x27;";
    if(!s.includes(imp)||!/<\/form>\s*<\/div>\s*\);\s*\};/.test(s)){console.log("WARNING: could not add the Landing Page Designer to ResellerBranding.jsx");process.exit(0);}
    s=s.replace(imp,imp+"\nimport StorefrontEditor from \x27../../pages/storefront/StorefrontEditor\x27;");
    s=s.replace(/<\/form>(\s*)<\/div>(\s*)\);(\s*)\};/,"</form>\n\n            <StorefrontEditor user={user} />\n        </div>$2);$3};");
    fs.writeFileSync(p,s);console.log("Landing Page Designer added.");'
fi
# --- Email OTP for new website-admin accounts, login guard, fixed signup page ---
for f in mk-vtu-frontend/src/reseller/pages/BusinessSignup.jsx mk-vtu-frontend/src/pages/ResellerOnboarding.jsx; do
  backup "$APP/$f"; cp "$HERE/$f" "$APP/$f"
done
A="$APP/controllers/authController.js"
if ! grep -q signupOtpPending "$A"; then
  backup "$A"
  node -e 'const fs=require("fs");const p=process.argv[1];let s=fs.readFileSync(p,"utf8");
  const k="    // Enforce dual-account role validation";
  if(!s.includes(k)){console.log("WARNING: authController anchor not found");process.exit(0)}
  s=s.replace(k,"    if (user.signupOtpPending) {\n        return res.status(403).json({ message: \"Please verify your email with the code we sent you before signing in.\", needsEmailVerification: true, email: user.email });\n    }\n\n"+k);
  fs.writeFileSync(p,s);console.log("Login guard added.")' "$A"
fi
R="$APP/routes/resellerRoutes.js"
if ! grep -q verifySignupOtp "$R"; then
  backup "$R"
  sed -i 's|^\(\s*\)registerResellerWithPayment,|\1registerResellerWithPayment,\n\1verifySignupOtp,\n\1resendSignupOtp,|' "$R"
  sed -i '/router.post("\/register-with-payment"/a router.post("/verify-signup-otp", restrictToMainDomain, verifySignupOtp);\nrouter.post("/resend-signup-otp", restrictToMainDomain, resendSignupOtp);' "$R"
fi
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

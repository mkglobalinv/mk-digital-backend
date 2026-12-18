import fs from 'fs';
import path from 'path';

const esc = (s) => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

/**
 * Writes the Google Play submission documents for a reseller app into outDir.
 * Pure file generation - needs no Android tooling.
 */
export const generateStoreDocs = (outDir, a) => {
    fs.mkdirSync(outDir, { recursive: true });
    const w = (name, text) => fs.writeFileSync(path.join(outDir, name), text);
    const site = `https://${a.tenantDomain}`;
    const today = new Date().toISOString().slice(0, 10);
    const short = a.shortDescription || `Buy airtime, data and pay bills fast with ${a.appName}.`;
    const full = a.fullDescription || `${a.appName} lets you buy airtime and data, pay electricity bills and cable TV subscriptions, and manage your wallet from your phone.\n\nFeatures:\n- Instant airtime and data top-up\n- Electricity and cable TV payments\n- Secure wallet funding\n- Transaction history and receipts\n- Customer support from within the app\n\nSupport: ${a.supportEmail}`;

    w('01-app-info.md', `# ${a.appName} - App Information

| Field | Value |
|---|---|
| App name | ${a.appName} |
| Package name (applicationId) | ${a.packageName} |
| Version name | ${a.versionName} |
| Version code | ${a.versionCode} (must be higher on every Play Store upload) |
| Min Android version | 7.0 (API 24) |
| Target Android version | Android 16 (API 36) |
| Website loaded in app | ${site} |
| Support email | ${a.supportEmail} |
| Generated on | ${today} |
| Upload key SHA-256 | ${a.sha256 || 'n/a'} |

## Files in this package
- \`${a.brand}-release.aab\` - upload THIS to Google Play (App bundle).
- \`${a.brand}-release.apk\` - for direct install and testing on a phone.
- \`store-assets/\` - app icon (512x512) and feature graphic (1024x500).
- This folder - listing text, privacy policy, Data safety and content rating answers.
`);

    w('02-store-listing.md', `# Google Play Store Listing - copy these into Play Console

**App name (max 30):** ${a.appName.slice(0, 30)}

**Short description (max 80):**
${short.slice(0, 80)}

**Full description (max 4000):**

${full}

**Category:** Finance (or Tools)
**Tags:** Finance
**Contact email:** ${a.supportEmail}
**Website:** ${site}
**Privacy policy URL:** ${site}/privacy-policy  (page MUST be live before you submit - see 03-privacy-policy.html)

## Graphics
- App icon 512x512: store-assets/icon-512.png
- Feature graphic 1024x500: store-assets/feature-graphic.png
${a.screenshotsIncluded ? `- Phone screenshots (2-8, REQUIRED): ${a.screenshotsIncluded} real screenshots of your live app site are included in store-assets/screenshots/ (1080x1920). Upload them; add more of your own if you like.` : `- Phone screenshots (2-8, REQUIRED): take real screenshots of your app on a phone. Generated mock-ups are not accepted by Google.`}
`);

    w('03-privacy-policy.html', `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(a.appName)} Privacy Policy</title>
<style>body{font-family:system-ui,sans-serif;max-width:760px;margin:32px auto;padding:0 16px;line-height:1.6;color:#1f2937}h1,h2{color:#111827}</style></head><body>
<h1>${esc(a.appName)} Privacy Policy</h1>
<p>Last updated: ${today}</p>
<p>${esc(a.appName)} ("we", "us") provides airtime, data and bill-payment services through our mobile app and website ${esc(site)}. This policy explains what information we collect and how we use it.</p>
<h2>Information we collect</h2>
<ul><li><strong>Account information:</strong> name, phone number, email address.</li>
<li><strong>Transaction information:</strong> purchases, wallet funding and payment references.</li>
<li><strong>Device information:</strong> device type and app version, for security and troubleshooting.</li>
<li><strong>Biometric sign-in:</strong> if you enable fingerprint/face login, matching is done by your phone. We do not receive or store your biometric data.</li></ul>
<h2>How we use it</h2>
<p>To provide and secure the service, process payments, prevent fraud, give customer support and meet legal obligations.</p>
<h2>Sharing</h2>
<p>We share information only with payment processors and network/utility providers needed to complete your transactions, and where required by law. We do not sell your personal information.</p>
<h2>Security and retention</h2>
<p>Data is sent over encrypted connections. We keep records as long as your account is active or as required by law.</p>
<h2>Your rights and account deletion</h2>
<p>You can request access, correction or deletion of your data, and deletion of your account, by emailing <a href="mailto:${esc(a.supportEmail)}">${esc(a.supportEmail)}</a>.</p>
<h2>Children</h2>
<p>The service is not intended for children under 13.</p>
<h2>Contact</h2>
<p>${esc(a.appName)} - <a href="mailto:${esc(a.supportEmail)}">${esc(a.supportEmail)}</a></p>
</body></html>
`);

    w('04-data-safety-guide.md', `# Play Console > App content > Data safety (suggested answers)

Review every answer for your business before submitting. You are responsible for their accuracy.

- Does the app collect or share user data? **Yes**
- Is all data encrypted in transit? **Yes** (HTTPS)
- Can users request data deletion? **Yes** - by email to ${a.supportEmail}; also provide a web URL for deletion requests.

| Data type | Collected | Shared | Purpose |
|---|---|---|---|
| Name | Yes | No | Account management |
| Email address | Yes | No | Account management, support |
| Phone number | Yes | Yes (network/payment providers, to complete purchases) | App functionality |
| Purchase history | Yes | No | App functionality |
| Financial info (payment references) | Yes | Yes (payment processor) | App functionality, fraud prevention |
| Device or other IDs | Yes | No | Security, fraud prevention |

Biometrics: handled by the phone OS; not collected by the app.
`);

    w('05-content-rating-and-declarations.md', `# Other Play Console declarations (suggested)

- **App access:** login required - give Google a working test account (email + password) under App content > App access.
- **Ads:** No ads.
- **Content rating questionnaire:** category "Utility / Productivity". No violence, sexual content, gambling or user-generated content -> expect "Everyone".
- **Target audience:** 18 and over.
- **Financial features:** the app sells airtime/data and bill payments and holds a wallet balance. Select the matching options under "Financial features". If Google asks for it, be ready to show your business registration.
- **Government app / News app / Health:** No.
- **Developer account:** Google requires a one-off $25 registration fee. New personal accounts must run a closed test with at least 12 testers for 14 days before applying for production.
`);

    w('06-upload-checklist.md', `# Upload checklist

1. Create your Google Play developer account (play.google.com/console) and pay the one-off fee.
2. Create app > name "${a.appName}", language, App, Free.
3. Make sure ${site}/privacy-policy is live (publish 03-privacy-policy.html there).
4. Complete: App access, Ads, Content rating, Target audience, Data safety (use files 04 and 05).
5. Store listing: copy text from 02-store-listing.md, upload icon, feature graphic and 2+ phone screenshots (see store-assets/screenshots if included, otherwise take your own).
6. Production or Testing > Create release > keep "Play App Signing" ON > upload \`${a.brand}-release.aab\`.
7. Roll out. Review usually takes from a few hours to several days.

## For future updates
Press "Build" again in your dashboard. The version code goes up automatically (this build: ${a.versionCode}). Upload the new .aab as a new release. The app is signed with a dedicated key for your app that we keep safe on our server; Google also re-signs it with Play App Signing.

## Important Google Play policy note
This app displays your website (${site}) inside a native Android shell. Google can reject apps that only wrap a website with no extra value. The app includes native biometric login support; keep your site fast, mobile-friendly and with a working privacy policy and account-deletion option.
`);
};

// ---------- One readable guide page (opens in any phone browser) ----------
const escHtml = (t) => String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const inline = (t) => escHtml(t)
    .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
    .replace(/`(.+?)`/g, '<code>$1</code>')
    .replace(/(https?:\/\/[^\s<)]+)/g, '<a href="$1" target="_blank" rel="noopener">$1</a>');

export const markdownToHtml = (md) => {
    const lines = String(md).replace(/\r/g, '').split('\n');
    let out = '', list = null, table = null, para = [];
    const flushPara = () => { if (para.length) { out += `<p>${para.map(inline).join('<br>')}</p>`; para = []; } };
    const flushList = () => { if (list) { out += `</${list}>`; list = null; } };
    const flushTable = () => {
        if (!table) return;
        const rows = table.filter(r => !/^\|?\s*-{2,}/.test(r.replace(/\s/g, '')) );
        out += '<div class="tw"><table>' + rows.map((r, i) => {
            const cells = r.replace(/^\||\|$/g, '').split('|').map(c => inline(c.trim()));
            const tag = i === 0 ? 'th' : 'td';
            return '<tr>' + cells.map(c => `<${tag}>${c}</${tag}>`).join('') + '</tr>';
        }).join('') + '</table></div>';
        table = null;
    };
    for (const raw of lines) {
        const line = raw.trimEnd();
        if (/^\|/.test(line)) { flushPara(); flushList(); (table = table || []).push(line); continue; }
        flushTable();
        let m;
        if (!line.trim()) { flushPara(); flushList(); continue; }
        if ((m = line.match(/^(#{1,4})\s+(.*)$/))) { flushPara(); flushList(); out += `<h${m[1].length + 1}>${inline(m[2])}</h${m[1].length + 1}>`; continue; }
        if ((m = line.match(/^\s*[-*]\s+\[( |x)\]\s+(.*)$/i))) { flushPara(); if (list !== 'ul') { flushList(); out += '<ul class="chk">'; list = 'ul'; } out += `<li><label><input type="checkbox"${m[1].toLowerCase() === 'x' ? ' checked' : ''}> <span>${inline(m[2])}</span></label></li>`; continue; }
        if ((m = line.match(/^\s*[-*]\s+(.*)$/))) { flushPara(); if (list !== 'ul') { flushList(); out += '<ul>'; list = 'ul'; } out += `<li>${inline(m[1])}</li>`; continue; }
        if ((m = line.match(/^\s*\d+[.)]\s+(.*)$/))) { flushPara(); if (list !== 'ol') { flushList(); out += '<ol>'; list = 'ol'; } out += `<li>${inline(m[1])}</li>`; continue; }
        flushList(); para.push(line);
    }
    flushPara(); flushList(); flushTable();
    return out;
};

export const buildGuideHtml = (docsDir, appName = 'Your app', primary = '#10B981') => {
    const files = fs.existsSync(docsDir) ? fs.readdirSync(docsDir).filter(f => f.endsWith('.md')).sort() : [];
    const nav = [], body = [];
    files.forEach((f, i) => {
        const text = fs.readFileSync(path.join(docsDir, f), 'utf8');
        const title = (text.match(/^#\s+(.*)$/m) || [null, f])[1];
        nav.push(`<a href="#s${i}">${escHtml(title)}</a>`);
        body.push(`<section id="s${i}">${markdownToHtml(text)}</section>`);
    });
    const color = /^#[0-9a-fA-F]{6}$/.test(primary) ? primary : '#10B981';
    return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${escHtml(appName)} - Play Store guide</title>
<style>
body{margin:0;font:16px/1.55 system-ui,-apple-system,Segoe UI,Roboto,sans-serif;color:#111827;background:#f3f4f6}
header{background:${color};color:#fff;padding:22px 18px}header h1{margin:0;font-size:22px}header p{margin:6px 0 0;opacity:.9}
nav{display:flex;flex-direction:column;gap:6px;padding:14px 18px;background:#fff;border-bottom:1px solid #e5e7eb}nav a{color:${color};text-decoration:none;font-weight:600}
main{padding:12px}section{background:#fff;border-radius:14px;padding:6px 16px 16px;margin:12px 0;box-shadow:0 1px 3px rgba(0,0,0,.06)}
h2{font-size:20px;margin:16px 0 8px}h3{font-size:17px;margin:16px 0 6px}h4{font-size:15px}
code{background:#f3f4f6;border-radius:6px;padding:1px 6px;word-break:break-all}a{word-break:break-all}
.tw{overflow-x:auto}table{border-collapse:collapse;width:100%;font-size:14px}th,td{border:1px solid #e5e7eb;padding:8px;text-align:left;vertical-align:top}th{background:#f9fafb}
ul.chk{list-style:none;padding-left:0}ul.chk li{margin:8px 0}ul.chk input{width:20px;height:20px;vertical-align:middle;margin-right:8px}
</style></head><body>
<header><h1>${escHtml(appName)} - Play Store guide</h1><p>Everything you need to publish your app on Google Play. Tap a topic below.</p></header>
<nav>${nav.join('')}</nav><main>${body.join('')}</main></body></html>`;
};

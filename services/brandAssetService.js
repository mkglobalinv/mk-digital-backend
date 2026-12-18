import { Jimp } from 'jimp';
import fs from 'fs';
import path from 'path';

/**
 * Turns a reseller's existing store branding (name, logo, colour) into everything the
 * Play Store and the Android app need: launcher icons, splash, feature graphic and
 * marketing screenshots. Nothing here asks the reseller for input.
 *
 * Graphics are drawn with headless Chromium (Playwright) when it is installed on the
 * server; otherwise a simpler Jimp version is produced so builds never fail because of it.
 */

const FONT = `"Inter","Segoe UI","Noto Sans","DejaVu Sans","Liberation Sans",Arial,sans-serif`;

// ---------- colour helpers ----------
export const normalizeHex = (c, fallback = '#2563eb') => {
    const m = String(c || '').trim().match(/^#?([0-9a-f]{6}|[0-9a-f]{3})$/i);
    if (!m) return fallback;
    let h = m[1];
    if (h.length === 3) h = h.split('').map(x => x + x).join('');
    return '#' + h.toLowerCase();
};
const rgb = (hex) => { const h = normalizeHex(hex).slice(1); return [0, 2, 4].map(i => parseInt(h.slice(i, i + 2), 16)); };
export const shade = (hex, f) => '#' + rgb(hex).map(v => Math.max(0, Math.min(255, Math.round(f < 0 ? v * (1 + f) : v + (255 - v) * f))).toString(16).padStart(2, '0')).join('');
export const isLightColor = (hex) => { const [r, g, b] = rgb(hex); return (0.299 * r + 0.587 * g + 0.114 * b) > 170; };

const esc = (s) => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const initials = (name) => (String(name || 'A').match(/[A-Za-z0-9]+/g) || ['A']).slice(0, 2).map(w => w[0]).join('').toUpperCase();

// ---------- headless browser (optional) ----------
let chromiumPromise;
const getChromium = () => {
    if (!chromiumPromise) chromiumPromise = import('playwright').then(m => m.chromium).catch(() => null);
    return chromiumPromise;
};

export const withBrowser = async (fn) => {
    const chromium = await getChromium();
    if (!chromium) return null;
    let browser;
    try {
        browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined, args: ['--no-sandbox'] });
        return await fn(browser);
    } catch (e) {
        console.warn('[BrandAssets] Browser rendering unavailable:', e.message);
        return null;
    } finally {
        if (browser) await browser.close().catch(() => {});
    }
};

const renderHtml = async (browser, html, width, height, { transparent = false } = {}) => {
    const ctx = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 1 });
    try {
        const page = await ctx.newPage();
        await page.setContent(`<!doctype html><html><head><meta charset="utf-8"><style>*{box-sizing:border-box;margin:0}html,body{width:${width}px;height:${height}px;overflow:hidden;font-family:${FONT}}</style></head><body>${html}</body></html>`, { waitUntil: 'load' });
        return await page.screenshot({ type: 'png', omitBackground: transparent });
    } finally {
        await ctx.close();
    }
};

// ---------- logo loading ----------
const readLocal = (p) => {
    const root = process.cwd();
    for (const candidate of [path.join(root, p), path.join(root, 'uploads', p), path.join(root, 'reseller-assets', p.replace(/^\/?reseller-assets\//, ''))]) {
        const full = path.resolve(candidate);
        if (full.startsWith(root + path.sep) && fs.existsSync(full) && fs.statSync(full).isFile()) return fs.readFileSync(full);
    }
    return null;
};

/** Accepts the logo as stored on the store profile: data URI, http(s) URL or a server path. Returns a PNG/JPEG buffer or null. */
export const loadLogoBuffer = async (logo) => {
    try {
        if (!logo || typeof logo !== 'string') return null;
        let buf = null;
        if (logo.startsWith('data:')) {
            buf = Buffer.from(logo.split(',')[1] || '', logo.includes(';base64') ? 'base64' : 'utf8');
        } else if (/^https?:\/\//i.test(logo)) {
            const res = await fetch(logo, { signal: AbortSignal.timeout(15000) });
            if (!res.ok) return null;
            const ab = await res.arrayBuffer();
            if (ab.byteLength > 10 * 1024 * 1024) return null;
            buf = Buffer.from(ab);
        } else {
            buf = readLocal(logo.replace(/^\.?\/+/, ''));
        }
        if (!buf || !buf.length) return null;

        // SVG -> PNG (needs the headless browser)
        if (buf.slice(0, 300).toString('utf8').includes('<svg')) {
            const png = await withBrowser(async (b) => {
                const dataUrl = 'data:image/svg+xml;base64,' + buf.toString('base64');
                return renderHtml(b, `<div style="width:512px;height:512px;display:flex;align-items:center;justify-content:center"><img src="${dataUrl}" style="max-width:512px;max-height:512px"></div>`, 512, 512, { transparent: true });
            });
            return png || null;
        }
        await Jimp.read(buf); // must be a readable raster image
        return buf;
    } catch (e) {
        console.warn('[BrandAssets] Could not load logo:', e.message);
        return null;
    }
};

const dataUrl = (buf) => 'data:image/png;base64,' + buf.toString('base64');

// A white rounded tile with the logo (or initials) - always legible on any brand colour
const tileHtml = (size, logoBuf, name, primary, radiusPct = 22, shadow = true) => `
<div style="flex:none;width:${size}px;height:${size}px;border-radius:${radiusPct}%;background:#fff;display:flex;align-items:center;justify-content:center;${shadow ? 'box-shadow:0 18px 50px rgba(0,0,0,.28);' : ''}">
${logoBuf
        ? `<img src="${dataUrl(logoBuf)}" style="max-width:76%;max-height:76%;object-fit:contain">`
        : `<span style="font-weight:800;font-size:${Math.round(size * 0.42)}px;color:${primary};letter-spacing:-2px">${esc(initials(name))}</span>`}
</div>`;

const gradient = (primary) => `linear-gradient(135deg, ${shade(primary, 0.12)} 0%, ${primary} 45%, ${shade(primary, -0.38)} 100%)`;

// ---------- Jimp fallbacks (no browser) ----------
const jimpCanvas = async (w, h, primary, logoBuf, maxLogo) => {
    const hex = normalizeHex(primary).slice(1);
    const img = new Jimp({ width: w, height: h, color: parseInt(hex + 'ff', 16) });
    if (logoBuf) {
        try {
            const logo = await Jimp.read(logoBuf);
            logo.scaleToFit({ w: maxLogo, h: maxLogo });
            img.composite(logo, Math.round((w - logo.bitmap.width) / 2), Math.round((h - logo.bitmap.height) / 2));
        } catch { /* keep plain colour */ }
    }
    return img;
};

/**
 * Writes the brand package into outDir:
 *  icon.png, icon-512x512.png, icon-192x192.png, maskable-icon-512x512.png,
 *  splash.png (1080x1920), feature_graphic.png (1024x500),
 *  ic_launcher_192.png (legacy launcher), ic_launcher_foreground_432.png (adaptive icon foreground)
 */
export const buildBrandPackage = async ({ appName, tagline, logoBuf, primary, outDir }) => {
    primary = normalizeHex(primary);
    fs.mkdirSync(outDir, { recursive: true });
    const out = (n) => path.join(outDir, n);
    const bg = gradient(primary);
    const textColor = isLightColor(primary) ? '#0f172a' : '#ffffff';

    const rendered = await withBrowser(async (b) => {
        const files = {};
        files['icon.png'] = await renderHtml(b, `<div style="width:512px;height:512px;background:${bg};display:flex;align-items:center;justify-content:center">${tileHtml(360, logoBuf, appName, primary, 24, false)}</div>`, 512, 512);
        files['maskable-icon-512x512.png'] = await renderHtml(b, `<div style="width:512px;height:512px;background:${primary};display:flex;align-items:center;justify-content:center">${tileHtml(300, logoBuf, appName, primary, 24, false)}</div>`, 512, 512);
        files['ic_launcher_foreground_432.png'] = await renderHtml(b, `<div style="width:432px;height:432px;display:flex;align-items:center;justify-content:center">${tileHtml(248, logoBuf, appName, primary, 24, true)}</div>`, 432, 432, { transparent: true });
        files['splash.png'] = await renderHtml(b, `<div style="width:1080px;height:1920px;background:${bg};display:flex;flex-direction:column;align-items:center;justify-content:center;gap:56px;color:${textColor}">
            ${tileHtml(440, logoBuf, appName, primary, 24)}
            <div style="font-size:84px;font-weight:800;text-align:center;padding:0 80px;letter-spacing:-1px">${esc(appName)}</div>
            <div style="font-size:40px;opacity:.85;text-align:center;padding:0 120px">${esc(tagline)}</div></div>`, 1080, 1920);
        files['feature_graphic.png'] = await renderHtml(b, `<div style="width:1024px;height:500px;background:${bg};display:flex;align-items:center;gap:56px;padding:0 80px;color:${textColor}">
            ${tileHtml(280, logoBuf, appName, primary, 24)}
            <div style="min-width:0"><div style="font-size:${appName.length > 18 ? 56 : 72}px;font-weight:800;line-height:1.05;letter-spacing:-1px">${esc(appName)}</div>
            <div style="font-size:32px;margin-top:18px;opacity:.88;max-width:520px;line-height:1.3">${esc(tagline)}</div></div></div>`, 1024, 500);
        return files;
    });

    if (rendered) {
        for (const [name, buf] of Object.entries(rendered)) fs.writeFileSync(out(name), buf);
    } else {
        // Simple fallback without a browser
        (await jimpCanvas(512, 512, primary, logoBuf, 340)).write(out('icon.png'));
        (await jimpCanvas(512, 512, primary, logoBuf, 300)).write(out('maskable-icon-512x512.png'));
        const fg = new Jimp({ width: 432, height: 432, color: 0x00000000 });
        if (logoBuf) { try { const l = await Jimp.read(logoBuf); l.scaleToFit({ w: 248, h: 248 }); fg.composite(l, Math.round((432 - l.bitmap.width) / 2), Math.round((432 - l.bitmap.height) / 2)); } catch {} }
        await fg.write(out('ic_launcher_foreground_432.png'));
        (await jimpCanvas(1080, 1920, primary, logoBuf, 440)).write(out('splash.png'));
        (await jimpCanvas(1024, 500, primary, logoBuf, 300)).write(out('feature_graphic.png'));
    }

    // Derived sizes
    const icon = await Jimp.read(out('icon.png'));
    await icon.clone().resize({ w: 512, h: 512 }).write(out('icon-512x512.png'));
    await icon.clone().resize({ w: 192, h: 192 }).write(out('icon-192x192.png'));
    await icon.clone().resize({ w: 192, h: 192 }).write(out('ic_launcher_192.png'));

    return { usedBrowser: !!rendered, textOnBrandIsDark: isLightColor(primary) };
};

/**
 * Real phone screenshots of the reseller's live storefront, composed into Play-Store-style
 * marketing screenshots (1080x1920): headline on top, phone frame below.
 * Returns the list of written file paths ([] when no browser or the site can't be reached).
 */
export const buildMarketingScreenshots = async ({ domain, appName, primary, outDir, maxShots = 4 }) => {
    primary = normalizeHex(primary);
    fs.mkdirSync(outDir, { recursive: true });
    const pages = [
        ['/', `Welcome to ${appName}`, 'Fast, simple and secure'],
        ['/login', 'Secure sign in', 'Fingerprint login supported'],
        ['/signup', 'Create your free account', 'Start in under a minute'],
    ].slice(0, maxShots);
    const textColor = isLightColor(primary) ? '#0f172a' : '#ffffff';

    const written = await withBrowser(async (b) => {
        const files = [];
        const ctx = await b.newContext({ viewport: { width: 360, height: 640 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true });
        const page = await ctx.newPage();
        for (const [route, headline, sub] of pages) {
            let shot;
            try {
                await page.goto(`https://${domain}${route}`, { waitUntil: 'networkidle', timeout: 30000 });
                await page.waitForTimeout(1200);
                shot = await page.screenshot({ type: 'png' });
            } catch (e) { console.warn(`[BrandAssets] Screenshot ${route} skipped: ${e.message}`); continue; }
            const html = `<div style="width:1080px;height:1920px;background:${gradient(primary)};color:${textColor};display:flex;flex-direction:column;align-items:center">
                <div style="margin-top:110px;font-size:80px;font-weight:800;text-align:center;padding:0 70px;letter-spacing:-1px;line-height:1.1">${esc(headline)}</div>
                <div style="margin-top:22px;font-size:40px;opacity:.88">${esc(sub)}</div>
                <div style="margin-top:70px;width:736px;height:1312px;border-radius:72px;background:#0b0b0f;padding:16px;box-shadow:0 40px 90px rgba(0,0,0,.4)">
                    <img src="${dataUrl(shot)}" style="width:704px;height:1280px;border-radius:58px;object-fit:cover;object-position:top"></div></div>`;
            const png = await renderHtml(b, html, 1080, 1920);
            const file = path.join(outDir, `screenshot_${files.length + 1}.png`);
            fs.writeFileSync(file, png);
            files.push(file);
        }
        await ctx.close();
        return files;
    });
    return written || [];
};

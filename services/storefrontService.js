// Validates the landing-page settings a reseller saves (branding.storefront). Mirrors the client-side normaliser.
const LAYOUTS = ['auto', 'modern', 'bold', 'minimal', 'spotlight'];
const SERVICES = ['data', 'airtime', 'epin', 'electricity', 'cable', 'exam', 'identity', 'docs', 'wallet'];
const SECTIONS = ['stats', 'preview', 'steps', 'why', 'faq', 'about'];

const clean = (v, max) => (typeof v === 'string' ? v.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '').trim().slice(0, max) : '');
const url = (v) => (typeof v === 'string' && /^(https?:\/\/|\/[^/])/i.test(v.trim()) && v.trim().length <= 600 ? v.trim() : '');

export const sanitizeStorefront = (raw) => {
    const r = raw && typeof raw === 'object' ? raw : {};
    const sections = {};
    SECTIONS.forEach((k) => { if (r.sections && typeof r.sections[k] === 'boolean') sections[k] = r.sections[k]; });
    return {
        layout: LAYOUTS.includes(r.layout) ? r.layout : 'auto',
        heroTitle: clean(r.heroTitle, 70),
        heroHighlight: clean(r.heroHighlight, 50),
        heroSubtitle: clean(r.heroSubtitle, 220),
        ctaText: clean(r.ctaText, 30),
        heroImage: url(r.heroImage),
        aboutTitle: clean(r.aboutTitle, 60),
        aboutText: clean(r.aboutText, 700),
        phone: clean(r.phone, 30),
        address: clean(r.address, 140),
        services: Array.isArray(r.services) ? r.services.filter((s) => SERVICES.includes(s)).slice(0, 8) : null,
        sections,
        stats: Array.isArray(r.stats) ? r.stats.slice(0, 4).map((s) => ({ value: clean(s?.value, 14), label: clean(s?.label, 28) })).filter((s) => s.value && s.label) : [],
        faqs: Array.isArray(r.faqs) ? r.faqs.slice(0, 8).map((f) => ({ q: clean(f?.q, 120), a: clean(f?.a, 500) })).filter((f) => f.q && f.a) : [],
    };
};

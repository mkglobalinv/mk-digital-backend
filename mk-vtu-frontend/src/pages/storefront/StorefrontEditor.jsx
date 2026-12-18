import React, { useEffect, useMemo, useState } from 'react';
import { Layout, Save, Eye, Plus, Trash2, Smartphone, Monitor } from 'lucide-react';
import API from '../../api';
import { LAYOUTS, SERVICE_CATALOG, normalizeStorefront, resolveStorefront } from './storefrontConfig';

const toast = (message, type = 'success') => window.dispatchEvent(new CustomEvent('toast:show', { detail: { message, type } }));
const b64 = (obj) => btoa(unescape(encodeURIComponent(JSON.stringify(obj)))).replace(/\+/g, '-').replace(/\//g, '_');

const card = { background: '#fff', border: '1px solid #e2e8f0', borderRadius: 16, padding: 20, marginTop: 24 };
const label = { display: 'block', fontSize: 13, fontWeight: 600, color: '#334155', margin: '14px 0 6px' };
const input = { width: '100%', padding: '11px 12px', border: '1px solid #cbd5e1', borderRadius: 10, fontSize: 14, boxSizing: 'border-box' };
const sectionBox = { border: '1px solid #e2e8f0', borderRadius: 12, padding: '4px 14px 14px', marginTop: 12 };
const sectionTitle = { cursor: 'pointer', fontWeight: 700, padding: '12px 0', color: '#0f172a' };

const SECTION_LABELS = {
    stats: 'Numbers strip (stats)', preview: 'App screenshot section', steps: 'How it works',
    why: 'Why customers choose us', faq: 'FAQ', about: 'About us',
};

const StorefrontEditor = ({ user }) => {
    const [loaded, setLoaded] = useState(false);
    const [saving, setSaving] = useState(false);
    const [site, setSite] = useState({ siteName: '', primaryColor: '#3b82f6', logo: '', serviceControl: {} });
    const [sf, setSf] = useState(normalizeStorefront({}));
    const [showPreview, setShowPreview] = useState(false);
    const [device, setDevice] = useState('mobile');
    const [previewKey, setPreviewKey] = useState(0);

    useEffect(() => {
        if (!user?._id) return;
        API.get(`/api/site-info?resellerId=${user._id}`).then((res) => {
            const r = res.data?.reseller;
            if (!r) return;
            const b = r.branding || {};
            setSite({ siteName: b.siteName || r.name || '', primaryColor: b.primaryColor || '#3b82f6', logo: b.logo || '', serviceControl: r.serviceControl || {} });
            setSf(normalizeStorefront(b.storefront));
        }).catch(() => {}).finally(() => setLoaded(true));
    }, [user?._id]);

    const set = (patch) => setSf((prev) => ({ ...prev, ...patch }));
    const auto = useMemo(() => resolveStorefront({ _id: user?._id, serviceControl: site.serviceControl, branding: { siteName: site.siteName, storefront: { layout: sf.layout } } }), [user?._id, site, sf.layout]);
    const chosenServices = sf.services && sf.services.length ? sf.services : SERVICE_CATALOG.map((s) => s.id);
    const sectionOn = (k) => (typeof sf.sections[k] === 'boolean' ? sf.sections[k] : auto.sections[k]);

    const toggleService = (id) => {
        const next = chosenServices.includes(id) ? chosenServices.filter((x) => x !== id) : [...chosenServices, id];
        set({ services: next });
    };

    const save = async () => {
        setSaving(true);
        try {
            await API.post('/api/reseller/branding', { branding: { storefront: normalizeStorefront(sf) } });
            toast('Landing page saved. Your website is updated.');
            setPreviewKey((k) => k + 1);
        } catch (e) {
            toast('Could not save your landing page. Please try again.', 'error');
        } finally { setSaving(false); }
    };

    const previewSrc = `/storefront-preview?brand=${encodeURIComponent(site.siteName || 'Your Store')}&color=${encodeURIComponent(site.primaryColor)}&logo=${encodeURIComponent(site.logo && site.logo.length < 500 ? site.logo : '')}&sf=${b64(normalizeStorefront(sf))}`;

    if (!loaded) return null;

    return (
        <div style={card} id="landing-designer">
            <h2 style={{ margin: 0, display: 'flex', alignItems: 'center', gap: 8 }}><Layout size={22} /> Landing Page Designer</h2>
            <p style={{ color: '#64748b', marginTop: 6 }}>
                Make your website front page look different from everyone else's. Leave anything empty and we fill it in automatically.
            </p>

            <label style={label}>Page style</label>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 10 }}>
                {[{ id: 'auto', label: 'Automatic', hint: `Picks "${LAYOUTS.find((l) => l.id === auto.layout)?.label}" for you` }, ...LAYOUTS].map((l) => (
                    <button type="button" key={l.id} onClick={() => set({ layout: l.id })}
                        style={{ textAlign: 'left', padding: 12, borderRadius: 12, cursor: 'pointer', background: sf.layout === l.id ? '#eff6ff' : '#fff', border: sf.layout === l.id ? '2px solid #3b82f6' : '1px solid #cbd5e1' }}>
                        <strong style={{ display: 'block', fontSize: 14 }}>{l.label}</strong>
                        <small style={{ color: '#64748b' }}>{l.hint}</small>
                    </button>
                ))}
            </div>

            <details style={sectionBox} open>
                <summary style={sectionTitle}>Headline & button</summary>
                <label style={label}>Main headline</label>
                <input style={input} maxLength={70} value={sf.heroTitle} onChange={(e) => set({ heroTitle: e.target.value })} placeholder={auto.heroTitle} />
                <label style={label}>Highlighted words</label>
                <input style={input} maxLength={50} value={sf.heroHighlight} onChange={(e) => set({ heroHighlight: e.target.value })} placeholder={auto.heroHighlight} />
                <label style={label}>Short description</label>
                <textarea style={{ ...input, minHeight: 74 }} maxLength={220} value={sf.heroSubtitle} onChange={(e) => set({ heroSubtitle: e.target.value })} placeholder={auto.heroSubtitle} />
                <label style={label}>Sign-up button text</label>
                <input style={input} maxLength={30} value={sf.ctaText} onChange={(e) => set({ ctaText: e.target.value })} placeholder={auto.ctaText} />
                <label style={label}>Hero picture link (optional, https://...)</label>
                <input style={input} maxLength={600} value={sf.heroImage} onChange={(e) => set({ heroImage: e.target.value })} placeholder="Leave empty to use the standard picture" />
            </details>

            <details style={sectionBox}>
                <summary style={sectionTitle}>Services to show</summary>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: 8 }}>
                    {SERVICE_CATALOG.map((s) => {
                        const off = s.control && site.serviceControl?.[s.control] === false;
                        return (
                            <label key={s.id} style={{ display: 'flex', gap: 8, alignItems: 'center', opacity: off ? 0.5 : 1 }}>
                                <input type="checkbox" disabled={off} checked={!off && chosenServices.includes(s.id)} onChange={() => toggleService(s.id)} />
                                {s.title}{off ? ' (switched off)' : ''}
                            </label>
                        );
                    })}
                </div>
            </details>

            <details style={sectionBox}>
                <summary style={sectionTitle}>Page sections</summary>
                {Object.keys(SECTION_LABELS).map((k) => (
                    <label key={k} style={{ display: 'flex', gap: 8, alignItems: 'center', padding: '6px 0' }}>
                        <input type="checkbox" checked={!!sectionOn(k)} onChange={(e) => set({ sections: { ...sf.sections, [k]: e.target.checked } })} />
                        {SECTION_LABELS[k]}
                    </label>
                ))}
            </details>

            <details style={sectionBox}>
                <summary style={sectionTitle}>About us & contact</summary>
                <label style={label}>About title</label>
                <input style={input} maxLength={60} value={sf.aboutTitle} onChange={(e) => set({ aboutTitle: e.target.value })} placeholder={`About ${site.siteName || 'us'}`} />
                <label style={label}>About text (turns on the About section)</label>
                <textarea style={{ ...input, minHeight: 100 }} maxLength={700} value={sf.aboutText} onChange={(e) => set({ aboutText: e.target.value })} placeholder="Tell customers who you are and why they can trust you." />
                <label style={label}>Phone number (shown in footer)</label>
                <input style={input} maxLength={30} value={sf.phone} onChange={(e) => set({ phone: e.target.value })} placeholder="0801 234 5678" />
                <label style={label}>Shop address</label>
                <input style={input} maxLength={140} value={sf.address} onChange={(e) => set({ address: e.target.value })} placeholder="Street, city" />
                <small style={{ color: '#64748b', display: 'block', marginTop: 8 }}>WhatsApp and email come from your Website Customization settings above.</small>
            </details>

            <details style={sectionBox}>
                <summary style={sectionTitle}>Your numbers (up to 4)</summary>
                {[0, 1, 2, 3].map((i) => (
                    <div key={i} style={{ display: 'grid', gridTemplateColumns: '1fr 2fr', gap: 8, marginTop: 8 }}>
                        <input style={input} maxLength={14} placeholder={auto.stats[i]?.value || 'e.g. 5,000+'} value={sf.stats[i]?.value || ''}
                            onChange={(e) => { const st = [0, 1, 2, 3].map((n) => sf.stats[n] || { value: '', label: '' }); st[i] = { ...st[i], value: e.target.value }; setSf({ ...sf, stats: st }); }} />
                        <input style={input} maxLength={28} placeholder={auto.stats[i]?.label || 'e.g. Happy customers'} value={sf.stats[i]?.label || ''}
                            onChange={(e) => { const st = [0, 1, 2, 3].map((n) => sf.stats[n] || { value: '', label: '' }); st[i] = { ...st[i], label: e.target.value }; setSf({ ...sf, stats: st }); }} />
                    </div>
                ))}
                <small style={{ color: '#64748b', display: 'block', marginTop: 8 }}>Only add numbers that are true for your business. Leave empty to show simple facts like "24/7" and "Instant".</small>
            </details>

            <details style={sectionBox}>
                <summary style={sectionTitle}>Your own FAQ (up to 8)</summary>
                {sf.faqs.map((f, i) => (
                    <div key={i} style={{ marginTop: 12, padding: 12, background: '#f8fafc', borderRadius: 10 }}>
                        <input style={input} maxLength={120} placeholder="Question" value={f.q} onChange={(e) => set({ faqs: sf.faqs.map((x, n) => (n === i ? { ...x, q: e.target.value } : x)) })} />
                        <textarea style={{ ...input, marginTop: 8, minHeight: 70 }} maxLength={500} placeholder="Answer" value={f.a} onChange={(e) => set({ faqs: sf.faqs.map((x, n) => (n === i ? { ...x, a: e.target.value } : x)) })} />
                        <button type="button" onClick={() => set({ faqs: sf.faqs.filter((_, n) => n !== i) })} style={{ marginTop: 8, background: 'none', border: 'none', color: '#dc2626', cursor: 'pointer', display: 'inline-flex', gap: 6, alignItems: 'center' }}><Trash2 size={14} /> Remove</button>
                    </div>
                ))}
                {sf.faqs.length < 8 && (
                    <button type="button" onClick={() => set({ faqs: [...sf.faqs, { q: '', a: '' }] })} style={{ marginTop: 12, padding: '10px 14px', borderRadius: 10, border: '1px dashed #94a3b8', background: '#fff', cursor: 'pointer', display: 'inline-flex', gap: 6, alignItems: 'center' }}><Plus size={16} /> Add question</button>
                )}
                <small style={{ color: '#64748b', display: 'block', marginTop: 8 }}>Questions left empty are ignored. With no questions we show a standard FAQ.</small>
            </details>

            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginTop: 20 }}>
                <button type="button" onClick={save} disabled={saving} style={{ padding: '12px 20px', borderRadius: 12, border: 'none', background: '#2563eb', color: '#fff', fontWeight: 700, cursor: 'pointer', display: 'inline-flex', gap: 8, alignItems: 'center' }}>
                    <Save size={18} /> {saving ? 'Saving...' : 'Save landing page'}
                </button>
                <button type="button" onClick={() => { setShowPreview((v) => !v); setPreviewKey((k) => k + 1); }} style={{ padding: '12px 20px', borderRadius: 12, border: '1px solid #cbd5e1', background: '#fff', fontWeight: 600, cursor: 'pointer', display: 'inline-flex', gap: 8, alignItems: 'center' }}>
                    <Eye size={18} /> {showPreview ? 'Hide preview' : 'Preview'}
                </button>
            </div>

            {showPreview && (
                <div style={{ marginTop: 18 }}>
                    <div style={{ display: 'flex', gap: 8, marginBottom: 10 }}>
                        <button type="button" onClick={() => setDevice('mobile')} style={{ padding: '8px 12px', borderRadius: 8, border: device === 'mobile' ? '2px solid #2563eb' : '1px solid #cbd5e1', background: '#fff', cursor: 'pointer', display: 'inline-flex', gap: 6, alignItems: 'center' }}><Smartphone size={16} /> Phone</button>
                        <button type="button" onClick={() => setDevice('desktop')} style={{ padding: '8px 12px', borderRadius: 8, border: device === 'desktop' ? '2px solid #2563eb' : '1px solid #cbd5e1', background: '#fff', cursor: 'pointer', display: 'inline-flex', gap: 6, alignItems: 'center' }}><Monitor size={16} /> Computer</button>
                        <button type="button" onClick={() => setPreviewKey((k) => k + 1)} style={{ padding: '8px 12px', borderRadius: 8, border: '1px solid #cbd5e1', background: '#fff', cursor: 'pointer' }}>Refresh</button>
                    </div>
                    <div style={{ overflowX: 'auto' }}>
                        <iframe key={previewKey} title="Landing page preview" src={previewSrc}
                            style={{ width: device === 'mobile' ? 390 : 1100, maxWidth: device === 'mobile' ? '100%' : 'none', height: 640, border: '1px solid #cbd5e1', borderRadius: 16, background: '#fff', display: 'block', margin: '0 auto' }} />
                    </div>
                    <small style={{ color: '#64748b' }}>The preview shows your current edits. Press "Save landing page" to publish them.</small>
                </div>
            )}
        </div>
    );
};

export default StorefrontEditor;

// Landing-page configuration for reseller storefronts.
// A reseller can customise everything in `branding.storefront`. Anything left empty is filled in automatically,
// and the look (layout, headline, button wording) is chosen from the store name so two stores never look identical.

export const LAYOUTS = [
  { id: 'modern', label: 'Modern', hint: 'Photo beside the headline' },
  { id: 'bold', label: 'Bold', hint: 'Full colour banner, big text' },
  { id: 'minimal', label: 'Minimal', hint: 'Clean, light and simple' },
  { id: 'spotlight', label: 'Spotlight', hint: 'App screen beside the headline' },
];

export const SERVICE_CATALOG = [
  { id: 'data', icon: 'Wifi', title: 'Data Bundles', text: 'Access high-speed internet across all networks at unbeatable discounted rates.', control: 'data' },
  { id: 'airtime', icon: 'Smartphone', title: 'Instant Airtime', text: 'Recharge your line seamlessly and enjoy fast delivery on every top-up.', control: 'airtime' },
  { id: 'electricity', icon: 'Lightbulb', title: 'Utility Bills', text: 'Clear your prepaid and postpaid electricity bills instantly from your couch.', control: 'electricity' },
  { id: 'cable', icon: 'Tv', title: 'Cable TV', text: 'Never miss a show. Renew DSTV, GOTV, and Startimes without delays.', control: 'cable' },
  { id: 'exam', icon: 'GraduationCap', title: 'Exam Pins', text: 'Instantly generate result checking tokens for WAEC, NECO, and JAMB.', control: null },
  { id: 'wallet', icon: 'Wallet', title: 'Secure Wallet', text: 'Fund your account via automated bank transfers with bank-level encryption.', control: null },
];

export const DEFAULT_STATS = [
  { value: '24/7', label: 'Always Available' },
  { value: 'Instant', label: 'Service Delivery' },
  { value: 'All', label: 'Major Networks' },
  { value: '100%', label: 'Secure Payments' },
];

const HEADLINES = [
  { title: 'Digital payments,', highlight: 'simplified.', sub: 'Purchase affordable data, airtime, and pay bills instantly. Experience seamless, secure transactions without the wait.' },
  { title: 'Top up. Pay bills.', highlight: 'Done in seconds.', sub: 'Everything you recharge or pay for, in one simple place built for speed and low prices.' },
  { title: 'Cheap data.', highlight: 'Instant airtime.', sub: 'Stay connected for less. Fund your wallet once and buy anything in a few taps.' },
  { title: 'Recharge smarter with', highlight: '{name}.', sub: 'Affordable data, airtime, electricity and TV subscriptions delivered the moment you pay.' },
  { title: 'Pay bills without', highlight: 'the stress.', sub: 'Electricity, cable TV, data and airtime from your phone, any time of the day or night.' },
  { title: 'Your trusted place for', highlight: 'data & airtime.', sub: 'Reliable service, fair prices and friendly support from {name}.' },
];
const CTA_WORDS = ['Create Account', 'Get Started Free', 'Join {name}', 'Start Saving Today'];

export const hashString = (s) => {
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0;
  return Math.abs(h);
};

const fill = (t, name) => String(t || '').replace(/\{name\}/g, name);
const clean = (v, max) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
const safeUrl = (v) => (typeof v === 'string' && /^(https?:\/\/|\/[^/])/i.test(v.trim()) && v.trim().length <= 600 ? v.trim() : '');
const SECTION_KEYS = ['stats', 'preview', 'steps', 'why', 'faq', 'about'];

// Server-side-safe shape used both by the editor (what gets saved) and the page (what gets shown)
export const normalizeStorefront = (raw = {}) => {
  const r = raw && typeof raw === 'object' ? raw : {};
  const sections = {};
  SECTION_KEYS.forEach((k) => { if (r.sections && typeof r.sections[k] === 'boolean') sections[k] = r.sections[k]; });
  return {
    layout: LAYOUTS.some((l) => l.id === r.layout) ? r.layout : 'auto',
    heroTitle: clean(r.heroTitle, 70),
    heroHighlight: clean(r.heroHighlight, 50),
    heroSubtitle: clean(r.heroSubtitle, 220),
    ctaText: clean(r.ctaText, 30),
    heroImage: safeUrl(r.heroImage),
    aboutTitle: clean(r.aboutTitle, 60),
    aboutText: clean(r.aboutText, 700),
    phone: clean(r.phone, 30),
    address: clean(r.address, 140),
    services: Array.isArray(r.services) ? r.services.filter((s) => SERVICE_CATALOG.some((c) => c.id === s)).slice(0, 8) : null,
    sections,
    stats: Array.isArray(r.stats) ? r.stats.slice(0, 4).map((s) => ({ value: clean(s?.value, 14), label: clean(s?.label, 28) })).filter((s) => s.value && s.label) : [],
    faqs: Array.isArray(r.faqs) ? r.faqs.slice(0, 8).map((f) => ({ q: clean(f?.q, 120), a: clean(f?.a, 500) })).filter((f) => f.q && f.a) : [],
  };
};

export const resolveStorefront = (siteInfo) => {
  const b = siteInfo?.branding || {};
  const sf = normalizeStorefront(b.storefront);
  const name = b.siteName || siteInfo?.name || 'Our Store';
  const seed = hashString(`${siteInfo?._id || ''}${name}`.toLowerCase());

  const layout = sf.layout !== 'auto' ? sf.layout : LAYOUTS[seed % LAYOUTS.length].id;
  const pick = HEADLINES[(seed >> 3) % HEADLINES.length];
  const ctaDefault = CTA_WORDS[(seed >> 5) % CTA_WORDS.length];

  // Only advertise services the store really sells (switched off services are hidden automatically)
  const control = siteInfo?.serviceControl || {};
  let services = (sf.services && sf.services.length ? sf.services : SERVICE_CATALOG.map((s) => s.id))
    .map((id) => SERVICE_CATALOG.find((s) => s.id === id))
    .filter((s) => s && (!s.control || control[s.control] !== false));
  if (!services.length) services = SERVICE_CATALOG;

  const defaultSections = { stats: layout !== 'minimal', preview: layout === 'modern' || layout === 'spotlight', steps: true, why: layout !== 'minimal', faq: true, about: !!sf.aboutText };
  const sections = { ...defaultSections, ...sf.sections };
  if (!sf.aboutText) sections.about = false;

  const defaultFaqs = [
    { q: 'How fast are transactions?', a: 'Transactions are processed and delivered instantly. Once you complete a purchase, the service is credited to the target number within seconds.' },
    { q: 'Which networks are supported?', a: 'We support all major networks including MTN, Airtel, GLO, and 9mobile for both data and airtime purchases.' },
    { q: 'How do I fund my wallet?', a: 'After registration you get a dedicated account number. Any transfer to it funds your wallet automatically within seconds.' },
    { q: `Are my payments secure with ${name}?`, a: 'Yes. Your data and payments are protected with bank-level encryption.' },
    { q: 'What happens if a transaction fails?', a: 'If a purchase fails, your wallet is refunded automatically.' },
  ];

  return {
    layout,
    name,
    heroTitle: fill(sf.heroTitle || pick.title, name),
    heroHighlight: fill(sf.heroTitle ? sf.heroHighlight : (sf.heroHighlight || pick.highlight), name),
    heroSubtitle: fill(sf.heroSubtitle || pick.sub, name),
    ctaText: fill(sf.ctaText || ctaDefault, name),
    heroImage: sf.heroImage,
    aboutTitle: sf.aboutTitle || `About ${name}`,
    aboutText: sf.aboutText,
    phone: sf.phone,
    address: sf.address,
    services,
    sections,
    stats: sf.stats.length ? sf.stats : DEFAULT_STATS,
    faqs: sf.faqs.length ? sf.faqs : defaultFaqs,
    seed,
  };
};

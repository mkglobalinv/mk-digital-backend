// Landing-page configuration for reseller storefronts.
// A reseller can customise everything in `branding.storefront`. Anything left empty is filled in automatically,
// and the look (layout, headline, button wording) is chosen from the store name so two stores never look identical.

export const LAYOUTS = [
  { id: 'modern', label: 'Modern', hint: 'Photo beside the headline' },
  { id: 'bold', label: 'Bold', hint: 'Full colour banner, big text' },
  { id: 'minimal', label: 'Minimal', hint: 'Clean, light and simple' },
  { id: 'spotlight', label: 'Spotlight', hint: 'App screen beside the headline' },
];

// Mirrors what the platform really sells (see the in-app Services page and Identity services).
export const SERVICE_CATALOG = [
  { id: 'data', icon: 'Wifi', title: 'Data Bundles', text: 'SME, CG and gifting data plans for every network at discounted rates.', control: 'data' },
  { id: 'airtime', icon: 'Smartphone', title: 'Instant Airtime', text: 'Top up any line in seconds, with fast delivery on every recharge.', control: 'airtime' },
  { id: 'epin', icon: 'Printer', title: 'Airtime PIN', text: 'Print recharge cards for any network - ready to use or to share.', control: 'airtime' },
  { id: 'electricity', icon: 'Lightbulb', title: 'Electricity Bills', text: 'Pay prepaid and postpaid electricity bills and get your token instantly.', control: 'electricity' },
  { id: 'cable', icon: 'Tv', title: 'Cable TV', text: 'Renew DStv, GOtv and StarTimes without delays.', control: 'cable' },
  { id: 'exam', icon: 'GraduationCap', title: 'Exam Pins', text: 'Buy WAEC, NECO and JAMB result-checking and registration pins.', control: null },
  { id: 'identity', icon: 'Fingerprint', title: 'NIN & BVN Services', text: 'Verify your NIN and BVN and request modifications from your phone.', control: null },
  { id: 'docs', icon: 'FileText', title: 'Legal Documents', text: 'Court affidavits and birth attestation letters, prepared and delivered online.', control: null },
  { id: 'wallet', icon: 'Wallet', title: 'Secure Wallet', text: 'Fund your account by bank transfer and pay for everything from one balance.', control: null },
];
const DEFAULT_SERVICE_IDS = ['data', 'airtime', 'epin', 'electricity', 'cable', 'exam', 'identity', 'docs'];

export const DEFAULT_STATS = [
  { value: '24/7', label: 'Always Available' },
  { value: 'Instant', label: 'Service Delivery' },
  { value: 'All', label: 'Major Networks' },
  { value: '100%', label: 'Secure Payments' },
];

const HEADLINES = [
  { title: 'Digital payments,', highlight: 'simplified.', sub: 'Buy data, airtime and pay bills instantly. Seamless, secure transactions without the wait.' },
  { title: 'Top up. Pay bills.', highlight: 'Done in seconds.', sub: 'Everything you recharge or pay for, in one simple place built for speed and low prices.' },
  { title: 'Cheap data.', highlight: 'Instant airtime.', sub: 'Stay connected for less. Fund your wallet once and buy anything in a few taps.' },
  { title: 'Recharge smarter with', highlight: '{name}.', sub: 'Affordable data, airtime, electricity and TV subscriptions delivered the moment you pay.' },
  { title: 'Pay bills without', highlight: 'the stress.', sub: 'Electricity, cable TV, data and airtime from your phone, any time of the day or night.' },
  { title: 'Your trusted place for', highlight: 'data & airtime.', sub: 'Reliable service, fair prices and friendly support from {name}.' },
  { title: 'All your recharge needs,', highlight: 'one wallet.', sub: 'Data, airtime, bills, exam pins and more - paid from a single balance.' },
  { title: 'Data that never', highlight: 'runs out on you.', sub: 'Affordable bundles for every network, delivered straight to your line.' },
  { title: 'Fast. Cheap.', highlight: 'Reliable.', sub: 'The easy way to buy data, airtime and pay your bills in Nigeria.' },
  { title: 'Stay connected with', highlight: '{name}.', sub: 'Instant top-ups and bill payments you can count on, day or night.' },
];
const CTA_WORDS = ['Create Account', 'Sign Up Now', 'Get Started', 'Register Free', 'Open Free Account'];

export const DEFAULT_SERVICES = DEFAULT_SERVICE_IDS;

export const hashString = (s) => {
  // FNV-1a followed by a murmur-style finaliser so every bit of the result is well mixed
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  h ^= h >>> 16; h = Math.imul(h, 2246822507);
  h ^= h >>> 13; h = Math.imul(h, 3266489909);
  h ^= h >>> 16;
  return h >>> 0;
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
    services: Array.isArray(r.services) ? r.services.filter((s) => SERVICE_CATALOG.some((c) => c.id === s)).slice(0, 9) : null,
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
  const pick = HEADLINES[(seed >>> 3) % HEADLINES.length];
  const look = {
    font: ['inter', 'poppins', 'jakarta', 'dmsans', 'manrope'][(seed >>> 7) % 5],
    radius: ['soft', 'round', 'sharp'][(seed >>> 11) % 3],
    pattern: ['blobs', 'dots', 'grid', 'clean'][(seed >>> 13) % 4],
    order: (seed >>> 17) % 2,
  };
  const ctaDefault = CTA_WORDS[(seed >>> 5) % CTA_WORDS.length];

  // Only advertise services the store really sells (switched off services are hidden automatically)
  const control = siteInfo?.serviceControl || {};
  let services = (sf.services && sf.services.length ? sf.services : DEFAULT_SERVICE_IDS)
    .map((id) => SERVICE_CATALOG.find((s) => s.id === id))
    .filter((s) => s && (!s.control || control[s.control] !== false));
  if (!services.length) services = SERVICE_CATALOG.filter((s) => DEFAULT_SERVICE_IDS.includes(s.id));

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
    look,
    seed,
  };
};

import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import {
  Wifi,
  Smartphone,
  Lightbulb,
  Tv,
  GraduationCap,
  Wallet,
  ArrowRight,
  Menu,
  X,
  Zap,
  ShieldCheck,
  TrendingDown,
  Clock,
  CreditCard,
  Headphones,
  Globe,
  Star,
  Activity,
  MessageCircle,
  Phone,
  MapPin,
  Mail,
  CheckCircle2,
  Printer,
  Fingerprint,
  FileText,
  Lock,
  KeyRound
} from 'lucide-react';
import { getSiteName, getSiteSupportEmail } from '../utils/whiteLabelHelper';
import vtuMockup from '../assets/vtu-app-mockup.png';
import resellerHeroSupport from '../assets/reseller-hero-support.jpg';
import './ResellerMarketingHome.css';
import './storefront/storefrontVariants.css';
import './storefront/storefrontPolish.css';
import { resolveStorefront } from './storefront/storefrontConfig';

const ICONS = { Wifi, Smartphone, Lightbulb, Tv, GraduationCap, Wallet, Printer, Fingerprint, FileText };

// Mirrors the main 9jasub.com marketing site's actual Hero.tsx trust-badge
// row (same 4 icons/positions), so reseller sites share its visual language
// instead of a one-off design.
const HERO_TRUST_BADGES = [
  { icon: ShieldCheck, line1: '100% Secure', line2: 'Transactions' },
  { icon: Zap, line1: 'Instant', line2: 'Delivery' },
  { icon: Star, line1: 'Trusted by', line2: 'Customers' },
  { icon: Headphones, line1: '24/7 Customer', line2: 'Support' },
];

// In preview mode (marketing-site "See Your Website" demo) these are the
// only elements that could otherwise trigger a real account action, so
// instead of navigating client-side, they break out of the iframe to the
// real signup flow on the main marketing site. Real reseller websites never
// pass previewMode, so this never changes their behavior.
const CTALink = ({ to, previewMode, className, children, onClick, style }) =>
  previewMode ? (
    <a href="https://9jasub.com/get-started" target="_top" rel="noopener noreferrer" className={className} onClick={onClick} style={style}>
      {children}
    </a>
  ) : (
    <Link to={to} className={className} onClick={onClick} style={style}>
      {children}
    </Link>
  );

const STAT_ICONS = [Activity, Clock, Zap, ShieldCheck];
const ORDERS = {
  modern: [
    ['trust', 'features', 'bills', 'preview', 'wallet', 'stats', 'steps', 'security', 'about', 'why', 'faq'],
    ['features', 'trust', 'preview', 'wallet', 'bills', 'steps', 'stats', 'why', 'about', 'security', 'faq'],
  ],
  bold: [
    ['trust', 'features', 'wallet', 'bills', 'steps', 'security', 'about', 'why', 'preview', 'faq'],
    ['features', 'steps', 'trust', 'bills', 'wallet', 'why', 'security', 'about', 'preview', 'faq'],
  ],
  minimal: [
    ['features', 'bills', 'steps', 'wallet', 'about', 'why', 'security', 'faq'],
    ['features', 'wallet', 'bills', 'why', 'steps', 'about', 'security', 'faq'],
  ],
  spotlight: [
    ['trust', 'preview', 'features', 'bills', 'wallet', 'security', 'steps', 'about', 'why', 'faq'],
    ['preview', 'features', 'trust', 'wallet', 'bills', 'steps', 'why', 'security', 'about', 'faq'],
  ],
};

// Extra detail shown on each service card (tag + supported providers + action word)
const SERVICE_META = {
  data: { tag: 'Best rates', nets: 'MTN · Airtel · Glo · 9mobile', act: 'Buy Data' },
  airtime: { tag: 'Instant top-up', nets: 'MTN · Airtel · Glo · 9mobile', act: 'Buy Airtime' },
  electricity: { tag: 'Instant tokens', nets: 'All prepaid & postpaid DisCos', act: 'Pay Electricity' },
  cable: { tag: 'Fast renewal', nets: 'DStv · GOtv · StarTimes', act: 'Renew TV' },
  exam: { tag: 'Instant PINs', nets: 'WAEC · NECO · JAMB', act: 'Buy Exam Pins' },
  epin: { tag: 'Recharge printing', nets: 'MTN · Airtel · Glo · 9mobile', act: 'Print PINs' },
  identity: { tag: 'Verification', nets: 'NIN · BVN', act: 'Get Started' },
  docs: { tag: 'Documents', nets: 'Court affidavit · Birth attestation', act: 'Get Started' },
  wallet: { tag: 'Bank transfer', nets: 'Funds reflect automatically', act: 'Fund Wallet' },
};

const ResellerMarketingHome = ({ siteInfo, previewMode = false }) => {
  const [isScrolled, setIsScrolled] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const siteName = getSiteName(siteInfo);
  const logoUrl = siteInfo?.branding?.logo || null;
  const primaryColor = siteInfo?.branding?.primaryColor || '#6366f1';
  const supportEmail = getSiteSupportEmail(siteInfo);
  const cfg = resolveStorefront({ ...siteInfo, branding: { ...(siteInfo?.branding || {}), siteName } });
  const layout = cfg.layout;
  const heroPhoto = cfg.heroImage || resellerHeroSupport;

  useEffect(() => {
    const handleScroll = () => setIsScrolled(window.scrollY > 20);
    window.addEventListener('scroll', handleScroll);
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  // Gentle scroll-reveal for sections below the first screen.
  useEffect(() => {
    if (typeof IntersectionObserver === 'undefined') return undefined;
    const els = Array.from(document.querySelectorAll('.saas-container > section:not(.saas-hero)'));
    const io = new IntersectionObserver((entries) => {
      entries.forEach((e) => { if (e.isIntersecting) { e.target.classList.add('sf-in'); io.unobserve(e.target); } });
    }, { threshold: 0.08 });
    els.forEach((el) => { el.classList.add('sf-reveal'); io.observe(el); });
    return () => io.disconnect();
  }, [layout]);

  const closeMobileMenu = () => setMobileMenuOpen(false);
  const show = (k) => cfg.sections[k] !== false;
  const navItems = [
    ['services', 'Services'], ['features', 'Features'],
    ...(show('why') ? [['why-us', 'Why Us']] : []),
    ...(show('faq') ? [['faq', 'FAQ']] : []),
  ];

  const trustRow = (
    <div className="saas-hero-trust-row animate-fade-in-up delay-300">
      {HERO_TRUST_BADGES.map(({ icon: Icon, line1, line2 }, idx) => (
        <div className="saas-hero-trust-item" key={idx}>
          <Icon size={20} />
          <p>{line1}<br />{line2}</p>
        </div>
      ))}
    </div>
  );

  const heroActions = (
    <div className="saas-hero-actions animate-fade-in-up delay-300">
      <CTALink to="/signup" previewMode={previewMode} className="saas-btn-primary saas-btn-large">
        {cfg.ctaText} <ArrowRight size={18} />
      </CTALink>
      <CTALink to="/login" previewMode={previewMode} className="saas-btn-secondary saas-btn-large">
        Login
      </CTALink>
    </div>
  );

  const heroText = (
    <>
      {layout === 'minimal' && (
        <div className="sf-minimal-badge animate-fade-in-up">
          {logoUrl ? <img src={logoUrl} alt={siteName} /> : <span>{siteName.charAt(0).toUpperCase()}</span>}
        </div>
      )}
      <h1 className="saas-hero-title animate-fade-in-up delay-100">
        {cfg.heroTitle} <br className="hidden-mobile" />
        <span className="saas-gradient-text">{cfg.heroHighlight}</span>
      </h1>
      <p className="saas-hero-subtitle animate-fade-in-up delay-200">{cfg.heroSubtitle}</p>
      {heroActions}
    </>
  );

  const hero = (
    <section className={`saas-hero ${layout === 'modern' || layout === 'spotlight' ? 'saas-hero-split' : 'sf-hero-centered'}`}>
      <div className="saas-hero-bg-gradient"></div>
      <div className="saas-hero-bg-glow"></div>
      <div className="saas-hero-content">
        {heroText}
        {layout === 'minimal' ? (
          <div className="sf-chip-row animate-fade-in-up delay-300">
            {cfg.services.map((s) => { const Icon = ICONS[s.icon]; return <span className="sf-chip" key={s.id}><Icon size={16} /> {s.title}</span>; })}
          </div>
        ) : trustRow}
      </div>
      {layout === 'modern' && (
        <div className="saas-hero-visual animate-fade-in-up delay-300">
          <img src={heroPhoto} alt={siteName} className="saas-hero-photo" loading="lazy" />
        </div>
      )}
      {layout === 'spotlight' && (
        <div className="saas-hero-visual sf-spotlight-visual animate-fade-in-up delay-300">
          <div className="sf-spotlight-glow"></div>
          {cfg.heroImage
            ? <img src={cfg.heroImage} alt={siteName} className="saas-hero-photo" loading="lazy" />
            : <img src={vtuMockup} alt={`${siteName} app`} className="sf-phone-img" loading="lazy" />}
        </div>
      )}
    </section>
  );

  const sectionNodes = {
    stats: show('stats') && (
      <section id="services" className="saas-stats" key="stats">
        <div className="saas-stats-grid">
          {cfg.stats.map(({ value, label }, idx) => {
            const Icon = STAT_ICONS[idx % STAT_ICONS.length];
            return (
              <div className="saas-stat-card" key={idx}>
                <div className="saas-stat-icon"><Icon size={22} /></div>
                <h3>{value}</h3>
                <p>{label}</p>
              </div>
            );
          })}
        </div>
        <div className="saas-trust-networks">
          <span className="saas-network-badge">MTN</span>
          <span className="saas-network-badge">AIRTEL</span>
          <span className="saas-network-badge">GLO</span>
          <span className="saas-network-badge">9MOBILE</span>
          <span className="saas-network-badge">DSTV</span>
        </div>
      </section>
    ),
    features: (
      <section id="features" className="saas-section" key="features">
        <div className="saas-section-header">
          <span className="sf-eyebrow">What you can buy</span>
          <h2 className="saas-section-title">{layout === 'minimal' ? `What you can do with ${siteName}` : 'Complete digital services at your fingertips'}</h2>
          <p className="saas-section-subtitle">Data, airtime and everyday bills - paid from one wallet and delivered in seconds.</p>
        </div>
        <div className="sf-svc-grid">
          {cfg.services.map((s2) => {
            const Icon = ICONS[s2.icon]; const m = SERVICE_META[s2.id] || {};
            return (
              <CTALink to="/signup" previewMode={previewMode} className="sf-svc-card" key={s2.id}>
                <div className="sf-svc-top"><span className="sf-svc-ico"><Icon size={22} /></span>{m.tag && <span className="sf-svc-tag">{m.tag}</span>}</div>
                <h3>{s2.title}</h3>
                <p>{s2.text}</p>
                {m.nets && <div className="sf-svc-nets">{m.nets}</div>}
                <span className="sf-svc-act">{m.act || 'Get started'} <ArrowRight size={14} /></span>
              </CTALink>
            );
          })}
        </div>
      </section>
    ),
    trust: (
      <section className="saas-section sf-trust3" key="trust">
        <div className="sf-trust3-grid">
          <div className="sf-trust3-card"><span className="sf-trust3-ico"><Zap size={20} /></span><div><h3>Automated instant delivery</h3><p>Orders are processed by the system the moment you pay - no waiting for a person.</p></div></div>
          <div className="sf-trust3-card"><span className="sf-trust3-ico"><ShieldCheck size={20} /></span><div><h3>Safe, secure payments</h3><p>Your wallet is protected by your own password and transaction PIN.</p></div></div>
          <div className="sf-trust3-card"><span className="sf-trust3-ico"><Headphones size={20} /></span><div><h3>Real customer support</h3><p>Questions about an order? Reach the support team any time through your account.</p></div></div>
        </div>
      </section>
    ),
    bills: show('features') && (
      <section className="saas-section sf-row" key="bills">
        <div className="sf-row-inner">
          <div className="sf-row-panel sf-row-panel-tiles">
            {cfg.services.slice(0, 6).map((s2) => { const Icon = ICONS[s2.icon]; return <div className="sf-mini-tile" key={s2.id}><Icon size={22} /><span>{s2.title}</span></div>; })}
          </div>
          <div className="sf-row-text">
            <span className="sf-eyebrow">Everyday essentials</span>
            <h2>Pay all your bills in one place</h2>
            <p>Stop switching between apps and shops. Top up, subscribe and pay from a single wallet, any time of the day.</p>
            <ul className="sf-checks">
              <li><CheckCircle2 size={18} /> All major networks and providers supported</li>
              <li><CheckCircle2 size={18} /> Instant confirmation and receipt for every order</li>
              <li><CheckCircle2 size={18} /> Full transaction history in your account</li>
            </ul>
            <CTALink to="/signup" previewMode={previewMode} className="saas-btn-primary">{cfg.ctaText} <ArrowRight size={16} /></CTALink>
          </div>
        </div>
      </section>
    ),
    wallet: show('features') && (
      <section className="saas-section sf-row sf-row-rev" key="wallet">
        <div className="sf-row-inner">
          <div className="sf-row-panel sf-row-panel-wallet">
            <div className="sf-acct">
              <div className="sf-acct-label">Your dedicated account</div>
              <div className="sf-acct-num">•••• ••• •••</div>
              <div className="sf-acct-name">{siteName} wallet</div>
              <div className="sf-acct-ok"><CheckCircle2 size={16} /> Credited automatically after transfer</div>
            </div>
          </div>
          <div className="sf-row-text">
            <span className="sf-eyebrow">Wallet funding</span>
            <h2>Fund your wallet by simple bank transfer</h2>
            <p>Get your own account number when you sign up. Send money from any bank app and your wallet is credited automatically - no receipts to upload.</p>
            <ul className="sf-checks">
              <li><CheckCircle2 size={18} /> Works with any Nigerian bank</li>
              <li><CheckCircle2 size={18} /> Credited automatically, day or night</li>
              <li><CheckCircle2 size={18} /> Use your balance for any service</li>
            </ul>
            <CTALink to="/signup" previewMode={previewMode} className="saas-btn-primary">Get my account number <ArrowRight size={16} /></CTALink>
          </div>
        </div>
      </section>
    ),
    security: show('why') && (
      <section className="sf-security" key="security">
        <div className="sf-security-inner">
          <h2>Your security is our priority</h2>
          <p>Built so you can pay with confidence.</p>
          <div className="sf-security-grid">
            <div><Lock size={26} /><h4>Encrypted connection</h4><span>Every page runs over HTTPS</span></div>
            <div><KeyRound size={26} /><h4>Transaction PIN</h4><span>Your own PIN approves each payment</span></div>
            <div><Mail size={26} /><h4>Verified accounts</h4><span>Email confirmation for new accounts</span></div>
            <div><Clock size={26} /><h4>Instant receipts</h4><span>A record of every transaction</span></div>
          </div>
        </div>
      </section>
    ),
    about: show('about') && cfg.aboutText && (
      <section id="about" className="saas-section sf-about" key="about">
        <div className="sf-about-card">
          <h2 className="saas-section-title">{cfg.aboutTitle}</h2>
          <p>{cfg.aboutText}</p>
        </div>
      </section>
    ),
    preview: show('preview') && (
      <section className="saas-preview-section" key="preview">
        <div className="saas-preview-bg"></div>
        <div className="saas-section-header" style={{ marginBottom: '40px', position: 'relative', zIndex: 2 }}>
          <h2 className="saas-section-title">Designed for speed</h2>
          <p className="saas-section-subtitle">Enjoy a clean, intuitive dashboard that makes managing your transactions incredibly simple.</p>
        </div>
        <div className="saas-preview-wrapper">
          <div className="saas-device-frame">
            <img src={vtuMockup} alt="Platform Dashboard" className="saas-preview-img" loading="lazy" />
          </div>
          <div className="sf-float sf-float-a"><CheckCircle2 size={16} /> Data purchase successful</div>
          <div className="sf-float sf-float-b"><Wallet size={16} /> Wallet funded instantly</div>
        </div>
      </section>
    ),
    steps: show('steps') && (
      <section className="saas-section" key="steps">
        <div className="saas-section-header">
          <h2 className="saas-section-title">How it works</h2>
          <p className="saas-section-subtitle">Get started in three simple steps. No complicated setups required.</p>
        </div>
        <div className="saas-steps">
          <div className="saas-steps-line"></div>
          <div className="saas-step-item"><div className="saas-step-number">1</div><h3>Create Account</h3><p>Sign up in seconds. It's completely free and highly secure.</p></div>
          <div className="saas-step-item"><div className="saas-step-number">2</div><h3>Fund Wallet</h3><p>Transfer to your dedicated automated account number instantly.</p></div>
          <div className="saas-step-item"><div className="saas-step-number">3</div><h3>Transact</h3><p>Buy data or pay bills at affordable rates and get instant value.</p></div>
        </div>
      </section>
    ),
    why: show('why') && (
      <section id="why-us" className="saas-section saas-benefits-section" key="why">
        <div className="saas-section-header">
          <h2 className="saas-section-title">Why customers choose {siteName}</h2>
          <p className="saas-section-subtitle">Experience the next generation of digital payments, built entirely around your needs.</p>
        </div>
        <div className="saas-benefits-grid">
          {[
            [TrendingDown, 'Save More', 'Enjoy highly competitive and affordable rates on all network data plans and VTU services.'],
            [Zap, 'Fast Delivery', 'Say goodbye to pending transactions. Get instant value delivery guaranteed.'],
            [ShieldCheck, 'Secure Payments', 'Your transactions are protected by industry-leading encryption and bank-level security.'],
            [Clock, '24/7 Availability', 'Our platform never sleeps. Recharge or pay bills any time of the day or night.'],
            [CreditCard, 'Simple Wallet Funding', 'Get a personalized bank account for instant and automatic wallet top-ups.'],
            [Headphones, 'Excellent Support', 'Our dedicated support team is always on standby to resolve any issues promptly.'],
          ].map(([Icon, title, text]) => (
            <div className="saas-benefit-card" key={title}>
              <Icon size={28} className="saas-benefit-icon" />
              <div className="saas-benefit-content"><h3>{title}</h3><p>{text}</p></div>
            </div>
          ))}
        </div>
      </section>
    ),
    faq: show('faq') && (
      <section id="faq" className="saas-section" key="faq">
        <div className="saas-section-header">
          <h2 className="saas-section-title">Frequently asked questions</h2>
          <p className="saas-section-subtitle">Got questions? We've got answers.</p>
        </div>
        <div className="saas-faq">
          {cfg.faqs.map((f, i) => (
            <div className="saas-faq-item" key={i}>
              <h4 className="saas-faq-q">{f.q}</h4>
              <p className="saas-faq-a">{f.a}</p>
            </div>
          ))}
        </div>
      </section>
    ),
  };

  return (
    <div className={`saas-container sf-layout-${layout} sf-font-${cfg.look.font} sf-rad-${cfg.look.radius} sf-pat-${cfg.look.pattern}`} style={{ '--theme-primary': primaryColor }}>

      {/* HEADER */}
      <header className={`saas-header ${isScrolled ? 'saas-scrolled' : ''}`}>
        <div className="saas-header-inner">
          <Link to="/" className="saas-logo-area">
            {logoUrl ? (
               <img src={logoUrl} alt={siteName} className="saas-logo-img" loading="lazy" />
            ) : (
              <div className="saas-logo-fallback">{siteName.charAt(0).toUpperCase()}</div>
            )}
            <span className="saas-site-name">{siteName}</span>
          </Link>

          <nav className="saas-nav-desktop">
            {navItems.map(([id, label]) => <a key={id} href={`#${id}`}>{label}</a>)}
          </nav>

          <div className="saas-cta-group">
            <CTALink to="/login" previewMode={previewMode} className="saas-btn-outline">Sign In</CTALink>
            <CTALink to="/signup" previewMode={previewMode} className="saas-btn-primary">Get Started</CTALink>
          </div>

          <button className="saas-mobile-toggle" onClick={() => setMobileMenuOpen(!mobileMenuOpen)}>
            {mobileMenuOpen ? <X size={24} /> : <Menu size={24} />}
          </button>
        </div>
      </header>

      {/* MOBILE MENU */}
      <div className={`saas-mobile-menu ${mobileMenuOpen ? 'saas-menu-open' : ''}`}>
        <div className="saas-mobile-nav">
          {navItems.map(([id, label]) => <a key={id} href={`#${id}`} onClick={closeMobileMenu}>{label}</a>)}
        </div>
        <div className="saas-mobile-cta">
          <CTALink to="/login" previewMode={previewMode} onClick={closeMobileMenu} className="saas-btn-outline">Sign In</CTALink>
          <CTALink to="/signup" previewMode={previewMode} onClick={closeMobileMenu} className="saas-btn-primary">{cfg.ctaText}</CTALink>
        </div>
      </div>

      {hero}

      {/* QUICK SERVICES: what a visitor can buy, straight away */}
      <section className="sf-quick" aria-label="Services">
        <div className="sf-quick-inner">
          <div className="sf-quick-grid">
            {cfg.services.slice(0, 6).map((s2) => { const Icon = ICONS[s2.icon]; return (
              <CTALink key={s2.id} to="/signup" previewMode={previewMode} className="sf-quick-tile">
                <span className="sf-quick-ico"><Icon size={22} /></span>
                <span className="sf-quick-name">{s2.title}</span>
              </CTALink>
            ); })}
          </div>
          <div className="sf-networks">
            <span className="sf-networks-label">Works on all networks</span>
            <span className="sf-net sf-net-mtn">MTN</span>
            <span className="sf-net sf-net-airtel">Airtel</span>
            <span className="sf-net sf-net-glo">Glo</span>
            <span className="sf-net sf-net-9m">9mobile</span>
          </div>
        </div>
      </section>

      {ORDERS[layout][cfg.look.order % 2].map((k) => sectionNodes[k] || null)}

      {/* FINAL CTA */}
      <section className="saas-cta">
        <div className="saas-cta-glow"></div>
        <h2>Ready to get started with {siteName}?</h2>
        <p>Create your free account in seconds and start enjoying fast, reliable and secure digital transactions.</p>
        <CTALink to="/signup" previewMode={previewMode} className="saas-btn-secondary saas-btn-large" style={{ color: 'var(--theme-primary)' }}>
          {cfg.ctaText}
        </CTALink>
      </section>


      {/* MOBILE ACTION BAR */}
      <div className="sf-mbar">
        <CTALink to="/login" previewMode={previewMode} className="sf-mbar-in">Login</CTALink>
        <CTALink to="/signup" previewMode={previewMode} className="sf-mbar-up">{cfg.ctaText}</CTALink>
      </div>

      {/* FOOTER */}
      <footer className="saas-footer">
        <div className="saas-footer-inner">
          <div className="saas-footer-top">
            <div className="saas-footer-brand">
              {logoUrl ? (
                <img src={logoUrl} alt={siteName} className="saas-footer-logo" loading="lazy" />
              ) : (
                <span className="saas-footer-logo-text">{siteName}</span>
              )}
              <p className="saas-footer-desc">
                {siteInfo?.branding?.footerText || `${siteName} - affordable data, airtime and bill payments, delivered instantly.`}
              </p>
            </div>

            <div className="saas-footer-col">
              <h4>Quick Links</h4>
              {navItems.map(([id, label]) => <a key={id} href={`#${id}`}>{label}</a>)}
            </div>

            <div className="saas-footer-col">
              <h4>Contact</h4>
              {supportEmail && <a href={`mailto:${supportEmail}`}><Mail size={14} /> {supportEmail}</a>}
              {cfg.phone && <a href={`tel:${cfg.phone.replace(/[^\d+]/g, '')}`}><Phone size={14} /> {cfg.phone}</a>}
              {cfg.address && <span className="sf-footer-line"><MapPin size={14} /> {cfg.address}</span>}
              <a href="/privacy-policy">Privacy Policy</a>
            </div>
          </div>

          <div className="saas-footer-bottom">
            <span>&copy; {new Date().getFullYear()} {siteName}. All rights reserved.</span>
            <div className="saas-footer-legal"></div>
          </div>
        </div>
      </footer>
    </div>
  );
};

export default ResellerMarketingHome;

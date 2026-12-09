import React, { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Calendar, Globe, MapPin, Menu, MessageCircle, X } from 'lucide-react';
import { useSite } from '../context/SiteContext';
import { BrandLogo } from './BrandLogo';
import { PWAInstallButton } from './PWAControls';

export const Header: React.FC = () => {
  const { lang, setLang, t, data, buildWhatsappLink, openPrivateQuoteModal } = useSite();
  const [mobileOpen, setMobileOpen] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();
  const settings = data?.settings;
  const headerNav = data?.headerNav;
  const showTopBar = headerNav ? headerNav.showTopBar : true;
  const showLangSwitcher = headerNav ? headerNav.showLanguageSwitcher : true;
  const navLinks =
    headerNav && headerNav.links.length > 0
      ? [...headerNav.links]
          .filter((l) => l.isVisible)
          .sort((a, b) => a.sortOrder - b.sortOrder)
      : [
          { id: 'f-trips', labelFr: t.nav.trips, labelAr: t.nav.trips, href: '/sejours', isVisible: true, sortOrder: 1 },
          { id: 'f-why', labelFr: t.nav.whyUs, labelAr: t.nav.whyUs, href: '#pourquoi-nous', isVisible: true, sortOrder: 2 },
          { id: 'f-team', labelFr: t.nav.about, labelAr: t.nav.about, href: '#equipe', isVisible: true, sortOrder: 3 },
          { id: 'f-faq', labelFr: t.nav.faq, labelAr: t.nav.faq, href: '#faq', isVisible: true, sortOrder: 4 },
          { id: 'f-private', labelFr: t.nav.privateQuote, labelAr: t.nav.privateQuote, href: '/devis-prive', isVisible: true, sortOrder: 5 },
        ];

  const handleAnchorNav = (hash: string) => {
    setMobileOpen(false);
    if (location.pathname !== '/') {
      navigate(`/${hash}`);
      return;
    }
    const id = hash.replace('#', '');
    const target = document.getElementById(id);
    if (target) {
      target.scrollIntoView({ behavior: 'smooth' });
    }
  };

  return (
    <header className="sticky top-0 z-40 bg-white md:bg-white/95 md:backdrop-blur border-b border-slate-200/80">
      {/* Configurable Top Info Bar (Desktop only to honor mobile <=15% sticky height cap) */}
      {settings && showTopBar && (
        <div className="hidden lg:block bg-slate-50 border-b border-slate-200/70">
          <div className="max-w-7xl mx-auto px-6 h-9 flex items-center justify-between text-xs text-slate-600">
            <div className="flex items-center gap-6">
              <span className="inline-flex items-center gap-1.5">
                <Calendar className="w-3.5 h-3.5 text-[#2D73A5]" aria-hidden="true" />
                {lang === 'ar' ? settings.topBarDepartureAr : settings.topBarDepartureFr}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <MapPin className="w-3.5 h-3.5 text-[#2D73A5]" aria-hidden="true" />
                {lang === 'ar' ? settings.topBarDestinationsAr : settings.topBarDestinationsFr}
              </span>
            </div>
            <div className="flex items-center gap-2 tabular-nums" dir="ltr">
              <MessageCircle className="w-3.5 h-3.5 text-[#119C63]" aria-hidden="true" />
              <span className="text-slate-500">{t.topBar.whatsappLabel} :</span>
              <a
                href={buildWhatsappLink(undefined, 'primary')}
                target="_blank"
                rel="noopener noreferrer"
                className="font-semibold text-slate-800 hover:text-[#119C63] transition-colors"
              >
                {settings.primaryWhatsapp}
              </a>
              {settings.secondaryWhatsapp && (
                <>
                  <span className="text-slate-300">/</span>
                  <a
                    href={buildWhatsappLink(undefined, 'secondary')}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="font-semibold text-slate-800 hover:text-[#119C63] transition-colors"
                  >
                    {settings.secondaryWhatsapp}
                  </a>
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Main 3-Zone Navigation Bar */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 h-14 md:h-16 flex items-center justify-between gap-4 md:gap-6">
        {/* Zone 1: Brand Wordmark */}
        <Link
          to="/"
          onClick={() => setMobileOpen(false)}
          className="inline-flex items-center shrink-0 focus-visible:rounded-lg"
          aria-label="Smart Orga — Accueil"
        >
          <BrandLogo logoUrl={settings?.logoUrl} companyName={settings?.companyName} className="h-8 md:h-9" />
        </Link>

        {/* Zone 2: Clean Single-Line Nav Links */}
        <nav
          aria-label="Navigation principale"
          className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-600"
        >
          {navLinks.map((item) => {
            const label = lang === 'ar' ? item.labelAr : item.labelFr;
            if (item.href.startsWith('#')) {
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleAnchorNav(item.href)}
                  className="hover:text-[#2D73A5] transition-colors whitespace-nowrap shrink-0 py-1 cursor-pointer"
                >
                  {label}
                </button>
              );
            }
            if (item.href === '/devis-prive') {
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={openPrivateQuoteModal}
                  className="hover:text-[#2D73A5] transition-colors whitespace-nowrap shrink-0 py-1 cursor-pointer"
                >
                  {label}
                </button>
              );
            }
            return (
              <Link
                key={item.id}
                to={item.href}
                className="hover:text-[#2D73A5] transition-colors whitespace-nowrap shrink-0 py-1"
              >
                {label}
              </Link>
            );
          })}
        </nav>

        {/* Zone 3: Language Selector + Mobile Menu Toggle */}
        <div className="flex items-center gap-2 md:gap-2.5 shrink-0">
          {showLangSwitcher && (
            <div
              className="inline-flex items-center rounded-lg border border-slate-200 bg-white md:bg-slate-50 p-0.5"
              role="group"
              aria-label="Langue"
            >
              <button
                type="button"
                onClick={() => setLang('fr')}
                aria-pressed={lang === 'fr'}
                className={`px-2 md:px-2.5 py-1 md:py-1.5 text-[11px] md:text-xs font-semibold rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                  lang === 'fr'
                    ? 'bg-slate-100 md:bg-white text-slate-900 shadow-2xs md:shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                FR
              </button>
              <button
                type="button"
                onClick={() => setLang('ar')}
                aria-pressed={lang === 'ar'}
                className={`px-2 md:px-2.5 py-1 md:py-1.5 text-[11px] md:text-xs font-semibold rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                  lang === 'ar'
                    ? 'bg-slate-100 md:bg-white text-slate-900 shadow-2xs md:shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                العربية
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            aria-expanded={mobileOpen}
            aria-label={mobileOpen ? t.nav.close : t.nav.menu}
            className="md:hidden inline-flex items-center justify-center w-10 h-10 rounded-lg text-slate-800 hover:bg-slate-50 active:bg-slate-100 transition-colors cursor-pointer"
          >
            {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {/* Mobile Navigation Drawer */}
      {mobileOpen && (
        <div className="md:hidden border-t border-slate-200 bg-white px-4 py-4 space-y-1 shadow-lg">
          {navLinks.map((item) => {
            const label = lang === 'ar' ? item.labelAr : item.labelFr;
            if (item.href.startsWith('#')) {
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleAnchorNav(item.href)}
                  className="w-full text-start rounded-lg px-3 py-3 text-base font-medium text-slate-800 hover:bg-slate-50"
                >
                  {label}
                </button>
              );
            }
            if (item.href === '/devis-prive') {
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setMobileOpen(false);
                    openPrivateQuoteModal();
                  }}
                  className="w-full text-start rounded-lg px-3 py-3 text-base font-medium text-slate-800 hover:bg-slate-50 cursor-pointer"
                >
                  {label}
                </button>
              );
            }
            return (
              <Link
                key={item.id}
                to={item.href}
                onClick={() => setMobileOpen(false)}
                className="block rounded-lg px-3 py-3 text-base font-medium text-slate-800 hover:bg-slate-50"
              >
                {label}
              </Link>
            );
          })}

          <div className="pt-3 mt-2 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3">
            <a
              href={buildWhatsappLink()}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 rounded-lg bg-[#119C63] px-4 py-2.5 text-sm font-semibold text-white"
            >
              <MessageCircle className="w-4 h-4" />
              <span>WhatsApp</span>
            </a>
            <div className="flex items-center gap-2">
              <Globe className="w-4 h-4 text-slate-400" aria-hidden="true" />
              <PWAInstallButton />
            </div>
          </div>
        </div>
      )}
    </header>
  );
};

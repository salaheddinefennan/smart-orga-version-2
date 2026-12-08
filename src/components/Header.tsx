import React, { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Calendar, Globe, MapPin, Menu, MessageCircle, X } from 'lucide-react';
import { useSite } from '../context/SiteContext';
import { BrandLogo } from './BrandLogo';
import { PWAInstallButton } from './PWAControls';

export const Header: React.FC = () => {
  const { lang, setLang, t, data, buildWhatsappLink } = useSite();
  const [mobileOpen, setMobileOpen] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();
  const settings = data?.settings;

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
    <header className="sticky top-0 z-40 bg-white/95 backdrop-blur border-b border-slate-200/80">
      {/* Configurable Top Info Bar (Desktop only to honor mobile <=15% sticky height cap) */}
      {settings && (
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
      <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-6">
        {/* Zone 1: Brand Wordmark */}
        <Link
          to="/"
          onClick={() => setMobileOpen(false)}
          className="inline-flex items-center shrink-0 focus-visible:rounded-lg"
          aria-label="Smart Orga — Accueil"
        >
          <BrandLogo logoUrl={settings?.logoUrl} companyName={settings?.companyName} className="h-9" />
        </Link>

        {/* Zone 2: Clean Single-Line Nav Links */}
        <nav
          aria-label="Navigation principale"
          className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-600"
        >
          <Link
            to="/sejours"
            className="hover:text-[#2D73A5] transition-colors whitespace-nowrap shrink-0 py-1"
          >
            {t.nav.trips}
          </Link>
          <button
            type="button"
            onClick={() => handleAnchorNav('#pourquoi-nous')}
            className="hover:text-[#2D73A5] transition-colors whitespace-nowrap shrink-0 py-1 cursor-pointer"
          >
            {t.nav.whyUs}
          </button>
          <button
            type="button"
            onClick={() => handleAnchorNav('#equipe')}
            className="hover:text-[#2D73A5] transition-colors whitespace-nowrap shrink-0 py-1 cursor-pointer"
          >
            {t.nav.about}
          </button>
          <button
            type="button"
            onClick={() => handleAnchorNav('#faq')}
            className="hover:text-[#2D73A5] transition-colors whitespace-nowrap shrink-0 py-1 cursor-pointer"
          >
            {t.nav.faq}
          </button>
          <Link
            to="/devis-prive"
            className="hover:text-[#2D73A5] transition-colors whitespace-nowrap shrink-0 py-1"
          >
            {t.nav.privateQuote}
          </Link>
        </nav>

        {/* Zone 3: Language Selector + Mobile Menu Toggle */}
        <div className="flex items-center gap-2.5 shrink-0">
          <div
            className="inline-flex items-center rounded-lg border border-slate-200 bg-slate-50 p-0.5"
            role="group"
            aria-label="Langue"
          >
            <button
              type="button"
              onClick={() => setLang('fr')}
              aria-pressed={lang === 'fr'}
              className={`px-2.5 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                lang === 'fr'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              FR
            </button>
            <button
              type="button"
              onClick={() => setLang('ar')}
              aria-pressed={lang === 'ar'}
              className={`px-2.5 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                lang === 'ar'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              العربية
            </button>
          </div>

          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            aria-expanded={mobileOpen}
            aria-label={mobileOpen ? t.nav.close : t.nav.menu}
            className="md:hidden inline-flex items-center justify-center w-11 h-11 rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50"
          >
            {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {/* Mobile Navigation Drawer */}
      {mobileOpen && (
        <div className="md:hidden border-t border-slate-200 bg-white px-4 py-4 space-y-1 shadow-lg">
          <Link
            to="/sejours"
            onClick={() => setMobileOpen(false)}
            className="block rounded-lg px-3 py-3 text-base font-medium text-slate-800 hover:bg-slate-50"
          >
            {t.nav.trips}
          </Link>
          <button
            type="button"
            onClick={() => handleAnchorNav('#pourquoi-nous')}
            className="w-full text-start rounded-lg px-3 py-3 text-base font-medium text-slate-800 hover:bg-slate-50"
          >
            {t.nav.whyUs}
          </button>
          <button
            type="button"
            onClick={() => handleAnchorNav('#equipe')}
            className="w-full text-start rounded-lg px-3 py-3 text-base font-medium text-slate-800 hover:bg-slate-50"
          >
            {t.nav.about}
          </button>
          <button
            type="button"
            onClick={() => handleAnchorNav('#faq')}
            className="w-full text-start rounded-lg px-3 py-3 text-base font-medium text-slate-800 hover:bg-slate-50"
          >
            {t.nav.faq}
          </button>
          <Link
            to="/devis-prive"
            onClick={() => setMobileOpen(false)}
            className="block rounded-lg px-3 py-3 text-base font-medium text-slate-800 hover:bg-slate-50"
          >
            {t.nav.privateQuote}
          </Link>
          <Link
            to="/contact"
            onClick={() => setMobileOpen(false)}
            className="block rounded-lg px-3 py-3 text-base font-medium text-slate-800 hover:bg-slate-50"
          >
            {t.nav.contact}
          </Link>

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

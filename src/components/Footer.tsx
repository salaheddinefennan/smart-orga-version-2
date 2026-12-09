import React from 'react';
import { Link } from 'react-router-dom';
import { Instagram, Lock, Mail, MapPin, MessageCircle } from 'lucide-react';
import { useSite } from '../context/SiteContext';
import { DEFAULT_REGIONS } from '../lib/tripScheduling';
import { BrandLogo } from './BrandLogo';
import { PWAInstallButton } from './PWAControls';

export const Footer: React.FC = () => {
  const { lang, t, data, buildWhatsappLink, openPrivateQuoteModal } = useSite();
  const settings = data?.settings;
  const regions = (
    data?.regions && data.regions.length > 0 ? data.regions : DEFAULT_REGIONS
  ).slice(0, 6);

  return (
    <footer className="bg-slate-950 text-slate-300 border-t border-slate-800">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-14">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-10">
          {/* Column 1: Brand & Description */}
          <div className="space-y-4">
            <div className="inline-block bg-white px-3 py-1.5 rounded-xl">
              <BrandLogo
                logoUrl={settings?.logoUrl}
                companyName={settings?.companyName}
                className="h-8"
              />
            </div>
            <p className="text-sm text-slate-400 leading-relaxed">
              {lang === 'ar' ? settings?.footerDescriptionAr : settings?.footerDescriptionFr}
            </p>
            <div className="flex flex-wrap items-center gap-3 pt-1">
              {settings?.instagramUrl && (
                <a
                  href={settings.instagramUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-800 bg-slate-900 px-3 py-2 text-xs font-medium text-slate-200 hover:border-slate-700 hover:text-white transition-colors"
                >
                  <Instagram className="w-4 h-4" aria-hidden="true" />
                  <span>@smart_orga</span>
                </a>
              )}
              <PWAInstallButton />
            </div>
          </div>

          {/* Column 2: Navigation */}
          <div>
            <h3 className="text-sm font-semibold text-white mb-4">{t.footer.navigation}</h3>
            <ul className="space-y-2.5 text-sm">
              <li>
                <Link to="/sejours" className="hover:text-white transition-colors">
                  {t.nav.trips}
                </Link>
              </li>
              <li>
                <button
                  type="button"
                  onClick={openPrivateQuoteModal}
                  className="hover:text-white transition-colors cursor-pointer text-start"
                >
                  {t.nav.privateQuote}
                </button>
              </li>
              <li>
                <Link to="/a-propos" className="hover:text-white transition-colors">
                  {t.footer.about}
                </Link>
              </li>
              <li>
                <Link to="/contact" className="hover:text-white transition-colors">
                  {t.nav.contact}
                </Link>
              </li>
              <li>
                <Link
                  to="/admin"
                  className="inline-flex items-center gap-1.5 text-slate-400 hover:text-white transition-colors"
                >
                  <Lock className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{t.nav.admin}</span>
                </Link>
              </li>
            </ul>
          </div>

          {/* Column 3: Regions */}
          <div>
            <h3 className="text-sm font-semibold text-white mb-4">{t.footer.destinations}</h3>
            <ul className="space-y-2.5 text-sm">
              {regions.map((reg) => (
                <li key={reg.id}>
                  <Link
                    to={`/sejours?region=${encodeURIComponent(reg.key)}`}
                    className="hover:text-white transition-colors"
                  >
                    {lang === 'ar' ? reg.nameAr : reg.nameFr}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          {/* Column 4: Contact & WhatsApp */}
          <div>
            <h3 className="text-sm font-semibold text-white mb-4">{t.footer.contact}</h3>
            <ul className="space-y-3 text-sm">
              {settings?.primaryWhatsapp && (
                <li>
                  <a
                    href={buildWhatsappLink(undefined, 'primary')}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-2 text-slate-200 hover:text-[#119C63] transition-colors tabular-nums"
                    dir="ltr"
                  >
                    <MessageCircle className="w-4 h-4 text-[#119C63] shrink-0" aria-hidden="true" />
                    <span>{settings.primaryWhatsapp}</span>
                  </a>
                </li>
              )}
              {settings?.secondaryWhatsapp && (
                <li>
                  <a
                    href={buildWhatsappLink(undefined, 'secondary')}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-2 text-slate-300 hover:text-[#119C63] transition-colors tabular-nums"
                    dir="ltr"
                  >
                    <MessageCircle className="w-4 h-4 text-[#119C63] shrink-0" aria-hidden="true" />
                    <span>{settings.secondaryWhatsapp}</span>
                  </a>
                </li>
              )}
              {settings?.contactEmail && (
                <li>
                  <a
                    href={`mailto:${settings.contactEmail}`}
                    className="inline-flex items-center gap-2 hover:text-white transition-colors"
                  >
                    <Mail className="w-4 h-4 text-[#2D73A5] shrink-0" aria-hidden="true" />
                    <span>{settings.contactEmail}</span>
                  </a>
                </li>
              )}
              <li>
                <span className="inline-flex items-center gap-2 text-slate-400">
                  <MapPin className="w-4 h-4 text-slate-500 shrink-0" aria-hidden="true" />
                  <span>{lang === 'ar' ? settings?.addressAr : settings?.addressFr}</span>
                </span>
              </li>
            </ul>
          </div>
        </div>

        {/* Bottom Legal Row */}
        <div className="mt-12 pt-6 border-t border-slate-800/80 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-xs text-slate-500">
          <p>
            © {new Date().getFullYear()} {settings?.companyName || 'Smart Orga'}. {t.footer.rights}
          </p>
          <div className="flex flex-wrap items-center gap-5">
            <Link to="/conditions-generales" className="hover:text-slate-300 transition-colors">
              {t.footer.terms}
            </Link>
            <Link to="/confidentialite" className="hover:text-slate-300 transition-colors">
              {t.footer.privacy}
            </Link>
            <Link to="/annulation" className="hover:text-slate-300 transition-colors">
              {t.footer.cancellation}
            </Link>
          </div>
        </div>
      </div>
    </footer>
  );
};

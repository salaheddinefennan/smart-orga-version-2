import React from 'react';
import { Link } from 'react-router-dom';
import { Instagram, Mail, MapPin, MessageCircle } from 'lucide-react';
import { useSite } from '../context/SiteContext';
import { usePageSeo } from '../lib/seo';
import type { LegalPage } from '../types/smartorga';

interface LegalPageViewProps {
  slug: LegalPage['slug'];
}

export const LegalPageView: React.FC<LegalPageViewProps> = ({ slug }) => {
  const { lang, data, buildWhatsappLink } = useSite();
  const page = data?.legalPages.find((p) => p.slug === slug);
  const settings = data?.settings;

  const title = page ? (lang === 'ar' ? page.titleAr : page.titleFr) : 'Smart Orga';
  const content = page ? (lang === 'ar' ? page.contentAr : page.contentFr) : '';

  usePageSeo({
    title: `${title} — Smart Orga`,
    description: content.slice(0, 155),
  });

  return (
    <div className="bg-slate-50/60 py-12 sm:py-16">
      <div className="max-w-3xl mx-auto px-4 sm:px-6">
        <div className="bg-white rounded-2xl border border-slate-200 p-7 sm:p-10 space-y-6">
          <h1 className="text-3xl font-extrabold text-slate-900 tracking-tight">{title}</h1>

          <div className="space-y-4 text-base text-slate-700 leading-relaxed whitespace-pre-line">
            {content}
          </div>

          {slug === 'contact' && settings && (
            <div className="pt-6 border-t border-slate-100 grid grid-cols-1 sm:grid-cols-2 gap-4">
              <a
                href={buildWhatsappLink(undefined, 'primary')}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center gap-3 rounded-xl border border-slate-200 p-4 hover:border-[#119C63] transition-colors"
              >
                <MessageCircle className="w-5 h-5 text-[#119C63] shrink-0" />
                <div>
                  <p className="text-xs text-slate-500">WhatsApp Principal</p>
                  <p className="text-sm font-bold text-slate-900 tabular-nums" dir="ltr">
                    {settings.primaryWhatsapp}
                  </p>
                </div>
              </a>

              {settings.secondaryWhatsapp && (
                <a
                  href={buildWhatsappLink(undefined, 'secondary')}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center gap-3 rounded-xl border border-slate-200 p-4 hover:border-[#119C63] transition-colors"
                >
                  <MessageCircle className="w-5 h-5 text-[#119C63] shrink-0" />
                  <div>
                    <p className="text-xs text-slate-500">WhatsApp Secondaire</p>
                    <p className="text-sm font-bold text-slate-900 tabular-nums" dir="ltr">
                      {settings.secondaryWhatsapp}
                    </p>
                  </div>
                </a>
              )}

              <a
                href={`mailto:${settings.contactEmail}`}
                className="flex items-center gap-3 rounded-xl border border-slate-200 p-4 hover:border-[#2D73A5] transition-colors"
              >
                <Mail className="w-5 h-5 text-[#2D73A5] shrink-0" />
                <div>
                  <p className="text-xs text-slate-500">E-mail</p>
                  <p className="text-sm font-bold text-slate-900">{settings.contactEmail}</p>
                </div>
              </a>

              <div className="flex items-center gap-3 rounded-xl border border-slate-200 p-4">
                <MapPin className="w-5 h-5 text-[#2D73A5] shrink-0" />
                <div>
                  <p className="text-xs text-slate-500">
                    {lang === 'ar' ? 'الموقع' : 'Localisation'}
                  </p>
                  <p className="text-sm font-bold text-slate-900">
                    {lang === 'ar' ? settings.addressAr : settings.addressFr}
                  </p>
                </div>
              </div>

              {settings.instagramUrl && (
                <a
                  href={settings.instagramUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="sm:col-span-2 flex items-center justify-center gap-2 rounded-xl bg-slate-900 py-3 text-sm font-semibold text-white hover:bg-slate-800"
                >
                  <Instagram className="w-4 h-4" />
                  <span>Instagram @smart_orga</span>
                </a>
              )}
            </div>
          )}

          <div className="pt-6 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
            <span>
              {lang === 'ar' ? 'آخر تحديث:' : 'Dernière mise à jour :'}{' '}
              {page?.updatedAt ? new Date(page.updatedAt).toLocaleDateString('fr-FR') : '—'}
            </span>
            <Link to="/sejours" className="font-semibold text-[#2D73A5] hover:underline">
              {lang === 'ar' ? 'تصفح رحلاتنا' : 'Découvrir nos séjours'}
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
};

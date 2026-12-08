import React from 'react';
import { Building2, Compass, MessageCircle, Users } from 'lucide-react';
import { PrivateQuoteForm } from '../components/PrivateQuoteForm';
import { useSite } from '../context/SiteContext';
import { usePageSeo } from '../lib/seo';

export const PrivateQuotePage: React.FC = () => {
  const { lang, t, buildWhatsappLink } = useSite();

  usePageSeo({
    title:
      lang === 'ar'
        ? 'طلب عرض سعر لرحلة خاصة أو شركات — سمارت أورغا'
        : 'Devis Voyage Privé & Entreprise — Smart Orga',
    description: t.privateQuote.subtitle,
    canonicalPath: '/devis-prive',
  });

  return (
    <div className="bg-slate-50/70 py-12 sm:py-16">
      <div className="max-w-5xl mx-auto px-4 sm:px-6">
        <div className="max-w-2xl mb-10">
          <p className="text-sm font-semibold text-[#2D73A5] mb-2">Smart Orga Sur-Mesure</p>
          <h1 className="text-3xl sm:text-4xl font-extrabold text-slate-900 tracking-tight text-balance">
            {t.privateQuote.title}
          </h1>
          <p className="mt-3 text-slate-600 leading-relaxed">{t.privateQuote.subtitle}</p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          <div className="lg:col-span-8 bg-white rounded-2xl border border-slate-200 p-6 sm:p-8 shadow-xs">
            <PrivateQuoteForm />
          </div>

          <aside className="lg:col-span-4 space-y-4">
            <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-4">
              <div className="flex items-start gap-3">
                <Users className="w-5 h-5 text-[#2D73A5] shrink-0 mt-0.5" />
                <div>
                  <h2 className="text-sm font-bold text-slate-900">
                    {t.privateQuote.types.friends}
                  </h2>
                  <p className="text-xs text-slate-600 mt-1">
                    {lang === 'ar'
                      ? 'برامج مرنة للمجموعات والعائلات مع نقل خاص وإقامة مختارة.'
                      : 'Itinéraire privatisé, véhicule dédié et hébergement adapté à votre groupe.'}
                  </p>
                </div>
              </div>
              <div className="flex items-start gap-3">
                <Building2 className="w-5 h-5 text-[#119C63] shrink-0 mt-0.5" />
                <div>
                  <h2 className="text-sm font-bold text-slate-900">
                    {t.privateQuote.types.teambuilding}
                  </h2>
                  <p className="text-xs text-slate-600 mt-1">
                    {lang === 'ar'
                      ? 'تنظيم متكامل لرحلات الشركات والأنشطة الجماعية في مختلف المدن.'
                      : 'Organisation clé en main pour entreprises, CE, séminaires et activités de cohésion.'}
                  </p>
                </div>
              </div>
              <div className="flex items-start gap-3">
                <Compass className="w-5 h-5 text-[#2D73A5] shrink-0 mt-0.5" />
                <div>
                  <h2 className="text-sm font-bold text-slate-900">
                    {t.privateQuote.types.custom}
                  </h2>
                  <p className="text-xs text-slate-600 mt-1">
                    {lang === 'ar'
                      ? 'الصحراء، الأطلس، الداخلة أو الشمال — نضبط كل تفصيل حسب ميزانيتك.'
                      : 'Sahara, Atlas, Dakhla ou Nord : chaque étape est ajustée selon vos envies.'}
                  </p>
                </div>
              </div>
            </div>

            <div className="bg-white rounded-2xl border border-slate-200 p-6">
              <p className="text-sm font-bold text-slate-900 mb-2">
                {lang === 'ar' ? 'تفضل التواصل المباشر؟' : 'Vous préférez échanger directement ?'}
              </p>
              <a
                href={buildWhatsappLink(
                  lang === 'ar'
                    ? 'السلام عليكم سمارت أورغا، أرغب في تنظيم رحلة خاصة لمجموعة.'
                    : 'Bonjour Smart Orga, je souhaite organiser un voyage privé sur-mesure.',
                )}
                target="_blank"
                rel="noopener noreferrer"
                className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#119C63] px-4 py-3 text-sm font-semibold text-white hover:bg-[#0D8252]"
              >
                <MessageCircle className="w-4 h-4" />
                <span>WhatsApp Direct</span>
              </a>
            </div>
          </aside>
        </div>
      </div>
    </div>
  );
};

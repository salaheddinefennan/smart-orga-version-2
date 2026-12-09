import React from 'react';
import { PrivateQuoteContent } from '../components/PrivateQuoteModal';
import { useSite } from '../context/SiteContext';
import { usePageSeo } from '../lib/seo';

export const PrivateQuotePage: React.FC = () => {
  const { lang, t } = useSite();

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
        <PrivateQuoteContent headingAs="h1" />
      </div>
    </div>
  );
};

import React from 'react';
import { useSearchParams } from 'react-router-dom';
import { RecentlyViewedSection } from '../components/RecentlyViewedSection';
import { TripSearchSection } from '../components/TripSearchSection';
import { useSite } from '../context/SiteContext';
import { usePageSeo } from '../lib/seo';

export const TripsListPage: React.FC = () => {
  const { lang, t, data } = useSite();
  const [params] = useSearchParams();

  const initialCategory = params.get('category') || '';
  const regionParam = params.get('region') || '';
  const legacyDestParam = params.get('destination') || '';
  const resolvedLegacyRegion = legacyDestParam
    ? (data?.destinations || []).find((d) => d.slug === legacyDestParam)?.regionKey || ''
    : '';
  const initialRegion = regionParam || resolvedLegacyRegion || 'all';
  const initialPopularOnly = params.get('popular') === '1';

  usePageSeo({
    title:
      lang === 'ar'
        ? 'جميع الرحلات المنظمة في المغرب — سمارت أورغا'
        : 'Tous nos séjours organisés au Maroc — Smart Orga',
    description:
      lang === 'ar'
        ? 'تصفح جميع الرحلات المنظمة مع سمارت أورغا: الصحراء، الجبال، الشواطئ ومدن الشمال.'
        : 'Explorez tous les voyages organisés Smart Orga au Maroc avec filtres par région, catégorie et budget.',
    canonicalPath: '/sejours',
  });

  return (
    <div>
      <div className="bg-white border-b border-slate-200/80 py-10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6">
          <p className="text-sm font-semibold text-[#2D73A5] mb-2">{t.search.eyebrow}</p>
          <h1 className="text-3xl sm:text-4xl font-extrabold text-slate-900 tracking-tight">
            {t.search.title}
          </h1>
          <p className="mt-2.5 text-slate-600 max-w-2xl">{t.search.subtitle}</p>
        </div>
      </div>

      <TripSearchSection
        key={`${initialCategory}-${initialRegion}-${initialPopularOnly}`}
        initialCategory={initialCategory}
        initialRegion={initialRegion}
        initialPopularOnly={initialPopularOnly}
        pageSize={12}
        showHeading={false}
      />

      <RecentlyViewedSection />
    </div>
  );
};

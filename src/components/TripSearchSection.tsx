import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowUpDown,
  Calendar,
  Clock,
  MapPin,
  RotateCcw,
  Search,
  SlidersHorizontal,
} from 'lucide-react';
import { useSite } from '../context/SiteContext';
import { extractDurationDays, sortTripsList } from '../lib/travelSections';
import type { TravelSectionSortMode, Trip } from '../types/smartorga';
import { TripCard } from './TripCard';

interface TripSearchSectionProps {
  initialRegion?: string;
  initialCategory?: string;
  initialDestination?: string;
  initialPopularOnly?: boolean;
  pageSize?: number;
  showHeading?: boolean;
}

const MAX_BUDGET_CAP = 5000;

export const TripSearchSection: React.FC<TripSearchSectionProps> = ({
  initialRegion = 'all',
  initialCategory = '',
  initialDestination = '',
  initialPopularOnly = false,
  pageSize = 8,
  showHeading = true,
}) => {
  const { lang, t, data, trackEvent } = useSite();
  const trips = data?.trips || [];
  const categories = data?.categories || [];
  const destinations = data?.destinations || [];

  const [keyword, setKeyword] = useState('');
  const [destinationSlug, setDestinationSlug] = useState(initialDestination);
  const [categorySlug, setCategorySlug] = useState(initialCategory);
  const [regionFilter, setRegionFilter] = useState<string>(
    initialPopularOnly ? 'popular' : initialRegion,
  );
  const [maxBudget, setMaxBudget] = useState<number>(MAX_BUDGET_CAP);
  const [durationFilter, setDurationFilter] = useState<'all' | '1-2' | '3' | '4+'>('all');
  const [departureDateFilter, setDepartureDateFilter] = useState<string>('');
  const [availableOnly, setAvailableOnly] = useState<boolean>(false);
  const [sortMode, setSortMode] = useState<Exclude<TravelSectionSortMode, 'manual'>>(
    initialPopularOnly ? 'popular' : 'newest',
  );
  const [visibleCount, setVisibleCount] = useState<number>(pageSize);

  const lastTrackedQuery = useRef('');
  useEffect(() => {
    const clean = keyword.trim();
    if (clean.length < 3 || clean === lastTrackedQuery.current) return;
    const timer = window.setTimeout(() => {
      lastTrackedQuery.current = clean;
      trackEvent({ type: 'search', query: clean });
    }, 800);
    return () => window.clearTimeout(timer);
  }, [keyword, trackEvent]);

  const categoryMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const c of categories) {
      map.set(c.slug, lang === 'ar' ? c.nameAr : c.nameFr);
    }
    return map;
  }, [categories, lang]);

  const filteredTrips = useMemo(() => {
    const q = keyword.trim().toLowerCase();
    const matched = trips.filter((trip: Trip) => {
      if (trip.status !== 'published') return false;
      if (availableOnly && trip.isAvailable === false) return false;
      if (regionFilter === 'popular' && !trip.isPopular) return false;
      if (
        regionFilter !== 'all' &&
        regionFilter !== 'popular' &&
        trip.regionKey !== regionFilter
      ) {
        return false;
      }
      if (categorySlug && trip.categorySlug !== categorySlug) return false;
      if (destinationSlug && trip.destinationSlug !== destinationSlug) return false;
      if (maxBudget < MAX_BUDGET_CAP && trip.startingPrice > maxBudget) return false;

      if (durationFilter !== 'all') {
        const days = extractDurationDays(trip.durationFr || trip.durationAr);
        if (durationFilter === '1-2' && (days < 1 || days > 2)) return false;
        if (durationFilter === '3' && days !== 3) return false;
        if (durationFilter === '4+' && days < 4) return false;
      }

      if (departureDateFilter) {
        if (!trip.nextDepartureDate || trip.nextDepartureDate < departureDateFilter) {
          return false;
        }
      }

      if (q) {
        const haystack = [
          trip.titleFr,
          trip.titleAr,
          trip.locationLabelFr,
          trip.locationLabelAr,
          trip.shortDescriptionFr,
          trip.shortDescriptionAr,
          ...trip.highlightsFr,
          ...trip.highlightsAr,
        ]
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });

    return sortTripsList(matched, sortMode);
  }, [
    trips,
    keyword,
    regionFilter,
    categorySlug,
    destinationSlug,
    maxBudget,
    durationFilter,
    departureDateFilter,
    availableOnly,
    sortMode,
  ]);

  const displayedTrips = filteredTrips.slice(0, visibleCount);
  const hasMore = filteredTrips.length > visibleCount;

  const hasActiveFilters =
    Boolean(keyword.trim()) ||
    Boolean(destinationSlug) ||
    Boolean(categorySlug) ||
    regionFilter !== 'all' ||
    maxBudget < MAX_BUDGET_CAP ||
    durationFilter !== 'all' ||
    Boolean(departureDateFilter) ||
    availableOnly;

  const resetAll = () => {
    setKeyword('');
    setDestinationSlug('');
    setCategorySlug('');
    setRegionFilter('all');
    setMaxBudget(MAX_BUDGET_CAP);
    setDurationFilter('all');
    setDepartureDateFilter('');
    setAvailableOnly(false);
    setSortMode('newest');
    setVisibleCount(pageSize);
  };

  const regionButtons: { key: string; label: string }[] = [
    { key: 'all', label: t.search.regions.all },
    { key: 'popular', label: t.search.regions.popular },
    { key: 'north', label: t.search.regions.north },
    { key: 'south', label: t.search.regions.south },
    { key: 'atlas', label: t.search.regions.atlas },
    { key: 'desert', label: t.search.regions.desert },
    { key: 'abroad', label: t.search.regions.abroad },
  ];

  return (
    <section id="sejours" className="py-12 sm:py-16 bg-slate-50/70 border-y border-slate-200/70">
      <div className="max-w-7xl mx-auto px-4 sm:px-6">
        {showHeading && (
          <div className="max-w-2xl mb-8">
            <p className="text-sm font-semibold text-[#2D73A5] mb-2">{t.search.eyebrow}</p>
            <h2 className="text-3xl sm:text-4xl font-extrabold text-slate-900 tracking-tight text-balance">
              {t.search.title}
            </h2>
            <p className="mt-3 text-slate-600 text-base leading-relaxed">{t.search.subtitle}</p>
          </div>
        )}

        {/* Filter Panel */}
        <div className="bg-white rounded-2xl border border-slate-200/90 p-5 sm:p-6 shadow-xs mb-8 space-y-4">
          {/* Primary Row: Keyword, Destination, Category, Budget */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            {/* Keyword Search */}
            <div>
              <label
                htmlFor="trip-keyword-search"
                className="block text-xs font-semibold text-slate-600 mb-1.5"
              >
                {t.search.keywordLabel}
              </label>
              <div className="relative">
                <Search
                  className="w-4 h-4 text-slate-400 absolute top-1/2 -translate-y-1/2 start-3.5 pointer-events-none"
                  aria-hidden="true"
                />
                <input
                  id="trip-keyword-search"
                  type="search"
                  value={keyword}
                  onChange={(e) => setKeyword(e.target.value)}
                  placeholder={t.search.keywordPlaceholder}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50/70 ps-10 pe-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:bg-white focus:border-[#2D73A5] focus:outline-none"
                />
              </div>
            </div>

            {/* Destination */}
            <div>
              <label
                htmlFor="trip-destination-select"
                className="block text-xs font-semibold text-slate-600 mb-1.5"
              >
                {t.search.destinationLabel}
              </label>
              <div className="relative">
                <MapPin
                  className="w-4 h-4 text-slate-400 absolute top-1/2 -translate-y-1/2 start-3.5 pointer-events-none"
                  aria-hidden="true"
                />
                <select
                  id="trip-destination-select"
                  value={destinationSlug}
                  onChange={(e) => setDestinationSlug(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50/70 ps-10 pe-3.5 py-2.5 text-sm text-slate-900 focus:bg-white focus:border-[#2D73A5] focus:outline-none"
                >
                  <option value="">{t.search.allDestinations}</option>
                  {destinations.map((d) => (
                    <option key={d.id} value={d.slug}>
                      {lang === 'ar' ? d.nameAr : d.nameFr}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Category */}
            <div>
              <label
                htmlFor="trip-category-select"
                className="block text-xs font-semibold text-slate-600 mb-1.5"
              >
                {t.search.categoryLabel}
              </label>
              <div className="relative">
                <SlidersHorizontal
                  className="w-4 h-4 text-slate-400 absolute top-1/2 -translate-y-1/2 start-3.5 pointer-events-none"
                  aria-hidden="true"
                />
                <select
                  id="trip-category-select"
                  value={categorySlug}
                  onChange={(e) => setCategorySlug(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50/70 ps-10 pe-3.5 py-2.5 text-sm text-slate-900 focus:bg-white focus:border-[#2D73A5] focus:outline-none"
                >
                  <option value="">{t.search.allCategories}</option>
                  {categories.map((c) => (
                    <option key={c.id} value={c.slug}>
                      {lang === 'ar' ? c.nameAr : c.nameFr}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Max Budget */}
            <div>
              <div className="flex items-center justify-between text-xs font-semibold mb-1.5">
                <label htmlFor="trip-budget-range" className="text-slate-600">
                  {t.search.budgetLabel}
                </label>
                <span className="text-[#2D73A5] tabular-nums">
                  {maxBudget >= MAX_BUDGET_CAP ? t.search.unlimited : `${maxBudget} MAD`}
                </span>
              </div>
              <input
                id="trip-budget-range"
                type="range"
                min={500}
                max={MAX_BUDGET_CAP}
                step={100}
                value={maxBudget}
                onChange={(e) => setMaxBudget(Number(e.target.value))}
                className="w-full accent-[#2D73A5] mt-2 cursor-pointer"
              />
              <div className="flex justify-between text-[11px] text-slate-400 tabular-nums mt-0.5">
                <span>500 MAD</span>
                <span>2500 MAD</span>
                <span>5000+ MAD</span>
              </div>
            </div>
          </div>

          {/* Secondary Row: Duration, Departure Date, Sorting & Availability */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 pt-3 border-t border-slate-100">
            {/* Duration Filter */}
            <div>
              <label
                htmlFor="trip-duration-select"
                className="block text-xs font-semibold text-slate-600 mb-1.5"
              >
                {lang === 'ar' ? 'مدة الرحلة' : 'Durée du séjour'}
              </label>
              <div className="relative">
                <Clock
                  className="w-4 h-4 text-slate-400 absolute top-1/2 -translate-y-1/2 start-3.5 pointer-events-none"
                  aria-hidden="true"
                />
                <select
                  id="trip-duration-select"
                  value={durationFilter}
                  onChange={(e) => setDurationFilter(e.target.value as 'all' | '1-2' | '3' | '4+')}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50/70 ps-10 pe-3.5 py-2.5 text-sm text-slate-900 focus:bg-white focus:border-[#2D73A5] focus:outline-none"
                >
                  <option value="all">{lang === 'ar' ? 'جميع المدد' : 'Toutes les durées'}</option>
                  <option value="1-2">{lang === 'ar' ? '1 إلى يومين' : '1 à 2 jours'}</option>
                  <option value="3">{lang === 'ar' ? '3 أيام' : '3 jours'}</option>
                  <option value="4+">{lang === 'ar' ? '4 أيام فأكثر' : '4 jours et plus'}</option>
                </select>
              </div>
            </div>

            {/* Departure Date Filter */}
            <div>
              <label
                htmlFor="trip-date-input"
                className="block text-xs font-semibold text-slate-600 mb-1.5"
              >
                {lang === 'ar' ? 'الانطلاق ابتداءً من' : 'Départ à partir du'}
              </label>
              <div className="relative">
                <Calendar
                  className="w-4 h-4 text-slate-400 absolute top-1/2 -translate-y-1/2 start-3.5 pointer-events-none"
                  aria-hidden="true"
                />
                <input
                  id="trip-date-input"
                  type="date"
                  value={departureDateFilter}
                  onChange={(e) => setDepartureDateFilter(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50/70 ps-10 pe-3.5 py-2.5 text-sm text-slate-900 focus:bg-white focus:border-[#2D73A5] focus:outline-none"
                />
              </div>
            </div>

            {/* Sorting */}
            <div>
              <label
                htmlFor="trip-sort-select"
                className="block text-xs font-semibold text-slate-600 mb-1.5"
              >
                {lang === 'ar' ? 'ترتيب حسب' : 'Trier par'}
              </label>
              <div className="relative">
                <ArrowUpDown
                  className="w-4 h-4 text-slate-400 absolute top-1/2 -translate-y-1/2 start-3.5 pointer-events-none"
                  aria-hidden="true"
                />
                <select
                  id="trip-sort-select"
                  value={sortMode}
                  onChange={(e) =>
                    setSortMode(e.target.value as Exclude<TravelSectionSortMode, 'manual'>)
                  }
                  className="w-full rounded-xl border border-slate-200 bg-slate-50/70 ps-10 pe-3.5 py-2.5 text-sm text-slate-900 focus:bg-white focus:border-[#2D73A5] focus:outline-none"
                >
                  <option value="newest">
                    {lang === 'ar' ? 'الأحدث إضافة' : 'Plus récents'}
                  </option>
                  <option value="nearest_departure">
                    {lang === 'ar' ? 'أقرب تاريخ انطلاق' : 'Départ le plus proche'}
                  </option>
                  <option value="popular">
                    {lang === 'ar' ? 'الأكثر شعبية' : 'Les plus populaires'}
                  </option>
                  <option value="price_asc">
                    {lang === 'ar' ? 'السعر: من الأقل إلى الأعلى' : 'Prix croissant'}
                  </option>
                  <option value="price_desc">
                    {lang === 'ar' ? 'السعر: من الأعلى إلى الأقل' : 'Prix décroissant'}
                  </option>
                </select>
              </div>
            </div>

            {/* Availability Toggle */}
            <div className="flex items-end">
              <label className="w-full flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 text-sm text-slate-700 cursor-pointer hover:bg-white">
                <span className="font-medium text-xs sm:text-sm">
                  {lang === 'ar' ? 'الرحلات المتاحة فقط' : 'Disponibles uniquement'}
                </span>
                <input
                  type="checkbox"
                  checked={availableOnly}
                  onChange={(e) => setAvailableOnly(e.target.checked)}
                  className="w-4 h-4 accent-[#119C63] rounded"
                />
              </label>
            </div>
          </div>

          {/* Regional Filter Tabs + Count */}
          <div className="pt-4 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Filtres régionaux">
              {regionButtons.map((btn) => {
                const active = regionFilter === btn.key;
                return (
                  <button
                    key={btn.key}
                    type="button"
                    onClick={() => {
                      setRegionFilter(btn.key);
                      setVisibleCount(pageSize);
                    }}
                    aria-pressed={active}
                    className={`px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                      active
                        ? 'bg-[#2D73A5] text-white'
                        : 'bg-slate-100 text-slate-700 hover:bg-slate-200/80'
                    }`}
                  >
                    {btn.label}
                  </button>
                );
              })}
            </div>

            <div className="flex items-center gap-3 text-xs text-slate-500 tabular-nums">
              <span>
                <strong className="text-slate-900">{filteredTrips.length}</strong> {t.search.tripsFound}
              </span>
              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={resetAll}
                  className="inline-flex items-center gap-1 font-semibold text-[#2D73A5] hover:underline cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{t.search.resetFilters}</span>
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Results Grid (1-2 mobile, 2 tablet, 3-4 desktop) */}
        {displayedTrips.length === 0 ? (
          <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center">
            <h3 className="text-lg font-bold text-slate-900">{t.search.noResultsTitle}</h3>
            <p className="mt-2 text-sm text-slate-600 max-w-md mx-auto">
              {t.search.noResultsDesc}
            </p>
            <button
              type="button"
              onClick={resetAll}
              className="mt-5 inline-flex items-center gap-2 rounded-xl bg-[#2D73A5] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#235D87] transition-colors cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
              <span>{t.search.resetFilters}</span>
            </button>
          </div>
        ) : (
          <>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5">
              {displayedTrips.map((trip) => (
                <TripCard
                  key={trip.id}
                  trip={trip}
                  categoryName={categoryMap.get(trip.categorySlug)}
                />
              ))}
            </div>

            {hasMore && (
              <div className="mt-10 text-center">
                <button
                  type="button"
                  onClick={() => setVisibleCount((c) => c + pageSize)}
                  className="inline-flex items-center justify-center rounded-xl border border-slate-300 bg-white px-6 py-3 text-sm font-semibold text-slate-800 hover:bg-slate-50 transition-colors cursor-pointer"
                >
                  {lang === 'ar' ? 'عرض المزيد من الرحلات' : 'Afficher plus de séjours'}
                </button>
              </div>
            )}
          </>
        )}
      </div>
    </section>
  );
};

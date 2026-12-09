import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowUpDown,
  Calendar,
  Clock,
  Compass,
  MapPin,
  RotateCcw,
  Search,
  SlidersHorizontal,
} from 'lucide-react';
import { useSite } from '../context/SiteContext';
import { extractDurationDays, sortTripsList } from '../lib/travelSections';
import {
  extractDurationNumbersFromText,
  getScheduledDepartureOccurrences,
} from '../lib/tripScheduling';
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

const MIN_BUDGET_FLOOR = 0;
const MAX_BUDGET_CAP = 10000;
const BUDGET_STEP = 100;

export const TripSearchSection: React.FC<TripSearchSectionProps> = ({
  initialRegion = 'all',
  initialCategory = '',
  initialDestination = '',
  initialPopularOnly = false,
  pageSize = 8,
  showHeading = true,
}) => {
  const { lang, isRtl, t, data, trackEvent } = useSite();
  const trips = data?.trips || [];
  const categories = data?.categories || [];
  const destinations = data?.destinations || [];

  const [keyword, setKeyword] = useState('');
  const [destinationSlug, setDestinationSlug] = useState(initialDestination);
  const [categorySlug, setCategorySlug] = useState(initialCategory);
  const [regionFilter, setRegionFilter] = useState<string>(
    initialPopularOnly ? 'popular' : initialRegion,
  );
  const [minBudget, setMinBudget] = useState<number>(MIN_BUDGET_FLOOR);
  const [maxBudget, setMaxBudget] = useState<number | null>(null);
  const [activeThumb, setActiveThumb] = useState<'min' | 'max' | null>(null);
  const sliderTrackRef = useRef<HTMLDivElement | null>(null);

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
      if (destinationSlug) {
        const matchesPrimary = trip.destinationSlug === destinationSlug;
        const matchesStop = (trip.destinationsList || []).some((s) => s.slug === destinationSlug);
        const matchedCatalog = destinations.find((d) => d.slug === destinationSlug);
        const matchesText = matchedCatalog
          ? [
              trip.locationLabelFr,
              trip.locationLabelAr,
              ...(trip.destinationsList || []).flatMap((s) => [s.nameFr, s.nameAr]),
            ]
              .join(' ')
              .toLowerCase()
              .includes(matchedCatalog.nameFr.toLowerCase())
          : false;
        if (!matchesPrimary && !matchesStop && !matchesText) return false;
      }
      if (trip.startingPrice < Math.max(0, minBudget)) return false;
      if (maxBudget !== null && trip.startingPrice > maxBudget) return false;

      if (durationFilter !== 'all') {
        const days =
          typeof trip.durationDays === 'number' && trip.durationDays >= 1
            ? trip.durationDays
            : extractDurationNumbersFromText(trip.durationFr, trip.durationAr).days ??
              extractDurationDays(trip.durationFr || trip.durationAr);
        if (durationFilter === '1-2' && (days < 1 || days > 2)) return false;
        if (durationFilter === '3' && days !== 3) return false;
        if (durationFilter === '4+' && days < 4) return false;
      }

      if (departureDateFilter) {
        const hasScheduledOnOrAfter =
          getScheduledDepartureOccurrences(trip, {
            todayIso: departureDateFilter,
            horizonDays: 365,
            maxOccurrences: 1,
            includeUnavailable: true,
          }).length > 0;
        const fallbackMatches = Boolean(
          !trip.departureSchedule &&
            trip.nextDepartureDate &&
            trip.nextDepartureDate >= departureDateFilter,
        );
        if (!hasScheduledOnOrAfter && !fallbackMatches) {
          return false;
        }
      }

      if (q) {
        const haystack = [
          trip.titleFr,
          trip.titleAr,
          trip.locationLabelFr,
          trip.locationLabelAr,
          ...(trip.destinationsList || []).flatMap((s) => [s.nameFr, s.nameAr]),
          ...trip.departureCities,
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
    destinations,
    keyword,
    regionFilter,
    categorySlug,
    destinationSlug,
    minBudget,
    maxBudget,
    durationFilter,
    departureDateFilter,
    availableOnly,
    sortMode,
  ]);

  const displayedTrips = filteredTrips.slice(0, visibleCount);
  const hasMore = filteredTrips.length > visibleCount;

  const defaultSortMode: Exclude<TravelSectionSortMode, 'manual'> = initialPopularOnly
    ? 'popular'
    : 'newest';

  const isBudgetFiltered = minBudget > MIN_BUDGET_FLOOR || maxBudget !== null;

  const hasActiveFilters =
    Boolean(keyword.trim()) ||
    Boolean(destinationSlug) ||
    Boolean(categorySlug) ||
    regionFilter !== 'all' ||
    isBudgetFiltered ||
    durationFilter !== 'all' ||
    Boolean(departureDateFilter) ||
    availableOnly ||
    sortMode !== defaultSortMode;

  const resetAll = () => {
    setKeyword('');
    setDestinationSlug('');
    setCategorySlug('');
    setRegionFilter('all');
    setMinBudget(MIN_BUDGET_FLOOR);
    setMaxBudget(null);
    setDurationFilter('all');
    setDepartureDateFilter('');
    setAvailableOnly(false);
    setSortMode('newest');
    setVisibleCount(pageSize);
  };

  // Dual-range slider normalized positions (0..10,000+ track)
  const sliderMinVal = Math.max(MIN_BUDGET_FLOOR, Math.min(MAX_BUDGET_CAP, minBudget));
  const sliderMaxVal =
    maxBudget === null
      ? MAX_BUDGET_CAP
      : Math.max(sliderMinVal, Math.min(MAX_BUDGET_CAP, maxBudget));
  const minPct = (sliderMinVal / MAX_BUDGET_CAP) * 100;
  const maxPct = (sliderMaxVal / MAX_BUDGET_CAP) * 100;

  const formatMad = (value: number) => `${value.toLocaleString('fr-FR')} MAD`;

  const budgetSummaryText = useMemo(() => {
    if (minBudget === 0 && maxBudget === null) {
      return `0 MAD – ${t.search.unlimited}`;
    }
    if (maxBudget === null) {
      return `${minBudget.toLocaleString('fr-FR')} – 10 000+ MAD`;
    }
    return `${minBudget.toLocaleString('fr-FR')} – ${maxBudget.toLocaleString('fr-FR')} MAD`;
  }, [minBudget, maxBudget, t.search.unlimited]);

  const applySliderStep = useCallback(
    (handle: 'min' | 'max', rawVal: number) => {
      const snapped = Math.round(rawVal / BUDGET_STEP) * BUDGET_STEP;
      if (handle === 'min') {
        const upperLimit =
          maxBudget === null ? MAX_BUDGET_CAP : Math.min(MAX_BUDGET_CAP, maxBudget);
        const nextMin = Math.max(MIN_BUDGET_FLOOR, Math.min(upperLimit, snapped));
        setMinBudget(nextMin);
      } else {
        const lowerLimit = Math.min(MAX_BUDGET_CAP, minBudget);
        const nextSliderMax = Math.max(lowerLimit, Math.min(MAX_BUDGET_CAP, snapped));
        setMaxBudget(nextSliderMax >= MAX_BUDGET_CAP ? null : nextSliderMax);
      }
      setVisibleCount(pageSize);
    },
    [maxBudget, minBudget, pageSize],
  );

  const startSliderInteraction = useCallback(
    (e: React.PointerEvent, forcedHandle?: 'min' | 'max') => {
      const track = sliderTrackRef.current;
      if (!track) return;
      e.preventDefault();
      e.stopPropagation();

      const resolveValFromClientX = (clientX: number) => {
        const rect = track.getBoundingClientRect();
        const ratioRaw = isRtl
          ? (rect.right - clientX) / Math.max(1, rect.width)
          : (clientX - rect.left) / Math.max(1, rect.width);
        const ratio = Math.max(0, Math.min(1, ratioRaw));
        return ratio * MAX_BUDGET_CAP;
      };

      const initialVal = resolveValFromClientX(e.clientX);
      let chosen: 'min' | 'max' = forcedHandle || 'max';
      if (!forcedHandle) {
        const distMin = Math.abs(initialVal - sliderMinVal);
        const distMax = Math.abs(initialVal - sliderMaxVal);
        if (distMin === distMax) {
          chosen = initialVal <= sliderMinVal ? 'min' : 'max';
        } else {
          chosen = distMin < distMax ? 'min' : 'max';
        }
      }

      setActiveThumb(chosen);
      applySliderStep(chosen, initialVal);

      const handleMove = (moveEvt: PointerEvent) => {
        applySliderStep(chosen, resolveValFromClientX(moveEvt.clientX));
      };
      const handleUp = () => {
        setActiveThumb(null);
        window.removeEventListener('pointermove', handleMove);
        window.removeEventListener('pointerup', handleUp);
        window.removeEventListener('pointercancel', handleUp);
      };

      window.addEventListener('pointermove', handleMove);
      window.addEventListener('pointerup', handleUp);
      window.addEventListener('pointercancel', handleUp);
    },
    [applySliderStep, isRtl, sliderMaxVal, sliderMinVal],
  );

  const handleThumbKeyDown = useCallback(
    (handle: 'min' | 'max', e: React.KeyboardEvent) => {
      const stepSize = e.shiftKey ? 500 : BUDGET_STEP;
      const increaseKey = isRtl ? 'ArrowLeft' : 'ArrowRight';
      const decreaseKey = isRtl ? 'ArrowRight' : 'ArrowLeft';
      const currentVal = handle === 'min' ? sliderMinVal : sliderMaxVal;

      if (e.key === increaseKey || e.key === 'ArrowUp') {
        e.preventDefault();
        applySliderStep(handle, currentVal + stepSize);
      } else if (e.key === decreaseKey || e.key === 'ArrowDown') {
        e.preventDefault();
        applySliderStep(handle, currentVal - stepSize);
      } else if (e.key === 'Home') {
        e.preventDefault();
        applySliderStep(handle, MIN_BUDGET_FLOOR);
      } else if (e.key === 'End') {
        e.preventDefault();
        applySliderStep(handle, MAX_BUDGET_CAP);
      }
    },
    [applySliderStep, isRtl, sliderMaxVal, sliderMinVal],
  );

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
        <div className="bg-white rounded-2xl border border-slate-200/90 p-5 sm:p-6 shadow-[0_1px_3px_rgba(15,23,42,0.04)] mb-8 space-y-4">
          {/* Primary Row: Keyword, Destination, Category, Compact Dual Budget */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 items-start">
            {/* Keyword Search */}
            <div>
              <label
                htmlFor="trip-keyword-search"
                className="block text-xs font-semibold text-slate-700 mb-1.5"
              >
                {t.search.keywordLabel}
              </label>
              <div className="relative">
                <Search
                  className={`w-4 h-4 absolute top-1/2 -translate-y-1/2 start-3.5 pointer-events-none ${
                    keyword.trim() ? 'text-[#2D73A5]' : 'text-slate-400'
                  }`}
                  aria-hidden="true"
                />
                <input
                  id="trip-keyword-search"
                  type="search"
                  value={keyword}
                  onChange={(e) => {
                    setKeyword(e.target.value);
                    setVisibleCount(pageSize);
                  }}
                  placeholder={t.search.keywordPlaceholder}
                  className={`w-full h-[42px] rounded-xl border ps-10 pe-3.5 text-sm text-slate-900 placeholder:text-slate-400 focus:bg-white focus:border-[#2D73A5] focus:outline-none transition-colors ${
                    keyword.trim()
                      ? 'border-[#2D73A5]/60 bg-[#EEF5FA]/45 font-medium'
                      : 'border-slate-200 bg-slate-50/70'
                  }`}
                />
              </div>
            </div>

            {/* Destination */}
            <div>
              <label
                htmlFor="trip-destination-select"
                className="block text-xs font-semibold text-slate-700 mb-1.5"
              >
                {t.search.destinationLabel}
              </label>
              <div className="relative">
                <MapPin
                  className={`w-4 h-4 absolute top-1/2 -translate-y-1/2 start-3.5 pointer-events-none ${
                    destinationSlug ? 'text-[#2D73A5]' : 'text-slate-400'
                  }`}
                  aria-hidden="true"
                />
                <select
                  id="trip-destination-select"
                  value={destinationSlug}
                  onChange={(e) => {
                    setDestinationSlug(e.target.value);
                    setVisibleCount(pageSize);
                  }}
                  className={`w-full h-[42px] rounded-xl border ps-10 pe-3.5 text-sm text-slate-900 focus:bg-white focus:border-[#2D73A5] focus:outline-none transition-colors ${
                    destinationSlug
                      ? 'border-[#2D73A5]/60 bg-[#EEF5FA]/45 font-medium'
                      : 'border-slate-200 bg-slate-50/70'
                  }`}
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
                className="block text-xs font-semibold text-slate-700 mb-1.5"
              >
                {t.search.categoryLabel}
              </label>
              <div className="relative">
                <SlidersHorizontal
                  className={`w-4 h-4 absolute top-1/2 -translate-y-1/2 start-3.5 pointer-events-none ${
                    categorySlug ? 'text-[#2D73A5]' : 'text-slate-400'
                  }`}
                  aria-hidden="true"
                />
                <select
                  id="trip-category-select"
                  value={categorySlug}
                  onChange={(e) => {
                    setCategorySlug(e.target.value);
                    setVisibleCount(pageSize);
                  }}
                  className={`w-full h-[42px] rounded-xl border ps-10 pe-3.5 text-sm text-slate-900 focus:bg-white focus:border-[#2D73A5] focus:outline-none transition-colors ${
                    categorySlug
                      ? 'border-[#2D73A5]/60 bg-[#EEF5FA]/45 font-medium'
                      : 'border-slate-200 bg-slate-50/70'
                  }`}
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
            {/* Compact Dual-Range Budget (0 MAD – 10,000+ MAD / Illimité) */}
            <div>
              <div className="flex items-center justify-between gap-2 text-xs font-semibold mb-1.5">
                <span className="text-slate-700 shrink-0">{t.search.budgetLabel}</span>
                <span className="text-[11px] font-semibold text-[#2D73A5] tabular-nums whitespace-nowrap truncate">
                  {budgetSummaryText}
                </span>
              </div>

              <div
                ref={sliderTrackRef}
                onPointerDown={(e) => startSliderInteraction(e)}
                className="relative h-7 flex items-center cursor-pointer touch-none select-none mt-1"
              >
                <div className="w-full h-1.5 rounded-full bg-slate-200 relative overflow-hidden">
                  <div
                    className={`absolute top-0 bottom-0 rounded-full ${
                      isRtl ? 'bg-gradient-to-l' : 'bg-gradient-to-r'
                    } from-[#2D73A5] to-[#119C63]`}
                    style={
                      isRtl
                        ? { right: `${minPct}%`, width: `${Math.max(0, maxPct - minPct)}%` }
                        : { left: `${minPct}%`, width: `${Math.max(0, maxPct - minPct)}%` }
                    }
                  />
                </div>

                {/* Minimum Budget Handle */}
                <button
                  type="button"
                  role="slider"
                  aria-label={lang === 'ar' ? 'الحد الأدنى للميزانية' : 'Prix minimum'}
                  aria-valuemin={MIN_BUDGET_FLOOR}
                  aria-valuemax={
                    maxBudget !== null ? Math.min(MAX_BUDGET_CAP, maxBudget) : MAX_BUDGET_CAP
                  }
                  aria-valuenow={sliderMinVal}
                  aria-valuetext={formatMad(minBudget)}
                  onPointerDown={(e) => startSliderInteraction(e, 'min')}
                  onKeyDown={(e) => handleThumbKeyDown('min', e)}
                  style={
                    isRtl
                      ? { right: `${minPct}%`, transform: 'translate(50%, -50%)' }
                      : { left: `${minPct}%`, transform: 'translate(-50%, -50%)' }
                  }
                  className={`absolute top-1/2 w-4 h-4 rounded-full bg-white border-2 border-[#2D73A5] shadow-xs before:content-[''] before:absolute before:-inset-2.5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2D73A5] transition-transform cursor-grab active:cursor-grabbing ${
                    sliderMinVal >= MAX_BUDGET_CAP - 500 ? 'z-30' : 'z-20'
                  } ${activeThumb === 'min' ? 'scale-115 ring-4 ring-[#2D73A5]/20' : 'hover:scale-110'}`}
                >
                  <span className="sr-only">{formatMad(minBudget)}</span>
                </button>

                {/* Maximum Budget Handle */}
                <button
                  type="button"
                  role="slider"
                  aria-label={lang === 'ar' ? 'الحد الأقصى للميزانية' : 'Prix maximum'}
                  aria-valuemin={Math.min(MAX_BUDGET_CAP, minBudget)}
                  aria-valuemax={MAX_BUDGET_CAP}
                  aria-valuenow={sliderMaxVal}
                  aria-valuetext={
                    maxBudget === null
                      ? `${t.search.unlimited} (10 000+ MAD)`
                      : formatMad(maxBudget)
                  }
                  onPointerDown={(e) => startSliderInteraction(e, 'max')}
                  onKeyDown={(e) => handleThumbKeyDown('max', e)}
                  style={
                    isRtl
                      ? { right: `${maxPct}%`, transform: 'translate(50%, -50%)' }
                      : { left: `${maxPct}%`, transform: 'translate(-50%, -50%)' }
                  }
                  className={`absolute top-1/2 z-20 w-4 h-4 rounded-full bg-[#2D73A5] border-2 border-white shadow-xs before:content-[''] before:absolute before:-inset-2.5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2D73A5] transition-transform cursor-grab active:cursor-grabbing ${
                    activeThumb === 'max' ? 'scale-115 ring-4 ring-[#2D73A5]/20' : 'hover:scale-110'
                  }`}
                >
                  <span className="sr-only">
                    {maxBudget === null ? t.search.unlimited : formatMad(maxBudget)}
                  </span>
                </button>
              </div>

              <div className="flex items-center justify-between gap-1 text-[10px] font-medium text-slate-400 tabular-nums mt-0.5 whitespace-nowrap">
                <span>0 MAD</span>
                <span>2 500</span>
                <span>5 000</span>
                <span>7 500</span>
                <span>10 000+ MAD</span>
              </div>
            </div>
          </div>

          {/* Secondary Row: Duration, Departure Date, Sorting & Availability */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 pt-3 border-t border-slate-100">
            {/* Duration Filter */}
            <div>
              <label
                htmlFor="trip-duration-select"
                className="block text-xs font-semibold text-slate-700 mb-1.5"
              >
                {lang === 'ar' ? 'مدة الرحلة' : 'Durée du séjour'}
              </label>
              <div className="relative">
                <Clock
                  className={`w-4 h-4 absolute top-1/2 -translate-y-1/2 start-3.5 pointer-events-none ${
                    durationFilter !== 'all' ? 'text-[#2D73A5]' : 'text-slate-400'
                  }`}
                  aria-hidden="true"
                />
                <select
                  id="trip-duration-select"
                  value={durationFilter}
                  onChange={(e) => {
                    setDurationFilter(e.target.value as 'all' | '1-2' | '3' | '4+');
                    setVisibleCount(pageSize);
                  }}
                  className={`w-full h-[42px] rounded-xl border ps-10 pe-3.5 text-sm text-slate-900 focus:bg-white focus:border-[#2D73A5] focus:outline-none transition-colors ${
                    durationFilter !== 'all'
                      ? 'border-[#2D73A5]/60 bg-[#EEF5FA]/45 font-medium'
                      : 'border-slate-200 bg-slate-50/70'
                  }`}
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
                className="block text-xs font-semibold text-slate-700 mb-1.5"
              >
                {lang === 'ar' ? 'الانطلاق ابتداءً من' : 'Départ à partir du'}
              </label>
              <div className="relative">
                <Calendar
                  className={`w-4 h-4 absolute top-1/2 -translate-y-1/2 start-3.5 pointer-events-none ${
                    departureDateFilter ? 'text-[#2D73A5]' : 'text-slate-400'
                  }`}
                  aria-hidden="true"
                />
                <input
                  id="trip-date-input"
                  type="date"
                  value={departureDateFilter}
                  onChange={(e) => {
                    setDepartureDateFilter(e.target.value);
                    setVisibleCount(pageSize);
                  }}
                  className={`w-full h-[42px] rounded-xl border ps-10 pe-3.5 text-sm text-slate-900 focus:bg-white focus:border-[#2D73A5] focus:outline-none transition-colors ${
                    departureDateFilter
                      ? 'border-[#2D73A5]/60 bg-[#EEF5FA]/45 font-medium'
                      : 'border-slate-200 bg-slate-50/70'
                  }`}
                />
              </div>
            </div>

            {/* Sorting */}
            <div>
              <label
                htmlFor="trip-sort-select"
                className="block text-xs font-semibold text-slate-700 mb-1.5"
              >
                {lang === 'ar' ? 'ترتيب حسب' : 'Trier par'}
              </label>
              <div className="relative">
                <ArrowUpDown
                  className={`w-4 h-4 absolute top-1/2 -translate-y-1/2 start-3.5 pointer-events-none ${
                    sortMode !== defaultSortMode ? 'text-[#2D73A5]' : 'text-slate-400'
                  }`}
                  aria-hidden="true"
                />
                <select
                  id="trip-sort-select"
                  value={sortMode}
                  onChange={(e) =>
                    setSortMode(e.target.value as Exclude<TravelSectionSortMode, 'manual'>)
                  }
                  className={`w-full h-[42px] rounded-xl border ps-10 pe-3.5 text-sm text-slate-900 focus:bg-white focus:border-[#2D73A5] focus:outline-none transition-colors ${
                    sortMode !== defaultSortMode
                      ? 'border-[#2D73A5]/60 bg-[#EEF5FA]/45 font-medium'
                      : 'border-slate-200 bg-slate-50/70'
                  }`}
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
              <label
                className={`w-full h-[42px] flex items-center justify-between gap-2 rounded-xl border px-3.5 text-sm cursor-pointer transition-colors ${
                  availableOnly
                    ? 'border-[#119C63]/55 bg-emerald-50/70 text-emerald-950 font-semibold'
                    : 'border-slate-200 bg-slate-50/70 text-slate-700 hover:bg-white'
                }`}
              >
                <span className="font-medium text-xs sm:text-sm">
                  {lang === 'ar' ? 'الرحلات المتاحة فقط' : 'Disponibles uniquement'}
                </span>
                <input
                  type="checkbox"
                  checked={availableOnly}
                  onChange={(e) => {
                    setAvailableOnly(e.target.checked);
                    setVisibleCount(pageSize);
                  }}
                  className="w-4 h-4 accent-[#119C63] rounded cursor-pointer"
                />
              </label>
            </div>
          </div>

          {/* Regional Filter Tabs + Results Count + Reset Filters */}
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
                        ? 'bg-[#2D73A5] text-white shadow-xs'
                        : 'bg-slate-100 text-slate-700 hover:bg-slate-200/80'
                    }`}
                  >
                    {btn.label}
                  </button>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center gap-2.5 tabular-nums">
              <span className="inline-flex items-center gap-1.5 rounded-lg bg-slate-100/90 border border-slate-200/80 px-3 py-1.5 text-xs font-medium text-slate-700">
                <strong className="text-slate-950 font-bold text-[13px]">
                  {filteredTrips.length}
                </strong>
                <span>{t.search.tripsFound}</span>
              </span>
              <button
                type="button"
                onClick={resetAll}
                disabled={!hasActiveFilters}
                className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                  hasActiveFilters
                    ? 'border-[#2D73A5]/30 bg-[#EEF5FA]/70 text-[#1D557D] hover:bg-[#EEF5FA] hover:border-[#2D73A5]/50 cursor-pointer'
                    : 'border-slate-200/80 bg-slate-50 text-slate-400 cursor-default'
                }`}
              >
                <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{t.search.resetFilters}</span>
              </button>
            </div>
          </div>
        </div>

        {/* Results Grid (1 mobile, 2 tablet, 3 medium desktop, 4 wide desktop) */}
        {displayedTrips.length === 0 ? (
          <div className="bg-white rounded-2xl border border-slate-200/90 px-6 py-12 sm:py-14 text-center shadow-[0_1px_3px_rgba(15,23,42,0.04)]">
            <div
              className="w-14 h-14 mx-auto mb-4 rounded-2xl bg-[#EEF5FA] border border-[#2D73A5]/15 text-[#2D73A5] flex items-center justify-center"
              aria-hidden="true"
            >
              <Compass className="w-7 h-7" />
            </div>
            <h3 className="text-lg sm:text-xl font-bold text-slate-900 text-balance">
              {t.search.noResultsTitle}
            </h3>
            <p className="mt-2 text-sm text-slate-600 max-w-md mx-auto leading-relaxed">
              {t.search.noResultsDesc}
            </p>
            <button
              type="button"
              onClick={resetAll}
              className="mt-6 inline-flex items-center gap-2 rounded-xl bg-[#2D73A5] px-5 py-2.5 text-sm font-semibold text-white shadow-[0_1px_3px_rgba(45,115,165,0.25)] hover:bg-[#235D87] transition-colors cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" aria-hidden="true" />
              <span>{t.search.resetFilters}</span>
            </button>
          </div>
        ) : (
          <>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5 items-stretch">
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

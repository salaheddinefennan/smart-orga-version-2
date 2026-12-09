import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronDown,
  Compass,
  MapPin,
  RotateCcw,
  Search,
  SlidersHorizontal,
} from 'lucide-react';
import { useSite } from '../context/SiteContext';
import { sortTripsList } from '../lib/travelSections';
import type { Trip } from '../types/smartorga';
import { TripCard } from './TripCard';

const MIN_BUDGET_FLOOR = 0;
const MAX_BUDGET_CAP = 10000;
const BUDGET_STEP = 100;

export const MobileHeroSearchPanel: React.FC = () => {
  const { lang, isRtl, t, data, trackEvent } = useSite();
  const trips = data?.trips || [];
  const categories = data?.categories || [];
  const destinations = data?.destinations || [];

  const [keyword, setKeyword] = useState('');
  const [destinationSlug, setDestinationSlug] = useState('');
  const [regionFilter, setRegionFilter] = useState<string>('all');
  const [minBudget, setMinBudget] = useState<number>(MIN_BUDGET_FLOOR);
  const [maxBudget, setMaxBudget] = useState<number | null>(null);
  const [showPriceFilter, setShowPriceFilter] = useState(false);
  const [activeThumb, setActiveThumb] = useState<'min' | 'max' | null>(null);
  const sliderTrackRef = useRef<HTMLDivElement | null>(null);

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
      if (regionFilter === 'popular' && !trip.isPopular) return false;
      if (
        regionFilter !== 'all' &&
        regionFilter !== 'popular' &&
        trip.regionKey !== regionFilter
      ) {
        return false;
      }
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

    return sortTripsList(matched, regionFilter === 'popular' ? 'popular' : 'newest');
  }, [trips, destinations, keyword, regionFilter, destinationSlug, minBudget, maxBudget]);

  const isBudgetFiltered = minBudget > MIN_BUDGET_FLOOR || maxBudget !== null;
  const hasActiveFilters =
    Boolean(keyword.trim()) ||
    Boolean(destinationSlug) ||
    regionFilter !== 'all' ||
    isBudgetFiltered;

  const resetAll = () => {
    setKeyword('');
    setDestinationSlug('');
    setRegionFilter('all');
    setMinBudget(MIN_BUDGET_FLOOR);
    setMaxBudget(null);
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
    },
    [maxBudget, minBudget],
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

  const searchPlaceholder =
    lang === 'ar'
      ? 'مثال: تخييم، شلالات، ركوب الأمواج، رحلة...'
      : 'Ex : Bivouac, Cascades, Kitesurf, Trek...';

  return (
    <div data-mobile-search-panel className="relative z-10 -mt-3 pb-6">
      <div className="w-[calc(100%-32px)] sm:w-[calc(100%-48px)] max-w-2xl mx-auto box-border bg-white rounded-2xl border border-slate-200/85 p-3.5 sm:p-4 shadow-[0_6px_26px_-8px_rgba(15,23,42,0.1)] space-y-3">
        {/* A. Search Input */}
        <div className="relative w-full">
          <Search
            className={`w-4 h-4 absolute top-1/2 -translate-y-1/2 start-3.5 pointer-events-none ${
              keyword.trim() ? 'text-[#2D73A5]' : 'text-slate-400'
            }`}
            aria-hidden="true"
          />
          <input
            id="mobile-hero-keyword-search"
            type="search"
            value={keyword}
            onChange={(e) => setKeyword(e.target.value)}
            placeholder={searchPlaceholder}
            aria-label={t.search.keywordLabel}
            className={`w-full box-border h-[44px] rounded-xl border ps-9.5 pe-3 text-[13px] min-[390px]:text-[13.5px] text-slate-900 placeholder:text-slate-400 focus:bg-white focus:border-[#2D73A5] focus:outline-none transition-colors ${
              keyword.trim()
                ? 'border-[#2D73A5]/60 bg-[#EEF5FA]/45 font-medium'
                : 'border-slate-200 bg-white'
            }`}
          />
        </div>

        {/* B. Destination Selector & Price Filter Button */}
        <div className="flex items-center gap-2 max-[339px]:flex-wrap">
          <div className="relative flex-1 min-w-0">
            <MapPin
              className={`w-3.5 h-3.5 min-[414px]:w-4 min-[414px]:h-4 absolute top-1/2 -translate-y-1/2 start-2.5 min-[414px]:start-3 pointer-events-none ${
                destinationSlug ? 'text-[#2D73A5]' : 'text-slate-400'
              }`}
              aria-hidden="true"
            />
            <select
              id="mobile-hero-destination-select"
              aria-label={t.search.destinationLabel}
              value={destinationSlug}
              onChange={(e) => setDestinationSlug(e.target.value)}
              className={`w-full box-border h-[44px] rounded-xl border ps-7 min-[414px]:ps-8 pe-6 min-[414px]:pe-7 text-[12px] min-[414px]:text-[12.5px] sm:text-[13px] text-slate-800 appearance-none truncate focus:bg-white focus:border-[#2D73A5] focus:outline-none transition-colors ${
                destinationSlug
                  ? 'border-[#2D73A5]/60 bg-[#EEF5FA]/45 font-semibold'
                  : 'border-slate-200 bg-white font-medium'
              }`}
            >
              <option value="">{t.search.allDestinations}</option>
              {destinations.map((d) => (
                <option key={d.id} value={d.slug}>
                  {lang === 'ar' ? d.nameAr : d.nameFr}
                </option>
              ))}
            </select>
            <ChevronDown
              className="w-3.5 h-3.5 text-slate-500 absolute top-1/2 -translate-y-1/2 end-2 min-[414px]:end-2.5 pointer-events-none"
              aria-hidden="true"
            />
          </div>

          <button
            type="button"
            onClick={() => setShowPriceFilter((prev) => !prev)}
            aria-expanded={showPriceFilter}
            className={`h-[44px] px-2.5 min-[414px]:px-3 rounded-xl border text-[12px] min-[414px]:text-[12.5px] sm:text-[13px] font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 max-[339px]:w-full transition-colors cursor-pointer ${
              showPriceFilter || isBudgetFiltered
                ? 'border-[#2D73A5] bg-[#EEF5FA] text-[#1D557D]'
                : 'border-slate-200 bg-white text-slate-800 hover:bg-slate-50 active:bg-slate-100'
            }`}
          >
            <SlidersHorizontal className="w-3.5 h-3.5 text-[#2D73A5] shrink-0" aria-hidden="true" />
            <span>{lang === 'ar' ? 'تصفية بالسعر' : 'Filtrer par prix'}</span>
          </button>
        </div>

        {/* Collapsible Price Filter Panel */}
        {showPriceFilter && (
          <div className="rounded-xl border border-slate-200/80 bg-slate-50/80 p-3.5 space-y-3">
            <div className="flex items-center justify-between gap-2 text-xs font-semibold">
              <span className="text-slate-700">{t.search.budgetLabel}</span>
              <span className="text-[#2D73A5] tabular-nums">{budgetSummaryText}</span>
            </div>

            <div
              ref={sliderTrackRef}
              onPointerDown={(e) => startSliderInteraction(e)}
              className="relative h-7 flex items-center cursor-pointer touch-none select-none"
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
                className={`absolute top-1/2 w-5 h-5 rounded-full bg-white border-2 border-[#2D73A5] shadow-xs before:content-[''] before:absolute before:-inset-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2D73A5] transition-transform cursor-grab active:cursor-grabbing ${
                  sliderMinVal >= MAX_BUDGET_CAP - 500 ? 'z-30' : 'z-20'
                } ${activeThumb === 'min' ? 'scale-115 ring-4 ring-[#2D73A5]/20' : ''}`}
              >
                <span className="sr-only">{formatMad(minBudget)}</span>
              </button>

              <button
                type="button"
                role="slider"
                aria-label={lang === 'ar' ? 'الحد الأقصى للميزانية' : 'Prix maximum'}
                aria-valuemin={Math.min(MAX_BUDGET_CAP, minBudget)}
                aria-valuemax={MAX_BUDGET_CAP}
                aria-valuenow={sliderMaxVal}
                aria-valuetext={
                  maxBudget === null ? `${t.search.unlimited} (10 000+ MAD)` : formatMad(maxBudget)
                }
                onPointerDown={(e) => startSliderInteraction(e, 'max')}
                onKeyDown={(e) => handleThumbKeyDown('max', e)}
                style={
                  isRtl
                    ? { right: `${maxPct}%`, transform: 'translate(50%, -50%)' }
                    : { left: `${maxPct}%`, transform: 'translate(-50%, -50%)' }
                }
                className={`absolute top-1/2 z-20 w-5 h-5 rounded-full bg-[#2D73A5] border-2 border-white shadow-xs before:content-[''] before:absolute before:-inset-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2D73A5] transition-transform cursor-grab active:cursor-grabbing ${
                  activeThumb === 'max' ? 'scale-115 ring-4 ring-[#2D73A5]/20' : ''
                }`}
              >
                <span className="sr-only">
                  {maxBudget === null ? t.search.unlimited : formatMad(maxBudget)}
                </span>
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {[
                { label: t.search.unlimited, min: 0, max: null as number | null },
                { label: '≤ 1 000 MAD', min: 0, max: 1000 },
                { label: '≤ 1 500 MAD', min: 0, max: 1500 },
                { label: '≤ 2 500 MAD', min: 0, max: 2500 },
              ].map((preset) => {
                const isSelected = minBudget === preset.min && maxBudget === preset.max;
                return (
                  <button
                    key={preset.label}
                    type="button"
                    onClick={() => {
                      setMinBudget(preset.min);
                      setMaxBudget(preset.max);
                    }}
                    className={`px-2.5 py-1.5 rounded-lg text-[11px] font-semibold transition-colors cursor-pointer ${
                      isSelected
                        ? 'bg-[#2D73A5] text-white'
                        : 'bg-white border border-slate-200 text-slate-700 hover:border-[#2D73A5]/50'
                    }`}
                  >
                    {preset.label}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* C. Primary Category / Region Filter Chips */}
        <div className="pt-2.5 border-t border-slate-100">
          <div
            className="flex flex-wrap items-center gap-1 min-[390px]:gap-1.5 sm:gap-2"
            role="group"
            aria-label={lang === 'ar' ? 'تصفيات الوجهات' : 'Filtres par région'}
          >
            {regionButtons.map((btn) => {
              const active = regionFilter === btn.key;
              return (
                <button
                  key={btn.key}
                  type="button"
                  onClick={() => setRegionFilter(btn.key)}
                  aria-pressed={active}
                  className={`px-2.5 sm:px-3 py-1.5 min-h-[32px] rounded-full text-[11px] sm:text-xs font-semibold leading-none transition-colors whitespace-nowrap cursor-pointer ${
                    active
                      ? 'bg-[#2D73A5] text-white shadow-xs'
                      : 'bg-[#F4F7FA] text-slate-700 hover:bg-[#E7EFF7] active:bg-slate-200'
                  }`}
                >
                  {btn.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* D. Results Count + Optional Reset */}
        <div className="pt-1 flex items-center justify-between gap-2">
          {hasActiveFilters ? (
            <button
              type="button"
              onClick={resetAll}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#2D73A5]/30 bg-[#EEF5FA]/70 px-2.5 py-1.5 text-xs font-semibold text-[#1D557D] hover:bg-[#EEF5FA] cursor-pointer"
            >
              <RotateCcw className="w-3 h-3" aria-hidden="true" />
              <span>{t.search.resetFilters}</span>
            </button>
          ) : (
            <span />
          )}

          <p className="ms-auto text-end text-[13px] text-slate-600 tabular-nums">
            <strong className="font-extrabold text-slate-950">{filteredTrips.length}</strong>{' '}
            <span>{t.search.tripsFound}</span>
          </p>
        </div>
      </div>

      {/* Live Matching Results Grid (rendered cleanly below panel when user actively filters) */}
      {hasActiveFilters && (
        <div className="w-[calc(100%-32px)] sm:w-[calc(100%-48px)] max-w-2xl mx-auto box-border mt-4 space-y-3">
          {filteredTrips.length === 0 ? (
            <div className="bg-white rounded-2xl border border-slate-200/90 px-5 py-8 text-center shadow-[0_1px_3px_rgba(15,23,42,0.04)]">
              <div
                className="w-12 h-12 mx-auto mb-3 rounded-xl bg-[#EEF5FA] border border-[#2D73A5]/15 text-[#2D73A5] flex items-center justify-center"
                aria-hidden="true"
              >
                <Compass className="w-6 h-6" />
              </div>
              <h3 className="text-base font-bold text-slate-900">{t.search.noResultsTitle}</h3>
              <p className="mt-1.5 text-xs text-slate-600 leading-relaxed">{t.search.noResultsDesc}</p>
              <button
                type="button"
                onClick={resetAll}
                className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-[#2D73A5] px-4 py-2 text-xs font-semibold text-white cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{t.search.resetFilters}</span>
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-stretch">
              {filteredTrips.map((trip) => (
                <TripCard
                  key={trip.id}
                  trip={trip}
                  categoryName={categoryMap.get(trip.categorySlug)}
                />
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};

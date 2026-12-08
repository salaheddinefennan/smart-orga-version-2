import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Calendar,
  ChevronLeft,
  ChevronRight,
  Clock,
  MapPin,
  Sparkles,
} from 'lucide-react';
import { useSite } from '../context/SiteContext';
import { resolveSectionTrips } from '../lib/travelSections';
import type { HomepageTravelSection, Trip } from '../types/smartorga';
import { SmartImage } from './SmartImage';

interface TravelSectionCarouselProps {
  section: HomepageTravelSection;
  allTrips: Trip[];
  categoryMap: Map<string, string>;
  /** Preview mode inside /admin disables public analytics pings */
  isPreview?: boolean;
  /** Surface alternation for visual rhythm on homepage */
  surface?: 'slate' | 'white';
}

export const TravelSectionCarousel: React.FC<TravelSectionCarouselProps> = ({
  section,
  allTrips,
  categoryMap,
  isPreview = false,
  surface = 'slate',
}) => {
  const { lang, isRtl, t, trackEvent } = useSite();
  const trackRef = useRef<HTMLDivElement | null>(null);
  const trackedRef = useRef(false);
  const [isPaused, setIsPaused] = useState(false);
  const [prefersReducedMotion, setPrefersReducedMotion] = useState(false);

  const visibleTrips = useMemo(
    () => resolveSectionTrips(section, allTrips),
    [section, allTrips],
  );

  // Respect prefers-reduced-motion strictly
  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const update = () => setPrefersReducedMotion(mq.matches);
    update();
    mq.addEventListener?.('change', update);
    return () => mq.removeEventListener?.('change', update);
  }, []);

  // Privacy-conscious section impression counter (once per mount when scrolled into view)
  useEffect(() => {
    if (isPreview || trackedRef.current || !trackRef.current) return;
    const el = trackRef.current;
    if (typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting) && !trackedRef.current) {
          trackedRef.current = true;
          trackEvent({ type: 'section_view', sectionId: section.id });
          observer.disconnect();
        }
      },
      { threshold: 0.25 },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [isPreview, section.id, trackEvent]);

  const scrollStep = useCallback(
    (direction: 'next' | 'prev') => {
      const container = trackRef.current;
      if (!container) return;
      const firstCard = container.querySelector<HTMLElement>('[data-carousel-card]');
      const cardWidth = firstCard ? firstCard.offsetWidth + 20 : 320;
      const maxScroll = Math.max(0, container.scrollWidth - container.clientWidth);
      if (maxScroll <= 8) return;

      // Normalize movement across LTR and RTL document directions
      const rawDir = direction === 'next' ? 1 : -1;
      const delta = (isRtl ? -rawDir : rawDir) * cardWidth;
      const current = container.scrollLeft;

      if (!isRtl) {
        if (direction === 'next' && current + cardWidth >= maxScroll - 8) {
          container.scrollTo({ left: 0, behavior: prefersReducedMotion ? 'auto' : 'smooth' });
          return;
        }
        if (direction === 'prev' && current <= 8) {
          container.scrollTo({ left: maxScroll, behavior: prefersReducedMotion ? 'auto' : 'smooth' });
          return;
        }
      } else {
        // In RTL browsers scrollLeft is 0 at start and negative toward the end
        const absCurrent = Math.abs(current);
        if (direction === 'next' && absCurrent + cardWidth >= maxScroll - 8) {
          container.scrollTo({ left: 0, behavior: prefersReducedMotion ? 'auto' : 'smooth' });
          return;
        }
        if (direction === 'prev' && absCurrent <= 8) {
          container.scrollTo({ left: -maxScroll, behavior: prefersReducedMotion ? 'auto' : 'smooth' });
          return;
        }
      }

      container.scrollBy({ left: delta, behavior: prefersReducedMotion ? 'auto' : 'smooth' });
    },
    [isRtl, prefersReducedMotion],
  );

  // Configurable autoplay respecting direction, speed, hover/interaction pause, and reduced motion
  useEffect(() => {
    if (
      !section.autoplayEnabled ||
      isPaused ||
      prefersReducedMotion ||
      visibleTrips.length <= 1
    ) {
      return;
    }
    const intervalMs = Math.max(1500, Math.min(15000, section.autoplaySpeed || 4200));
    const timer = window.setInterval(() => {
      const stepDir = section.scrollDirection === 'rtl' ? 'prev' : 'next';
      scrollStep(stepDir);
    }, intervalMs);
    return () => window.clearInterval(timer);
  }, [
    section.autoplayEnabled,
    section.autoplaySpeed,
    section.scrollDirection,
    isPaused,
    prefersReducedMotion,
    visibleTrips.length,
    scrollStep,
  ]);

  if (visibleTrips.length === 0) return null;

  const sectionTitle = lang === 'ar' ? section.titleAr : section.titleFr;
  const sectionSubtitle = lang === 'ar' ? section.subtitleAr : section.subtitleFr;
  const viewAllLabel =
    (lang === 'ar' ? section.viewAllLabelAr : section.viewAllLabelFr) ||
    (lang === 'ar' ? 'عرض جميع الرحلات' : 'Voir tous les voyages');

  const getFitMode = (trip: Trip): 'cover' | 'contain' => {
    if (section.cardImageFit === 'contain') return 'contain';
    if (section.cardImageFit === 'cover') return 'cover';
    return trip.imageDisplayMode === 'contain' ? 'contain' : 'cover';
  };

  return (
    <section
      data-travel-section={section.slug}
      className={`${
        surface === 'slate' ? 'bg-[#F8FAFC]' : 'bg-white'
      } py-10 sm:py-12 overflow-x-clip`}
      onMouseEnter={() => setIsPaused(true)}
      onMouseLeave={() => setIsPaused(false)}
      onFocusCapture={() => setIsPaused(true)}
      onBlurCapture={() => setIsPaused(false)}
      onTouchStart={() => setIsPaused(true)}
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6">
        {/* Section Header */}
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-6 sm:mb-7">
          <div className="max-w-2xl">
            <h2 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight text-balance">
              {sectionTitle}
            </h2>
            {sectionSubtitle && (
              <p className="mt-1.5 text-sm sm:text-[15px] text-slate-600 leading-relaxed">
                {sectionSubtitle}
              </p>
            )}
          </div>

          <div className="flex items-center gap-2.5 shrink-0 self-start sm:self-end">
            {/* Desktop prev/next controls */}
            {visibleTrips.length > 1 && (
              <div className="hidden md:flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => scrollStep('prev')}
                  aria-label={lang === 'ar' ? 'السابق' : 'Précédent'}
                  className="w-9 h-9 rounded-full border border-slate-200 bg-white text-slate-700 hover:border-[#2D73A5] hover:text-[#2D73A5] flex items-center justify-center transition-colors shadow-2xs cursor-pointer"
                >
                  <ChevronLeft className={`w-4 h-4 ${isRtl ? 'rotate-180' : ''}`} />
                </button>
                <button
                  type="button"
                  onClick={() => scrollStep('next')}
                  aria-label={lang === 'ar' ? 'التالي' : 'Suivant'}
                  className="w-9 h-9 rounded-full border border-slate-200 bg-white text-slate-700 hover:border-[#2D73A5] hover:text-[#2D73A5] flex items-center justify-center transition-colors shadow-2xs cursor-pointer"
                >
                  <ChevronRight className={`w-4 h-4 ${isRtl ? 'rotate-180' : ''}`} />
                </button>
              </div>
            )}

            {section.showViewAll && (
              <Link
                to={section.viewAllHref || '/sejours'}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs sm:text-sm font-semibold text-[#2D73A5] hover:border-[#2D73A5] hover:bg-[#EFF6FC]/60 transition-colors whitespace-nowrap"
              >
                <span>{viewAllLabel}</span>
                <ArrowRight
                  className={`w-3.5 h-3.5 ${isRtl ? 'rotate-180' : ''}`}
                  aria-hidden="true"
                />
              </Link>
            )}
          </div>
        </div>

        {/* Horizontal Carousel Track (1:1 square media, mobile peek, 3-4 cards desktop) */}
        <div
          ref={trackRef}
          className="flex gap-4 sm:gap-5 overflow-x-auto no-scrollbar snap-x snap-mandatory pb-2 -mx-4 px-4 sm:mx-0 sm:px-0"
          role="region"
          aria-label={sectionTitle}
        >
          {visibleTrips.map((trip) => {
            const title = lang === 'ar' ? trip.titleAr : trip.titleFr;
            const location = lang === 'ar' ? trip.locationLabelAr : trip.locationLabelFr;
            const duration = lang === 'ar' ? trip.durationAr : trip.durationFr;
            const frequency =
              lang === 'ar' ? trip.departureFrequencyAr : trip.departureFrequencyFr;
            const categoryName = categoryMap.get(trip.categorySlug);
            const hasDiscount = Boolean(
              trip.previousPrice && trip.previousPrice > trip.startingPrice,
            );
            const discountAmount = hasDiscount ? trip.previousPrice! - trip.startingPrice : 0;
            const fitMode = getFitMode(trip);

            return (
              <article
                key={`${section.id}-${trip.id}`}
                data-carousel-card
                className="group snap-start shrink-0 w-[82vw] max-w-[310px] sm:w-[calc(50%-10px)] sm:max-w-none lg:w-[calc(33.333%-14px)] xl:w-[calc(25%-15px)] flex flex-col bg-white rounded-2xl border border-slate-200/90 overflow-hidden shadow-[0_2px_10px_-4px_rgba(15,23,42,0.06)] hover:shadow-[0_14px_30px_-10px_rgba(15,23,42,0.14)] transition-shadow duration-200"
              >
                {/* 1:1 Square Visual Media Container */}
                <Link
                  to={`/sejours/${trip.slug}`}
                  className={`relative block aspect-square overflow-hidden ${
                    fitMode === 'contain' ? 'bg-[#0B1220]' : 'bg-slate-100'
                  }`}
                >
                  <SmartImage
                    src={trip.coverImageUrl || trip.thumbnailUrl}
                    alt={title}
                    fallbackTitle={title}
                    className={`w-full h-full transition-transform duration-300 ${
                      fitMode === 'contain'
                        ? 'object-contain p-1 group-hover:scale-[1.015]'
                        : 'object-cover group-hover:scale-[1.03]'
                    }`}
                  />
                  {/* Subtle top/bottom vignette only in cover mode so promotional posters stay crisp */}
                  {fitMode === 'cover' && (
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-0 bg-gradient-to-t from-slate-950/60 via-transparent to-slate-950/25"
                    />
                  )}

                  {/* Top Badges */}
                  <div className="absolute top-3 inset-x-3 flex items-center justify-between gap-2 text-[11px] font-semibold">
                    {categoryName ? (
                      <span className="truncate bg-[#2D73A5]/95 text-white px-2.5 py-1 rounded-md shadow-xs">
                        {categoryName}
                      </span>
                    ) : (
                      <span />
                    )}
                    {trip.isPopular && (
                      <span className="inline-flex items-center gap-1 bg-amber-400/95 text-slate-950 px-2 py-1 rounded-md shrink-0 shadow-xs">
                        <Sparkles className="w-3 h-3" aria-hidden="true" />
                        {t.tripCard.popular}
                      </span>
                    )}
                  </div>

                  {/* Bottom Badges */}
                  <div className="absolute bottom-3 inset-x-3 flex items-center justify-between gap-2 text-[11px] font-semibold text-white">
                    {hasDiscount ? (
                      <span className="bg-[#119C63] px-2.5 py-1 rounded-md tabular-nums shadow-xs">
                        -{discountAmount} {trip.currency}
                      </span>
                    ) : (
                      <span />
                    )}
                    <span className="inline-flex items-center gap-1 bg-slate-950/75 backdrop-blur-[2px] px-2.5 py-1 rounded-md">
                      <Clock className="w-3 h-3" aria-hidden="true" />
                      {duration}
                    </span>
                  </div>
                </Link>

                {/* Card Content */}
                <div className="p-4 flex flex-col flex-1">
                  <div className="flex items-center gap-1.5 text-[11px] font-medium text-slate-500 mb-1.5">
                    <MapPin className="w-3.5 h-3.5 text-[#2D73A5] shrink-0" aria-hidden="true" />
                    <span className="truncate">{location}</span>
                  </div>

                  <h3 className="text-[15px] font-bold text-slate-900 leading-snug line-clamp-2 group-hover:text-[#2D73A5] transition-colors">
                    <Link to={`/sejours/${trip.slug}`}>{title}</Link>
                  </h3>

                  <div className="mt-2.5 flex items-center gap-1.5 text-xs text-slate-600">
                    <Calendar className="w-3.5 h-3.5 text-[#119C63] shrink-0" aria-hidden="true" />
                    <span className="truncate">{frequency}</span>
                  </div>

                  {/* Footer Price + Details CTA */}
                  <div className="mt-auto pt-3.5 mt-3.5 border-t border-slate-100 flex items-end justify-between gap-2">
                    <div className="tabular-nums">
                      <div className="flex items-baseline gap-1.5">
                        <span className="text-lg font-extrabold text-slate-900">
                          {trip.startingPrice}{' '}
                          <span className="text-xs font-bold text-slate-700">{trip.currency}</span>
                        </span>
                        {hasDiscount && (
                          <span className="text-xs text-slate-400 line-through">
                            {trip.previousPrice}
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-slate-400">{t.tripCard.perPerson}</p>
                    </div>

                    <Link
                      to={`/sejours/${trip.slug}`}
                      className="inline-flex items-center gap-1 rounded-lg bg-[#EFF6FC] px-3 py-1.5 text-xs font-bold text-[#2D73A5] hover:bg-[#2D73A5] hover:text-white transition-colors whitespace-nowrap"
                    >
                      <span>{t.hero.viewTrip}</span>
                      <ArrowRight
                        className={`w-3.5 h-3.5 ${isRtl ? 'rotate-180' : ''}`}
                        aria-hidden="true"
                      />
                    </Link>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      </div>
    </section>
  );
};

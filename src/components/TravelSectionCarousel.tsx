import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Calendar,
  ChevronLeft,
  ChevronRight,
  Clock,
  Compass,
  MapPin,
  Sparkles,
} from 'lucide-react';
import { useSite } from '../context/SiteContext';
import {
  getFeaturedCardDepartureCityLabel,
  getFeaturedCardDepartureLabel,
  getFeaturedCardDurationLabel,
  getSafeSectionBackgroundColor,
  isFeaturedHighlightSection,
  resolveSectionTrips,
} from '../lib/travelSections';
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
  const { lang, isRtl, t, data, trackEvent } = useSite();
  const trackRef = useRef<HTMLDivElement | null>(null);
  const trackedRef = useRef(false);
  const wheelTargetRef = useRef<number | null>(null);
  const wheelRafRef = useRef<number | null>(null);
  const wheelSnapTimeoutRef = useRef<number | null>(null);
  const lastWheelMoveAtRef = useRef<number>(0);
  const suppressClickRef = useRef(false);
  const dragStateRef = useRef<{
    active: boolean;
    dragged: boolean;
    startX: number;
    startScrollLeft: number;
  }>({
    active: false,
    dragged: false,
    startX: 0,
    startScrollLeft: 0,
  });

  const [isPaused, setIsPaused] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [prefersReducedMotion, setPrefersReducedMotion] = useState(false);
  const [canScroll, setCanScroll] = useState(true);

  const visibleTrips = useMemo(
    () => resolveSectionTrips(section, allTrips),
    [section, allTrips],
  );
  const isFeatured = isFeaturedHighlightSection(section);

  // Respect prefers-reduced-motion strictly
  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const update = () => setPrefersReducedMotion(mq.matches);
    update();
    mq.addEventListener?.('change', update);
    return () => mq.removeEventListener?.('change', update);
  }, []);

  const cancelWheelAnimation = useCallback(() => {
    if (wheelRafRef.current !== null) {
      window.cancelAnimationFrame(wheelRafRef.current);
      wheelRafRef.current = null;
    }
    if (wheelSnapTimeoutRef.current !== null) {
      window.clearTimeout(wheelSnapTimeoutRef.current);
      wheelSnapTimeoutRef.current = null;
    }
    wheelTargetRef.current = null;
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
      cancelWheelAnimation();
      container.style.scrollSnapType = '';
      container.style.scrollBehavior = '';

      const firstCard = container.querySelector<HTMLElement>('[data-carousel-card]');
      const gap = parseFloat(window.getComputedStyle(container).columnGap || '16') || 16;
      const singleCardStep = firstCard ? firstCard.offsetWidth + gap : isFeatured ? 220 : 320;
      const cardWidth =
        isFeatured && window.innerWidth >= 768 ? singleCardStep * 2 : singleCardStep;
      const maxScroll = Math.max(0, container.scrollWidth - container.clientWidth);
      if (maxScroll <= 8) return;

      // Normalize movement across LTR and RTL document directions
      const rawDir = direction === 'next' ? 1 : -1;
      const delta = (isRtl ? -rawDir : rawDir) * cardWidth;
      const current = container.scrollLeft;

      if (!isRtl) {
        if (direction === 'next' && current >= maxScroll - 8) {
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
        if (direction === 'next' && absCurrent >= maxScroll - 8) {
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
    [cancelWheelAnimation, isFeatured, isRtl, prefersReducedMotion],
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

  const discoveryBgImage = useMemo(() => {
    const visibleIds = new Set(visibleTrips.map((tr) => tr.id));
    const visibleUrls = new Set(
      visibleTrips.flatMap((tr) => [tr.coverImageUrl, tr.thumbnailUrl].filter(Boolean)),
    );

    const alternateTrip = allTrips.find(
      (tr) =>
        tr.status === 'published' &&
        !visibleIds.has(tr.id) &&
        tr.imageDisplayMode !== 'contain' &&
        Boolean(tr.coverImageUrl || tr.thumbnailUrl),
    );
    if (alternateTrip) {
      return alternateTrip.coverImageUrl || alternateTrip.thumbnailUrl;
    }

    const alternateDestination = (data?.destinations || []).find(
      (d) => d.isPublished && d.coverImageUrl && !visibleUrls.has(d.coverImageUrl),
    );
    if (alternateDestination) {
      return alternateDestination.coverImageUrl;
    }

    const alternateGallery = (data?.gallery || []).find(
      (g) => g.isPublished && g.imageUrl && !visibleUrls.has(g.imageUrl),
    );
    if (alternateGallery) {
      return alternateGallery.imageUrl;
    }

    return '/src/assets/images/hero_imlil_agafay_1796692158384.jpg';
  }, [allTrips, visibleTrips, data?.destinations, data?.gallery]);

  // Detect whether the carousel track overflows on the current viewport so arrows are always meaningful
  useEffect(() => {
    const el = trackRef.current;
    if (!el) return;
    const measure = () => {
      setCanScroll(el.scrollWidth - el.clientWidth > 8);
    };
    measure();
    if (typeof ResizeObserver !== 'undefined') {
      const ro = new ResizeObserver(measure);
      ro.observe(el);
      return () => ro.disconnect();
    }
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  }, [visibleTrips.length, isFeatured]);

  // Desktop mouse-wheel horizontal scrolling (vertical wheel -> smooth horizontal movement; trackpad deltaX untouched)
  useEffect(() => {
    const container = trackRef.current;
    if (!container) return;

    const getProgress = () => {
      const maxScroll = Math.max(0, container.scrollWidth - container.clientWidth);
      const raw = isRtl ? Math.abs(container.scrollLeft) : container.scrollLeft;
      return Math.max(0, Math.min(maxScroll, raw));
    };

    const setProgress = (progress: number, maxScroll: number) => {
      const clamped = Math.max(0, Math.min(maxScroll, progress));
      container.scrollLeft = isRtl ? -clamped : clamped;
    };

    const handleWheel = (e: WheelEvent) => {
      const maxScroll = Math.max(0, container.scrollWidth - container.clientWidth);
      if (maxScroll <= 4) return;

      let deltaY = e.deltaY;
      if (e.deltaMode === 1) deltaY *= 36;
      else if (e.deltaMode === 2) deltaY *= container.clientHeight;

      let deltaX = e.deltaX;
      if (e.deltaMode === 1) deltaX *= 36;
      else if (e.deltaMode === 2) deltaX *= container.clientWidth;

      // Preserve native trackpad horizontal scrolling when horizontal gesture dominates
      if (Math.abs(deltaX) > Math.abs(deltaY)) {
        cancelWheelAnimation();
        container.style.scrollSnapType = '';
        container.style.scrollBehavior = '';
        return;
      }

      if (Math.abs(deltaY) < 0.5) return;

      const current = getProgress();
      const baseTarget = wheelTargetRef.current !== null ? wheelTargetRef.current : current;
      const now = performance.now();
      const atStartAndScrollingUp = deltaY < 0 && baseTarget <= 1;
      const atEndAndScrollingDown = deltaY > 0 && baseTarget >= maxScroll - 1;

      // Allow normal vertical page scrolling once paused past the carousel boundary
      if (atStartAndScrollingUp || atEndAndScrollingDown) {
        if (now - lastWheelMoveAtRef.current < 420) {
          e.preventDefault();
        }
        return;
      }

      e.preventDefault();
      lastWheelMoveAtRef.current = now;
      setIsPaused(true);

      const nextTarget = Math.max(0, Math.min(maxScroll, baseTarget + deltaY * 1.15));
      wheelTargetRef.current = nextTarget;

      if (wheelSnapTimeoutRef.current !== null) {
        window.clearTimeout(wheelSnapTimeoutRef.current);
        wheelSnapTimeoutRef.current = null;
      }

      container.style.scrollSnapType = 'none';
      container.style.scrollBehavior = 'auto';

      if (prefersReducedMotion) {
        setProgress(nextTarget, maxScroll);
        wheelTargetRef.current = null;
        container.style.scrollSnapType = '';
        container.style.scrollBehavior = '';
        return;
      }

      if (wheelRafRef.current === null) {
        let animated = current;
        const tick = () => {
          const target = wheelTargetRef.current;
          if (target === null) {
            wheelRafRef.current = null;
            return;
          }
          const latestMax = Math.max(0, container.scrollWidth - container.clientWidth);
          const diff = target - animated;
          if (Math.abs(diff) <= 0.6) {
            setProgress(target, latestMax);
            wheelRafRef.current = null;
            wheelTargetRef.current = null;
            wheelSnapTimeoutRef.current = window.setTimeout(() => {
              container.style.scrollSnapType = '';
              container.style.scrollBehavior = '';
              wheelSnapTimeoutRef.current = null;
            }, 140);
            return;
          }
          animated += diff * 0.24;
          setProgress(animated, latestMax);
          wheelRafRef.current = window.requestAnimationFrame(tick);
        };
        wheelRafRef.current = window.requestAnimationFrame(tick);
      }
    };

    container.addEventListener('wheel', handleWheel, { passive: false });
    return () => {
      container.removeEventListener('wheel', handleWheel);
      cancelWheelAnimation();
    };
  }, [cancelWheelAnimation, isRtl, prefersReducedMotion]);

  // Desktop mouse click-and-drag scrolling with click preservation on cards/links
  const handleMouseDown = useCallback(
    (e: React.MouseEvent<HTMLDivElement>) => {
      if (e.button !== 0) return;
      const container = trackRef.current;
      if (!container) return;
      if (container.scrollWidth - container.clientWidth <= 4) return;

      cancelWheelAnimation();
      setIsPaused(true);

      dragStateRef.current = {
        active: true,
        dragged: false,
        startX: e.clientX,
        startScrollLeft: container.scrollLeft,
      };

      const handleMouseMove = (moveEvent: MouseEvent) => {
        const drag = dragStateRef.current;
        if (!drag.active) return;
        if ((moveEvent.buttons & 1) === 0) {
          handleMouseUp();
          return;
        }
        const dx = moveEvent.clientX - drag.startX;

        if (!drag.dragged && Math.abs(dx) > 6) {
          drag.dragged = true;
          setIsDragging(true);
          window.getSelection()?.removeAllRanges();
          container.style.scrollSnapType = 'none';
          container.style.scrollBehavior = 'auto';
        }

        if (drag.dragged) {
          moveEvent.preventDefault();
          container.scrollLeft = drag.startScrollLeft - dx;
        }
      };

      const handleMouseUp = () => {
        window.removeEventListener('mousemove', handleMouseMove);
        window.removeEventListener('mouseup', handleMouseUp);
        window.removeEventListener('blur', handleMouseUp);

        const wasDragged = dragStateRef.current.dragged;
        dragStateRef.current.active = false;
        dragStateRef.current.dragged = false;
        setIsDragging(false);

        if (wasDragged) {
          suppressClickRef.current = true;
          window.setTimeout(() => {
            suppressClickRef.current = false;
          }, 60);
          container.style.scrollSnapType = '';
          container.style.scrollBehavior = '';
        }
      };

      window.addEventListener('mousemove', handleMouseMove);
      window.addEventListener('mouseup', handleMouseUp);
      window.addEventListener('blur', handleMouseUp);
    },
    [cancelWheelAnimation],
  );

  const handleTrackClickCapture = useCallback((e: React.MouseEvent<HTMLDivElement>) => {
    if (suppressClickRef.current) {
      e.preventDefault();
      e.stopPropagation();
      suppressClickRef.current = false;
    }
  }, []);

  if (visibleTrips.length === 0) return null;

  const sectionTitle = lang === 'ar' ? section.titleAr : section.titleFr;
  const sectionSubtitle = lang === 'ar' ? section.subtitleAr : section.subtitleFr;
  const viewAllLabel =
    (lang === 'ar' ? section.viewAllLabelAr : section.viewAllLabelFr) ||
    (lang === 'ar' ? 'عرض جميع الرحلات' : 'Voir tous les voyages');
  const featuredBgColor = isFeatured
    ? getSafeSectionBackgroundColor(section.backgroundColor)
    : undefined;

  const getFitMode = (trip: Trip): 'cover' | 'contain' => {
    if (section.cardImageFit === 'contain') return 'contain';
    if (section.cardImageFit === 'cover') return 'cover';
    return trip.imageDisplayMode === 'contain' ? 'contain' : 'cover';
  };

  return (
    <section
      data-travel-section={section.slug}
      data-presentation={isFeatured ? 'featured_highlight' : 'standard'}
      style={isFeatured ? { backgroundColor: featuredBgColor } : undefined}
      className={`${
        isFeatured
          ? 'border-y border-amber-900/10 pt-7 pb-5 sm:pt-9 sm:pb-6'
          : `${surface === 'slate' ? 'bg-[#F8FAFC]' : 'bg-white'} py-14 sm:py-16`
      } overflow-x-clip`}
      onMouseEnter={() => setIsPaused(true)}
      onMouseLeave={() => setIsPaused(false)}
      onFocusCapture={() => setIsPaused(true)}
      onBlurCapture={() => setIsPaused(false)}
      onTouchStart={() => {
        cancelWheelAnimation();
        setIsPaused(true);
      }}
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6">
        {/* Section Header */}
        <div
          className={`flex flex-col sm:flex-row sm:items-end justify-between gap-3.5 sm:gap-6 ${
            isFeatured ? 'mb-4 sm:mb-5' : 'mb-7 sm:mb-8'
          }`}
        >
          <div className="max-w-2xl">
            {isFeatured ? (
              <>
                <div className="w-9 h-0.5 bg-[#D97706] rounded-full mb-2" aria-hidden="true" />
                <p className="text-[11px] font-bold uppercase tracking-[0.08em] text-[#B45309] mb-0.5">
                  {lang === 'ar' ? 'مختارات في الواجهة' : 'Sélection à la une'}
                </p>
              </>
            ) : (
              <div className="w-8 h-0.5 bg-[#2D73A5] rounded-full mb-3" aria-hidden="true" />
            )}
            <h2
              className={`font-extrabold text-slate-900 tracking-[-0.02em] leading-[1.18] text-balance ${
                isFeatured ? 'text-xl sm:text-[26px]' : 'text-2xl sm:text-[30px]'
              }`}
            >
              {sectionTitle}
            </h2>
            {sectionSubtitle && (
              <p
                className={
                  isFeatured
                    ? 'mt-1 text-xs sm:text-sm text-slate-600 leading-relaxed line-clamp-2'
                    : 'mt-2 text-sm sm:text-[15.5px] text-slate-600 leading-relaxed'
                }
              >
                {sectionSubtitle}
              </p>
            )}
          </div>

          <div className="flex items-center gap-2 sm:gap-2.5 shrink-0 self-start sm:self-end max-w-full">
            {/* Carousel prev/next controls (always accessible on desktop and mobile when overflowing) */}
            {canScroll && (
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => scrollStep('prev')}
                  aria-label={lang === 'ar' ? 'السابق' : 'Précédent'}
                  className={`w-9 h-9 sm:w-10 sm:h-10 rounded-lg border bg-white text-slate-700 flex items-center justify-center transition-colors shadow-[0_1px_2px_rgba(15,23,42,0.04)] cursor-pointer ${
                    isFeatured
                      ? 'border-amber-900/15 hover:border-[#D97706] hover:text-[#B45309] hover:bg-amber-50/70'
                      : 'border-slate-200/90 hover:border-[#2D73A5] hover:text-[#2D73A5] hover:bg-[#EEF5FA]/50'
                  }`}
                >
                  <ChevronLeft className={`w-4 h-4 ${isRtl ? 'rotate-180' : ''}`} />
                </button>
                <button
                  type="button"
                  onClick={() => scrollStep('next')}
                  aria-label={lang === 'ar' ? 'التالي' : 'Suivant'}
                  className={`w-9 h-9 sm:w-10 sm:h-10 rounded-lg border bg-white text-slate-700 flex items-center justify-center transition-colors shadow-[0_1px_2px_rgba(15,23,42,0.04)] cursor-pointer ${
                    isFeatured
                      ? 'border-amber-900/15 hover:border-[#D97706] hover:text-[#B45309] hover:bg-amber-50/70'
                      : 'border-slate-200/90 hover:border-[#2D73A5] hover:text-[#2D73A5] hover:bg-[#EEF5FA]/50'
                  }`}
                >
                  <ChevronRight className={`w-4 h-4 ${isRtl ? 'rotate-180' : ''}`} />
                </button>
              </div>
            )}

            {section.showViewAll && (
              <Link
                to={section.viewAllHref || '/sejours'}
                className="group/view inline-flex items-center justify-center gap-1.5 h-9 sm:h-10 rounded-lg border border-[#2D73A5]/45 bg-white px-3 sm:px-3.5 text-xs sm:text-[13px] font-semibold leading-none text-[#2D73A5] shadow-[0_1px_2px_rgba(45,115,165,0.06)] transition-all duration-200 ease-out motion-reduce:transition-none whitespace-nowrap shrink-0 active:bg-[#EEF5FA] active:scale-[0.98] md:hover:border-[#2D73A5] md:hover:bg-[#2D73A5] md:hover:text-white md:hover:shadow-[0_2px_8px_rgba(45,115,165,0.22)] md:active:bg-[#235D87] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2D73A5]/40 focus-visible:ring-offset-1"
              >
                <span>{viewAllLabel}</span>
                <ArrowRight
                  className={`w-3.5 h-3.5 shrink-0 transition-transform duration-200 motion-reduce:transition-none ${
                    isRtl
                      ? 'rotate-180 md:group-hover/view:-translate-x-0.5'
                      : 'md:group-hover/view:translate-x-0.5'
                  }`}
                  aria-hidden="true"
                />
              </Link>
            )}
          </div>
        </div>

        {/* Horizontal Carousel Track (next-card peek, arrow + wheel + drag + swipe + trackpad) */}
        <div
          ref={trackRef}
          onMouseDown={handleMouseDown}
          onClickCapture={handleTrackClickCapture}
          onDragStart={(e) => e.preventDefault()}
          className={`flex items-stretch ${
            isFeatured ? 'gap-3 sm:gap-3.5 pt-0.5 pb-1' : 'gap-4 sm:gap-5 pt-1 pb-3'
          } overflow-x-auto no-scrollbar snap-x snap-mandatory md:snap-proximity scroll-px-4 sm:scroll-px-0 -mx-4 px-4 sm:mx-0 sm:px-0 ${
            canScroll ? 'md:cursor-grab' : ''
          } ${isDragging ? 'cursor-grabbing select-none [&_*]:!cursor-grabbing' : ''}`}
          role="region"
          aria-label={sectionTitle}
        >
          {visibleTrips.map((trip) => {
            const title = lang === 'ar' ? trip.titleAr : trip.titleFr;
            const fitMode = getFitMode(trip);

            if (isFeatured) {
              const departureLabel = getFeaturedCardDepartureLabel(trip, lang);
              const durationLabel = getFeaturedCardDurationLabel(trip, lang);
              const departureCityLabel = getFeaturedCardDepartureCityLabel(trip);

              return (
                <Link
                  key={`${section.id}-${trip.id}`}
                  to={`/sejours/${trip.slug}`}
                  draggable={false}
                  data-carousel-card
                  className={`group snap-start shrink-0 w-[52vw] max-w-[210px] sm:w-[calc((100%-28px)/2.98)] sm:max-w-none md:w-[calc((100%-42px)/3.95)] lg:w-[calc((100%-56px)/4.82)] xl:w-[calc((100%-56px)/5.38)] flex flex-col rounded-xl border border-amber-900/12 bg-white overflow-hidden shadow-[0_3px_14px_-6px_rgba(120,75,20,0.10)] transition-[transform,box-shadow,border-color] duration-200 ease-out motion-reduce:transition-none ${
                    !isDragging
                      ? 'md:hover:-translate-y-0.5 md:hover:border-amber-700/35 md:hover:shadow-[0_10px_24px_-10px_rgba(120,75,20,0.18)] motion-reduce:md:hover:translate-y-0'
                      : ''
                  }`}
                >
                  {/* Compact Thumbnail / Main Image */}
                  <div
                    className={`relative aspect-[16/10] shrink-0 overflow-hidden ${
                      fitMode === 'contain' ? 'bg-[#0B1220]' : 'bg-amber-50/40'
                    }`}
                  >
                    <SmartImage
                      src={trip.thumbnailUrl || trip.coverImageUrl}
                      alt={title}
                      fallbackTitle={title}
                      sizes="(max-width: 640px) 52vw, (max-width: 1024px) 26vw, 225px"
                      className={`w-full h-full transition-transform duration-200 ease-out motion-reduce:transition-none ${
                        fitMode === 'contain'
                          ? 'object-contain p-1.5 md:group-hover:scale-[1.02] motion-reduce:md:group-hover:scale-100'
                          : 'object-cover md:group-hover:scale-[1.03] motion-reduce:md:group-hover:scale-100'
                      }`}
                    />
                    {fitMode === 'cover' && (
                      <div
                        aria-hidden="true"
                        className="pointer-events-none absolute inset-0 bg-gradient-to-t from-slate-950/20 via-transparent to-slate-950/25"
                      />
                    )}
                    <span className="pointer-events-none absolute top-2 start-2 inline-flex items-center rounded bg-slate-950/70 backdrop-blur-[4px] border border-white/15 px-1.5 py-0.5 text-[9.5px] font-bold uppercase tracking-wider text-amber-200">
                      {lang === 'ar' ? 'في الواجهة' : 'À la une'}
                    </span>
                  </div>

                  {/* Compact Informative Body: Title + Departure/Schedule + Duration + Optional City + Price */}
                  <div className="p-2.5 sm:p-3 flex flex-col flex-1">
                    <h3 className="text-[13px] sm:text-[13.5px] font-bold text-slate-900 leading-[1.35] tracking-[-0.01em] line-clamp-2 min-h-[2.7em] transition-colors group-hover:text-[#B45309]">
                      {title}
                    </h3>

                    {(departureLabel || durationLabel || departureCityLabel) && (
                      <div className="mt-2 space-y-1 text-[11px] leading-snug text-slate-600">
                        {departureLabel && (
                          <div className="flex items-center gap-1.5 min-w-0">
                            <Calendar className="w-3 h-3 text-[#B45309] shrink-0" aria-hidden="true" />
                            <span className="truncate font-medium text-slate-700">
                              {departureLabel}
                            </span>
                          </div>
                        )}
                        {durationLabel && (
                          <div className="flex items-center gap-1.5 min-w-0">
                            <Clock className="w-3 h-3 text-slate-400 shrink-0" aria-hidden="true" />
                            <span className="truncate text-slate-600">{durationLabel}</span>
                          </div>
                        )}
                        {departureCityLabel && (
                          <div className="flex items-center gap-1.5 min-w-0">
                            <MapPin className="w-3 h-3 text-slate-400 shrink-0" aria-hidden="true" />
                            <span className="truncate text-[10.5px] text-slate-500">
                              {departureCityLabel}
                            </span>
                          </div>
                        )}
                      </div>
                    )}

                    <div className="mt-auto pt-2.5 border-t border-amber-900/10 flex items-baseline gap-1 tabular-nums">
                      <span className="text-[18px] sm:text-[19px] font-extrabold text-slate-950 leading-none tracking-tight">
                        {trip.startingPrice}
                      </span>
                      <span className="text-[10px] font-bold uppercase tracking-wide text-[#B45309]">
                        {trip.currency}
                      </span>
                    </div>
                  </div>
                </Link>
              );
            }

            const location = lang === 'ar' ? trip.locationLabelAr : trip.locationLabelFr;
            const duration = lang === 'ar' ? trip.durationAr : trip.durationFr;
            const frequency =
              lang === 'ar' ? trip.departureFrequencyAr : trip.departureFrequencyFr;
            const categoryName = categoryMap.get(trip.categorySlug);
            const hasDiscount = Boolean(
              trip.previousPrice && trip.previousPrice > trip.startingPrice,
            );
            const discountAmount = hasDiscount ? trip.previousPrice! - trip.startingPrice : 0;

            return (
              <article
                key={`${section.id}-${trip.id}`}
                data-carousel-card
                className={`group snap-start shrink-0 w-[78vw] max-w-[305px] sm:w-[calc((100%-40px)/2.22)] sm:max-w-none lg:w-[calc((100%-60px)/3.2)] xl:w-[calc((100%-80px)/4.18)] flex flex-col bg-white overflow-hidden transition-[transform,box-shadow,border-color] duration-200 ease-out motion-reduce:transition-none rounded-xl border border-slate-200/85 shadow-[0_1px_3px_rgba(15,23,42,0.04),0_6px_16px_-6px_rgba(15,23,42,0.06)] ${
                  !isDragging
                    ? 'md:hover:-translate-y-0.5 md:hover:border-slate-300/90 md:hover:shadow-[0_14px_30px_-12px_rgba(15,23,42,0.14)] motion-reduce:md:hover:translate-y-0'
                    : ''
                }`}
              >
                {/* Consistent 4:3 Media Container */}
                <Link
                  to={`/sejours/${trip.slug}`}
                  draggable={false}
                  className={`relative block aspect-[4/3] overflow-hidden ${
                    fitMode === 'contain' ? 'bg-[#0B1220]' : 'bg-slate-100'
                  }`}
                >
                  <SmartImage
                    src={trip.coverImageUrl || trip.thumbnailUrl}
                    alt={title}
                    fallbackTitle={title}
                    className={`w-full h-full transition-transform duration-200 ease-out motion-reduce:transition-none ${
                      fitMode === 'contain'
                        ? 'object-contain p-1.5 md:group-hover:scale-[1.015] motion-reduce:md:group-hover:scale-100'
                        : 'object-cover md:group-hover:scale-[1.02] motion-reduce:md:group-hover:scale-100'
                    }`}
                  />
                  {/* Measured contrast scrim in cover mode for guaranteed overlay legibility */}
                  {fitMode === 'cover' && (
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-0 bg-gradient-to-t from-slate-950/75 via-slate-950/10 to-slate-950/35"
                    />
                  )}

                  {/* Top Overlays */}
                  <div className="absolute top-3 inset-x-3 flex items-center justify-between gap-2 text-[11px]">
                    {categoryName ? (
                      <span className="truncate bg-slate-950/65 backdrop-blur-[4px] border border-white/15 text-white font-medium px-2.5 py-1 rounded-md">
                        {categoryName}
                      </span>
                    ) : (
                      <span />
                    )}
                    {trip.isPopular && (
                      <span className="inline-flex items-center gap-1 bg-white/95 backdrop-blur-[4px] text-slate-900 font-semibold px-2 py-1 rounded-md shrink-0 shadow-xs">
                        <Sparkles className="w-3 h-3 text-amber-500" aria-hidden="true" />
                        {t.tripCard.popular}
                      </span>
                    )}
                  </div>

                  {/* Bottom Overlays */}
                  <div className="absolute bottom-3 inset-x-3 flex items-center justify-between gap-2 text-[11px] text-white">
                    {hasDiscount ? (
                      <span className="bg-[#119C63]/95 backdrop-blur-[2px] text-white font-semibold px-2.5 py-1 rounded-md tabular-nums shadow-xs">
                        -{discountAmount} {trip.currency}
                      </span>
                    ) : (
                      <span />
                    )}
                    <span className="inline-flex items-center gap-1.5 bg-slate-950/75 backdrop-blur-[4px] border border-white/15 font-medium px-2.5 py-1 rounded-md shrink-0">
                      <Clock className="w-3 h-3 text-slate-200" aria-hidden="true" />
                      {duration}
                    </span>
                  </div>
                </Link>

                {/* Card Content */}
                <div className="p-4 flex flex-col flex-1">
                  <div className="flex items-center gap-1.5 text-xs font-medium text-slate-500 mb-1.5">
                    <MapPin
                      className={`w-3.5 h-3.5 shrink-0 ${
                        isFeatured ? 'text-[#B45309]' : 'text-[#2D73A5]'
                      }`}
                      aria-hidden="true"
                    />
                    <span className="truncate">{location}</span>
                  </div>

                  <h3
                    className={`text-[15px] font-bold text-slate-900 leading-[1.4] tracking-[-0.01em] text-pretty line-clamp-3 min-h-[4.2em] transition-colors ${
                      isFeatured ? 'group-hover:text-[#B45309]' : 'group-hover:text-[#2D73A5]'
                    }`}
                  >
                    <Link to={`/sejours/${trip.slug}`} draggable={false}>
                      {title}
                    </Link>
                  </h3>

                  <div className="mt-2.5 mb-3.5 flex items-center justify-between gap-2 text-xs text-slate-600">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <Calendar className="w-3.5 h-3.5 text-[#119C63] shrink-0" aria-hidden="true" />
                      <span className="truncate font-medium text-slate-700">{frequency}</span>
                    </div>
                    {isFeatured && trip.isAvailable !== false && (
                      <span className="text-[11px] font-semibold text-[#119C63] shrink-0">
                        {lang === 'ar' ? 'متاح' : 'Disponible'}
                      </span>
                    )}
                  </div>

                  {/* Footer Price + Details CTA */}
                  <div className="mt-auto pt-3.5 border-t border-slate-100">
                    <div className="flex items-center justify-between gap-2 mb-1.5">
                      <span className="text-[11px] font-medium text-slate-500">
                        {t.tripCard.perPerson}
                      </span>
                      {hasDiscount && (
                        <span className="text-[12.5px] font-medium text-slate-500 line-through decoration-slate-400/90 tabular-nums shrink-0">
                          {trip.previousPrice} {trip.currency}
                        </span>
                      )}
                    </div>

                    <div className="flex items-center justify-between gap-2">
                      <div className="tabular-nums flex items-baseline gap-1 min-w-0">
                        <span className="text-[21px] font-extrabold text-slate-950 leading-none tracking-tight">
                          {trip.startingPrice}
                        </span>
                        <span
                          className={`text-xs font-bold ${
                            isFeatured ? 'text-[#B45309]' : 'text-[#2D73A5]'
                          }`}
                        >
                          {trip.currency}
                        </span>
                      </div>

                      <Link
                        to={`/sejours/${trip.slug}`}
                        draggable={false}
                        className={`inline-flex items-center justify-center gap-1.5 rounded-lg border px-2.5 sm:px-3 py-2 text-[11.5px] sm:text-xs font-bold transition-colors whitespace-nowrap shrink-0 ${
                          isFeatured
                            ? 'border-amber-700/25 bg-[#FBF4E8] text-[#92400E] group-hover:bg-[#B45309] group-hover:text-white group-hover:border-[#B45309]'
                            : 'border-[#2D73A5]/20 bg-[#EEF5FA]/90 text-[#1D557D] group-hover:bg-[#2D73A5] group-hover:text-white group-hover:border-[#2D73A5]'
                        }`}
                      >
                        <span>{t.hero.viewTrip}</span>
                        <ArrowRight
                          className={`w-3.5 h-3.5 ${isRtl ? 'rotate-180' : ''}`}
                          aria-hidden="true"
                        />
                      </Link>
                    </div>
                  </div>
                </div>
              </article>
            );
          })}

          {/* Final "Discover More Trips" Carousel Card (standard sections only) */}
          {!isFeatured && (
            <Link
              to="/sejours"
              draggable={false}
              data-carousel-card
              aria-label={
                lang === 'ar'
                  ? 'اكتشف جميع رحلاتنا — اكتشف الرحلات'
                  : 'Découvrez tous nos séjours — Voir tous les voyages'
              }
              className={`group snap-start shrink-0 w-[77vw] max-w-[300px] sm:w-[calc((100%-40px)/2.22)] sm:max-w-none lg:w-[calc((100%-60px)/3.2)] xl:w-[calc((100%-80px)/4.18)] relative flex flex-col justify-between rounded-xl border border-[#2D73A5]/35 overflow-hidden bg-[#0F2940] text-white shadow-[0_1px_3px_rgba(15,23,42,0.08),0_8px_20px_-6px_rgba(15,23,42,0.16)] transition-[transform,box-shadow,border-color] duration-200 ease-out motion-reduce:transition-none min-h-[340px] ${
                !isDragging
                  ? 'md:hover:-translate-y-0.5 md:hover:border-[#2D73A5]/65 md:hover:shadow-[0_16px_32px_-12px_rgba(15,23,42,0.26)] motion-reduce:md:hover:translate-y-0'
                  : ''
              }`}
            >
              {/* Clear travel background with subtle Smart Orga brand tint and restrained readability gradient */}
              <div aria-hidden="true" className="absolute inset-0 overflow-hidden">
                <SmartImage
                  src={discoveryBgImage}
                  alt=""
                  className="w-full h-full object-cover transition-transform duration-200 ease-out md:group-hover:scale-[1.02] motion-reduce:transition-none motion-reduce:md:group-hover:scale-100"
                />
                <div className="absolute inset-0 bg-gradient-to-br from-[#164C78]/36 via-[#2D73A5]/26 to-[#119C63]/32" />
                <div className="absolute inset-0 bg-gradient-to-b from-slate-950/50 via-slate-950/15 to-slate-950/65" />
              </div>

              <div className="relative z-10 flex flex-col justify-between flex-1 p-5 sm:p-6">
                <div>
                  <div
                    className="w-11 h-11 rounded-lg bg-slate-950/30 border border-white/30 backdrop-blur-md flex items-center justify-center text-white shadow-xs mb-5 transition-transform duration-200 group-hover:scale-105"
                    aria-hidden="true"
                  >
                    <Compass className="w-5 h-5" />
                  </div>

                  <p className="text-[13px] font-semibold text-sky-100 leading-snug drop-shadow-[0_1px_4px_rgba(15,23,42,0.55)]">
                    {lang === 'ar'
                      ? 'هل تبحث عن المزيد من المغامرات؟'
                      : 'Envie de découvrir davantage ?'}
                  </p>

                  <h3 className="mt-2 text-[22px] sm:text-2xl font-extrabold text-white leading-[1.22] tracking-[-0.02em] text-balance drop-shadow-[0_2px_8px_rgba(15,23,42,0.55)]">
                    {lang === 'ar' ? 'اكتشف جميع رحلاتنا' : 'Découvrez tous nos séjours'}
                  </h3>

                  <div className="mt-4 w-10 h-0.5 rounded-full bg-[#119C63] shadow-xs" aria-hidden="true" />
                </div>

                <div className="mt-auto pt-4 border-t border-white/15">
                  <span className="w-full inline-flex items-center justify-between gap-2 rounded-lg bg-[#119C63] group-hover:bg-[#0D8252] border border-emerald-400/25 px-4 py-2.5 text-xs sm:text-[13px] font-bold text-white shadow-[0_2px_10px_rgba(17,156,99,0.35)] transition-colors">
                    <span>{lang === 'ar' ? 'اكتشف الرحلات' : 'Voir tous les voyages'}</span>
                    <ArrowRight
                      className={`w-4 h-4 shrink-0 transition-transform duration-200 ${
                        isRtl
                          ? 'rotate-180 group-hover:-translate-x-0.5'
                          : 'group-hover:translate-x-0.5'
                      }`}
                      aria-hidden="true"
                    />
                  </span>
                </div>
              </div>
            </Link>
          )}
        </div>
      </div>
    </section>
  );
};

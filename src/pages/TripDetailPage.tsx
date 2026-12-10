import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import {
  AlertCircle,
  ArrowRight,
  Calendar,
  CalendarCheck,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Expand,
  MapPin,
  MessageCircle,
  ShieldCheck,
  Star,
  Tag,
  Users,
  X,
} from 'lucide-react';
import { BookingRequestForm } from '../components/BookingRequestForm';
import { RichContentRenderer } from '../components/RichContentRenderer';
import { SmartImage } from '../components/SmartImage';
import { TripCard } from '../components/TripCard';
import { useSite } from '../context/SiteContext';
import { STANDARD_CANCELLATION_POLICY } from '../lib/cancellationPolicy';
import { recordRecentlyViewedTrip } from '../lib/recentlyViewed';
import { usePageSeo } from '../lib/seo';
import {
  getEffectiveTripProgram,
  hasRichContent,
  shouldShowPricingFormulasSection,
} from '../lib/tripContent';
import { formatDestinationsRoute, getOrderedDestinations } from '../lib/tripScheduling';
import type { TripGalleryImage } from '../types/smartorga';

export const TripDetailPage: React.FC = () => {
  const { slug } = useParams<{ slug: string }>();
  const location = useLocation();
  const navigate = useNavigate();
  const { lang, isRtl, t, data, loading, buildWhatsappLink } = useSite();

  const trip = useMemo(() => data?.trips.find((tr) => tr.slug === slug), [data?.trips, slug]);
  const category = useMemo(
    () => data?.categories.find((c) => c.slug === trip?.categorySlug),
    [data?.categories, trip?.categorySlug],
  );

  const [activeImageIdx, setActiveImageIdx] = useState(0);
  const [lightboxPhotos, setLightboxPhotos] = useState<TripGalleryImage[] | null>(null);
  const [lightboxIdx, setLightboxIdx] = useState(0);
  const [selectedPricingId, setSelectedPricingId] = useState('');
  const [isBookingModalOpen, setIsBookingModalOpen] = useState(false);

  const touchStartXRef = useRef<number | null>(null);
  const modalCloseBtnRef = useRef<HTMLButtonElement | null>(null);
  const lastFocusedElRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    window.scrollTo({ top: 0 });
    setActiveImageIdx(0);
    setLightboxPhotos(null);
    setLightboxIdx(0);
    if (trip) {
      const def = trip.pricingOptions.find((o) => o.isDefault) || trip.pricingOptions[0];
      setSelectedPricingId(def?.id || '');
      recordRecentlyViewedTrip(trip.slug);
      fetch(`/api/public/trips/${encodeURIComponent(trip.slug)}`).catch(() => undefined);
    }
  }, [trip?.slug]);

  // Auto-open booking modal when arriving via /sejours/:slug#reserver links
  useEffect(() => {
    if (trip && location.hash === '#reserver') {
      setIsBookingModalOpen(true);
      navigate(`/sejours/${trip.slug}`, { replace: true });
    }
  }, [trip, location.hash, navigate]);

  // Booking modal accessibility: lock body scroll, handle Escape, manage focus
  useEffect(() => {
    if (!isBookingModalOpen) return;
    lastFocusedElRef.current = document.activeElement as HTMLElement | null;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsBookingModalOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    const focusTimer = window.setTimeout(() => {
      modalCloseBtnRef.current?.focus();
    }, 0);

    return () => {
      window.clearTimeout(focusTimer);
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', handleKeyDown);
      lastFocusedElRef.current?.focus?.();
    };
  }, [isBookingModalOpen]);

  // Keyboard navigation in fullscreen lightbox
  useEffect(() => {
    if (!lightboxPhotos || lightboxPhotos.length === 0) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setLightboxPhotos(null);
      } else if (e.key === 'ArrowLeft') {
        setLightboxIdx((i) =>
          isRtl
            ? (i + 1) % lightboxPhotos.length
            : (i - 1 + lightboxPhotos.length) % lightboxPhotos.length,
        );
      } else if (e.key === 'ArrowRight') {
        setLightboxIdx((i) =>
          isRtl
            ? (i - 1 + lightboxPhotos.length) % lightboxPhotos.length
            : (i + 1) % lightboxPhotos.length,
        );
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [lightboxPhotos, isRtl]);

  const gallery = useMemo(() => {
    if (!trip) return [];
    if (trip.gallery && trip.gallery.length > 0) return trip.gallery;
    return [
      {
        id: 'cover',
        url: trip.coverImageUrl,
        thumbnailUrl: trip.thumbnailUrl,
        altFr: trip.titleFr,
        altAr: trip.titleAr,
      },
    ];
  }, [trip]);

  const title = trip ? (lang === 'ar' ? trip.titleAr : trip.titleFr) : '';
  const seoTitle = trip
    ? (lang === 'ar' ? trip.seoTitleAr : trip.seoTitleFr) || `${title} — Smart Orga`
    : 'Smart Orga';
  const seoDesc = trip
    ? (lang === 'ar' ? trip.seoDescriptionAr : trip.seoDescriptionFr) ||
      (lang === 'ar' ? trip.shortDescriptionAr : trip.shortDescriptionFr)
    : '';

  const tripJsonLd = useMemo(() => {
    if (!trip) return null;
    return {
      '@context': 'https://schema.org',
      '@type': 'TouristTrip',
      name: title,
      description: seoDesc,
      image: trip.coverImageUrl,
      provider: {
        '@type': 'TravelAgency',
        name: data?.settings.companyName || 'Smart Orga',
      },
      offers: {
        '@type': 'Offer',
        price: trip.startingPrice,
        priceCurrency: trip.currency || 'MAD',
        availability: 'https://schema.org/InStock',
      },
    };
  }, [trip, title, seoDesc, data?.settings.companyName]);

  usePageSeo({
    title: seoTitle,
    description: seoDesc,
    ogImage: trip?.coverImageUrl,
    canonicalPath: trip ? `/sejours/${trip.slug}` : undefined,
    jsonLd: tripJsonLd,
  });

  if (loading && !data) {
    return (
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-12 animate-pulse space-y-5">
        <div className="h-5 w-44 bg-slate-100 rounded" />
        <div className="h-9 w-2/3 bg-slate-100 rounded-xl" />
        <div className="h-80 sm:h-96 bg-slate-100 rounded-2xl" />
      </div>
    );
  }

  if (!trip) {
    return (
      <div className="max-w-xl mx-auto px-4 py-24 text-center space-y-4">
        <AlertCircle className="w-10 h-10 text-slate-400 mx-auto" />
        <h1 className="text-2xl font-extrabold text-slate-900">{t.tripDetail.notFoundTitle}</h1>
        <p className="text-sm text-slate-600">{t.tripDetail.notFoundDesc}</p>
        <Link
          to="/sejours"
          className="inline-flex items-center justify-center rounded-xl bg-[#2D73A5] px-6 py-3 text-sm font-semibold text-white hover:bg-[#235D87]"
        >
          {t.tripDetail.backToTrips}
        </Link>
      </div>
    );
  }

  const activeOption =
    trip.pricingOptions.find((o) => o.id === selectedPricingId) || trip.pricingOptions[0];
  const displayPrice = activeOption ? activeOption.price : trip.startingPrice;
  const displayPrevPrice = activeOption ? activeOption.previousPrice : trip.previousPrice;

  const orderedStops = getOrderedDestinations(trip, data?.destinations);
  const locationLabel = (
    orderedStops.length > 0
      ? formatDestinationsRoute(orderedStops, lang, isRtl ? ' ← ' : ' → ')
      : lang === 'ar'
        ? trip.locationLabelAr
        : trip.locationLabelFr
  )?.trim();
  const duration = ((lang === 'ar' ? trip.durationAr : trip.durationFr) || '').trim();
  const frequency = ((lang === 'ar' ? trip.departureFrequencyAr : trip.departureFrequencyFr) || '').trim();
  const groupSize = ((lang === 'ar' ? trip.groupSizeLabelAr : trip.groupSizeLabelFr) || '').trim();
  const departureCitiesLabel = trip.departureCities
    .map((c) => c.trim())
    .filter(Boolean)
    .join(' · ');

  const infoCards = [
    duration
      ? {
          key: 'duration',
          label: t.tripDetail.duration,
          value: duration,
          icon: <Clock className="w-3.5 h-3.5 text-[#2D73A5] shrink-0" aria-hidden="true" />,
        }
      : null,
    frequency
      ? {
          key: 'frequency',
          label: t.tripDetail.frequency,
          value: frequency,
          icon: <Calendar className="w-3.5 h-3.5 text-[#119C63] shrink-0" aria-hidden="true" />,
        }
      : null,
    groupSize
      ? {
          key: 'groupSize',
          label: t.tripDetail.groupSize,
          value: groupSize,
          icon: <Users className="w-3.5 h-3.5 text-[#2D73A5] shrink-0" aria-hidden="true" />,
        }
      : null,
    departureCitiesLabel
      ? {
          key: 'departureCities',
          label: t.tripDetail.departureCities,
          value: departureCitiesLabel,
          icon: <MapPin className="w-3.5 h-3.5 text-[#119C63] shrink-0" aria-hidden="true" />,
        }
      : null,
  ].filter((item): item is NonNullable<typeof item> => item !== null);

  const infoGridColsClass =
    infoCards.length === 1
      ? 'grid-cols-1 sm:grid-cols-2'
      : infoCards.length === 2
        ? 'grid-cols-2'
        : infoCards.length === 3
          ? 'grid-cols-2 sm:grid-cols-3'
          : 'grid-cols-2 sm:grid-cols-4';

  const fullDescription = (lang === 'ar' ? trip.fullDescriptionAr : trip.fullDescriptionFr) || '';
  const highlights = (lang === 'ar' ? trip.highlightsAr : trip.highlightsFr).filter(
    (item) => item && item.trim().length > 0,
  );
  const inclusions = (lang === 'ar' ? trip.inclusionsAr : trip.inclusionsFr).filter(
    (item) => item && item.trim().length > 0,
  );
  const exclusions = (lang === 'ar' ? trip.exclusionsAr : trip.exclusionsFr).filter(
    (item) => item && item.trim().length > 0,
  );
  const specialOffer = ((lang === 'ar' ? trip.specialOfferAr : trip.specialOfferFr) || '').trim();

  // General trip program (flexible rich text or non-destructive legacy fallback)
  const programContent = getEffectiveTripProgram(trip, lang);
  const showProgram = hasRichContent(programContent);
  const showPresentation = hasRichContent(fullDescription);
  const showHighlights = highlights.length > 0;
  const showPricingFormulas = shouldShowPricingFormulasSection(trip, lang);

  const standardCancellationPolicy = STANDARD_CANCELLATION_POLICY[lang];
  const relatedReviews = (data?.testimonials || []).filter((r) => r.tripSlug === trip.slug);

  const similarTrips = useMemo(() => {
    const allOther = (data?.trips || []).filter(
      (trItem) => trItem.slug !== trip.slug && trItem.status === 'published',
    );
    const tripDestSlugs = new Set(
      [trip.destinationSlug, ...(trip.destinationsList || []).map((s) => s.slug)].filter(Boolean),
    );
    const matching = allOther.filter((trItem) => {
      const otherSlugs = [
        trItem.destinationSlug,
        ...(trItem.destinationsList || []).map((s) => s.slug),
      ].filter(Boolean);
      const sharesDestination = otherSlugs.some((s) => tripDestSlugs.has(s));
      return (
        sharesDestination ||
        trItem.categorySlug === trip.categorySlug ||
        trItem.regionKey === trip.regionKey
      );
    });
    return matching.slice(0, 4);
  }, [data?.trips, trip.slug, trip.destinationSlug, trip.destinationsList, trip.categorySlug, trip.regionKey]);

  const waMessage =
    lang === 'ar'
      ? `السلام عليكم سمارت أورغا، أرغب في حجز رحلة: ${trip.titleAr}${activeOption ? ` — الباقة: ${activeOption.labelAr}` : ''} (${displayPrice} ${trip.currency}).`
      : `Bonjour Smart Orga, je souhaite réserver « ${trip.titleFr} »${activeOption ? ` — Formule : ${activeOption.labelFr}` : ''} (${displayPrice} ${trip.currency}).`;

  const currentPhoto = gallery[activeImageIdx] || gallery[0];

  const goPrevMain = () => {
    if (gallery.length <= 1) return;
    setActiveImageIdx((i) => (i - 1 + gallery.length) % gallery.length);
  };

  const goNextMain = () => {
    if (gallery.length <= 1) return;
    setActiveImageIdx((i) => (i + 1) % gallery.length);
  };

  const handleTouchStart = (e: React.TouchEvent) => {
    touchStartXRef.current = e.touches[0]?.clientX ?? null;
  };

  const handleMainTouchEnd = (e: React.TouchEvent) => {
    if (touchStartXRef.current === null || gallery.length <= 1) return;
    const endX = e.changedTouches[0]?.clientX ?? touchStartXRef.current;
    const delta = endX - touchStartXRef.current;
    touchStartXRef.current = null;
    if (Math.abs(delta) < 40) return;
    if (delta < 0) {
      isRtl ? goPrevMain() : goNextMain();
    } else {
      isRtl ? goNextMain() : goPrevMain();
    }
  };

  const handleLightboxTouchEnd = (e: React.TouchEvent) => {
    if (touchStartXRef.current === null || !lightboxPhotos || lightboxPhotos.length <= 1) return;
    const endX = e.changedTouches[0]?.clientX ?? touchStartXRef.current;
    const delta = endX - touchStartXRef.current;
    touchStartXRef.current = null;
    if (Math.abs(delta) < 40) return;
    const total = lightboxPhotos.length;
    if (delta < 0) {
      setLightboxIdx((i) => (isRtl ? (i - 1 + total) % total : (i + 1) % total));
    } else {
      setLightboxIdx((i) => (isRtl ? (i + 1) % total : (i - 1 + total) % total));
    }
  };

  const activeLightboxPhoto = lightboxPhotos ? lightboxPhotos[lightboxIdx] || lightboxPhotos[0] : null;
  const activeOptionLabel = activeOption ? (lang === 'ar' ? activeOption.labelAr : activeOption.labelFr) : '';

  return (
    <div className="bg-white pb-24 lg:pb-12">
      {/* Compact Breadcrumb Bar (No Share Buttons) */}
      <div className="bg-[#F4F8FB]/75 border-b border-slate-200/75 py-2.5 sm:py-3">
        <div className="max-w-7xl mx-auto px-4 sm:px-6">
          <nav
            aria-label={isRtl ? 'مسار التصفح' : 'Fil d’Ariane'}
            className="flex flex-wrap items-center gap-1.5 text-xs text-slate-500"
          >
            <Link to="/" className="hover:text-[#2D73A5] transition-colors">
              {t.tripDetail.breadcrumbHome}
            </Link>
            <span aria-hidden="true" className="text-slate-300">
              /
            </span>
            <Link to="/sejours" className="hover:text-[#2D73A5] transition-colors">
              {t.tripDetail.breadcrumbTrips}
            </Link>
            <span aria-hidden="true" className="text-slate-300">
              /
            </span>
            <span className="text-slate-800 font-medium line-clamp-1">{title}</span>
          </nav>
        </div>
      </div>

      {/* Main Content + Compact Desktop Sticky Booking Action Card */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 pt-4 sm:pt-6 pb-4">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-start">
          {/* Primary Content Column */}
          <div className="lg:col-span-8 space-y-5 sm:space-y-6 min-w-0">
            {/* SECTION 1 — TRIP IMAGE GALLERY */}
            <section aria-label={lang === 'ar' ? 'معرض صور الرحلة' : 'Galerie du séjour'}>
              <div
                onTouchStart={handleTouchStart}
                onTouchEnd={handleMainTouchEnd}
                className="relative aspect-[4/3] sm:aspect-[16/10] rounded-2xl overflow-hidden bg-slate-100 border border-slate-200/90 shadow-[0_2px_10px_-4px_rgba(15,23,42,0.08)] select-none group"
              >
                <SmartImage
                  src={currentPhoto.url}
                  alt={lang === 'ar' ? currentPhoto.altAr || title : currentPhoto.altFr || title}
                  priority
                  className="w-full h-full object-cover transition-opacity duration-200"
                />

                {/* Discreet Photo Counter */}
                {gallery.length > 1 && (
                  <span className="absolute top-3 end-3 rounded-md bg-slate-950/60 backdrop-blur-xs px-2 py-0.5 text-[11px] font-medium text-white tabular-nums">
                    {activeImageIdx + 1} / {gallery.length}
                  </span>
                )}

                {/* Prev / Next Navigation Arrows */}
                {gallery.length > 1 && (
                  <>
                    <button
                      type="button"
                      aria-label={lang === 'ar' ? 'الصورة السابقة' : 'Photo précédente'}
                      onClick={goPrevMain}
                      className="absolute start-2.5 sm:start-3 top-1/2 -translate-y-1/2 w-8 h-8 sm:w-9 sm:h-9 rounded-full bg-slate-950/55 backdrop-blur-xs text-white hover:bg-slate-950/80 flex items-center justify-center transition-colors cursor-pointer"
                    >
                      <ChevronLeft className={`w-4 h-4 ${isRtl ? 'rotate-180' : ''}`} />
                    </button>
                    <button
                      type="button"
                      aria-label={lang === 'ar' ? 'الصورة التالية' : 'Photo suivante'}
                      onClick={goNextMain}
                      className="absolute end-2.5 sm:end-3 top-1/2 -translate-y-1/2 w-8 h-8 sm:w-9 sm:h-9 rounded-full bg-slate-950/55 backdrop-blur-xs text-white hover:bg-slate-950/80 flex items-center justify-center transition-colors cursor-pointer"
                    >
                      <ChevronRight className={`w-4 h-4 ${isRtl ? 'rotate-180' : ''}`} />
                    </button>
                  </>
                )}

                <button
                  type="button"
                  onClick={() => {
                    setLightboxPhotos(gallery);
                    setLightboxIdx(activeImageIdx);
                  }}
                  className="absolute bottom-2.5 end-2.5 sm:bottom-3 sm:end-3 inline-flex items-center gap-1.5 rounded-lg bg-slate-950/65 backdrop-blur-xs px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-slate-950/85 transition-colors cursor-pointer"
                >
                  <Expand className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{t.tripDetail.openFullscreen}</span>
                </button>
              </div>

              {gallery.length > 1 && (
                <div className="mt-2.5 flex gap-2 overflow-x-auto pb-0.5 no-scrollbar">
                  {gallery.map((img, idx) => (
                    <button
                      key={img.id}
                      type="button"
                      onClick={() => setActiveImageIdx(idx)}
                      aria-label={`${title} — ${idx + 1}`}
                      className={`relative w-16 h-12 sm:w-22 sm:h-15 rounded-lg overflow-hidden shrink-0 border-2 transition-all duration-150 cursor-pointer ${
                        idx === activeImageIdx
                          ? 'border-[#2D73A5] ring-1 ring-[#2D73A5]/25 opacity-100'
                          : 'border-slate-200/80 opacity-70 hover:opacity-100'
                      }`}
                    >
                      <SmartImage
                        src={img.thumbnailUrl || img.url}
                        alt={lang === 'ar' ? img.altAr || title : img.altFr || title}
                        className="w-full h-full object-cover"
                      />
                    </button>
                  ))}
                </div>
              )}
            </section>

            {/* SECTION 2 — TRIP TITLE AND DESTINATION (No Duplicate Destination Info) */}
            <section className="space-y-2">
              {(category || (orderedStops.length <= 1 && locationLabel)) && (
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs font-semibold text-[#2D73A5]">
                  {category && (
                    <span className="shrink-0">
                      {lang === 'ar' ? category.nameAr : category.nameFr}
                    </span>
                  )}
                  {category && orderedStops.length <= 1 && locationLabel && (
                    <span aria-hidden="true" className="text-slate-300">
                      ·
                    </span>
                  )}
                  {orderedStops.length <= 1 && locationLabel && (
                    <span className="inline-flex items-center gap-1 text-slate-600 font-medium min-w-0">
                      <MapPin className="w-3.5 h-3.5 text-[#2D73A5] shrink-0" aria-hidden="true" />
                      <span className="break-words">{locationLabel}</span>
                    </span>
                  )}
                </div>
              )}

              <h1 className="text-xl sm:text-2xl lg:text-[30px] font-extrabold text-slate-900 tracking-tight leading-[1.22] text-balance break-words">
                {title}
              </h1>

              {orderedStops.length > 1 && (
                <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                  <span className="inline-flex items-center gap-1 text-[11px] font-bold text-slate-500 me-0.5">
                    <MapPin className="w-3.5 h-3.5 text-[#2D73A5] shrink-0" aria-hidden="true" />
                    <span>{lang === 'ar' ? 'المسار:' : 'Itinéraire :'}</span>
                  </span>
                  {orderedStops.map((stop, idx) => {
                    const stopName =
                      lang === 'ar' ? stop.nameAr || stop.nameFr : stop.nameFr || stop.nameAr;
                    return (
                      <React.Fragment key={stop.id || `${stopName}-${idx}`}>
                        <span
                          className={`inline-flex items-center gap-1 rounded-lg border px-2 py-0.5 text-[11.5px] font-semibold ${
                            stop.isPrimary
                              ? 'border-[#2D73A5]/30 bg-[#2D73A5]/[0.06] text-[#1D557D]'
                              : 'border-slate-200/85 bg-slate-50/70 text-slate-700'
                          }`}
                        >
                          <span className="text-[10px] font-bold text-slate-400 tabular-nums">
                            {idx + 1}.
                          </span>
                          <span>{stopName}</span>
                        </span>
                        {idx < orderedStops.length - 1 && (
                          <ArrowRight
                            className={`w-3 h-3 text-slate-400 shrink-0 ${isRtl ? 'rotate-180' : ''}`}
                            aria-hidden="true"
                          />
                        )}
                      </React.Fragment>
                    );
                  })}
                </div>
              )}
            </section>

            {/* SECTION 3 — COMPACT TRIP INFORMATION CARDS (Skip Missing Values) */}
            {infoCards.length > 0 && (
              <section aria-label={lang === 'ar' ? 'معلومات سريعة عن الرحلة' : 'Informations clés'}>
                <div className={`grid ${infoGridColsClass} gap-2 sm:gap-2.5 items-stretch`}>
                  {infoCards.map((card) => (
                    <div
                      key={card.key}
                      className="rounded-xl border border-slate-200/80 bg-slate-50/60 px-3 py-2 sm:px-3.5 sm:py-2.5"
                    >
                      <p className="text-[11px] font-medium text-slate-500 flex items-center gap-1.5">
                        {card.icon}
                        <span className="truncate">{card.label}</span>
                      </p>
                      <p className="text-xs sm:text-[13px] font-bold text-slate-900 mt-0.5 leading-snug break-words">
                        {card.value}
                      </p>
                    </div>
                  ))}
                </div>
              </section>
            )}

            {/* SECTION 4 — SPECIAL OFFER */}
            {specialOffer && (
              <section aria-label={lang === 'ar' ? 'عرض خاص' : 'Offre spéciale'}>
                <div className="rounded-xl border border-emerald-200/90 bg-emerald-50/75 px-3.5 py-2.5 flex items-center gap-2 text-xs sm:text-[13.5px] font-medium text-emerald-950">
                  <Tag className="w-3.5 h-3.5 text-[#119C63] shrink-0" aria-hidden="true" />
                  <span>{specialOffer}</span>
                </div>
              </section>
            )}

            {/* SECTION 5 — TRIP PRESENTATION & HIGHLIGHTS */}
            {(showPresentation || showHighlights) && (
              <section className="space-y-4 pt-4 border-t border-slate-200/75">
                {showPresentation && (
                  <div className="space-y-2">
                    <h2 className="text-base sm:text-lg font-extrabold text-slate-900 tracking-tight">
                      {t.tripDetail.overview}
                    </h2>
                    <RichContentRenderer
                      content={fullDescription}
                      dir={isRtl ? 'rtl' : 'ltr'}
                    />
                  </div>
                )}

                {showHighlights && (
                  <div className={showPresentation ? 'pt-1' : ''}>
                    <h3 className="text-[15px] sm:text-base font-bold text-slate-900 mb-2">
                      {t.tripDetail.highlights}
                    </h3>
                    <ul className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {highlights.map((h, i) => (
                        <li
                          key={i}
                          className="flex items-start gap-2 rounded-xl bg-slate-50/80 border border-slate-200/75 px-3 py-2 text-[13px] sm:text-[13.5px] text-slate-800 leading-snug"
                        >
                          <CheckCircle2
                            className="w-3.5 h-3.5 text-[#119C63] shrink-0 mt-0.5"
                            aria-hidden="true"
                          />
                          <span>{h}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </section>
            )}

            {/* SECTION 6 — PACKAGES AND PRICING */}
            {showPricingFormulas && (
              <section className="space-y-3 pt-4 border-t border-slate-200/75">
                <h2 className="text-base sm:text-lg font-extrabold text-slate-900 tracking-tight">
                  {t.tripDetail.pricingOptions}
                </h2>
                <div className="grid grid-cols-1 gap-2.5">
                  {trip.pricingOptions.map((opt) => {
                    const isSelected = opt.id === activeOption?.id;
                    const optDesc = (lang === 'ar' ? opt.descriptionAr : opt.descriptionFr)?.trim();
                    const optBenefits = (
                      (lang === 'ar' ? opt.benefitsAr : opt.benefitsFr) || []
                    ).filter((b) => b && b.trim().length > 0);
                    const hasOptDiscount = Boolean(
                      opt.previousPrice && opt.previousPrice > opt.price,
                    );

                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setSelectedPricingId(opt.id)}
                        aria-pressed={isSelected}
                        className={`w-full text-start rounded-xl border p-3.5 sm:p-4 transition-all cursor-pointer ${
                          isSelected
                            ? 'border-[#2D73A5] bg-[#2D73A5]/[0.035] ring-1 ring-[#2D73A5]/20 shadow-[0_1px_3px_rgba(45,115,165,0.08)]'
                            : 'border-slate-200/90 bg-white hover:border-slate-300'
                        }`}
                      >
                        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2 sm:gap-4">
                          <div className="space-y-1 flex-1 min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <span
                                className={`inline-flex items-center justify-center w-4 h-4 rounded-full border shrink-0 ${
                                  isSelected
                                    ? 'border-[#2D73A5] bg-[#2D73A5] text-white'
                                    : 'border-slate-300 bg-white'
                                }`}
                                aria-hidden="true"
                              >
                                {isSelected && <Check className="w-2.5 h-2.5" />}
                              </span>
                              <span className="text-[14.5px] sm:text-[15px] font-bold text-slate-900">
                                {lang === 'ar' ? opt.labelAr : opt.labelFr}
                              </span>
                              {isSelected && (
                                <span className="rounded-md bg-[#2D73A5]/10 px-2 py-0.5 text-[10.5px] font-semibold text-[#2D73A5]">
                                  {t.tripDetail.selected}
                                </span>
                              )}
                            </div>
                            {optDesc && (
                              <p className="text-[13px] text-slate-600 leading-relaxed ps-6">
                                {optDesc}
                              </p>
                            )}
                            {optBenefits.length > 0 && (
                              <ul className="pt-1 ps-6 grid grid-cols-1 sm:grid-cols-2 gap-1 text-xs text-slate-700">
                                {optBenefits.map((b, bIdx) => (
                                  <li key={bIdx} className="flex items-start gap-1.5">
                                    <Check
                                      className="w-3.5 h-3.5 text-[#119C63] shrink-0 mt-0.5"
                                      aria-hidden="true"
                                    />
                                    <span>{b}</span>
                                  </li>
                                ))}
                              </ul>
                            )}
                          </div>

                          <div className="text-start sm:text-end shrink-0 tabular-nums ps-6 sm:ps-0">
                            <p className="text-base sm:text-lg font-extrabold text-slate-900 leading-tight">
                              {opt.price.toLocaleString('fr-FR')}{' '}
                              <span className="text-xs font-bold text-[#2D73A5]">
                                {trip.currency}
                              </span>
                            </p>
                            {hasOptDiscount && (
                              <div className="flex sm:justify-end items-center gap-1.5 mt-0.5">
                                <span className="text-xs text-slate-400 line-through">
                                  {opt.previousPrice!.toLocaleString('fr-FR')} {trip.currency}
                                </span>
                                <span className="rounded bg-emerald-50 px-1.5 py-0.5 text-[11px] font-bold text-[#119C63]">
                                  -{opt.previousPrice! - opt.price} {trip.currency}
                                </span>
                              </div>
                            )}
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </section>
            )}

            {/* SECTION 7 — TRIP ITINERARY */}
            {showProgram && (
              <section className="space-y-3 pt-4 border-t border-slate-200/75">
                <h2 className="text-base sm:text-lg font-extrabold text-slate-900 tracking-tight">
                  {t.tripDetail.itinerary}
                </h2>
                <div className="rounded-xl border border-slate-200/85 bg-slate-50/50 p-3.5 sm:p-4">
                  <RichContentRenderer
                    content={programContent}
                    dir={isRtl ? 'rtl' : 'ltr'}
                    variant="program"
                  />
                </div>
              </section>
            )}

            {/* SECTION 8 — INCLUDED AND EXCLUDED SERVICES */}
            {(inclusions.length > 0 || exclusions.length > 0) && (
              <section
                className={`grid grid-cols-1 ${
                  inclusions.length > 0 && exclusions.length > 0 ? 'md:grid-cols-2' : ''
                } gap-3.5 pt-4 border-t border-slate-200/75`}
              >
                {inclusions.length > 0 && (
                  <div className="rounded-xl border border-emerald-200/80 bg-emerald-50/35 p-3.5 sm:p-4">
                    <h2 className="text-[14.5px] sm:text-[15px] font-bold text-slate-900 mb-2.5 flex items-center gap-2">
                      <CheckCircle2 className="w-3.5 h-3.5 text-[#119C63] shrink-0" aria-hidden="true" />
                      <span>{t.tripDetail.included}</span>
                    </h2>
                    <ul className="space-y-1.5 text-[13px] sm:text-[13.5px] text-slate-700 leading-snug">
                      {inclusions.map((item, idx) => (
                        <li key={idx} className="flex items-start gap-2">
                          <Check
                            className="w-3.5 h-3.5 text-[#119C63] shrink-0 mt-0.5"
                            aria-hidden="true"
                          />
                          <span>{item}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {exclusions.length > 0 && (
                  <div className="rounded-xl border border-slate-200/90 bg-slate-50/70 p-3.5 sm:p-4">
                    <h2 className="text-[14.5px] sm:text-[15px] font-bold text-slate-900 mb-2.5 flex items-center gap-2">
                      <AlertCircle className="w-3.5 h-3.5 text-slate-500 shrink-0" aria-hidden="true" />
                      <span>{t.tripDetail.excluded}</span>
                    </h2>
                    <ul className="space-y-1.5 text-[13px] sm:text-[13.5px] text-slate-600 leading-snug">
                      {exclusions.map((item, idx) => (
                        <li key={idx} className="flex items-start gap-2">
                          <X
                            className="w-3.5 h-3.5 text-slate-400 shrink-0 mt-0.5"
                            aria-hidden="true"
                          />
                          <span>{item}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </section>
            )}

            {/* SECTION 9 — CANCELLATION POLICY */}
            <section
              aria-labelledby="standard-cancellation-policy-title"
              className="rounded-xl border border-amber-200/90 bg-amber-50/55 p-3.5 sm:p-4"
            >
              <h2
                id="standard-cancellation-policy-title"
                className="text-sm sm:text-[15px] font-bold text-slate-900 flex items-center gap-2 mb-2"
              >
                <AlertCircle className="w-3.5 h-3.5 text-amber-600 shrink-0" aria-hidden="true" />
                <span>{standardCancellationPolicy.title}</span>
              </h2>
              <div className="space-y-2 text-[13px] sm:text-[13.5px] text-slate-700 leading-relaxed">
                {standardCancellationPolicy.paragraphs.map((paragraph, idx) => (
                  <p key={idx}>{paragraph}</p>
                ))}
              </div>
            </section>

            {/* Trip-related Customer Reviews */}
            {relatedReviews.length > 0 && (
              <section className="pt-4 border-t border-slate-200/75 space-y-3">
                <h2 className="text-base sm:text-lg font-extrabold text-slate-900 tracking-tight">
                  {t.tripDetail.tripReviews}
                </h2>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {relatedReviews.map((r) => (
                    <article
                      key={r.id}
                      className="rounded-xl border border-slate-200/85 p-3.5 sm:p-4 bg-white shadow-[0_1px_2px_rgba(15,23,42,0.03)]"
                    >
                      <div className="flex items-center justify-between mb-2">
                        <div className="flex items-center gap-0.5 text-amber-400">
                          {Array.from({ length: r.rating }).map((_, idx) => (
                            <Star key={idx} className="w-3.5 h-3.5 fill-current" />
                          ))}
                        </div>
                        <span className="text-xs text-slate-400">{r.reviewDate}</span>
                      </div>
                      <p className="text-[13px] text-slate-700 leading-relaxed mb-2">
                        « {r.reviewText} »
                      </p>
                      <p className="text-xs font-bold text-slate-900">
                        {r.customerName}{' '}
                        <span className="font-normal text-slate-500">· {r.city}</span>
                      </p>
                    </article>
                  ))}
                </div>
              </section>
            )}
          </div>

          {/* Desktop Compact Sticky Summary & Action Card (no embedded long form) */}
          <aside className="hidden lg:block lg:col-span-4 lg:sticky lg:top-24">
            <div className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-[0_2px_12px_-4px_rgba(15,23,42,0.08)] space-y-4">
              <div className="pb-3.5 border-b border-slate-100 space-y-1.5">
                <span className="inline-block rounded-md bg-[#2D73A5]/10 px-2.5 py-0.5 text-[11px] font-bold text-[#2D73A5]">
                  {t.tripDetail.bookingRequestBadge}
                </span>
                <div className="flex flex-wrap items-baseline gap-2 tabular-nums pt-1">
                  <span className="text-2xl font-extrabold text-slate-900">
                    {displayPrice.toLocaleString('fr-FR')}{' '}
                    <span className="text-sm font-bold text-[#2D73A5]">{trip.currency}</span>
                  </span>
                  <span className="text-xs text-slate-500">{t.tripDetail.perPersonLabel}</span>
                  {displayPrevPrice && displayPrevPrice > displayPrice && (
                    <span className="text-xs text-slate-400 line-through">
                      {displayPrevPrice.toLocaleString('fr-FR')} {trip.currency}
                    </span>
                  )}
                </div>
                {activeOptionLabel && trip.pricingOptions.length > 1 && (
                  <p className="text-xs font-semibold text-slate-700">
                    {t.bookingForm.pricingOption}:{' '}
                    <span className="text-[#2D73A5]">{activeOptionLabel}</span>
                  </p>
                )}
                <p className="text-xs text-slate-500 leading-relaxed pt-0.5">
                  {t.tripDetail.bookingSubtitle}
                </p>
              </div>

              {/* Compact Key Facts */}
              <div className="space-y-2 text-xs text-slate-600">
                {duration && (
                  <div className="flex items-center gap-2">
                    <Clock className="w-3.5 h-3.5 text-[#2D73A5] shrink-0" aria-hidden="true" />
                    <span className="font-medium text-slate-700">{duration}</span>
                  </div>
                )}
                {frequency && (
                  <div className="flex items-center gap-2">
                    <CalendarCheck
                      className="w-3.5 h-3.5 text-[#119C63] shrink-0"
                      aria-hidden="true"
                    />
                    <span className="font-medium text-slate-700">{frequency}</span>
                  </div>
                )}
                <div className="flex items-center gap-2">
                  <ShieldCheck className="w-3.5 h-3.5 text-[#2D73A5] shrink-0" aria-hidden="true" />
                  <span>
                    {lang === 'ar'
                      ? 'حجز مبدئي مجاني بدون دفع إلكتروني'
                      : 'Pré-réservation gratuite sans paiement en ligne'}
                  </span>
                </div>
              </div>

              {/* Primary & Secondary Action Buttons */}
              <div className="space-y-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => setIsBookingModalOpen(true)}
                  className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl bg-[#2D73A5] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#235D87] active:bg-[#1D4E72] shadow-xs transition-colors cursor-pointer"
                >
                  <CalendarCheck className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>{t.tripDetail.bookNow}</span>
                </button>
                <a
                  href={buildWhatsappLink(waMessage, trip.whatsappSlot)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl bg-[#119C63] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#0D8252] active:bg-[#0A6B43] shadow-xs transition-colors"
                >
                  <MessageCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>{t.tripDetail.reserveWhatsapp}</span>
                </a>
              </div>
            </div>
          </aside>
        </div>

        {/* SECTION 10 — SIMILAR TRIPS */}
        {similarTrips.length > 0 && (
          <section className="mt-10 pt-8 border-t border-slate-200/80">
            <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
              <h2 className="text-lg sm:text-xl font-extrabold text-slate-900 tracking-tight">
                {t.tripDetail.similarTrips}
              </h2>
              <Link
                to="/sejours"
                className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-semibold text-[#2D73A5] hover:text-[#235D87] transition-colors"
              >
                <span>{t.tripDetail.seeAllTrips}</span>
                <ArrowRight className={`w-4 h-4 ${isRtl ? 'rotate-180' : ''}`} />
              </Link>
            </div>
            <div className="flex md:grid md:grid-cols-2 lg:grid-cols-4 gap-4 md:gap-5 overflow-x-auto md:overflow-visible snap-x snap-mandatory no-scrollbar -mx-4 px-4 md:mx-0 md:px-0 pb-2 md:pb-0">
              {similarTrips.map((st) => (
                <div
                  key={st.id}
                  className="w-[80%] max-w-[300px] shrink-0 snap-start md:w-auto md:max-w-none"
                >
                  <TripCard trip={st} />
                </div>
              ))}
            </div>
          </section>
        )}
      </div>

      {/* Fixed Bottom Booking Bar (Mobile & Tablet) — Always Visible While Scrolling */}
      <div className="lg:hidden fixed bottom-0 inset-x-0 z-30 bg-white/95 backdrop-blur-md border-t border-slate-200/90 shadow-[0_-4px_20px_-6px_rgba(15,23,42,0.12)] px-3 sm:px-5 pt-2.5 pb-[max(0.625rem,env(safe-area-inset-bottom))]">
        <div className="max-w-2xl mx-auto flex items-center justify-between gap-2.5">
          {/* 1. Current Trip Price */}
          <div className="tabular-nums shrink-0 min-w-0">
            <span className="text-[10px] font-medium text-slate-500 block leading-none">
              {t.tripCard.from}
            </span>
            <span className="text-base sm:text-lg font-extrabold text-slate-900 leading-tight block">
              {displayPrice.toLocaleString('fr-FR')}{' '}
              <span className="text-[11px] font-bold text-[#2D73A5]">{trip.currency}</span>
            </span>
          </div>

          {/* 2. Blue Reservation Modal Trigger + 3. Green WhatsApp Action */}
          <div className="flex items-center gap-2 min-w-0 flex-1 justify-end">
            <button
              type="button"
              onClick={() => setIsBookingModalOpen(true)}
              className="flex-1 sm:flex-none max-w-[230px] h-10 inline-flex items-center justify-center rounded-xl bg-[#2D73A5] hover:bg-[#235D87] active:bg-[#1D4E72] px-3 sm:px-4 text-[11.5px] sm:text-xs font-semibold text-white shadow-xs transition-colors cursor-pointer truncate"
            >
              <span className="truncate">{t.tripDetail.bookNow}</span>
            </button>
            <a
              href={buildWhatsappLink(waMessage, trip.whatsappSlot)}
              target="_blank"
              rel="noopener noreferrer"
              aria-label={t.tripDetail.reserveWhatsapp}
              className="h-10 inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#119C63] hover:bg-[#0D8252] active:bg-[#0A6B43] px-3 sm:px-3.5 text-[11.5px] sm:text-xs font-semibold text-white shadow-xs transition-colors shrink-0"
            >
              <MessageCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span className="hidden min-[380px]:inline">
                {lang === 'ar' ? 'واتساب' : 'WhatsApp'}
              </span>
            </a>
          </div>
        </div>
      </div>

      {/* Booking Request Modal (Kept Mounted So Accidental Close Preserves User Input) */}
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="booking-modal-title"
        aria-hidden={!isBookingModalOpen}
        onMouseDown={(e) => {
          if (e.target === e.currentTarget) {
            setIsBookingModalOpen(false);
          }
        }}
        className={
          isBookingModalOpen
            ? 'fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-[2px] flex items-end sm:items-center justify-center sm:p-4 md:p-6'
            : 'hidden'
        }
      >
        <div className="w-full h-[100dvh] sm:h-auto sm:max-h-[90dvh] sm:max-w-xl sm:rounded-2xl bg-white border-0 sm:border sm:border-slate-200 shadow-2xl flex flex-col overflow-hidden">
          {/* Modal Sticky Header */}
          <div className="shrink-0 flex items-center justify-between gap-3 px-4 sm:px-6 pb-3.5 pt-[max(0.875rem,env(safe-area-inset-top))] sm:pt-4 border-b border-slate-200/80 bg-white">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-11 h-11 rounded-lg overflow-hidden bg-slate-100 border border-slate-200 shrink-0">
                <SmartImage
                  src={trip.thumbnailUrl || trip.coverImageUrl}
                  alt={title}
                  className="w-full h-full object-cover"
                />
              </div>
              <div className="min-w-0">
                <h2
                  id="booking-modal-title"
                  className="text-sm sm:text-base font-extrabold text-slate-900 leading-tight truncate"
                >
                  {t.bookingForm.title}
                </h2>
                <p className="text-xs text-slate-600 truncate mt-0.5">
                  {title} ·{' '}
                  <span className="font-bold text-[#2D73A5] tabular-nums">
                    {displayPrice.toLocaleString('fr-FR')} {trip.currency}
                  </span>
                </p>
              </div>
            </div>
            <button
              ref={modalCloseBtnRef}
              type="button"
              onClick={() => setIsBookingModalOpen(false)}
              aria-label={t.nav.close}
              className="w-9 h-9 rounded-full border border-slate-200 bg-slate-50 text-slate-600 hover:text-slate-900 hover:bg-slate-100 flex items-center justify-center shrink-0 transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>

          {/* Scrollable Form Container */}
          <div className="flex-1 overflow-y-auto overscroll-contain px-4 sm:px-6 pt-4 pb-[max(1.5rem,env(safe-area-inset-bottom))]">
            <BookingRequestForm
              trip={trip}
              selectedPricingOptionId={selectedPricingId}
              onSelectPricingOption={setSelectedPricingId}
            />
          </div>
        </div>
      </div>

      {/* Full-Screen Gallery Lightbox with Swipe & Keyboard Support */}
      {lightboxPhotos && activeLightboxPhoto && (
        <div
          onTouchStart={handleTouchStart}
          onTouchEnd={handleLightboxTouchEnd}
          className="fixed inset-0 z-50 bg-slate-950/95 flex flex-col items-center justify-center p-4 select-none"
          role="dialog"
          aria-modal="true"
          aria-label={lang === 'ar' ? 'معرض الصور بملء الشاشة' : 'Galerie plein écran'}
        >
          <div className="absolute top-4 inset-x-5 flex items-center justify-between">
            <span className="rounded-lg bg-white/10 px-3 py-1 text-xs font-semibold text-white tabular-nums">
              {lightboxIdx + 1} / {lightboxPhotos.length}
            </span>
            <button
              type="button"
              onClick={() => setLightboxPhotos(null)}
              aria-label={t.nav.close}
              className="w-10 h-10 rounded-full bg-white/10 text-white hover:bg-white/20 flex items-center justify-center cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <div className="relative max-w-5xl w-full flex items-center justify-center">
            {lightboxPhotos.length > 1 && (
              <button
                type="button"
                aria-label={lang === 'ar' ? 'الصورة السابقة' : 'Image précédente'}
                onClick={() =>
                  setLightboxIdx((i) => (i - 1 + lightboxPhotos.length) % lightboxPhotos.length)
                }
                className="absolute start-2 sm:start-4 w-10 h-10 rounded-full bg-white/15 text-white hover:bg-white/25 flex items-center justify-center cursor-pointer"
              >
                <ChevronLeft className={`w-5 h-5 ${isRtl ? 'rotate-180' : ''}`} />
              </button>
            )}
            <img
              src={activeLightboxPhoto.url}
              alt={
                lang === 'ar'
                  ? activeLightboxPhoto.altAr || title
                  : activeLightboxPhoto.altFr || title
              }
              referrerPolicy="no-referrer"
              className="max-h-[80vh] max-w-full rounded-xl object-contain"
            />
            {lightboxPhotos.length > 1 && (
              <button
                type="button"
                aria-label={lang === 'ar' ? 'الصورة التالية' : 'Image suivante'}
                onClick={() => setLightboxIdx((i) => (i + 1) % lightboxPhotos.length)}
                className="absolute end-2 sm:end-4 w-10 h-10 rounded-full bg-white/15 text-white hover:bg-white/25 flex items-center justify-center cursor-pointer"
              >
                <ChevronRight className={`w-5 h-5 ${isRtl ? 'rotate-180' : ''}`} />
              </button>
            )}
          </div>
          <p className="mt-4 text-xs text-slate-300 tabular-nums text-center">
            {lightboxIdx + 1} / {lightboxPhotos.length} —{' '}
            {lang === 'ar'
              ? activeLightboxPhoto.altAr || title
              : activeLightboxPhoto.altFr || title}
          </p>
        </div>
      )}
    </div>
  );
};

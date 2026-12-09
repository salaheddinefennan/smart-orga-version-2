import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  AlertCircle,
  ArrowRight,
  Bus,
  Calendar,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Copy,
  Expand,
  Home,
  Info,
  MapPin,
  MessageCircle,
  Moon,
  Share2,
  Star,
  Tag,
  Users,
  X,
} from 'lucide-react';
import { BookingRequestForm } from '../components/BookingRequestForm';
import { RecentlyViewedSection } from '../components/RecentlyViewedSection';
import { RichContentRenderer } from '../components/RichContentRenderer';
import { SmartImage } from '../components/SmartImage';
import { TripCard } from '../components/TripCard';
import { useSite } from '../context/SiteContext';
import { STANDARD_CANCELLATION_POLICY } from '../lib/cancellationPolicy';
import { recordRecentlyViewedTrip } from '../lib/recentlyViewed';
import { usePageSeo } from '../lib/seo';
import {
  getAccommodationHeading,
  getAccommodationTypeLabel,
  getEffectiveTripProgram,
  getTransportLabels,
  hasAccommodationContent,
  hasRichContent,
  hasTransportContent,
  shouldShowPricingFormulasSection,
} from '../lib/tripContent';
import { formatDestinationsRoute, getOrderedDestinations } from '../lib/tripScheduling';
import type { TripGalleryImage } from '../types/smartorga';

export const TripDetailPage: React.FC = () => {
  const { slug } = useParams<{ slug: string }>();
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
  const [copiedLink, setCopiedLink] = useState(false);
  const [bookingPanelVisible, setBookingPanelVisible] = useState(false);

  const touchStartXRef = useRef<number | null>(null);
  const bookingAsideRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    window.scrollTo({ top: 0 });
    setActiveImageIdx(0);
    setLightboxPhotos(null);
    setLightboxIdx(0);
    setCopiedLink(false);
    if (trip) {
      const def = trip.pricingOptions.find((o) => o.isDefault) || trip.pricingOptions[0];
      setSelectedPricingId(def?.id || '');
      recordRecentlyViewedTrip(trip.slug);
      fetch(`/api/public/trips/${encodeURIComponent(trip.slug)}`).catch(() => undefined);
    }
  }, [trip?.slug]);

  // Hide mobile fixed booking bar when the booking form itself is in view
  useEffect(() => {
    const target = bookingAsideRef.current;
    if (!target || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(
      (entries) => {
        setBookingPanelVisible(entries[0]?.isIntersecting ?? false);
      },
      { threshold: 0.15 },
    );
    observer.observe(target);
    return () => observer.disconnect();
  }, [trip?.id]);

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
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-16 animate-pulse space-y-6">
        <div className="h-6 w-48 bg-slate-100 rounded" />
        <div className="h-10 w-2/3 bg-slate-100 rounded-xl" />
        <div className="h-96 bg-slate-100 rounded-2xl" />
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
  const locationLabel =
    orderedStops.length > 0
      ? formatDestinationsRoute(orderedStops, lang, isRtl ? ' ← ' : ' → ')
      : lang === 'ar'
        ? trip.locationLabelAr
        : trip.locationLabelFr;
  const duration = lang === 'ar' ? trip.durationAr : trip.durationFr;
  const frequency = lang === 'ar' ? trip.departureFrequencyAr : trip.departureFrequencyFr;
  const groupSize = lang === 'ar' ? trip.groupSizeLabelAr : trip.groupSizeLabelFr;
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
  const meetingPoints = ((lang === 'ar' ? trip.meetingPointsAr : trip.meetingPointsFr) || '').trim();
  const structuredMeetingPoints = trip.meetingPointAssignments || [];
  const hasMeetingPointsDisplay = structuredMeetingPoints.length > 0 || Boolean(meetingPoints);
  const importantInfo = ((lang === 'ar' ? trip.importantInfoAr : trip.importantInfoFr) || '').trim();
  const specialOffer = ((lang === 'ar' ? trip.specialOfferAr : trip.specialOfferFr) || '').trim();

  // General trip program (flexible rich text or non-destructive legacy fallback)
  const programContent = getEffectiveTripProgram(trip, lang);
  const showProgram = hasRichContent(programContent);
  const showPresentation = hasRichContent(fullDescription);
  const showHighlights = highlights.length > 0;
  const showPricingFormulas = shouldShowPricingFormulasSection(trip, lang);

  // Dynamic Accommodation
  const showAccommodation = hasAccommodationContent(trip, lang);
  const acc = trip.accommodation;
  const accommodationHeading = getAccommodationHeading(acc, lang);
  const accommodationTypeBadge = getAccommodationTypeLabel(acc, lang);
  const accommodationName = acc?.establishmentName?.trim() || '';
  const accommodationNights =
    typeof acc?.nights === 'number' && acc.nights > 0 ? acc.nights : null;
  const accommodationDesc =
    (acc
      ? (lang === 'ar' ? acc.descriptionAr || acc.descriptionFr : acc.descriptionFr || acc.descriptionAr)
      : lang === 'ar'
        ? trip.accommodationAr
        : trip.accommodationFr
    )?.trim() || '';
  const accommodationDetails =
    (acc
      ? lang === 'ar'
        ? acc.detailsAr || acc.detailsFr
        : acc.detailsFr || acc.detailsAr
      : ''
    )?.trim() || '';
  const accommodationPhotos = (acc?.photos || []).filter((p) => Boolean(p?.url?.trim()));

  // Dynamic Transport
  const showTransport = hasTransportContent(trip, lang);
  const tr = trip.transport;
  const transportLabels = getTransportLabels(tr, lang);
  const transportDesc =
    (tr
      ? (lang === 'ar' ? tr.descriptionAr || tr.descriptionFr : tr.descriptionFr || tr.descriptionAr)
      : lang === 'ar'
        ? trip.transportAr
        : trip.transportFr
    )?.trim() || '';
  const transportDetails =
    (tr
      ? lang === 'ar'
        ? tr.detailsAr || tr.detailsFr
        : tr.detailsFr || tr.detailsAr
      : ''
    )?.trim() || '';
  const transportPhotos = (tr?.photos || []).filter((p) => Boolean(p?.url?.trim()));

  const standardCancellationPolicy = STANDARD_CANCELLATION_POLICY[lang];

  const showPracticalSection =
    showAccommodation || showTransport || hasMeetingPointsDisplay || Boolean(importantInfo);

  const practicalCardCount =
    (showAccommodation ? 1 : 0) +
    (showTransport ? 1 : 0) +
    (hasMeetingPointsDisplay ? 1 : 0) +
    (importantInfo ? 1 : 0);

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

  const currentUrl = typeof window !== 'undefined' ? window.location.href : '';
  const shareMessage =
    lang === 'ar'
      ? `اكتشف هذه الرحلة مع سمارت أورغا: ${trip.titleAr} — ${currentUrl}`
      : `Découvrez ce voyage avec Smart Orga : ${trip.titleFr} — ${currentUrl}`;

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

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2200);
    } catch {
      // Fallback ignored if clipboard unavailable
    }
  };

  const activeLightboxPhoto = lightboxPhotos ? lightboxPhotos[lightboxIdx] || lightboxPhotos[0] : null;

  return (
    <div className="bg-white pb-24 lg:pb-0">
      {/* Breadcrumb & Header */}
      <div className="bg-slate-50/80 border-b border-slate-200/80 py-6">
        <div className="max-w-7xl mx-auto px-4 sm:px-6">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
            <nav aria-label="Fil d’Ariane" className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
              <Link to="/" className="hover:text-[#2D73A5]">
                {t.tripDetail.breadcrumbHome}
              </Link>
              <span aria-hidden="true">/</span>
              <Link to="/sejours" className="hover:text-[#2D73A5]">
                {t.tripDetail.breadcrumbTrips}
              </Link>
              <span aria-hidden="true">/</span>
              <span className="text-slate-800 font-medium line-clamp-1">{title}</span>
            </nav>

            {/* Share Trip Actions */}
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500">
                <Share2 className="w-3.5 h-3.5 text-[#2D73A5]" aria-hidden="true" />
                <span className="hidden sm:inline">{t.tripDetail.shareTrip}</span>
              </span>
              <a
                href={`https://wa.me/?text=${encodeURIComponent(shareMessage)}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50/70 px-2.5 py-1 text-xs font-semibold text-[#119C63] hover:bg-emerald-100/70 transition-colors"
              >
                <MessageCircle className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{t.tripDetail.shareWhatsapp}</span>
              </a>
              <button
                type="button"
                onClick={handleCopyLink}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer"
              >
                {copiedLink ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-[#119C63]" aria-hidden="true" />
                    <span className="text-[#119C63]">{t.tripDetail.linkCopied}</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>{t.tripDetail.copyLink}</span>
                  </>
                )}
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3 text-xs font-semibold text-[#2D73A5] mb-2">
            {category && <span>{lang === 'ar' ? category.nameAr : category.nameFr}</span>}
            {category && <span aria-hidden="true" className="text-slate-300">·</span>}
            <span className="inline-flex items-center gap-1 text-slate-600 font-medium">
              <MapPin className="w-3.5 h-3.5 text-[#2D73A5]" aria-hidden="true" />
              {locationLabel}
            </span>
          </div>

          <h1 className="text-2xl sm:text-3xl lg:text-4xl font-extrabold text-slate-900 tracking-tight leading-tight text-balance max-w-4xl">
            {title}
          </h1>

          {/* Ordered Multi-Destination Route Strip */}
          {orderedStops.length > 1 && (
            <div className="mt-3.5 flex flex-wrap items-center gap-1.5 max-w-4xl">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 me-1">
                {lang === 'ar' ? 'مسار الرحلة:' : 'Itinéraire :'}
              </span>
              {orderedStops.map((stop, idx) => {
                const stopName = lang === 'ar' ? stop.nameAr || stop.nameFr : stop.nameFr || stop.nameAr;
                return (
                  <React.Fragment key={stop.id || `${stopName}-${idx}`}>
                    <span
                      className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-semibold ${
                        stop.isPrimary
                          ? 'border-[#2D73A5]/35 bg-[#2D73A5]/10 text-[#1D557D]'
                          : 'border-slate-200/90 bg-white text-slate-700'
                      }`}
                    >
                      <span className="text-[10px] font-bold text-slate-400 tabular-nums">
                        {idx + 1}.
                      </span>
                      <span>{stopName}</span>
                    </span>
                    {idx < orderedStops.length - 1 && (
                      <ArrowRight
                        className={`w-3.5 h-3.5 text-slate-400 shrink-0 ${isRtl ? 'rotate-180' : ''}`}
                        aria-hidden="true"
                      />
                    )}
                  </React.Fragment>
                );
              })}
            </div>
          )}

          {/* Quick Spec Strip */}
          <div className="mt-5 grid grid-cols-2 sm:grid-cols-4 gap-3 max-w-4xl">
            <div className="rounded-xl border border-slate-200/90 bg-white px-4 py-3">
              <p className="text-[11px] font-medium text-slate-500 flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5 text-[#2D73A5]" aria-hidden="true" />
                {t.tripDetail.duration}
              </p>
              <p className="text-sm font-bold text-slate-900 mt-0.5">{duration}</p>
            </div>
            <div className="rounded-xl border border-slate-200/90 bg-white px-4 py-3">
              <p className="text-[11px] font-medium text-slate-500 flex items-center gap-1.5">
                <Calendar className="w-3.5 h-3.5 text-[#119C63]" aria-hidden="true" />
                {t.tripDetail.frequency}
              </p>
              <p className="text-sm font-bold text-slate-900 mt-0.5">{frequency}</p>
            </div>
            <div className="rounded-xl border border-slate-200/90 bg-white px-4 py-3">
              <p className="text-[11px] font-medium text-slate-500 flex items-center gap-1.5">
                <Users className="w-3.5 h-3.5 text-[#2D73A5]" aria-hidden="true" />
                {t.tripDetail.groupSize}
              </p>
              <p className="text-sm font-bold text-slate-900 mt-0.5">{groupSize}</p>
            </div>
            <div className="rounded-xl border border-slate-200/90 bg-white px-4 py-3">
              <p className="text-[11px] font-medium text-slate-500 flex items-center gap-1.5">
                <MapPin className="w-3.5 h-3.5 text-[#119C63]" aria-hidden="true" />
                {t.tripDetail.departureCities}
              </p>
              <p className="text-sm font-bold text-slate-900 mt-0.5 leading-snug">
                {trip.departureCities.length > 0 ? trip.departureCities.join(' · ') : '—'}
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Main 2-Column Content + Sticky Booking Sidebar */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-10">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
          {/* Left Content Column */}
          <div className="lg:col-span-8 space-y-10">
            {/* Image Gallery */}
            <div>
              <div
                onTouchStart={handleTouchStart}
                onTouchEnd={handleMainTouchEnd}
                className="relative aspect-[16/10] rounded-2xl overflow-hidden bg-slate-100 border border-slate-200 select-none group"
              >
                <SmartImage
                  src={currentPhoto.url}
                  alt={lang === 'ar' ? currentPhoto.altAr || title : currentPhoto.altFr || title}
                  priority
                  className="w-full h-full object-cover"
                />

                {/* Photo Position Counter (1 / N) */}
                {gallery.length > 1 && (
                  <span className="absolute top-3.5 end-3.5 rounded-lg bg-slate-950/75 px-2.5 py-1 text-xs font-semibold text-white tabular-nums">
                    {activeImageIdx + 1} / {gallery.length}
                  </span>
                )}

                {/* Prev / Next Gallery Arrows */}
                {gallery.length > 1 && (
                  <>
                    <button
                      type="button"
                      aria-label="Photo précédente"
                      onClick={goPrevMain}
                      className="absolute start-3 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-slate-950/60 text-white hover:bg-slate-950/85 flex items-center justify-center transition-colors cursor-pointer"
                    >
                      <ChevronLeft className={`w-5 h-5 ${isRtl ? 'rotate-180' : ''}`} />
                    </button>
                    <button
                      type="button"
                      aria-label="Photo suivante"
                      onClick={goNextMain}
                      className="absolute end-3 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-slate-950/60 text-white hover:bg-slate-950/85 flex items-center justify-center transition-colors cursor-pointer"
                    >
                      <ChevronRight className={`w-5 h-5 ${isRtl ? 'rotate-180' : ''}`} />
                    </button>
                  </>
                )}

                <button
                  type="button"
                  onClick={() => {
                    setLightboxPhotos(gallery);
                    setLightboxIdx(activeImageIdx);
                  }}
                  className="absolute bottom-3.5 end-3.5 inline-flex items-center gap-2 rounded-xl bg-slate-950/75 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-950 transition-colors cursor-pointer"
                >
                  <Expand className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{t.tripDetail.openFullscreen}</span>
                </button>
              </div>

              {gallery.length > 1 && (
                <div className="mt-3 flex gap-2.5 overflow-x-auto pb-1">
                  {gallery.map((img, idx) => (
                    <button
                      key={img.id}
                      type="button"
                      onClick={() => setActiveImageIdx(idx)}
                      className={`relative w-24 h-16 rounded-xl overflow-hidden shrink-0 border-2 transition-colors cursor-pointer ${
                        idx === activeImageIdx
                          ? 'border-[#2D73A5]'
                          : 'border-transparent opacity-75 hover:opacity-100'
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
            </div>

            {/* Special Offer Callout */}
            {specialOffer && (
              <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 px-5 py-3.5 flex items-center gap-3 text-sm font-medium text-emerald-950">
                <Tag className="w-4 h-4 text-[#119C63] shrink-0" aria-hidden="true" />
                <span>{specialOffer}</span>
              </div>
            )}

            {/* Trip Presentation & Highlights */}
            {(showPresentation || showHighlights) && (
              <section className="space-y-5">
                {showPresentation && (
                  <div className="space-y-3">
                    <h2 className="text-2xl font-extrabold text-slate-900">
                      {t.tripDetail.overview}
                    </h2>
                    <RichContentRenderer
                      content={fullDescription}
                      dir={isRtl ? 'rtl' : 'ltr'}
                    />
                  </div>
                )}

                {showHighlights && (
                  <div className={showPresentation ? 'pt-2' : ''}>
                    <h3 className="text-lg font-bold text-slate-900 mb-3">
                      {t.tripDetail.highlights}
                    </h3>
                    <ul className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      {highlights.map((h, i) => (
                        <li
                          key={i}
                          className="flex items-start gap-2.5 rounded-xl bg-slate-50 border border-slate-100 p-3.5 text-sm text-slate-800"
                        >
                          <CheckCircle2
                            className="w-4 h-4 text-[#119C63] shrink-0 mt-0.5"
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

            {/* Flexible Pricing Formulas (Hidden when single basic price without extra details) */}
            {showPricingFormulas && (
              <section className="space-y-4 pt-6 border-t border-slate-200/80">
                <h2 className="text-2xl font-extrabold text-slate-900">
                  {t.tripDetail.pricingOptions}
                </h2>
                <div className="grid grid-cols-1 gap-3.5">
                  {trip.pricingOptions.map((opt) => {
                    const isSelected = opt.id === activeOption?.id;
                    const optDesc = (lang === 'ar' ? opt.descriptionAr : opt.descriptionFr)?.trim();
                    const optBenefits = (
                      (lang === 'ar' ? opt.benefitsAr : opt.benefitsFr) || []
                    ).filter((b) => b && b.trim().length > 0);

                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setSelectedPricingId(opt.id)}
                        className={`w-full text-start rounded-2xl border p-5 transition-all cursor-pointer ${
                          isSelected
                            ? 'border-[#2D73A5] bg-[#2D73A5]/[0.04] ring-1 ring-[#2D73A5]/20'
                            : 'border-slate-200 bg-white hover:border-slate-300'
                        }`}
                      >
                        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                          <div className="space-y-1.5 flex-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="text-base font-bold text-slate-900">
                                {lang === 'ar' ? opt.labelAr : opt.labelFr}
                              </span>
                              {isSelected && (
                                <span className="rounded-md bg-[#2D73A5]/10 px-2 py-0.5 text-xs font-semibold text-[#2D73A5]">
                                  {t.tripDetail.selected}
                                </span>
                              )}
                            </div>
                            {optDesc && (
                              <p className="text-sm text-slate-600 leading-relaxed">{optDesc}</p>
                            )}
                            {optBenefits.length > 0 && (
                              <ul className="pt-2 grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-xs text-slate-700">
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
                          <div className="text-start sm:text-end shrink-0 tabular-nums">
                            <p className="text-2xl font-extrabold text-slate-900">
                              {opt.price.toLocaleString('fr-FR')}{' '}
                              <span className="text-sm font-bold text-slate-600">
                                {trip.currency}
                              </span>
                            </p>
                            {opt.previousPrice && opt.previousPrice > opt.price && (
                              <div className="flex sm:justify-end items-center gap-2 mt-0.5">
                                <span className="text-xs text-slate-400 line-through">
                                  {opt.previousPrice.toLocaleString('fr-FR')} {trip.currency}
                                </span>
                                <span className="text-[11px] font-bold text-[#119C63]">
                                  -{opt.previousPrice - opt.price} {trip.currency}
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

            {/* General Trip Program (Flexible Rich Text — No Mandatory Days) */}
            {showProgram && (
              <section className="space-y-4 pt-6 border-t border-slate-200/80">
                <h2 className="text-2xl font-extrabold text-slate-900">
                  {t.tripDetail.itinerary}
                </h2>
                <div className="rounded-2xl border border-slate-200/90 bg-slate-50/40 p-5 sm:p-6">
                  <RichContentRenderer
                    content={programContent}
                    dir={isRtl ? 'rtl' : 'ltr'}
                  />
                </div>
              </section>
            )}

            {/* Included & Excluded (Responsive, hides empty list or whole section) */}
            {(inclusions.length > 0 || exclusions.length > 0) && (
              <section
                className={`grid grid-cols-1 ${
                  inclusions.length > 0 && exclusions.length > 0 ? 'md:grid-cols-2' : ''
                } gap-6 pt-6 border-t border-slate-200/80`}
              >
                {inclusions.length > 0 && (
                  <div className="rounded-2xl border border-emerald-200/80 bg-emerald-50/40 p-6">
                    <h2 className="text-lg font-bold text-slate-900 mb-4">
                      {t.tripDetail.included}
                    </h2>
                    <ul className="space-y-2.5 text-sm text-slate-700">
                      {inclusions.map((item, idx) => (
                        <li key={idx} className="flex items-start gap-2.5">
                          <Check
                            className="w-4 h-4 text-[#119C63] shrink-0 mt-0.5"
                            aria-hidden="true"
                          />
                          <span>{item}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {exclusions.length > 0 && (
                  <div className="rounded-2xl border border-slate-200 bg-slate-50/60 p-6">
                    <h2 className="text-lg font-bold text-slate-900 mb-4">
                      {t.tripDetail.excluded}
                    </h2>
                    <ul className="space-y-2.5 text-sm text-slate-600">
                      {exclusions.map((item, idx) => (
                        <li key={idx} className="flex items-start gap-2.5">
                          <X
                            className="w-4 h-4 text-slate-400 shrink-0 mt-0.5"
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

            {/* Dynamic Accommodation, Dynamic Transport, Meeting Points, Practical Info */}
            {showPracticalSection && (
              <section
                className={`grid grid-cols-1 ${
                  practicalCardCount > 1 ? 'md:grid-cols-2' : ''
                } gap-5 pt-6 border-t border-slate-200/80`}
              >
                {showAccommodation && (
                  <div
                    className={`rounded-2xl border border-slate-200/90 p-5 space-y-3 bg-white ${
                      accommodationPhotos.length > 0 && practicalCardCount > 1
                        ? 'md:col-span-2'
                        : ''
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                        <Home className="w-4 h-4 text-[#2D73A5] shrink-0" aria-hidden="true" />
                        <span>{accommodationHeading}</span>
                      </h3>
                      <div className="flex flex-wrap items-center gap-2">
                        {accommodationTypeBadge && (
                          <span className="rounded-md bg-[#2D73A5]/10 px-2.5 py-0.5 text-xs font-semibold text-[#2D73A5]">
                            {accommodationTypeBadge}
                          </span>
                        )}
                        {accommodationNights !== null && (
                          <span className="inline-flex items-center gap-1 rounded-md bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-700 tabular-nums">
                            <Moon className="w-3 h-3 text-[#119C63]" aria-hidden="true" />
                            {accommodationNights}{' '}
                            {accommodationNights === 1
                              ? t.tripDetail.nightLabel
                              : t.tripDetail.nightsLabel}
                          </span>
                        )}
                      </div>
                    </div>

                    {accommodationName && (
                      <p className="text-sm font-bold text-slate-800">{accommodationName}</p>
                    )}

                    {accommodationDesc && (
                      <p className="text-sm text-slate-600 leading-relaxed whitespace-pre-line">
                        {accommodationDesc}
                      </p>
                    )}

                    {accommodationDetails && (
                      <p className="text-xs sm:text-sm text-slate-600 bg-slate-50 rounded-xl p-3 border border-slate-100 leading-relaxed whitespace-pre-line">
                        {accommodationDetails}
                      </p>
                    )}

                    {accommodationPhotos.length > 0 && (
                      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 pt-1">
                        {accommodationPhotos.map((photo, idx) => (
                          <button
                            key={photo.id || idx}
                            type="button"
                            onClick={() => {
                              setLightboxPhotos(accommodationPhotos);
                              setLightboxIdx(idx);
                            }}
                            className="group relative aspect-[16/10] rounded-xl overflow-hidden bg-slate-100 border border-slate-200 cursor-pointer"
                          >
                            <SmartImage
                              src={photo.thumbnailUrl || photo.url}
                              alt={
                                lang === 'ar'
                                  ? photo.altAr || accommodationName || accommodationHeading
                                  : photo.altFr || accommodationName || accommodationHeading
                              }
                              className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                            />
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {showTransport && (
                  <div
                    className={`rounded-2xl border border-slate-200/90 p-5 space-y-3 bg-white ${
                      transportPhotos.length > 0 && practicalCardCount > 1 ? 'md:col-span-2' : ''
                    }`}
                  >
                    <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                      <Bus className="w-4 h-4 text-[#2D73A5] shrink-0" aria-hidden="true" />
                      <span>{t.tripDetail.transport}</span>
                    </h3>

                    {transportLabels.length > 0 && (
                      <div className="flex flex-wrap gap-1.5">
                        {transportLabels.map((lbl, idx) => (
                          <span
                            key={idx}
                            className="rounded-md bg-slate-100 border border-slate-200/80 px-2.5 py-1 text-xs font-semibold text-slate-800"
                          >
                            {lbl}
                          </span>
                        ))}
                      </div>
                    )}

                    {transportDesc && (
                      <p className="text-sm text-slate-600 leading-relaxed whitespace-pre-line">
                        {transportDesc}
                      </p>
                    )}

                    {transportDetails && (
                      <p className="text-xs sm:text-sm text-slate-600 bg-slate-50 rounded-xl p-3 border border-slate-100 leading-relaxed whitespace-pre-line">
                        {transportDetails}
                      </p>
                    )}

                    {transportPhotos.length > 0 && (
                      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 pt-1">
                        {transportPhotos.map((photo, idx) => (
                          <button
                            key={photo.id || idx}
                            type="button"
                            onClick={() => {
                              setLightboxPhotos(transportPhotos);
                              setLightboxIdx(idx);
                            }}
                            className="group relative aspect-[16/10] rounded-xl overflow-hidden bg-slate-100 border border-slate-200 cursor-pointer"
                          >
                            <SmartImage
                              src={photo.thumbnailUrl || photo.url}
                              alt={
                                lang === 'ar'
                                  ? photo.altAr || t.tripDetail.transport
                                  : photo.altFr || t.tripDetail.transport
                              }
                              className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                            />
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {hasMeetingPointsDisplay && (
                  <div className="rounded-2xl border border-slate-200/90 p-5 bg-white space-y-3">
                    <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                      <MapPin className="w-4 h-4 text-[#119C63] shrink-0" aria-hidden="true" />
                      <span>{t.tripDetail.meetingPoints}</span>
                    </h3>
                    {structuredMeetingPoints.length > 0 ? (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        {structuredMeetingPoints.map((mp) => (
                          <div
                            key={mp.id}
                            className="rounded-xl border border-slate-200/80 bg-slate-50/70 px-3.5 py-2.5 flex items-center justify-between gap-2"
                          >
                            <div className="min-w-0">
                              <p className="text-xs font-bold text-[#2D73A5]">{mp.cityName}</p>
                              <p className="text-sm font-semibold text-slate-800 truncate">
                                {lang === 'ar'
                                  ? mp.meetingPointNameAr?.trim() || mp.meetingPointName
                                  : mp.meetingPointName}
                              </p>
                            </div>
                            {mp.meetingTime && (
                              <span className="rounded-md bg-white border border-slate-200 px-2 py-0.5 text-xs font-bold text-slate-700 tabular-nums shrink-0">
                                {mp.meetingTime}
                              </span>
                            )}
                          </div>
                        ))}
                      </div>
                    ) : (
                      <p className="text-sm text-slate-600 leading-relaxed whitespace-pre-line">
                        {meetingPoints}
                      </p>
                    )}
                  </div>
                )}

                {importantInfo && (
                  <div className="rounded-2xl border border-slate-200/90 p-5 bg-white">
                    <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2 mb-2">
                      <Info className="w-4 h-4 text-[#2D73A5] shrink-0" aria-hidden="true" />
                      <span>{t.tripDetail.importantInfo}</span>
                    </h3>
                    <p className="text-sm text-slate-600 leading-relaxed whitespace-pre-line">
                      {importantInfo}
                    </p>
                  </div>
                )}
              </section>
            )}

            {/* Global Standard Cancellation Policy */}
            <section
              aria-labelledby="standard-cancellation-policy-title"
              className="rounded-2xl border border-amber-200 bg-amber-50/60 p-6"
            >
              <h3
                id="standard-cancellation-policy-title"
                className="text-base font-bold text-slate-900 flex items-center gap-2 mb-3"
              >
                <AlertCircle className="w-5 h-5 text-amber-600 shrink-0" aria-hidden="true" />
                <span>{standardCancellationPolicy.title}</span>
              </h3>
              <div className="space-y-3.5 text-sm text-slate-600 leading-relaxed">
                {standardCancellationPolicy.paragraphs.map((paragraph, idx) => (
                  <p key={idx}>{paragraph}</p>
                ))}
              </div>
            </section>

            {/* Trip-related Customer Reviews */}
            {relatedReviews.length > 0 && (
              <section className="pt-6 border-t border-slate-200/80 space-y-4">
                <h2 className="text-2xl font-extrabold text-slate-900">
                  {t.tripDetail.tripReviews}
                </h2>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {relatedReviews.map((r) => (
                    <article
                      key={r.id}
                      className="rounded-2xl border border-slate-200 p-5 bg-white"
                    >
                      <div className="flex items-center justify-between mb-3">
                        <div className="flex items-center gap-0.5 text-amber-400">
                          {Array.from({ length: r.rating }).map((_, idx) => (
                            <Star key={idx} className="w-4 h-4 fill-current" />
                          ))}
                        </div>
                        <span className="text-xs text-slate-400">{r.reviewDate}</span>
                      </div>
                      <p className="text-sm text-slate-700 leading-relaxed mb-3">
                        « {r.reviewText} »
                      </p>
                      <p className="text-xs font-bold text-slate-900">
                        {r.customerName} <span className="font-normal text-slate-500">· {r.city}</span>
                      </p>
                    </article>
                  ))}
                </div>
              </section>
            )}
          </div>

          {/* Right Sticky Booking Panel */}
          <aside
            id="reserver"
            ref={bookingAsideRef}
            className="lg:col-span-4 lg:sticky lg:top-24"
          >
            <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-5">
              <div className="pb-4 border-b border-slate-100 space-y-1.5">
                <span className="inline-block rounded-md bg-[#2D73A5]/10 px-2.5 py-0.5 text-[11px] font-bold text-[#2D73A5]">
                  {t.tripDetail.bookingRequestBadge}
                </span>
                <div className="flex flex-wrap items-baseline gap-2.5 tabular-nums pt-1">
                  <span className="text-3xl font-extrabold text-slate-900">
                    {displayPrice.toLocaleString('fr-FR')}{' '}
                    <span className="text-base font-bold text-slate-600">{trip.currency}</span>
                  </span>
                  <span className="text-xs text-slate-500">{t.tripDetail.perPersonLabel}</span>
                  {displayPrevPrice && displayPrevPrice > displayPrice && (
                    <span className="text-sm text-slate-400 line-through">
                      {displayPrevPrice.toLocaleString('fr-FR')} {trip.currency}
                    </span>
                  )}
                </div>
                <p className="text-xs text-slate-500">{t.tripDetail.bookingSubtitle}</p>
              </div>

              <BookingRequestForm
                trip={trip}
                selectedPricingOptionId={selectedPricingId}
                onSelectPricingOption={setSelectedPricingId}
              />

              <div className="pt-3 border-t border-slate-100">
                <a
                  href={buildWhatsappLink(waMessage, trip.whatsappSlot)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#119C63] px-5 py-3 text-sm font-semibold text-white hover:bg-[#0D8252] transition-colors"
                >
                  <MessageCircle className="w-4 h-4" aria-hidden="true" />
                  <span>{t.tripDetail.reserveWhatsapp}</span>
                </a>
              </div>
            </div>
          </aside>
        </div>

        {/* Similar Trips */}
        {similarTrips.length > 0 && (
          <section className="mt-16 pt-12 border-t border-slate-200/80">
            <div className="flex flex-wrap items-center justify-between gap-4 mb-6">
              <h2 className="text-2xl font-extrabold text-slate-900">
                {t.tripDetail.similarTrips}
              </h2>
              <Link
                to="/sejours"
                className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#2D73A5] hover:text-[#235D87]"
              >
                <span>{t.tripDetail.seeAllTrips}</span>
                <ArrowRight className={`w-4 h-4 ${isRtl ? 'rotate-180' : ''}`} />
              </Link>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
              {similarTrips.map((st) => (
                <TripCard key={st.id} trip={st} />
              ))}
            </div>
          </section>
        )}
      </div>

      <RecentlyViewedSection excludeSlug={trip.slug} />

      {/* Mobile Compact Sticky Booking Bar (hidden when booking panel is already visible) */}
      {!bookingPanelVisible && (
        <div className="lg:hidden fixed bottom-0 inset-x-0 z-30 bg-white/95 backdrop-blur border-t border-slate-200 px-4 py-2.5 flex items-center justify-between gap-3 shadow-lg">
          <div className="tabular-nums">
            <span className="text-[11px] text-slate-500 block leading-none">{t.tripCard.from}</span>
            <span className="text-lg font-extrabold text-slate-900">
              {displayPrice.toLocaleString('fr-FR')} {trip.currency}
            </span>
          </div>
          <div className="flex items-center gap-2">
            <a
              href="#reserver"
              className="rounded-xl bg-[#2D73A5] px-4 py-2.5 text-xs font-semibold text-white whitespace-nowrap"
            >
              {t.tripDetail.bookNow}
            </a>
            <a
              href={buildWhatsappLink(waMessage, trip.whatsappSlot)}
              target="_blank"
              rel="noopener noreferrer"
              aria-label={t.tripDetail.reserveWhatsapp}
              className="inline-flex items-center justify-center w-10 h-10 rounded-xl bg-[#119C63] text-white shrink-0"
            >
              <MessageCircle className="w-5 h-5" />
            </a>
          </div>
        </div>
      )}

      {/* Full-Screen Gallery Lightbox with Swipe & Keyboard Support */}
      {lightboxPhotos && activeLightboxPhoto && (
        <div
          onTouchStart={handleTouchStart}
          onTouchEnd={handleLightboxTouchEnd}
          className="fixed inset-0 z-50 bg-slate-950/95 flex flex-col items-center justify-center p-4 select-none"
          role="dialog"
          aria-modal="true"
          aria-label="Galerie plein écran"
        >
          <div className="absolute top-4 inset-x-5 flex items-center justify-between">
            <span className="rounded-lg bg-white/10 px-3 py-1 text-xs font-semibold text-white tabular-nums">
              {lightboxIdx + 1} / {lightboxPhotos.length}
            </span>
            <button
              type="button"
              onClick={() => setLightboxPhotos(null)}
              aria-label={t.nav.close}
              className="w-11 h-11 rounded-full bg-white/10 text-white hover:bg-white/20 flex items-center justify-center cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <div className="relative max-w-5xl w-full flex items-center justify-center">
            {lightboxPhotos.length > 1 && (
              <button
                type="button"
                aria-label="Image précédente"
                onClick={() =>
                  setLightboxIdx((i) => (i - 1 + lightboxPhotos.length) % lightboxPhotos.length)
                }
                className="absolute start-2 sm:start-4 w-11 h-11 rounded-full bg-white/15 text-white hover:bg-white/25 flex items-center justify-center cursor-pointer"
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
                aria-label="Image suivante"
                onClick={() => setLightboxIdx((i) => (i + 1) % lightboxPhotos.length)}
                className="absolute end-2 sm:end-4 w-11 h-11 rounded-full bg-white/15 text-white hover:bg-white/25 flex items-center justify-center cursor-pointer"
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

import React, { useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  AlertCircle,
  Bus,
  Calendar,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Expand,
  Hotel,
  Info,
  MapPin,
  MessageCircle,
  ShieldAlert,
  Star,
  Tag,
  Users,
  X,
} from 'lucide-react';
import { BookingRequestForm } from '../components/BookingRequestForm';
import { RecentlyViewedSection } from '../components/RecentlyViewedSection';
import { SmartImage } from '../components/SmartImage';
import { TripCard } from '../components/TripCard';
import { useSite } from '../context/SiteContext';
import { recordRecentlyViewedTrip } from '../lib/recentlyViewed';
import { usePageSeo } from '../lib/seo';

export const TripDetailPage: React.FC = () => {
  const { slug } = useParams<{ slug: string }>();
  const { lang, isRtl, t, data, loading, buildWhatsappLink } = useSite();

  const trip = useMemo(() => data?.trips.find((tr) => tr.slug === slug), [data?.trips, slug]);
  const category = useMemo(
    () => data?.categories.find((c) => c.slug === trip?.categorySlug),
    [data?.categories, trip?.categorySlug],
  );

  const [activeImageIdx, setActiveImageIdx] = useState(0);
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const [selectedPricingId, setSelectedPricingId] = useState('');

  useEffect(() => {
    window.scrollTo({ top: 0 });
    setActiveImageIdx(0);
    setLightboxOpen(false);
    if (trip) {
      const def = trip.pricingOptions.find((o) => o.isDefault) || trip.pricingOptions[0];
      setSelectedPricingId(def?.id || '');
      recordRecentlyViewedTrip(trip.slug);
      // Lightweight view count increment
      fetch(`/api/public/trips/${encodeURIComponent(trip.slug)}`).catch(() => undefined);
    }
  }, [trip?.slug]);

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

  const locationLabel = lang === 'ar' ? trip.locationLabelAr : trip.locationLabelFr;
  const duration = lang === 'ar' ? trip.durationAr : trip.durationFr;
  const frequency = lang === 'ar' ? trip.departureFrequencyAr : trip.departureFrequencyFr;
  const groupSize = lang === 'ar' ? trip.groupSizeLabelAr : trip.groupSizeLabelFr;
  const fullDescription = lang === 'ar' ? trip.fullDescriptionAr : trip.fullDescriptionFr;
  const highlights = lang === 'ar' ? trip.highlightsAr : trip.highlightsFr;
  const inclusions = lang === 'ar' ? trip.inclusionsAr : trip.inclusionsFr;
  const exclusions = lang === 'ar' ? trip.exclusionsAr : trip.exclusionsFr;
  const accommodation = lang === 'ar' ? trip.accommodationAr : trip.accommodationFr;
  const transport = lang === 'ar' ? trip.transportAr : trip.transportFr;
  const meetingPoints = lang === 'ar' ? trip.meetingPointsAr : trip.meetingPointsFr;
  const cancellation = lang === 'ar' ? trip.cancellationPolicyAr : trip.cancellationPolicyFr;
  const importantInfo = lang === 'ar' ? trip.importantInfoAr : trip.importantInfoFr;
  const specialOffer = lang === 'ar' ? trip.specialOfferAr : trip.specialOfferFr;

  const relatedReviews = (data?.testimonials || []).filter((r) => r.tripSlug === trip.slug);
  const similarTrips = (data?.trips || [])
    .filter((tr) => tr.slug !== trip.slug && (tr.regionKey === trip.regionKey || tr.categorySlug === trip.categorySlug))
    .slice(0, 3);

  const waMessage =
    lang === 'ar'
      ? `السلام عليكم سمارت أورغا، أرغب في حجز رحلة: ${trip.titleAr} — الباقة: ${activeOption ? activeOption.labelAr : ''} (${displayPrice} ${trip.currency}).`
      : `Bonjour Smart Orga, je souhaite réserver « ${trip.titleFr} » — Formule : ${activeOption ? activeOption.labelFr : 'Standard'} (${displayPrice} ${trip.currency}).`;

  const currentPhoto = gallery[activeImageIdx] || gallery[0];

  return (
    <div className="bg-white pb-20 lg:pb-0">
      {/* Breadcrumb & Header */}
      <div className="bg-slate-50/70 border-b border-slate-200/80 py-6">
        <div className="max-w-7xl mx-auto px-4 sm:px-6">
          <nav aria-label="Fil d’Ariane" className="flex flex-wrap items-center gap-2 text-xs text-slate-500 mb-4">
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
              <p className="text-sm font-bold text-slate-900 mt-0.5 truncate">
                {trip.departureCities.join(' · ')}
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
              <div className="relative aspect-[16/10] rounded-2xl overflow-hidden bg-slate-100 border border-slate-200">
                <SmartImage
                  src={currentPhoto.url}
                  alt={lang === 'ar' ? currentPhoto.altAr || title : currentPhoto.altFr || title}
                  priority
                  className="w-full h-full object-cover"
                />
                <button
                  type="button"
                  onClick={() => setLightboxOpen(true)}
                  className="absolute bottom-4 end-4 inline-flex items-center gap-2 rounded-xl bg-slate-950/75 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-950 transition-colors cursor-pointer"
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
                        idx === activeImageIdx ? 'border-[#2D73A5]' : 'border-transparent opacity-75 hover:opacity-100'
                      }`}
                    >
                      <SmartImage
                        src={img.thumbnailUrl || img.url}
                        alt={lang === 'ar' ? img.altAr : img.altFr}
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

            {/* Detailed Overview & Highlights */}
            <section className="space-y-4">
              <h2 className="text-2xl font-extrabold text-slate-900">{t.tripDetail.overview}</h2>
              <p className="text-base text-slate-700 leading-relaxed whitespace-pre-line">
                {fullDescription}
              </p>

              {highlights.length > 0 && (
                <div className="pt-2">
                  <h3 className="text-base font-bold text-slate-900 mb-3">
                    {t.tripDetail.highlights}
                  </h3>
                  <ul className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {highlights.map((h, i) => (
                      <li
                        key={i}
                        className="flex items-start gap-2.5 rounded-xl bg-slate-50 border border-slate-100 p-3 text-sm text-slate-800"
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

            {/* Flexible Pricing Options */}
            {trip.pricingOptions.length > 0 && (
              <section className="space-y-4 pt-6 border-t border-slate-200/80">
                <h2 className="text-2xl font-extrabold text-slate-900">
                  {t.tripDetail.pricingOptions}
                </h2>
                <div className="grid grid-cols-1 gap-3.5">
                  {trip.pricingOptions.map((opt) => {
                    const isSelected = opt.id === activeOption?.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setSelectedPricingId(opt.id)}
                        className={`w-full text-start rounded-2xl border p-5 transition-colors cursor-pointer ${
                          isSelected
                            ? 'border-[#2D73A5] bg-[#2D73A5]/[0.04]'
                            : 'border-slate-200 bg-white hover:border-slate-300'
                        }`}
                      >
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                          <div className="space-y-1">
                            <div className="flex items-center gap-2">
                              <span className="text-base font-bold text-slate-900">
                                {lang === 'ar' ? opt.labelAr : opt.labelFr}
                              </span>
                              {isSelected && (
                                <span className="text-xs font-semibold text-[#2D73A5]">
                                  · {t.tripDetail.selected}
                                </span>
                              )}
                            </div>
                            <p className="text-sm text-slate-600">
                              {lang === 'ar' ? opt.descriptionAr : opt.descriptionFr}
                            </p>
                          </div>
                          <div className="text-start sm:text-end shrink-0 tabular-nums">
                            <p className="text-2xl font-extrabold text-slate-900">
                              {opt.price}{' '}
                              <span className="text-sm font-bold text-slate-600">
                                {trip.currency}
                              </span>
                            </p>
                            {opt.previousPrice && opt.previousPrice > opt.price && (
                              <p className="text-xs text-slate-400 line-through">
                                {opt.previousPrice} {trip.currency}
                              </p>
                            )}
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </section>
            )}

            {/* Complete Daily Itinerary */}
            {trip.itinerary.length > 0 && (
              <section className="space-y-5 pt-6 border-t border-slate-200/80">
                <h2 className="text-2xl font-extrabold text-slate-900">
                  {t.tripDetail.itinerary}
                </h2>
                <ol className="space-y-4">
                  {trip.itinerary.map((day) => (
                    <li
                      key={day.dayNumber}
                      className="rounded-2xl border border-slate-200/90 bg-white p-5"
                    >
                      <div className="flex items-baseline gap-3 mb-2">
                        <span className="text-xs font-bold text-[#2D73A5] bg-[#2D73A5]/10 px-2.5 py-1 rounded-md shrink-0 tabular-nums">
                          {t.tripDetail.day} {day.dayNumber}
                        </span>
                        <h3 className="text-base font-bold text-slate-900">
                          {lang === 'ar' ? day.titleAr : day.titleFr}
                        </h3>
                      </div>
                      <p className="text-sm text-slate-600 leading-relaxed">
                        {lang === 'ar' ? day.descriptionAr : day.descriptionFr}
                      </p>
                    </li>
                  ))}
                </ol>
              </section>
            )}

            {/* Included & Excluded */}
            <section className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-6 border-t border-slate-200/80">
              <div className="rounded-2xl border border-emerald-200/80 bg-emerald-50/40 p-6">
                <h2 className="text-lg font-bold text-slate-900 mb-4">{t.tripDetail.included}</h2>
                <ul className="space-y-2.5 text-sm text-slate-700">
                  {inclusions.map((item, idx) => (
                    <li key={idx} className="flex items-start gap-2.5">
                      <Check className="w-4 h-4 text-[#119C63] shrink-0 mt-0.5" aria-hidden="true" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>
              <div className="rounded-2xl border border-slate-200 bg-slate-50/60 p-6">
                <h2 className="text-lg font-bold text-slate-900 mb-4">{t.tripDetail.excluded}</h2>
                <ul className="space-y-2.5 text-sm text-slate-600">
                  {exclusions.map((item, idx) => (
                    <li key={idx} className="flex items-start gap-2.5">
                      <X className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" aria-hidden="true" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </section>

            {/* Accommodation, Transport, Meeting Points, Policies */}
            <section className="grid grid-cols-1 md:grid-cols-2 gap-5 pt-6 border-t border-slate-200/80">
              {accommodation && (
                <div className="rounded-2xl border border-slate-200/90 p-5">
                  <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2 mb-2">
                    <Hotel className="w-4 h-4 text-[#2D73A5]" aria-hidden="true" />
                    {t.tripDetail.accommodation}
                  </h3>
                  <p className="text-sm text-slate-600 leading-relaxed">{accommodation}</p>
                </div>
              )}
              {transport && (
                <div className="rounded-2xl border border-slate-200/90 p-5">
                  <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2 mb-2">
                    <Bus className="w-4 h-4 text-[#2D73A5]" aria-hidden="true" />
                    {t.tripDetail.transport}
                  </h3>
                  <p className="text-sm text-slate-600 leading-relaxed">{transport}</p>
                </div>
              )}
              {meetingPoints && (
                <div className="rounded-2xl border border-slate-200/90 p-5">
                  <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2 mb-2">
                    <MapPin className="w-4 h-4 text-[#119C63]" aria-hidden="true" />
                    {t.tripDetail.meetingPoints}
                  </h3>
                  <p className="text-sm text-slate-600 leading-relaxed">{meetingPoints}</p>
                </div>
              )}
              {importantInfo && (
                <div className="rounded-2xl border border-slate-200/90 p-5">
                  <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2 mb-2">
                    <Info className="w-4 h-4 text-[#2D73A5]" aria-hidden="true" />
                    {t.tripDetail.importantInfo}
                  </h3>
                  <p className="text-sm text-slate-600 leading-relaxed">{importantInfo}</p>
                </div>
              )}
            </section>

            {cancellation && (
              <section className="rounded-2xl border border-slate-200 bg-slate-50/70 p-6">
                <h3 className="text-base font-bold text-slate-900 flex items-center gap-2 mb-2">
                  <ShieldAlert className="w-4 h-4 text-[#2D73A5]" aria-hidden="true" />
                  {t.tripDetail.cancellation}
                </h3>
                <p className="text-sm text-slate-600 leading-relaxed">{cancellation}</p>
              </section>
            )}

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
          <aside id="reserver" className="lg:col-span-4 lg:sticky lg:top-28">
            <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-5">
              <div className="pb-4 border-b border-slate-100">
                <div className="flex items-baseline gap-2.5 tabular-nums">
                  <span className="text-3xl font-extrabold text-slate-900">
                    {displayPrice}{' '}
                    <span className="text-base font-bold text-slate-600">{trip.currency}</span>
                  </span>
                  {displayPrevPrice && displayPrevPrice > displayPrice && (
                    <span className="text-sm text-slate-400 line-through">
                      {displayPrevPrice} {trip.currency}
                    </span>
                  )}
                </div>
                <p className="text-xs text-slate-500 mt-1">{t.tripDetail.bookingSubtitle}</p>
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
            <h2 className="text-2xl font-extrabold text-slate-900 mb-6">
              {t.tripDetail.similarTrips}
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              {similarTrips.map((st) => (
                <TripCard key={st.id} trip={st} />
              ))}
            </div>
          </section>
        )}
      </div>

      <RecentlyViewedSection excludeSlug={trip.slug} />

      {/* Mobile Compact Sticky Booking Bar (<=15% viewport height) */}
      <div className="lg:hidden fixed bottom-0 inset-x-0 z-30 bg-white/95 backdrop-blur border-t border-slate-200 px-4 py-2.5 flex items-center justify-between gap-3 shadow-lg">
        <div className="tabular-nums">
          <span className="text-[11px] text-slate-500 block leading-none">{t.tripCard.from}</span>
          <span className="text-lg font-extrabold text-slate-900">
            {displayPrice} {trip.currency}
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

      {/* Full-Screen Gallery Lightbox */}
      {lightboxOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/95 flex flex-col items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Galerie plein écran"
        >
          <button
            type="button"
            onClick={() => setLightboxOpen(false)}
            aria-label={t.nav.close}
            className="absolute top-5 end-5 w-11 h-11 rounded-full bg-white/10 text-white hover:bg-white/20 flex items-center justify-center cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>

          <div className="relative max-w-5xl w-full flex items-center justify-center">
            {gallery.length > 1 && (
              <button
                type="button"
                aria-label="Image précédente"
                onClick={() =>
                  setActiveImageIdx((i) => (i - 1 + gallery.length) % gallery.length)
                }
                className="absolute start-2 sm:start-4 w-11 h-11 rounded-full bg-white/15 text-white hover:bg-white/25 flex items-center justify-center cursor-pointer"
              >
                <ChevronLeft className={`w-5 h-5 ${isRtl ? 'rotate-180' : ''}`} />
              </button>
            )}
            <img
              src={currentPhoto.url}
              alt={lang === 'ar' ? currentPhoto.altAr || title : currentPhoto.altFr || title}
              referrerPolicy="no-referrer"
              className="max-h-[82vh] max-w-full rounded-xl object-contain"
            />
            {gallery.length > 1 && (
              <button
                type="button"
                aria-label="Image suivante"
                onClick={() => setActiveImageIdx((i) => (i + 1) % gallery.length)}
                className="absolute end-2 sm:end-4 w-11 h-11 rounded-full bg-white/15 text-white hover:bg-white/25 flex items-center justify-center cursor-pointer"
              >
                <ChevronRight className={`w-5 h-5 ${isRtl ? 'rotate-180' : ''}`} />
              </button>
            )}
          </div>
          <p className="mt-4 text-xs text-slate-300 tabular-nums">
            {activeImageIdx + 1} / {gallery.length} —{' '}
            {lang === 'ar' ? currentPhoto.altAr || title : currentPhoto.altFr || title}
          </p>
        </div>
      )}
    </div>
  );
};

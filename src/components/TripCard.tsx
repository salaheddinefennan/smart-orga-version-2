import React from 'react';
import { Link } from 'react-router-dom';
import {
  Calendar,
  CheckCircle2,
  Clock,
  Eye,
  Images,
  MapPin,
  MessageCircle,
  Users,
} from 'lucide-react';
import { useSite } from '../context/SiteContext';
import { formatDestinationsRoute, getOrderedDestinations } from '../lib/tripScheduling';
import type { Trip } from '../types/smartorga';
import { SmartImage } from './SmartImage';

interface TripCardProps {
  trip: Trip;
  categoryName?: string;
}

export const TripCard: React.FC<TripCardProps> = ({ trip, categoryName }) => {
  const { lang, isRtl, t, data, buildWhatsappLink } = useSite();

  const title = lang === 'ar' ? trip.titleAr : trip.titleFr;
  const orderedStops = getOrderedDestinations(trip, data?.destinations);
  const location =
    orderedStops.length > 0
      ? formatDestinationsRoute(orderedStops, lang, isRtl ? ' ← ' : ' → ')
      : lang === 'ar'
        ? trip.locationLabelAr
        : trip.locationLabelFr;
  const duration = lang === 'ar' ? trip.durationAr : trip.durationFr;
  const frequency = lang === 'ar' ? trip.departureFrequencyAr : trip.departureFrequencyFr;
  const groupSize = lang === 'ar' ? trip.groupSizeLabelAr : trip.groupSizeLabelFr;
  const allHighlights = lang === 'ar' ? trip.highlightsAr : trip.highlightsFr;
  const highlights = allHighlights.slice(0, 3);
  const extraHighlightsCount = Math.max(0, allHighlights.length - 3);
  const photoCount = Math.max(1, trip.gallery?.length || 1);

  const hasDiscount = Boolean(trip.previousPrice && trip.previousPrice > trip.startingPrice);
  const discountAmount = hasDiscount ? trip.previousPrice! - trip.startingPrice : 0;

  const whatsappMessage =
    lang === 'ar'
      ? `السلام عليكم سمارت أورغا، أرغب في حجز رحلة: ${trip.titleAr} (${trip.startingPrice} ${trip.currency} — ${trip.durationAr}).`
      : `Bonjour Smart Orga, je souhaite réserver le séjour : ${trip.titleFr} (${trip.startingPrice} ${trip.currency} — ${trip.durationFr}).`;

  return (
    <article className="group h-full flex flex-col bg-white rounded-xl border border-slate-200/85 overflow-hidden shadow-[0_1px_3px_rgba(15,23,42,0.04),0_6px_16px_-6px_rgba(15,23,42,0.06)] transition-[transform,box-shadow,border-color] duration-200 ease-out motion-reduce:transition-none md:hover:-translate-y-0.5 md:hover:border-slate-300/90 md:hover:shadow-[0_14px_30px_-12px_rgba(15,23,42,0.14)] motion-reduce:md:hover:translate-y-0">
      {/* Consistent 4:3 Media Container (clicks navigate to dedicated /sejours/:slug page) */}
      <Link
        to={`/sejours/${trip.slug}`}
        className={`relative block aspect-[4/3] overflow-hidden focus-visible:outline-offset-[-2px] ${
          trip.imageDisplayMode === 'contain' ? 'bg-[#0B1220]' : 'bg-slate-100'
        }`}
      >
        <SmartImage
          src={trip.thumbnailUrl || trip.coverImageUrl}
          alt={title}
          fallbackTitle={title}
          className={`w-full h-full transition-transform duration-200 ease-out motion-reduce:transition-none ${
            trip.imageDisplayMode === 'contain'
              ? 'object-contain p-1.5 md:group-hover:scale-[1.015] motion-reduce:md:group-hover:scale-100'
              : 'object-cover md:group-hover:scale-[1.02] motion-reduce:md:group-hover:scale-100'
          }`}
        />
        {trip.imageDisplayMode !== 'contain' && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 bg-gradient-to-t from-slate-950/75 via-slate-950/10 to-slate-950/35"
          />
        )}

        {/* Top overlay info */}
        <div className="absolute top-3 inset-x-3 flex items-center justify-between gap-2 text-[11px] font-medium text-white">
          <div className="flex items-center gap-1.5 min-w-0">
            {categoryName && (
              <span className="truncate bg-slate-950/65 backdrop-blur-[4px] border border-white/15 text-white font-medium px-2.5 py-1 rounded-md">
                {categoryName}
              </span>
            )}
            {trip.isPopular && (
              <span className="bg-white/95 backdrop-blur-[4px] text-slate-900 font-semibold px-2 py-1 rounded-md shrink-0 shadow-xs">
                {t.tripCard.popular}
              </span>
            )}
          </div>
          {photoCount > 1 && (
            <span className="inline-flex items-center gap-1 bg-slate-950/70 backdrop-blur-[4px] border border-white/15 px-2 py-1 rounded-md shrink-0 tabular-nums">
              <Images className="w-3 h-3" aria-hidden="true" />
              {photoCount}
            </span>
          )}
        </div>

        {/* Bottom overlay duration + savings */}
        <div className="absolute bottom-3 inset-x-3 flex items-center justify-between gap-2 text-[11px] text-white">
          {hasDiscount ? (
            <span className="bg-[#119C63]/95 backdrop-blur-[2px] px-2.5 py-1 rounded-md font-semibold tabular-nums shadow-xs">
              -{discountAmount} {trip.currency}
            </span>
          ) : (
            <span />
          )}
          <span className="inline-flex items-center gap-1.5 bg-slate-950/75 backdrop-blur-[4px] border border-white/15 px-2.5 py-1 rounded-md font-medium shrink-0">
            <Clock className="w-3 h-3 text-slate-200" aria-hidden="true" />
            {duration}
          </span>
        </div>
      </Link>

      {/* Card Body */}
      <div className="flex flex-col flex-1 p-4 sm:p-[18px]">
        {/* Destination metadata */}
        <div className="flex items-center gap-1.5 text-xs sm:text-[12.5px] font-semibold text-slate-600 mb-1.5">
          <MapPin className="w-3.5 h-3.5 text-[#2D73A5] shrink-0" aria-hidden="true" />
          <span className="truncate">{location}</span>
        </div>

        {/* Title (up to 3 lines, consistent block height across rows) */}
        <h3 className="text-[15.5px] font-bold text-slate-900 leading-[1.38] tracking-[-0.01em] text-pretty line-clamp-3 min-h-[4.14em] mb-3 group-hover:text-[#2D73A5] transition-colors">
          <Link to={`/sejours/${trip.slug}`}>{title}</Link>
        </h3>

        {/* Schedule & Group Capacity strip */}
        <div className="flex flex-wrap items-center justify-between gap-2 py-2 px-3 rounded-lg bg-slate-50 border border-slate-200/75 text-xs text-slate-700 mb-3.5">
          <span className="inline-flex items-center gap-1.5 font-semibold text-slate-800 min-w-0">
            <Calendar className="w-3.5 h-3.5 text-[#119C63] shrink-0" aria-hidden="true" />
            <span className="truncate">{frequency}</span>
          </span>
          <span className="inline-flex items-center gap-1 text-[11.5px] font-medium text-slate-600 shrink-0">
            <Users className="w-3.5 h-3.5 text-slate-400 shrink-0" aria-hidden="true" />
            <span>{groupSize}</span>
          </span>
        </div>

        {/* Highlights (up to 3 key points + "Voir plus" when additional highlights exist) */}
        {highlights.length > 0 && (
          <div className="mb-3.5">
            <p className="text-[11px] font-semibold text-slate-500 mb-2">
              {t.tripCard.highlights}
            </p>
            <ul className="space-y-1.5">
              {highlights.map((item, idx) => (
                <li
                  key={idx}
                  className="flex items-start gap-2 text-[13px] text-slate-700 leading-snug"
                >
                  <CheckCircle2
                    className="w-3.5 h-3.5 text-[#119C63] shrink-0 mt-0.5"
                    aria-hidden="true"
                  />
                  <span className="line-clamp-1">{item}</span>
                </li>
              ))}
            </ul>
            {extraHighlightsCount > 0 && (
              <Link
                to={`/sejours/${trip.slug}`}
                className="mt-1.5 inline-flex items-center gap-1 text-xs font-semibold text-[#2D73A5] hover:text-[#1D557D] hover:underline"
              >
                <span>
                  {lang === 'ar'
                    ? `عرض المزيد (+${extraHighlightsCount})`
                    : `Voir plus (+${extraHighlightsCount})`}
                </span>
              </Link>
            )}
          </div>
        )}

        {/* Bottom-Aligned Metadata, Price & Actions */}
        <div className="mt-auto">
          {trip.departureCities.length > 0 && (
            <p
              title={trip.departureCities.join(' · ')}
              className="text-[11.5px] font-medium text-slate-500 mb-3 truncate"
            >
              {trip.departureCities.join(' · ')}
            </p>
          )}

          {/* Price + Programme Link */}
          <div className="pt-3 border-t border-slate-100 flex items-end justify-between gap-2 mb-3.5">
            <div className="min-w-0">
              <div className="flex items-baseline gap-2 tabular-nums flex-wrap">
                <span className="text-[22px] font-extrabold text-slate-950 leading-none tracking-tight">
                  {trip.startingPrice}{' '}
                  <span className="text-xs font-bold text-[#2D73A5]">{trip.currency}</span>
                </span>
                {hasDiscount && (
                  <span className="text-[13px] font-medium text-slate-500 line-through decoration-slate-400/90">
                    {trip.previousPrice} {trip.currency}
                  </span>
                )}
              </div>
              <p className="text-[11.5px] font-medium text-slate-500 mt-1">
                {t.tripCard.perPerson}
              </p>
            </div>
            <Link
              to={`/sejours/${trip.slug}`}
              className="inline-flex items-center gap-1 text-xs sm:text-[13px] font-semibold text-[#2D73A5] hover:text-[#1D557D] transition-colors whitespace-nowrap shrink-0 py-1"
            >
              <Eye className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{t.tripCard.program}</span>
            </Link>
          </div>

          {/* Actions ("Demander" & green "Réserver") */}
          <div className="grid grid-cols-2 gap-2">
            <Link
              to={`/sejours/${trip.slug}#reserver`}
              className="inline-flex items-center justify-center rounded-lg border border-slate-200/90 bg-slate-50 px-3 py-2.5 text-xs sm:text-[13px] font-bold text-slate-800 hover:bg-slate-100 hover:border-slate-300 transition-colors whitespace-nowrap"
            >
              {t.tripCard.customize}
            </Link>
            <a
              href={buildWhatsappLink(whatsappMessage, trip.whatsappSlot)}
              target="_blank"
              rel="noopener noreferrer"
              aria-label={t.tripCard.reserveWhatsapp}
              title={t.tripCard.reserveWhatsapp}
              className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#119C63] px-3 py-2.5 text-xs sm:text-[13px] font-bold text-white shadow-[0_1px_2px_rgba(17,156,99,0.28)] hover:bg-[#0D8252] transition-colors whitespace-nowrap"
            >
              <MessageCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>{lang === 'ar' ? 'احجز الآن' : 'Réserver'}</span>
            </a>
          </div>
        </div>
      </div>
    </article>
  );
};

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
import type { Trip } from '../types/smartorga';
import { SmartImage } from './SmartImage';

interface TripCardProps {
  trip: Trip;
  categoryName?: string;
}

export const TripCard: React.FC<TripCardProps> = ({ trip, categoryName }) => {
  const { lang, t, buildWhatsappLink } = useSite();

  const title = lang === 'ar' ? trip.titleAr : trip.titleFr;
  const location = lang === 'ar' ? trip.locationLabelAr : trip.locationLabelFr;
  const duration = lang === 'ar' ? trip.durationAr : trip.durationFr;
  const frequency = lang === 'ar' ? trip.departureFrequencyAr : trip.departureFrequencyFr;
  const groupSize = lang === 'ar' ? trip.groupSizeLabelAr : trip.groupSizeLabelFr;
  const highlights = (lang === 'ar' ? trip.highlightsAr : trip.highlightsFr).slice(0, 3);
  const photoCount = Math.max(1, trip.gallery?.length || 1);

  const hasDiscount = Boolean(trip.previousPrice && trip.previousPrice > trip.startingPrice);
  const discountAmount = hasDiscount ? trip.previousPrice! - trip.startingPrice : 0;

  const whatsappMessage =
    lang === 'ar'
      ? `السلام عليكم سمارت أورغا، أرغب في حجز رحلة: ${trip.titleAr} (${trip.startingPrice} ${trip.currency} — ${trip.durationAr}).`
      : `Bonjour Smart Orga, je souhaite réserver le séjour : ${trip.titleFr} (${trip.startingPrice} ${trip.currency} — ${trip.durationFr}).`;

  return (
    <article className="group flex flex-col bg-white rounded-2xl border border-slate-200/90 overflow-hidden transition-shadow duration-200 hover:shadow-lg">
      {/* Media Container (clicks navigate to dedicated /sejours/:slug page) */}
      <Link
        to={`/sejours/${trip.slug}`}
        className={`relative block aspect-square overflow-hidden focus-visible:outline-offset-[-2px] ${
          trip.imageDisplayMode === 'contain' ? 'bg-[#0B1220]' : 'bg-slate-100'
        }`}
      >
        <SmartImage
          src={trip.thumbnailUrl || trip.coverImageUrl}
          alt={title}
          fallbackTitle={title}
          className={`w-full h-full transition-transform duration-300 ${
            trip.imageDisplayMode === 'contain'
              ? 'object-contain p-1 group-hover:scale-[1.015]'
              : 'object-cover group-hover:scale-[1.03]'
          }`}
        />
        {trip.imageDisplayMode !== 'contain' && (
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-gradient-to-t from-slate-950/70 via-slate-950/10 to-slate-950/30"
          />
        )}

        {/* Top overlay info */}
        <div className="absolute top-3 inset-x-3 flex items-center justify-between gap-2 text-xs font-medium text-white">
          <div className="flex items-center gap-2 min-w-0">
            {categoryName && (
              <span className="truncate bg-[#2D73A5]/95 px-2.5 py-1 rounded-md shadow-xs">
                {categoryName}
              </span>
            )}
            {trip.isPopular && (
              <span className="bg-amber-500/95 text-slate-950 font-semibold px-2 py-1 rounded-md shrink-0">
                {t.tripCard.popular}
              </span>
            )}
          </div>
          {photoCount > 1 && (
            <span className="inline-flex items-center gap-1 bg-slate-950/65 px-2 py-1 rounded-md shrink-0 tabular-nums">
              <Images className="w-3.5 h-3.5" aria-hidden="true" />
              {photoCount}
            </span>
          )}
        </div>

        {/* Bottom overlay duration + savings */}
        <div className="absolute bottom-3 inset-x-3 flex items-center justify-between gap-2 text-xs text-white">
          {hasDiscount ? (
            <span className="bg-[#119C63] px-2.5 py-1 rounded-md font-semibold tabular-nums">
              -{discountAmount} {trip.currency}
            </span>
          ) : (
            <span />
          )}
          <span className="inline-flex items-center gap-1.5 bg-slate-950/75 px-2.5 py-1 rounded-md font-medium">
            <Clock className="w-3.5 h-3.5" aria-hidden="true" />
            {duration}
          </span>
        </div>
      </Link>

      {/* Card Body */}
      <div className="flex flex-col flex-1 p-5">
        {/* Destination metadata */}
        <div className="flex items-center gap-1.5 text-xs font-medium text-slate-500 mb-2">
          <MapPin className="w-3.5 h-3.5 text-[#2D73A5] shrink-0" aria-hidden="true" />
          <span className="truncate">{location}</span>
        </div>

        {/* Title */}
        <h3 className="text-lg font-bold text-slate-900 leading-snug line-clamp-2 mb-3 group-hover:text-[#2D73A5] transition-colors">
          <Link to={`/sejours/${trip.slug}`}>{title}</Link>
        </h3>

        {/* Schedule & Group Capacity strip */}
        <div className="flex flex-wrap items-center justify-between gap-2 py-2.5 px-3 rounded-xl bg-slate-50 border border-slate-100 text-xs text-slate-600 mb-4">
          <span className="inline-flex items-center gap-1.5 font-medium text-slate-800">
            <Calendar className="w-3.5 h-3.5 text-[#119C63]" aria-hidden="true" />
            {frequency}
          </span>
          <span className="inline-flex items-center gap-1.5 text-slate-500">
            <Users className="w-3.5 h-3.5 text-slate-400" aria-hidden="true" />
            {groupSize}
          </span>
        </div>

        {/* Highlights */}
        {highlights.length > 0 && (
          <div className="mb-4 flex-1">
            <p className="text-[11px] font-semibold text-slate-400 mb-2">
              {t.tripCard.highlights}
            </p>
            <ul className="space-y-1.5">
              {highlights.map((item, idx) => (
                <li
                  key={idx}
                  className="flex items-start gap-2 text-sm text-slate-700 leading-snug"
                >
                  <CheckCircle2
                    className="w-4 h-4 text-[#119C63] shrink-0 mt-0.5"
                    aria-hidden="true"
                  />
                  <span className="line-clamp-1">{item}</span>
                </li>
              ))}
            </ul>
          </div>
        )}

        {/* Departure cities (quiet inline metadata) */}
        {trip.departureCities.length > 0 && (
          <p className="text-xs text-slate-500 mb-4 truncate">
            {trip.departureCities.join(' · ')}
          </p>
        )}

        {/* Price + Programme Link */}
        <div className="pt-3 border-t border-slate-100 flex items-end justify-between gap-3 mb-4">
          <div>
            <div className="flex items-baseline gap-2 tabular-nums">
              <span className="text-2xl font-extrabold text-slate-900">
                {trip.startingPrice}{' '}
                <span className="text-sm font-bold text-slate-700">{trip.currency}</span>
              </span>
              {hasDiscount && (
                <span className="text-sm text-slate-400 line-through">
                  {trip.previousPrice} {trip.currency}
                </span>
              )}
            </div>
            <p className="text-xs text-slate-500 mt-0.5">{t.tripCard.perPerson}</p>
          </div>
          <Link
            to={`/sejours/${trip.slug}`}
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#2D73A5] hover:text-[#1D557D] transition-colors whitespace-nowrap shrink-0 py-1"
          >
            <Eye className="w-4 h-4" aria-hidden="true" />
            <span>{t.tripCard.program}</span>
          </Link>
        </div>

        {/* Actions */}
        <div className="grid grid-cols-2 gap-2.5">
          <Link
            to={`/sejours/${trip.slug}#reserver`}
            className="inline-flex items-center justify-center rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm font-semibold text-slate-800 hover:bg-slate-100 transition-colors whitespace-nowrap"
          >
            {t.tripCard.customize}
          </Link>
          <a
            href={buildWhatsappLink(whatsappMessage, trip.whatsappSlot)}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#119C63] px-3 py-2.5 text-sm font-semibold text-white hover:bg-[#0D8252] transition-colors whitespace-nowrap"
          >
            <MessageCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span className="truncate">{t.tripCard.reserveWhatsapp}</span>
          </a>
        </div>
      </div>
    </article>
  );
};

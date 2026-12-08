import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Clock, History, Trash2 } from 'lucide-react';
import { useSite } from '../context/SiteContext';
import { clearRecentlyViewedTrips, getRecentlyViewedSlugs } from '../lib/recentlyViewed';
import type { Trip } from '../types/smartorga';
import { SmartImage } from './SmartImage';

export const RecentlyViewedSection: React.FC<{ excludeSlug?: string }> = ({ excludeSlug }) => {
  const { lang, t, data } = useSite();
  const [recentSlugs, setRecentSlugs] = useState<string[]>([]);

  useEffect(() => {
    const entries = getRecentlyViewedSlugs()
      .map((e) => e.slug)
      .filter((slug) => slug !== excludeSlug);
    setRecentSlugs(entries);
  }, [excludeSlug]);

  const recentTrips = recentSlugs
    .map((slug) => data?.trips.find((tr) => tr.slug === slug))
    .filter((tr): tr is Trip => Boolean(tr));

  if (recentTrips.length === 0) return null;

  return (
    <section className="py-10 bg-white border-b border-slate-100">
      <div className="max-w-7xl mx-auto px-4 sm:px-6">
        <div className="flex items-center justify-between gap-4 mb-5">
          <div className="flex items-center gap-2.5">
            <History className="w-5 h-5 text-[#2D73A5]" aria-hidden="true" />
            <div>
              <h2 className="text-lg font-bold text-slate-900">{t.recentlyViewed.title}</h2>
              <p className="text-xs text-slate-500">{t.recentlyViewed.subtitle}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              clearRecentlyViewedTrips();
              setRecentSlugs([]);
            }}
            className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 hover:text-slate-800 cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{t.recentlyViewed.clear}</span>
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {recentTrips.map((trip) => {
            const title = lang === 'ar' ? trip.titleAr : trip.titleFr;
            return (
              <Link
                key={trip.id}
                to={`/sejours/${trip.slug}`}
                className="group flex items-center gap-3.5 p-3 rounded-xl border border-slate-200/90 bg-slate-50/50 hover:bg-white hover:border-[#2D73A5]/40 transition-colors"
              >
                <div className="w-20 h-16 rounded-lg overflow-hidden shrink-0 bg-slate-200">
                  <SmartImage
                    src={trip.thumbnailUrl || trip.coverImageUrl}
                    alt={title}
                    className="w-full h-full object-cover"
                  />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold text-slate-900 line-clamp-2 group-hover:text-[#2D73A5] transition-colors">
                    {title}
                  </p>
                  <div className="mt-1 flex items-center justify-between text-xs text-slate-500 tabular-nums">
                    <span className="inline-flex items-center gap-1">
                      <Clock className="w-3 h-3" aria-hidden="true" />
                      {lang === 'ar' ? trip.durationAr : trip.durationFr}
                    </span>
                    <span className="font-bold text-slate-900">
                      {trip.startingPrice} {trip.currency}
                    </span>
                  </div>
                </div>
              </Link>
            );
          })}
        </div>
      </div>
    </section>
  );
};

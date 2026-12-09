import React, { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import {
  ArrowRight,
  Award,
  Bus,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Compass,
  Heart,
  Hotel,
  Instagram,
  Leaf,
  MessageCircle,
  Phone,
  ShieldCheck,
  Sparkles,
  Star,
  Users,
  X,
} from 'lucide-react';
import { RecentlyViewedSection } from '../components/RecentlyViewedSection';
import { SmartImage } from '../components/SmartImage';
import { TravelSectionCarousel } from '../components/TravelSectionCarousel';
import { TripSearchSection } from '../components/TripSearchSection';
import { useSite } from '../context/SiteContext';
import { usePageSeo } from '../lib/seo';

const ICON_MAP: Record<string, React.FC<{ className?: string }>> = {
  bus: Bus,
  hotel: Hotel,
  users: Users,
  shield: ShieldCheck,
  heart: Heart,
  phone: Phone,
  compass: Compass,
  leaf: Leaf,
};

function getInitials(name: string): string {
  return name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0].toUpperCase())
    .join('');
}

export const HomePage: React.FC = () => {
  const { lang, isRtl, t, data, loading, error, refreshSite } = useSite();
  const location = useLocation();

  const [heroSlideIdx, setHeroSlideIdx] = useState(0);
  const [heroPaused, setHeroPaused] = useState(false);
  const [openFaqId, setOpenFaqId] = useState<string | null>(null);
  const [reviewSlideIdx, setReviewSlideIdx] = useState(0);
  const [showReviewModal, setShowReviewModal] = useState(false);

  // Review submission state
  const [revName, setRevName] = useState('');
  const [revCity, setRevCity] = useState('');
  const [revTrip, setRevTrip] = useState('');
  const [revRating, setRevRating] = useState(5);
  const [revText, setRevText] = useState('');
  const [revSubmitting, setRevSubmitting] = useState(false);
  const [revDone, setRevDone] = useState(false);
  const [revErr, setRevErr] = useState<string | null>(null);

  const settings = data?.settings;
  const homepage = data?.homepage;

  usePageSeo({
    title:
      (lang === 'ar' ? settings?.seoTitleAr : settings?.seoTitleFr) ||
      'Smart Orga — Voyages Organisés au Maroc',
    description:
      (lang === 'ar' ? settings?.seoDescriptionAr : settings?.seoDescriptionFr) ||
      'Découvrez des voyages organisés au Maroc avec Smart Orga.',
    ogImage: settings?.seoOgImage,
    canonicalPath: '/',
  });

  useEffect(() => {
    if (location.hash) {
      const target = document.getElementById(location.hash.replace('#', ''));
      if (target) {
        setTimeout(() => target.scrollIntoView({ behavior: 'smooth' }), 100);
      }
    }
  }, [location.hash, loading]);

  useEffect(() => {
    if (data?.faqs?.length && !openFaqId) {
      setOpenFaqId(data.faqs[0].id);
    }
  }, [data?.faqs, openFaqId]);

  const heroSlideCount = (() => {
    if (!data || !homepage) return 0;
    const matched = homepage.hero.featuredTripSlugs.filter((slug) =>
      data.trips.some((tr) => tr.slug === slug),
    ).length;
    return matched > 0 ? matched : Math.min(3, data.trips.length);
  })();

  useEffect(() => {
    if (heroPaused || heroSlideCount <= 1) return;
    const timer = window.setInterval(() => {
      setHeroSlideIdx((i) => (i + 1) % heroSlideCount);
    }, 6500);
    return () => window.clearInterval(timer);
  }, [heroPaused, heroSlideCount]);

  if (loading && !data) {
    return (
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-20">
        <div className="animate-pulse space-y-6">
          <div className="h-10 w-2/3 bg-slate-100 rounded-xl" />
          <div className="h-6 w-1/2 bg-slate-100 rounded-lg" />
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6 pt-8">
            <div className="h-80 bg-slate-100 rounded-2xl" />
            <div className="h-80 bg-slate-100 rounded-2xl" />
            <div className="h-80 bg-slate-100 rounded-2xl" />
          </div>
        </div>
      </div>
    );
  }

  if (error || !data || !homepage) {
    return (
      <div className="max-w-xl mx-auto px-4 py-24 text-center">
        <h1 className="text-xl font-bold text-slate-900">
          {error || 'Impossible de charger la page.'}
        </h1>
        <button
          type="button"
          onClick={refreshSite}
          className="mt-5 rounded-xl bg-[#2D73A5] px-5 py-2.5 text-sm font-semibold text-white cursor-pointer"
        >
          {lang === 'ar' ? 'إعادة المحاولة' : 'Réessayer'}
        </button>
      </div>
    );
  }

  const featuredTrips = homepage.hero.featuredTripSlugs
    .map((slug) => data.trips.find((tr) => tr.slug === slug))
    .filter((tr): tr is NonNullable<typeof tr> => Boolean(tr));
  const heroTrips = featuredTrips.length > 0 ? featuredTrips : data.trips.slice(0, 3);
  const currentHeroTrip = heroTrips[heroSlideIdx % Math.max(1, heroTrips.length)];

  // Desktop Hero slides prioritize the Merzouga promotional poster first to match the original reference
  const desktopHeroTrips = [...heroTrips].sort((a, b) => {
    if (a.slug === 'voyage-merzouga-desert-aventure') return -1;
    if (b.slug === 'voyage-merzouga-desert-aventure') return 1;
    return 0;
  });
  const currentDesktopHeroTrip =
    desktopHeroTrips[heroSlideIdx % Math.max(1, desktopHeroTrips.length)];

  const getDesktopHeroPosterUrl = (trip: NonNullable<typeof currentDesktopHeroTrip>): string => {
    const isDefaultGeneratedStock = trip.coverImageUrl.startsWith('/src/assets/images/');
    if (trip.slug === 'voyage-merzouga-desert-aventure' && isDefaultGeneratedStock) {
      return '/assets/hero-poster-merzouga.png';
    }
    return trip.coverImageUrl;
  };

  const handleReviewSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setRevErr(null);
    setRevSubmitting(true);
    try {
      const resp = await fetch('/api/testimonials', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          customerName: revName,
          city: revCity,
          rating: revRating,
          tripReference: revTrip,
          reviewText: revText,
        }),
      });
      const json = await resp.json();
      if (!resp.ok) {
        setRevErr(json.error || 'Veuillez compléter tous les champs.');
        return;
      }
      setRevDone(true);
      setRevName('');
      setRevCity('');
      setRevTrip('');
      setRevText('');
    } catch {
      setRevErr('Erreur réseau. Veuillez réessayer.');
    } finally {
      setRevSubmitting(false);
    }
  };

  const renderSection = (key: string) => {
    if (homepage.sectionVisibility[key] === false) return null;

    switch (key) {
      case 'hero': {
        const desktopHeroCategory = currentDesktopHeroTrip
          ? data.categories.find((cat) => cat.slug === currentDesktopHeroTrip.categorySlug)
          : undefined;
        const desktopHeroCategoryLabel = desktopHeroCategory
          ? lang === 'ar'
            ? desktopHeroCategory.nameAr
            : desktopHeroCategory.nameFr
          : lang === 'ar'
            ? currentDesktopHeroTrip?.locationLabelAr
            : currentDesktopHeroTrip?.locationLabelFr;

        const statStyles = [
          {
            icon: Users,
            bg: 'bg-[#EFF6FC]',
            color: 'text-[#2D73A5]',
          },
          {
            icon: Award,
            bg: 'bg-[#ECFDF5]',
            color: 'text-[#119C63]',
          },
          {
            icon: Compass,
            bg: 'bg-[#FFFBEB]',
            color: 'text-[#D97706]',
          },
        ];

        return (
          <section
            key="hero"
            className="bg-white lg:bg-[#F8FAFC] pt-8 pb-14 lg:pt-10 lg:pb-6"
          >
            <div className="max-w-7xl mx-auto px-4 sm:px-6">
              {/* Mobile Hero Layout — Preserved Untouched */}
              <div className="lg:hidden grid grid-cols-1 gap-10 items-stretch">
                <div className="flex flex-col justify-center">
                  <p className="text-sm font-semibold text-[#2D73A5] mb-3">
                    {lang === 'ar' ? homepage.hero.kickerAr : homepage.hero.kickerFr}
                  </p>
                  <h1 className="text-4xl sm:text-5xl font-extrabold text-slate-900 tracking-tight leading-[1.12] text-balance">
                    {lang === 'ar' ? homepage.hero.headlineAr : homepage.hero.headlineFr}{' '}
                    <span className="text-[#2D73A5]">
                      {lang === 'ar'
                        ? homepage.hero.headlineAccentAr
                        : homepage.hero.headlineAccentFr}
                    </span>{' '}
                    {lang === 'ar'
                      ? homepage.hero.headlineSuffixAr
                      : homepage.hero.headlineSuffixFr}
                  </h1>
                  <p className="mt-5 text-base sm:text-lg text-slate-600 leading-relaxed max-w-2xl">
                    {lang === 'ar' ? homepage.hero.descriptionAr : homepage.hero.descriptionFr}
                  </p>

                  <div className="mt-7 flex flex-wrap items-center gap-3.5">
                    <a
                      href="#sejours"
                      className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#2D73A5] px-6 py-3.5 text-sm font-semibold text-white hover:bg-[#235D87] transition-colors whitespace-nowrap"
                    >
                      <span>
                        {lang === 'ar' ? homepage.hero.primaryCtaAr : homepage.hero.primaryCtaFr}
                      </span>
                      <ArrowRight
                        className={`w-4 h-4 ${isRtl ? 'rotate-180' : ''}`}
                        aria-hidden="true"
                      />
                    </a>
                    <Link
                      to="/sejours?popular=1"
                      className="inline-flex items-center justify-center rounded-xl border border-slate-200 bg-white px-6 py-3.5 text-sm font-semibold text-slate-800 hover:bg-slate-50 transition-colors whitespace-nowrap"
                    >
                      {lang === 'ar' ? homepage.hero.secondaryCtaAr : homepage.hero.secondaryCtaFr}
                    </Link>
                  </div>

                  {homepage.trustStats.length > 0 && (
                    <div className="mt-9 pt-7 border-t border-slate-200/80 grid grid-cols-3 gap-6 max-w-lg">
                      {homepage.trustStats.map((stat) => (
                        <div key={stat.id}>
                          <p className="text-xl sm:text-2xl font-extrabold text-slate-900 tabular-nums">
                            {stat.value}
                          </p>
                          <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
                            {lang === 'ar' ? stat.labelAr : stat.labelFr}
                          </p>
                        </div>
                      ))}
                    </div>
                  )}

                  {data.categories.length > 0 && (
                    <div className="mt-8">
                      <p className="text-xs font-semibold text-slate-500 mb-2.5">
                        {t.hero.exploreByUniverse}
                      </p>
                      <div className="flex flex-wrap gap-2">
                        {data.categories.map((cat) => (
                          <Link
                            key={cat.id}
                            to={`/sejours?category=${encodeURIComponent(cat.slug)}`}
                            className="px-3.5 py-2 rounded-lg border border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-700 hover:border-[#2D73A5] hover:text-[#2D73A5] hover:bg-white transition-colors whitespace-nowrap"
                          >
                            {lang === 'ar' ? cat.nameAr : cat.nameFr}
                          </Link>
                        ))}
                      </div>
                    </div>
                  )}
                </div>

                {currentHeroTrip && (
                  <div className="flex flex-col">
                    <div className="relative flex-1 min-h-[380px] rounded-2xl overflow-hidden border border-slate-200 bg-slate-900">
                      <SmartImage
                        src={currentHeroTrip.coverImageUrl}
                        alt={lang === 'ar' ? currentHeroTrip.titleAr : currentHeroTrip.titleFr}
                        priority
                        className="w-full h-full object-cover"
                      />
                      <div
                        aria-hidden="true"
                        className="absolute inset-0 bg-gradient-to-t from-slate-950/85 via-slate-950/30 to-slate-950/20"
                      />

                      {heroTrips.length > 1 && (
                        <div className="absolute top-4 inset-x-4 flex items-center justify-between">
                          <span className="text-xs font-semibold text-white/90 bg-slate-950/55 px-3 py-1 rounded-md">
                            {t.hero.featuredLabel}
                          </span>
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              aria-label="Séjour précédent"
                              onClick={() =>
                                setHeroSlideIdx(
                                  (i) => (i - 1 + heroTrips.length) % heroTrips.length,
                                )
                              }
                              className="w-9 h-9 rounded-full bg-white/90 text-slate-900 flex items-center justify-center hover:bg-white transition-colors cursor-pointer"
                            >
                              <ChevronLeft className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              aria-label="Séjour suivant"
                              onClick={() => setHeroSlideIdx((i) => (i + 1) % heroTrips.length)}
                              className="w-9 h-9 rounded-full bg-white/90 text-slate-900 flex items-center justify-center hover:bg-white transition-colors cursor-pointer"
                            >
                              <ChevronRight className="w-4 h-4" />
                            </button>
                          </div>
                        </div>
                      )}

                      <div className="absolute bottom-0 inset-x-0 p-6 text-white">
                        <p className="text-xs font-medium text-sky-200 mb-1.5">
                          {lang === 'ar'
                            ? currentHeroTrip.locationLabelAr
                            : currentHeroTrip.locationLabelFr}
                        </p>
                        <h2 className="text-xl sm:text-2xl font-bold leading-snug line-clamp-2">
                          {lang === 'ar' ? currentHeroTrip.titleAr : currentHeroTrip.titleFr}
                        </h2>
                        <p className="mt-2 text-sm text-slate-200 line-clamp-2">
                          {lang === 'ar'
                            ? currentHeroTrip.shortDescriptionAr
                            : currentHeroTrip.shortDescriptionFr}
                        </p>
                        <div className="mt-4 pt-4 border-t border-white/15 flex items-center justify-between gap-4">
                          <div className="tabular-nums">
                            <span className="text-xs text-slate-300 block">
                              {t.hero.fromPrice}
                            </span>
                            <span className="text-xl font-extrabold">
                              {currentHeroTrip.startingPrice} {currentHeroTrip.currency}
                            </span>
                          </div>
                          <Link
                            to={`/sejours/${currentHeroTrip.slug}`}
                            className="inline-flex items-center gap-1.5 rounded-xl bg-white px-4 py-2.5 text-xs font-bold text-slate-900 hover:bg-slate-100 transition-colors whitespace-nowrap"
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
                  </div>
                )}
              </div>

              {/* Desktop Hero Layout — Unified Background & Aligned Card (Top=Headline, Bottom=Row 1 Categories) */}
              <div className="hidden lg:grid lg:grid-cols-[minmax(0,56.5%)_minmax(0,40.5%)] lg:justify-between lg:items-start lg:gap-6 xl:gap-8">
                {/* Left Column (~56.5%) */}
                <div className="flex flex-col min-w-0">
                  {/* Eyebrow label with animated live-style blue indicator dot */}
                  <div className="inline-flex items-center gap-2.5 rounded-full border border-[#D4E6F4] bg-[#EFF6FC] px-4 py-1.5 w-fit mb-5">
                    <span className="relative flex h-2 w-2 shrink-0" aria-hidden="true">
                      <span className="so-live-dot-ring absolute inline-flex h-full w-full rounded-full bg-[#2D73A5]/45 motion-reduce:hidden" />
                      <span className="relative inline-flex h-2 w-2 rounded-full bg-[#2D73A5] shadow-[0_0_6px_rgba(45,115,165,0.55)]" />
                    </span>
                    <span className="text-[11px] font-bold uppercase tracking-[0.06em] text-[#2D73A5]">
                      {lang === 'ar' ? homepage.hero.kickerAr : homepage.hero.kickerFr}
                    </span>
                  </div>

                  {/* Main heading: 3 explicit lines, dark navy / Smart Orga blue / dark navy */}
                  <h1 className="text-[2.8rem] xl:text-[3.5rem] font-extrabold tracking-[-0.025em] leading-[1.08]">
                    <span className="block text-[#0F172A]">
                      {lang === 'ar' ? homepage.hero.headlineAr : homepage.hero.headlineFr}
                    </span>
                    <span className="block text-[#2D73A5]">
                      {lang === 'ar'
                        ? homepage.hero.headlineAccentAr
                        : homepage.hero.headlineAccentFr}
                    </span>
                    <span className="block text-[#0F172A]">
                      {lang === 'ar'
                        ? homepage.hero.headlineSuffixAr
                        : homepage.hero.headlineSuffixFr}
                    </span>
                  </h1>

                  {/* Description (~4 comfortable lines matching reference width) */}
                  <p className="mt-5 text-[15.5px] xl:text-[16px] text-slate-600 leading-[1.68] max-w-[615px]">
                    {lang === 'ar' ? homepage.hero.descriptionAr : homepage.hero.descriptionFr}
                  </p>

                  {/* Action Buttons */}
                  <div className="mt-6 flex items-center gap-3.5">
                    <a
                      href="#sejours"
                      className="inline-flex items-center justify-center gap-2.5 rounded-xl bg-[#2D73A5] px-6 py-3.5 text-sm font-semibold text-white shadow-sm shadow-[#2D73A5]/20 hover:bg-[#235D87] transition-colors whitespace-nowrap"
                    >
                      <span>
                        {lang === 'ar' ? homepage.hero.primaryCtaAr : homepage.hero.primaryCtaFr}
                      </span>
                      <ArrowRight
                        className={`w-4 h-4 ${isRtl ? 'rotate-180' : ''}`}
                        aria-hidden="true"
                      />
                    </a>
                    <Link
                      to="/sejours?popular=1"
                      className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200/90 bg-white px-6 py-3.5 text-sm font-semibold text-slate-800 shadow-[0_1px_2px_rgba(15,23,42,0.04)] hover:bg-slate-50 hover:border-slate-300 transition-colors whitespace-nowrap"
                    >
                      <Sparkles className="w-4 h-4 text-amber-500 shrink-0" aria-hidden="true" />
                      <span>
                        {lang === 'ar'
                          ? homepage.hero.secondaryCtaAr
                          : homepage.hero.secondaryCtaFr}
                      </span>
                    </Link>
                  </div>

                  {/* Statistics Row with Colored Icon Containers */}
                  {homepage.trustStats.length > 0 && (
                    <div className="mt-6 pt-5 border-t border-slate-200/75 flex items-center gap-7 xl:gap-11 max-w-[615px]">
                      {homepage.trustStats.slice(0, 3).map((stat, idx) => {
                        const style = statStyles[idx % statStyles.length];
                        const StatIcon = style.icon;
                        return (
                          <div key={stat.id} className="flex items-center gap-3">
                            <div
                              className={`w-9 h-9 rounded-lg ${style.bg} ${style.color} flex items-center justify-center shrink-0`}
                            >
                              <StatIcon className="w-4 h-4" aria-hidden="true" />
                            </div>
                            <div className="min-w-0">
                              <p className="text-[15px] font-extrabold text-[#0F172A] leading-tight tabular-nums whitespace-nowrap">
                                {stat.value}
                              </p>
                              <p className="text-xs text-slate-500 leading-snug mt-0.5 whitespace-nowrap">
                                {lang === 'ar' ? stat.labelAr : stat.labelFr}
                              </p>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {/* Category Buttons — Exactly Two Rows (4 buttons + 2 buttons) */}
                  {data.categories.length > 0 && (
                    <div className="mt-6">
                      <p className="text-[11px] font-bold uppercase tracking-[0.06em] text-slate-400 mb-2.5">
                        {lang === 'ar' ? `${t.hero.exploreByUniverse} :` : 'EXPLORER PAR UNIVERS :'}
                      </p>
                      <div className="space-y-2">
                        <div className="flex flex-nowrap items-center gap-2">
                          {data.categories.slice(0, 4).map((cat) => (
                            <Link
                              key={cat.id}
                              to={`/sejours?category=${encodeURIComponent(cat.slug)}`}
                              className="px-3 xl:px-3.5 py-2 rounded-lg border border-slate-200/90 bg-white text-[12px] xl:text-[12.5px] font-semibold text-slate-700 shadow-[0_1px_2px_rgba(15,23,42,0.03)] hover:border-[#2D73A5] hover:text-[#2D73A5] transition-colors whitespace-nowrap"
                            >
                              {lang === 'ar' ? cat.nameAr : cat.nameFr}
                            </Link>
                          ))}
                        </div>
                        {data.categories.length > 4 && (
                          <div className="flex flex-wrap items-center gap-2">
                            {data.categories.slice(4, 6).map((cat) => (
                              <Link
                                key={cat.id}
                                to={`/sejours?category=${encodeURIComponent(cat.slug)}`}
                                className="px-3 xl:px-3.5 py-2 rounded-lg border border-slate-200/90 bg-white text-[12px] xl:text-[12.5px] font-semibold text-slate-700 shadow-[0_1px_2px_rgba(15,23,42,0.03)] hover:border-[#2D73A5] hover:text-[#2D73A5] transition-colors whitespace-nowrap"
                              >
                                {lang === 'ar' ? cat.nameAr : cat.nameFr}
                              </Link>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>
                  )}
                </div>

                {/* Right Column: Compact Featured Trip Card aligned Top=Headline, Bottom≈Row 1 Categories */}
                {currentDesktopHeroTrip && (
                  <div
                    className="relative group w-full max-w-[420px] xl:max-w-[458px] lg:mt-[48px] xl:mt-[50px]"
                    onMouseEnter={() => setHeroPaused(true)}
                    onMouseLeave={() => setHeroPaused(false)}
                  >
                    <div className="relative w-full rounded-[22px] overflow-hidden shadow-[0_18px_44px_-14px_rgba(15,23,42,0.24)] bg-[#0B1220]">
                      <Link
                        to={`/sejours/${currentDesktopHeroTrip.slug}`}
                        className="block w-full focus:outline-none focus-visible:ring-2 focus-visible:ring-[#2D73A5]"
                      >
                        {/* Unobstructed Promotional Poster Artwork (Proportional Compact Frame) */}
                        <div className="relative aspect-[482/348] w-full overflow-hidden bg-slate-900">
                          <SmartImage
                            src={getDesktopHeroPosterUrl(currentDesktopHeroTrip)}
                            alt={
                              lang === 'ar'
                                ? currentDesktopHeroTrip.titleAr
                                : currentDesktopHeroTrip.titleFr
                            }
                            priority
                            className="w-full h-full object-cover object-top transition-transform duration-500 group-hover:scale-[1.02]"
                          />
                          {/* Controlled soft edge gradient only at bottom seam for seamless blend */}
                          <div
                            aria-hidden="true"
                            className="pointer-events-none absolute inset-x-0 bottom-0 h-12 bg-gradient-to-t from-[#0B1220] via-[#0B1220]/55 to-transparent"
                          />
                        </div>

                        {/* Readable Trip Details Seated Cleanly Below Poster Artwork */}
                        <div className="relative px-5 pt-1.5 pb-3.5 text-white bg-[#0B1220]">
                          {desktopHeroCategoryLabel && (
                            <span className="inline-block rounded-full bg-[#2D73A5] px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-[0.06em] text-white mb-1 shadow-sm">
                              {desktopHeroCategoryLabel}
                            </span>
                          )}
                          <h2 className="text-[1.15rem] xl:text-[1.24rem] font-extrabold leading-[1.24] text-white line-clamp-2">
                            {lang === 'ar'
                              ? currentDesktopHeroTrip.titleAr
                              : currentDesktopHeroTrip.titleFr}
                          </h2>
                          <p className="mt-1 text-[12.5px] text-slate-300 leading-[1.48] line-clamp-2">
                            {lang === 'ar'
                              ? currentDesktopHeroTrip.shortDescriptionAr
                              : currentDesktopHeroTrip.shortDescriptionFr}
                          </p>
                          <div className="mt-2 pt-2 border-t border-white/10 flex items-center justify-between gap-3 text-xs text-slate-200">
                            <span className="font-medium truncate">
                              {lang === 'ar'
                                ? currentDesktopHeroTrip.durationAr
                                : currentDesktopHeroTrip.durationFr}{' '}
                              ·{' '}
                              <strong className="font-bold text-white tabular-nums">
                                {currentDesktopHeroTrip.startingPrice}{' '}
                                {currentDesktopHeroTrip.currency}
                              </strong>
                            </span>
                            <span className="inline-flex items-center gap-1 font-semibold text-sky-300 group-hover:text-white transition-colors shrink-0">
                              <span>{t.hero.viewTrip}</span>
                              <ArrowRight
                                className={`w-3.5 h-3.5 ${isRtl ? 'rotate-180' : ''}`}
                                aria-hidden="true"
                              />
                            </span>
                          </div>
                        </div>
                      </Link>

                      {/* Top-right compact slide indicators pill */}
                      {desktopHeroTrips.length > 1 && (
                        <div className="absolute top-3 end-3 z-10 flex items-center gap-1.5 rounded-full bg-slate-950/80 backdrop-blur-md px-3 py-1.5 shadow-sm">
                          {desktopHeroTrips.map((tr, idx) => {
                            const active = idx === heroSlideIdx % desktopHeroTrips.length;
                            return (
                              <button
                                key={tr.id}
                                type="button"
                                aria-label={`${lang === 'ar' ? tr.titleAr : tr.titleFr}`}
                                onClick={() => setHeroSlideIdx(idx)}
                                className={`h-1.5 rounded-full transition-all cursor-pointer ${
                                  active
                                    ? 'w-5 bg-white'
                                    : 'w-1.5 bg-white/55 hover:bg-white/85'
                                }`}
                              />
                            );
                          })}
                        </div>
                      )}

                      {/* Subtle edge prev/next buttons on hover */}
                      {desktopHeroTrips.length > 1 && (
                        <>
                          <button
                            type="button"
                            aria-label="Séjour précédent"
                            onClick={() =>
                              setHeroSlideIdx(
                                (i) =>
                                  (i - 1 + desktopHeroTrips.length) % desktopHeroTrips.length,
                              )
                            }
                            className="absolute start-3 top-[38%] -translate-y-1/2 z-10 w-9 h-9 rounded-full bg-slate-950/50 backdrop-blur-sm text-white flex items-center justify-center opacity-0 group-hover:opacity-100 focus:opacity-100 hover:bg-slate-950/75 transition-all cursor-pointer"
                          >
                            <ChevronLeft className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            aria-label="Séjour suivant"
                            onClick={() =>
                              setHeroSlideIdx((i) => (i + 1) % desktopHeroTrips.length)
                            }
                            className="absolute end-3 top-[38%] -translate-y-1/2 z-10 w-9 h-9 rounded-full bg-slate-950/50 backdrop-blur-sm text-white flex items-center justify-center opacity-0 group-hover:opacity-100 focus:opacity-100 hover:bg-slate-950/75 transition-all cursor-pointer"
                          >
                            <ChevronRight className="w-4 h-4" />
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                )}
              </div>
            </div>
          </section>
        );
      }

      case 'trips': {
        const activeTravelSections = (data.travelSections || [])
          .filter((sec) => sec.isActive)
          .sort((a, b) => a.sortOrder - b.sortOrder);

        if (activeTravelSections.length === 0) {
          return <TripSearchSection key="trips" pageSize={6} />;
        }

        const catMap = new Map<string, string>();
        for (const c of data.categories) {
          catMap.set(c.slug, lang === 'ar' ? c.nameAr : c.nameFr);
        }

        const bannerSurface = activeTravelSections.length % 2 === 0 ? 'bg-white' : 'bg-[#F8FAFC]';

        return (
          <div
            key="trips"
            id="sejours"
            className="divide-y divide-slate-200/75 border-t border-b border-slate-200/75"
          >
            {activeTravelSections.map((section, idx) => (
              <TravelSectionCarousel
                key={section.id}
                section={section}
                allTrips={data.trips}
                categoryMap={catMap}
                surface={idx % 2 === 0 ? 'white' : 'slate'}
              />
            ))}

            {/* Quick All-Trips Explore Banner linking to dedicated /sejours catalog */}
            <div className={`${bannerSurface} py-12 sm:py-14`}>
              <div className="max-w-7xl mx-auto px-4 sm:px-6">
                <div className="rounded-xl border border-[#2D73A5]/15 bg-[#EEF5FA]/55 px-6 py-6 sm:px-8 sm:py-7 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-5">
                  <div className="flex items-start sm:items-center gap-4">
                    <div
                      className="hidden sm:flex w-11 h-11 rounded-lg bg-white border border-[#2D73A5]/15 text-[#2D73A5] items-center justify-center shrink-0 shadow-[0_1px_2px_rgba(15,23,42,0.04)]"
                      aria-hidden="true"
                    >
                      <Compass className="w-5 h-5" />
                    </div>
                    <div>
                      <p className="text-[11px] font-bold uppercase tracking-[0.07em] text-[#2D73A5]">
                        {t.search.eyebrow}
                      </p>
                      <p className="text-lg sm:text-xl font-extrabold text-slate-900 tracking-tight mt-0.5">
                        {lang === 'ar'
                          ? `اكتشف جميع الرحلات المنظمة (${data.trips.length} رحلات متاحة)`
                          : `Explorez l’ensemble de nos séjours organisés (${data.trips.length} disponibles)`}
                      </p>
                    </div>
                  </div>
                  <Link
                    to="/sejours"
                    className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#2D73A5] px-5 py-3 text-sm font-semibold text-white shadow-[0_1px_3px_rgba(45,115,165,0.25)] hover:bg-[#235D87] transition-colors whitespace-nowrap shrink-0"
                  >
                    <span>
                      {lang === 'ar'
                        ? 'تصفح وتصفية جميع الرحلات'
                        : 'Voir et filtrer tous les séjours'}
                    </span>
                    <ArrowRight
                      className={`w-4 h-4 ${isRtl ? 'rotate-180' : ''}`}
                      aria-hidden="true"
                    />
                  </Link>
                </div>
              </div>
            </div>
          </div>
        );
      }

      case 'recently_viewed':
        return <RecentlyViewedSection key="recently_viewed" />;

      case 'private_banner':
        return (
          <section key="private_banner" className="py-14 sm:py-16 bg-white">
            <div className="max-w-7xl mx-auto px-4 sm:px-6">
              <div className="rounded-2xl border border-slate-200 bg-slate-50 p-7 sm:p-10 flex flex-col lg:flex-row items-start lg:items-center justify-between gap-6">
                <div className="max-w-2xl">
                  <p className="text-xs font-semibold text-[#2D73A5] mb-2">
                    {lang === 'ar'
                      ? homepage.privateBanner.eyebrowAr
                      : homepage.privateBanner.eyebrowFr}
                  </p>
                  <h2 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight text-balance">
                    {lang === 'ar'
                      ? homepage.privateBanner.titleAr
                      : homepage.privateBanner.titleFr}
                  </h2>
                  <p className="mt-2.5 text-sm sm:text-base text-slate-600 leading-relaxed">
                    {lang === 'ar'
                      ? homepage.privateBanner.descriptionAr
                      : homepage.privateBanner.descriptionFr}
                  </p>
                </div>
                <Link
                  to="/devis-prive"
                  className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#119C63] px-6 py-3.5 text-sm font-semibold text-white hover:bg-[#0D8252] transition-colors whitespace-nowrap shrink-0"
                >
                  <MessageCircle className="w-4 h-4" aria-hidden="true" />
                  <span>
                    {lang === 'ar' ? homepage.privateBanner.ctaAr : homepage.privateBanner.ctaFr}
                  </span>
                </Link>
              </div>
            </div>
          </section>
        );

      case 'why_choose_us':
        return (
          <section
            key="why_choose_us"
            id="pourquoi-nous"
            className="py-14 sm:py-16 bg-white border-t border-slate-100"
          >
            <div className="max-w-7xl mx-auto px-4 sm:px-6">
              <div className="text-center max-w-2xl mx-auto mb-12">
                <p className="text-sm font-semibold text-[#2D73A5] mb-2">
                  {lang === 'ar'
                    ? homepage.whyChooseUs.eyebrowAr
                    : homepage.whyChooseUs.eyebrowFr}
                </p>
                <h2 className="text-3xl sm:text-4xl font-extrabold text-slate-900 tracking-tight text-balance">
                  {lang === 'ar' ? homepage.whyChooseUs.titleAr : homepage.whyChooseUs.titleFr}
                </h2>
                <p className="mt-3 text-slate-600 leading-relaxed">
                  {lang === 'ar'
                    ? homepage.whyChooseUs.subtitleAr
                    : homepage.whyChooseUs.subtitleFr}
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
                {homepage.whyChooseUs.items.map((item) => {
                  const Icon = ICON_MAP[item.icon] || Compass;
                  return (
                    <div
                      key={item.id}
                      className="rounded-2xl border border-slate-200/80 bg-slate-50/50 p-6 transition-colors hover:bg-white hover:border-slate-300"
                    >
                      <div className="w-11 h-11 rounded-xl bg-[#2D73A5]/10 text-[#2D73A5] flex items-center justify-center mb-4">
                        <Icon className="w-5 h-5" aria-hidden="true" />
                      </div>
                      <h3 className="text-base font-bold text-slate-900 mb-2">
                        {lang === 'ar' ? item.titleAr : item.titleFr}
                      </h3>
                      <p className="text-sm text-slate-600 leading-relaxed">
                        {lang === 'ar' ? item.descriptionAr : item.descriptionFr}
                      </p>
                    </div>
                  );
                })}
              </div>
            </div>
          </section>
        );

      case 'team':
        return (
          <section
            key="team"
            id="equipe"
            className="py-14 sm:py-16 bg-slate-50/70 border-t border-slate-200/70"
          >
            <div className="max-w-7xl mx-auto px-4 sm:px-6">
              <div className="text-center max-w-2xl mx-auto mb-12">
                <p className="text-sm font-semibold text-[#2D73A5] mb-2">{t.team.eyebrow}</p>
                <h2 className="text-3xl sm:text-4xl font-extrabold text-slate-900 tracking-tight">
                  {t.team.title}
                </h2>
                <p className="mt-3 text-slate-600 leading-relaxed">{t.team.subtitle}</p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-5">
                {data.team.map((member) => (
                  <article
                    key={member.id}
                    className="bg-white rounded-2xl border border-slate-200/90 p-5 flex flex-col items-center text-center"
                  >
                    <div className="w-20 h-20 rounded-full overflow-hidden bg-gradient-to-br from-[#2D73A5] to-[#119C63] text-white flex items-center justify-center font-bold text-lg mb-4 shrink-0">
                      {member.photoUrl ? (
                        <SmartImage
                          src={member.photoUrl}
                          alt={member.fullName}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <span>{getInitials(member.fullName)}</span>
                      )}
                    </div>
                    <h3 className="text-base font-bold text-slate-900">{member.fullName}</h3>
                    <p className="text-xs font-semibold text-[#2D73A5] mt-1">
                      {lang === 'ar' ? member.roleAr : member.roleFr}
                    </p>
                    <p className="mt-3 text-xs text-slate-600 leading-relaxed flex-1">
                      {lang === 'ar' ? member.bioAr : member.bioFr}
                    </p>
                    {member.instagramUrl && (
                      <a
                        href={member.instagramUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        aria-label={`Instagram ${member.fullName}`}
                        className="mt-4 inline-flex items-center justify-center w-9 h-9 rounded-full border border-slate-200 text-slate-500 hover:text-pink-600 hover:border-pink-200 transition-colors"
                      >
                        <Instagram className="w-4 h-4" />
                      </a>
                    )}
                  </article>
                ))}
              </div>
            </div>
          </section>
        );

      case 'pillars':
        return (
          <section key="pillars" className="py-14 sm:py-16 bg-white border-t border-slate-100">
            <div className="max-w-7xl mx-auto px-4 sm:px-6">
              <h2 className="text-2xl sm:text-3xl font-extrabold text-slate-900 text-center mb-10">
                {lang === 'ar' ? homepage.pillars.titleAr : homepage.pillars.titleFr}
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
                {homepage.pillars.items.map((pillar) => {
                  const Icon = ICON_MAP[pillar.icon] || Compass;
                  return (
                    <div
                      key={pillar.id}
                      className="rounded-2xl border border-slate-200/80 bg-slate-50/40 p-6"
                    >
                      <div className="w-10 h-10 rounded-xl bg-emerald-50 text-[#119C63] flex items-center justify-center mb-4">
                        <Icon className="w-5 h-5" aria-hidden="true" />
                      </div>
                      <h3 className="text-base font-bold text-slate-900 mb-2">
                        {lang === 'ar' ? pillar.titleAr : pillar.titleFr}
                      </h3>
                      <p className="text-sm text-slate-600 leading-relaxed">
                        {lang === 'ar' ? pillar.descriptionAr : pillar.descriptionFr}
                      </p>
                    </div>
                  );
                })}
              </div>
            </div>
          </section>
        );

      case 'testimonials': {
        const reviews = data.testimonials;
        if (reviews.length === 0) return null;
        const avgRating =
          reviews.reduce((acc, r) => acc + r.rating, 0) / Math.max(1, reviews.length);

        return (
          <section
            key="testimonials"
            className="py-14 sm:py-16 bg-slate-50/70 border-t border-slate-200/70"
          >
            <div className="max-w-7xl mx-auto px-4 sm:px-6">
              <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-10">
                <div>
                  <p className="text-sm font-semibold text-[#2D73A5] mb-2">
                    {t.testimonials.eyebrow}
                  </p>
                  <h2 className="text-3xl sm:text-4xl font-extrabold text-slate-900 tracking-tight">
                    {t.testimonials.title}
                  </h2>
                  <p className="mt-2 text-slate-600">{t.testimonials.subtitle}</p>
                </div>
                <div className="flex items-center gap-4">
                  <div className="flex items-center gap-3 rounded-xl border border-slate-200 bg-white px-4 py-2.5">
                    <div className="flex items-center gap-0.5 text-amber-400">
                      {[1, 2, 3, 4, 5].map((s) => (
                        <Star key={s} className="w-4 h-4 fill-current" aria-hidden="true" />
                      ))}
                    </div>
                    <div className="text-xs">
                      <p className="font-bold text-slate-900 tabular-nums">
                        {avgRating.toFixed(1)} / 5
                      </p>
                      <p className="text-slate-500">{t.testimonials.verifiedLabel}</p>
                    </div>
                  </div>
                  {reviews.length > 3 && (
                    <div className="hidden sm:flex items-center gap-1.5">
                      <button
                        type="button"
                        aria-label="Avis précédents"
                        onClick={() =>
                          setReviewSlideIdx((i) => (i - 1 + reviews.length) % reviews.length)
                        }
                        className="w-10 h-10 rounded-xl border border-slate-200 bg-white flex items-center justify-center hover:bg-slate-50 cursor-pointer"
                      >
                        <ChevronLeft className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        aria-label="Avis suivants"
                        onClick={() => setReviewSlideIdx((i) => (i + 1) % reviews.length)}
                        className="w-10 h-10 rounded-xl border border-slate-200 bg-white flex items-center justify-center hover:bg-slate-50 cursor-pointer"
                      >
                        <ChevronRight className="w-4 h-4" />
                      </button>
                    </div>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                {Array.from({ length: Math.min(3, reviews.length) }).map((_, idx) => {
                  const review = reviews[(reviewSlideIdx + idx) % reviews.length];
                  return (
                    <article
                      key={`${review.id}-${idx}`}
                      className="bg-white rounded-2xl border border-slate-200/90 p-6 flex flex-col justify-between"
                    >
                      <div>
                        <div className="flex items-center justify-between gap-3 mb-4">
                          <div className="flex items-center gap-0.5 text-amber-400">
                            {Array.from({ length: review.rating }).map((__, sIdx) => (
                              <Star
                                key={sIdx}
                                className="w-4 h-4 fill-current"
                                aria-hidden="true"
                              />
                            ))}
                          </div>
                          <span className="text-xs text-slate-400 tabular-nums">
                            {review.reviewDate}
                          </span>
                        </div>
                        <p className="text-sm text-slate-700 leading-relaxed">
                          « {review.reviewText} »
                        </p>
                      </div>
                      <div className="mt-6 pt-4 border-t border-slate-100 flex items-center gap-3">
                        <div className="w-10 h-10 rounded-full bg-[#2D73A5]/15 text-[#2D73A5] font-bold text-xs flex items-center justify-center shrink-0">
                          {getInitials(review.customerName)}
                        </div>
                        <div className="min-w-0">
                          <p className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
                            <span className="truncate">{review.customerName}</span>
                            {review.isVerified && (
                              <CheckCircle2
                                className="w-3.5 h-3.5 text-[#2D73A5] shrink-0"
                                aria-hidden="true"
                              />
                            )}
                          </p>
                          <p className="text-xs text-slate-500 truncate">
                            {review.city} · {review.tripReference}
                          </p>
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>

              <div className="mt-8 text-center">
                <button
                  type="button"
                  onClick={() => {
                    setRevDone(false);
                    setRevErr(null);
                    setShowReviewModal(true);
                  }}
                  className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-5 py-2.5 text-sm font-semibold text-slate-800 hover:bg-slate-50 transition-colors cursor-pointer"
                >
                  <span>{t.testimonials.leaveReview}</span>
                </button>
              </div>
            </div>
          </section>
        );
      }

      case 'instagram_gallery':
        if (data.gallery.length === 0) return null;
        return (
          <section key="instagram_gallery" className="py-14 sm:py-16 bg-white border-t border-slate-100">
            <div className="max-w-7xl mx-auto px-4 sm:px-6">
              <div className="text-center max-w-2xl mx-auto mb-10">
                <p className="text-sm font-semibold text-[#2D73A5] mb-2">{t.gallery.eyebrow}</p>
                <h2 className="text-3xl sm:text-4xl font-extrabold text-slate-900 tracking-tight">
                  {t.gallery.title}
                </h2>
                <p className="mt-2.5 text-slate-600">{t.gallery.subtitle}</p>
              </div>

              <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3.5">
                {data.gallery.map((item) => (
                  <a
                    key={item.id}
                    href={item.instagramLink || settings?.instagramUrl || '#'}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="group relative aspect-square rounded-xl overflow-hidden bg-slate-100 border border-slate-200/70"
                  >
                    <SmartImage
                      src={item.thumbnailUrl || item.imageUrl}
                      alt={lang === 'ar' ? item.captionAr : item.captionFr}
                      className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-slate-950/75 via-transparent to-transparent opacity-0 group-hover:opacity-100 transition-opacity flex items-end p-3">
                      <p className="text-xs font-medium text-white line-clamp-2">
                        {lang === 'ar' ? item.captionAr : item.captionFr}
                      </p>
                    </div>
                  </a>
                ))}
              </div>

              {settings?.instagramUrl && (
                <div className="mt-8 text-center">
                  <a
                    href={settings.instagramUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-2 rounded-xl bg-slate-900 px-6 py-3 text-sm font-semibold text-white hover:bg-slate-800 transition-colors"
                  >
                    <Instagram className="w-4 h-4" aria-hidden="true" />
                    <span>{t.gallery.followCta}</span>
                  </a>
                </div>
              )}
            </div>
          </section>
        );

      case 'faq':
        if (data.faqs.length === 0) return null;
        return (
          <section
            key="faq"
            id="faq"
            className="py-14 sm:py-16 bg-slate-50/70 border-t border-slate-200/70"
          >
            <div className="max-w-3xl mx-auto px-4 sm:px-6">
              <div className="text-center mb-10">
                <p className="text-sm font-semibold text-[#2D73A5] mb-2">{t.faq.eyebrow}</p>
                <h2 className="text-3xl sm:text-4xl font-extrabold text-slate-900 tracking-tight">
                  {t.faq.title}
                </h2>
                <p className="mt-2.5 text-slate-600">{t.faq.subtitle}</p>
              </div>

              <div className="space-y-3">
                {data.faqs.map((faq, idx) => {
                  const isOpen = openFaqId === faq.id;
                  return (
                    <div
                      key={faq.id}
                      className="bg-white rounded-2xl border border-slate-200/90 overflow-hidden"
                    >
                      <button
                        type="button"
                        onClick={() => setOpenFaqId(isOpen ? null : faq.id)}
                        aria-expanded={isOpen}
                        className="w-full flex items-center justify-between gap-4 p-5 text-start cursor-pointer"
                      >
                        <div className="flex items-center gap-3.5">
                          <span className="w-7 h-7 rounded-lg bg-[#2D73A5]/10 text-[#2D73A5] text-xs font-bold flex items-center justify-center shrink-0 tabular-nums">
                            {idx + 1}
                          </span>
                          <span className="font-bold text-slate-900 text-sm sm:text-base">
                            {lang === 'ar' ? faq.questionAr : faq.questionFr}
                          </span>
                        </div>
                        <ChevronDown
                          className={`w-5 h-5 text-slate-400 shrink-0 transition-transform ${
                            isOpen ? 'rotate-180 text-[#2D73A5]' : ''
                          }`}
                        />
                      </button>
                      {isOpen && (
                        <div className="px-5 pb-5 ps-16 text-sm text-slate-600 leading-relaxed">
                          {lang === 'ar' ? faq.answerAr : faq.answerFr}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          </section>
        );

      default:
        return null;
    }
  };

  return (
    <div className="lg:[&>#sejours]:bg-[#F8FAFC] lg:[&>#sejours]:border-t-0">
      {homepage.sectionOrder.map((sectionKey) => renderSection(sectionKey))}

      {/* Customer Review Submission Modal */}
      {showReviewModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="leave-review-title"
        >
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl border border-slate-200">
            <div className="flex items-center justify-between gap-4 mb-4">
              <h3 id="leave-review-title" className="text-lg font-bold text-slate-900">
                {t.testimonials.modalTitle}
              </h3>
              <button
                type="button"
                onClick={() => setShowReviewModal(false)}
                aria-label={t.nav.close}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {revDone ? (
              <div className="py-6 text-center space-y-3">
                <CheckCircle2 className="w-10 h-10 text-[#119C63] mx-auto" />
                <p className="text-sm text-slate-700 leading-relaxed">{t.testimonials.successMsg}</p>
                <button
                  type="button"
                  onClick={() => setShowReviewModal(false)}
                  className="mt-2 rounded-xl bg-[#2D73A5] px-5 py-2.5 text-sm font-semibold text-white cursor-pointer"
                >
                  {t.nav.close}
                </button>
              </div>
            ) : (
              <form onSubmit={handleReviewSubmit} className="space-y-3.5">
                {revErr && (
                  <p className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg p-2.5">
                    {revErr}
                  </p>
                )}
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {t.testimonials.name} *
                  </label>
                  <input
                    type="text"
                    required
                    value={revName}
                    onChange={(e) => setRevName(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm"
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      {t.testimonials.city} *
                    </label>
                    <input
                      type="text"
                      required
                      value={revCity}
                      onChange={(e) => setRevCity(e.target.value)}
                      className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      {t.testimonials.rating}
                    </label>
                    <select
                      value={revRating}
                      onChange={(e) => setRevRating(Number(e.target.value))}
                      className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm"
                    >
                      {[5, 4, 3, 2, 1].map((r) => (
                        <option key={r} value={r}>
                          {r} / 5
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {t.testimonials.trip} *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="Merzouga, Imlil, Dakhla..."
                    value={revTrip}
                    onChange={(e) => setRevTrip(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {t.testimonials.comment} *
                  </label>
                  <textarea
                    rows={3}
                    required
                    minLength={10}
                    value={revText}
                    onChange={(e) => setRevText(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm"
                  />
                </div>
                <button
                  type="submit"
                  disabled={revSubmitting}
                  className="w-full rounded-xl bg-[#2D73A5] py-2.5 text-sm font-semibold text-white hover:bg-[#235D87] disabled:opacity-60 cursor-pointer"
                >
                  {revSubmitting ? t.testimonials.submitting : t.testimonials.submit}
                </button>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

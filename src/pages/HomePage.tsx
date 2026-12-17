import React, { useEffect, useRef, useState } from 'react';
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
  ExternalLink,
  Heart,
  HelpCircle,
  Hotel,
  Instagram,
  Leaf,
  MessageCircle,
  MessageSquare,
  Mountain,
  Pencil,
  Phone,
  Quote,
  ShieldCheck,
  Sparkles,
  Star,
  TreePalm,
  Users,
  X,
} from 'lucide-react';
import { MobileHeroSearchPanel } from '../components/MobileHeroSearchPanel';
import { RecentlyViewedSection } from '../components/RecentlyViewedSection';
import { SmartImage } from '../components/SmartImage';
import { TravelSectionCarousel } from '../components/TravelSectionCarousel';
import { TripSearchSection } from '../components/TripSearchSection';
import { useSite } from '../context/SiteContext';
import { resolveMobileHeroBackground } from '../lib/mobileHeroBackground';
import { usePageSeo } from '../lib/seo';
import { isFeaturedHighlightSection } from '../lib/travelSections';
import { getValidInstagramUrl } from '../lib/validation';
import type { TeamMember } from '../types/smartorga';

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

interface FeatureAccentStyle {
  iconBox: string;
  dot: string;
  cardHover: string;
}

const FEATURE_ACCENT_PALETTE: readonly FeatureAccentStyle[] = [
  {
    // Blue (#2684C7) — Transport Touristique Confort
    iconBox: 'bg-[#2684C7]/10 text-[#2684C7] ring-1 ring-[#2684C7]/20',
    dot: 'bg-[#2684C7]/65',
    cardHover: 'hover:border-[#2684C7]/45',
  },
  {
    // Orange (#F59E0B) — Hôtels & Bivouacs Contrôlés
    iconBox: 'bg-[#F59E0B]/10 text-[#F59E0B] ring-1 ring-[#F59E0B]/25',
    dot: 'bg-[#F59E0B]/70',
    cardHover: 'hover:border-[#F59E0B]/50',
  },
  {
    // Green (#10A875) — Ambiance de Groupe Conviviale
    iconBox: 'bg-[#10A875]/10 text-[#10A875] ring-1 ring-[#10A875]/20',
    dot: 'bg-[#10A875]/65',
    cardHover: 'hover:border-[#10A875]/45',
  },
  {
    // Violet (#7057F5) — Tarifs 100% Transparents
    iconBox: 'bg-[#7057F5]/10 text-[#7057F5] ring-1 ring-[#7057F5]/20',
    dot: 'bg-[#7057F5]/65',
    cardHover: 'hover:border-[#7057F5]/45',
  },
  {
    // Pink / Coral (#F04468) — Guides & Accompagnateurs Locaux
    iconBox: 'bg-[#F04468]/10 text-[#F04468] ring-1 ring-[#F04468]/20',
    dot: 'bg-[#F04468]/65',
    cardHover: 'hover:border-[#F04468]/45',
  },
  {
    // Turquoise (#0DADAA) — Support WhatsApp 7j/7
    iconBox: 'bg-[#0DADAA]/10 text-[#0DADAA] ring-1 ring-[#0DADAA]/20',
    dot: 'bg-[#0DADAA]/65',
    cardHover: 'hover:border-[#0DADAA]/45',
  },
];

const FEATURE_ACCENT_BY_ICON: Record<string, FeatureAccentStyle> = {
  bus: FEATURE_ACCENT_PALETTE[0],
  hotel: FEATURE_ACCENT_PALETTE[1],
  users: FEATURE_ACCENT_PALETTE[2],
  shield: FEATURE_ACCENT_PALETTE[3],
  heart: FEATURE_ACCENT_PALETTE[4],
  phone: FEATURE_ACCENT_PALETTE[5],
  compass: FEATURE_ACCENT_PALETTE[0],
  leaf: FEATURE_ACCENT_PALETTE[2],
};

function getFeatureAccent(iconKey: string, index: number): FeatureAccentStyle {
  return (
    FEATURE_ACCENT_BY_ICON[iconKey] ||
    FEATURE_ACCENT_PALETTE[index % FEATURE_ACCENT_PALETTE.length]
  );
}

const COMPACT_MOBILE_WHY_DESCRIPTIONS: Record<string, { fr: string; ar: string }> = {
  'why-1': {
    fr: 'Minibus confortables, hôtels contrôlés et bivouacs de qualité.',
    ar: 'حافلات مريحة، فنادق مختارة ومخيمات عالية الجودة.',
  },
  'why-2': {
    fr: 'Une ambiance conviviale et des guides passionnés pour découvrir le Maroc.',
    ar: 'أجواء ودية ومرشدون شغوفون لاكتشاف المغرب.',
  },
  'why-3': {
    fr: 'Des prix clairs, sans mauvaise surprise ni frais cachés.',
    ar: 'أسعار واضحة دون أي مفاجآت أو رسوم خفية.',
  },
  'why-4': {
    fr: 'Une équipe réactive pour vous accompagner avant et pendant votre voyage.',
    ar: 'فريق متجاوب لمرافقتكم قبل وأثناء رحلتكم.',
  },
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
  const {
    lang,
    isRtl,
    t,
    data,
    loading,
    error,
    refreshSite,
    buildWhatsappLink,
    openPrivateQuoteModal,
  } = useSite();
  const location = useLocation();

  const [heroSlideIdx, setHeroSlideIdx] = useState(0);
  const [heroPaused, setHeroPaused] = useState(false);
  const [openFaqId, setOpenFaqId] = useState<string | null>(null);
  const [reviewSlideIdx, setReviewSlideIdx] = useState(0);
  const [showReviewModal, setShowReviewModal] = useState(false);
  const [activeGalleryTileId, setActiveGalleryTileId] = useState<string | null>(null);
  const [mobileHeroImgFailed, setMobileHeroImgFailed] = useState(false);
  const [selectedTeamMember, setSelectedTeamMember] = useState<TeamMember | null>(null);
  const [teamModalVisible, setTeamModalVisible] = useState(false);
  const reviewTouchStartXRef = useRef<number | null>(null);

  const settings = data?.settings;
  const homepage = data?.homepage;
  const mobileHeroBg = resolveMobileHeroBackground(homepage?.hero, lang);

  useEffect(() => {
    if (!selectedTeamMember) {
      setTeamModalVisible(false);
      return;
    }
    const rafId = window.requestAnimationFrame(() => setTeamModalVisible(true));
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setSelectedTeamMember(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.cancelAnimationFrame(rafId);
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [selectedTeamMember]);

  useEffect(() => {
    setMobileHeroImgFailed(false);
  }, [mobileHeroBg.imageUrl]);

  useEffect(() => {
    if (!activeGalleryTileId) return;
    const handleOutsidePointerDown = (event: PointerEvent) => {
      const target = event.target;
      if (!(target instanceof Element && target.closest('[data-gallery-tile]'))) {
        setActiveGalleryTileId(null);
      }
    };
    document.addEventListener('pointerdown', handleOutsidePointerDown);
    return () => document.removeEventListener('pointerdown', handleOutsidePointerDown);
  }, [activeGalleryTileId]);

  // Review submission state
  const [revName, setRevName] = useState('');
  const [revCity, setRevCity] = useState('');
  const [revTrip, setRevTrip] = useState('');
  const [revRating, setRevRating] = useState(5);
  const [revText, setRevText] = useState('');
  const [revSubmitting, setRevSubmitting] = useState(false);
  const [revDone, setRevDone] = useState(false);
  const [revErr, setRevErr] = useState<string | null>(null);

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

        const mobileHighlights = [
          {
            icon: Mountain,
            label: lang === 'ar' ? 'الطبيعة والمغامرة' : 'Nature & Aventure',
          },
          {
            icon: Users,
            label: lang === 'ar' ? 'رحلات جماعية' : 'Voyages en groupe',
          },
          {
            icon: TreePalm,
            label: lang === 'ar' ? 'اكتشاف وثقافة' : 'Découverte & Culture',
          },
        ];

        return (
          <section
            key="hero"
            className="bg-white lg:bg-[#F8FAFC] pt-0 pb-1 lg:pt-10 lg:pb-6"
          >
            {/* Mobile Hero + Search Section (lg:hidden only; Desktop completely preserved) */}
            <div className="lg:hidden">
              <div className="relative overflow-hidden min-h-[470px] min-[390px]:min-h-[490px] sm:min-h-[530px] bg-gradient-to-br from-[#EEF5FA] via-white to-[#E2EFF8]">
                {!mobileHeroImgFailed && (
                  <img
                    src={mobileHeroBg.imageUrl}
                    alt=""
                    aria-hidden="true"
                    loading="eager"
                    decoding="sync"
                    fetchPriority="high"
                    referrerPolicy="no-referrer"
                    onError={() => setMobileHeroImgFailed(true)}
                    style={{ objectPosition: `${mobileHeroBg.posX}% ${mobileHeroBg.posY}%` }}
                    className="absolute inset-0 w-full h-full object-cover select-none pointer-events-none"
                  />
                )}

                {/* Language-specific selective white gradient overlay (LTR left / RTL right) — zero blur */}
                {!mobileHeroImgFailed &&
                  mobileHeroBg.overlayEnabled &&
                  mobileHeroBg.overlayOpacity > 0 && (
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-0"
                      style={{ backgroundImage: mobileHeroBg.overlayGradient }}
                    />
                  )}

                {/* Bottom-only smooth white gradient blending the extended Hero background naturally into the search panel */}
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-x-0 bottom-0 h-24 sm:h-28 bg-gradient-to-t from-white from-[8%] via-white/55 via-[38%] to-transparent"
                />

                <div className="relative z-10 w-[calc(100%-32px)] sm:w-[calc(100%-48px)] max-w-2xl mx-auto pt-3.5 sm:pt-4.5 pb-10 sm:pb-12">
                  {/* Small introductory eyebrow chip */}
                  <div className="inline-flex items-center gap-2 rounded-full border border-[#D4E6F4] bg-white/92 backdrop-blur-[2px] px-2.5 py-1 shadow-[0_1px_2px_rgba(15,23,42,0.04)] mb-4.5">
                    <span
                      className="inline-flex h-1.5 w-1.5 rounded-full bg-[#2D73A5] shrink-0"
                      aria-hidden="true"
                    />
                    <span className="text-[9.5px] sm:text-[10px] font-bold uppercase tracking-[0.06em] text-[#2D73A5]">
                      {lang === 'ar' ? homepage.hero.kickerAr : homepage.hero.kickerFr}
                    </span>
                  </div>

                  {/* Main Mobile Display Heading — 3 clean lines matching headline / accent / suffix */}
                  <h1 className="text-[clamp(1.52rem,6.8vw,2.15rem)] font-extrabold tracking-[-0.025em] leading-[1.15]">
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

                  {/* Original Two-Line Tracked Subtitle */}
                  <div className="mt-3 text-[9px] min-[390px]:text-[9.5px] sm:text-[10px] font-medium uppercase tracking-[0.11em] leading-[1.5] text-slate-700">
                    <p>{lang === 'ar' ? 'وجهات أصيلة' : 'DESTINATIONS AUTHENTIQUES'}</p>
                    <p className="flex items-center gap-1.5">
                      <span
                        className="inline-block w-2.5 h-[1.25px] bg-slate-700 shrink-0"
                        aria-hidden="true"
                      />
                      <span>{lang === 'ar' ? 'تجارب لا تُنسى' : 'EXPÉRIENCES INOUBLIABLES'}</span>
                    </p>
                  </div>

                  {/* Three Compact & Delicate Feature Highlights */}
                  <div className="mt-4.5 min-[390px]:mt-5 sm:mt-6 grid grid-cols-3 divide-x rtl:divide-x-reverse divide-slate-300/70 max-w-[172px] min-[390px]:max-w-[184px] sm:max-w-[210px]">
                    {mobileHighlights.map((item) => {
                      const FeatureIcon = item.icon;
                      return (
                        <div
                          key={item.label}
                          className="px-0.5 first:ps-0 last:pe-0 flex flex-col items-center text-center gap-0.5"
                        >
                          <FeatureIcon
                            className="w-2.5 h-2.5 text-[#2D73A5] shrink-0"
                            strokeWidth={1.5}
                            aria-hidden="true"
                          />
                          <span className="text-[6px] min-[390px]:text-[6.5px] font-semibold uppercase tracking-[0.02em] leading-[1.15] rtl:leading-[1.25] text-slate-600">
                            {item.label}
                          </span>
                        </div>
                      );
                    })}
                  </div>

                  {/* Vertically Stacked Capsule CTA Buttons */}
                  <div className="mt-10 min-[390px]:mt-11 sm:mt-12 flex flex-col items-stretch gap-2 w-[166px] min-[390px]:w-[174px] max-w-full">
                    <a
                      href="#sejours"
                      className="w-full inline-flex items-center justify-center gap-1 rounded-full border border-transparent bg-[#2D73A5] hover:bg-[#235D87] active:scale-[0.99] px-3 py-1 h-[30px] min-[390px]:h-[32px] text-[10px] min-[390px]:text-[10.5px] font-semibold text-white shadow-sm shadow-[#2D73A5]/20 transition-all whitespace-nowrap"
                    >
                      <span>
                        {lang === 'ar' ? homepage.hero.primaryCtaAr : homepage.hero.primaryCtaFr}
                      </span>
                      <ArrowRight
                        className={`w-2.5 h-2.5 shrink-0 ${isRtl ? 'rotate-180' : ''}`}
                        aria-hidden="true"
                      />
                    </a>
                    <Link
                      to="/sejours?popular=1"
                      className="w-full inline-flex items-center justify-center gap-1 rounded-full border border-slate-200/85 bg-white/95 backdrop-blur-xs hover:bg-white active:scale-[0.99] px-3 py-1 h-[30px] min-[390px]:h-[32px] text-[10px] min-[390px]:text-[10.5px] font-semibold text-slate-900 shadow-[0_2px_8px_rgba(15,23,42,0.07)] transition-all whitespace-nowrap"
                    >
                      <Sparkles className="w-2.5 h-2.5 text-amber-500 shrink-0" aria-hidden="true" />
                      <span>
                        {lang === 'ar' ? homepage.hero.secondaryCtaAr : homepage.hero.secondaryCtaFr}
                      </span>
                    </Link>
                  </div>

                  {/* Handwritten Tagline matching brand signature (two-line layout + curved blue brush underline) */}
                  {(homepage.hero.taglineFr || homepage.hero.taglineAr) && (() => {
                    const rawTagline = (
                      lang === 'ar' ? homepage.hero.taglineAr : homepage.hero.taglineFr
                    ).trim();
                    const splitChar = lang === 'ar' ? '،' : ',';
                    const splitIdx = rawTagline.indexOf(splitChar);
                    const hasSplit = splitIdx > 0 && splitIdx < rawTagline.length - 1;
                    const firstLine = hasSplit ? rawTagline.slice(0, splitIdx + 1).trim() : rawTagline;
                    const secondLine = hasSplit ? rawTagline.slice(splitIdx + 1).trim() : '';

                    return (
                      <p
                        className={`mt-4 sm:mt-4.5 inline-flex flex-col items-start font-handwriting text-[#264663] max-w-full origin-left rtl:origin-right ${
                          lang === 'ar'
                            ? 'text-[15px] min-[390px]:text-[16px] sm:text-[17px] font-normal leading-[1.38] rotate-[1deg]'
                            : 'text-[16.5px] min-[390px]:text-[17.5px] sm:text-[18.5px] font-semibold leading-[1.14] tracking-[0.01em] -rotate-[1.2deg]'
                        }`}
                      >
                        <span>{firstLine}</span>
                        {secondLine && <span className="mt-0.5">{secondLine}</span>}
                        <svg
                          viewBox="0 0 104 8"
                          fill="none"
                          aria-hidden="true"
                          className="mt-1.5 self-center w-[92px] min-[390px]:w-[100px] h-[7px] text-[#2D5A82] opacity-90"
                        >
                          <path
                            d="M2 5.8C32 2.2 68 1.8 102 4.9"
                            stroke="currentColor"
                            strokeWidth="1.85"
                            strokeLinecap="round"
                          />
                        </svg>
                      </p>
                    );
                  })()}
                </div>
              </div>

              {/* White Mobile Search & Filters Card directly beneath Hero */}
              <MobileHeroSearchPanel />
            </div>

            <div className="max-w-7xl mx-auto px-4 sm:px-6">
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
          if (data.trips.length === 0) {
            return (
              <section
                key="trips"
                id="sejours"
                className="py-12 sm:py-16 bg-[#F8FAFC] border-t border-b border-slate-200/75"
              >
                <div className="max-w-3xl mx-auto px-4 sm:px-6 text-center">
                  <div className="rounded-2xl border border-slate-200/85 bg-white px-6 py-10 sm:px-10 sm:py-12 shadow-[0_2px_10px_-4px_rgba(15,23,42,0.05)]">
                    <div className="w-12 h-12 mx-auto rounded-xl bg-[#EEF5FA] text-[#2D73A5] flex items-center justify-center mb-4">
                      <Compass className="w-6 h-6" aria-hidden="true" />
                    </div>
                    <h2 className="text-xl sm:text-2xl font-extrabold text-slate-900 tracking-tight">
                      {lang === 'ar'
                        ? 'رحلاتنا الجديدة قادمة قريباً'
                        : 'Nos prochains séjours organisés arrivent bientôt'}
                    </h2>
                    <p className="mt-2.5 text-sm sm:text-base text-slate-600 leading-relaxed max-w-xl mx-auto">
                      {lang === 'ar'
                        ? 'نحن بصدد تحضير برامج رحلاتنا المقبلة عبر المغرب. تواصلوا معنا عبر واتساب للحصول على البرنامج الكامل أو طلب رحلة خاصة.'
                        : 'Notre équipe prépare actuellement nos prochains départs à travers le Maroc. Contactez-nous sur WhatsApp pour connaître les prochaines dates ou demander un séjour sur mesure.'}
                    </p>
                    <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
                      <a
                        href={buildWhatsappLink()}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#0F9D68] hover:bg-[#0D8252] px-5 py-3 text-sm font-semibold text-white transition-colors"
                      >
                        <MessageCircle className="w-4 h-4 fill-white text-white shrink-0" aria-hidden="true" />
                        <span>
                          {lang === 'ar' ? 'تواصل معنا عبر واتساب' : 'Contacter Smart Orga sur WhatsApp'}
                        </span>
                      </a>
                      <button
                        type="button"
                        onClick={openPrivateQuoteModal}
                        className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 px-5 py-3 text-sm font-semibold text-slate-800 transition-colors cursor-pointer"
                      >
                        <span>
                          {lang === 'ar' ? 'طلب رحلة خاصة' : 'Demander un voyage privé'}
                        </span>
                      </button>
                    </div>
                  </div>
                </div>
              </section>
            );
          }
          return <TripSearchSection key="trips" pageSize={6} />;
        }

        const catMap = new Map<string, string>();
        for (const c of data.categories) {
          catMap.set(c.slug, lang === 'ar' ? c.nameAr : c.nameFr);
        }

        const standardCount = activeTravelSections.filter(
          (sec) => !isFeaturedHighlightSection(sec),
        ).length;
        const bannerSurface = standardCount % 2 === 0 ? 'bg-white' : 'bg-[#F8FAFC]';
        let standardIdx = 0;

        return (
          <div
            key="trips"
            id="sejours"
            className="divide-y divide-slate-200/75 border-t border-b border-slate-200/75"
          >
            {activeTravelSections.map((section, idx) => {
              const isFeat = isFeaturedHighlightSection(section);
              const prevWasFeatured =
                idx > 0 && isFeaturedHighlightSection(activeTravelSections[idx - 1]);
              const surface = isFeat
                ? 'white'
                : standardIdx++ % 2 === 0
                  ? 'white'
                  : 'slate';
              return (
                <TravelSectionCarousel
                  key={section.id}
                  section={section}
                  allTrips={data.trips}
                  categoryMap={catMap}
                  surface={surface}
                  compactTopOnMobile={prevWasFeatured}
                />
              );
            })}

            {/* Quick All-Trips Explore Banner linking to dedicated /sejours catalog */}
            <div className={`${bannerSurface} py-8 sm:py-14`}>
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
          <section key="private_banner" className="py-8 sm:py-14 bg-white">
            <div className="max-w-7xl mx-auto px-4 sm:px-6">
              <div className="rounded-2xl border border-slate-200/80 bg-[#F7F9FB] px-5 py-6 sm:px-8 sm:py-8 lg:p-10 flex flex-col items-center text-center lg:flex-row lg:items-center lg:justify-between lg:text-start gap-5 lg:gap-8">
                <div className="w-full lg:max-w-2xl flex flex-col items-center lg:items-start">
                  <div className="inline-flex items-center justify-center gap-1.5 rounded-full bg-white border border-slate-200/90 px-3.5 py-1 shadow-[0_1px_2px_rgba(15,23,42,0.04)] mb-3">
                    <Sparkles className="w-3.5 h-3.5 text-amber-500 shrink-0" aria-hidden="true" />
                    <span
                      className={`text-[10.5px] sm:text-[11px] font-bold text-slate-700 leading-none ${
                        !isRtl ? 'uppercase tracking-[0.06em]' : ''
                      }`}
                    >
                      {lang === 'ar'
                        ? homepage.privateBanner.eyebrowAr
                        : homepage.privateBanner.eyebrowFr}
                    </span>
                  </div>
                  <h2 className="text-[19px] sm:text-2xl lg:text-3xl font-extrabold text-slate-900 tracking-tight leading-[1.25] text-balance">
                    {lang === 'ar'
                      ? homepage.privateBanner.titleAr
                      : homepage.privateBanner.titleFr}
                  </h2>
                  <p className="mt-2 sm:mt-2.5 text-[12.5px] sm:text-[15px] text-slate-600 leading-[1.5] sm:leading-relaxed max-w-xl lg:max-w-2xl">
                    {lang === 'ar'
                      ? homepage.privateBanner.descriptionAr
                      : homepage.privateBanner.descriptionFr}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={openPrivateQuoteModal}
                  className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#0F9D68] px-5 py-3 sm:px-6 sm:py-3.5 text-[13px] sm:text-sm font-semibold text-white hover:bg-[#0D8252] shadow-[0_4px_12px_-3px_rgba(15,157,104,0.35)] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <MessageCircle className="w-4 h-4 fill-white text-white shrink-0" aria-hidden="true" />
                  <span>
                    {lang === 'ar' ? homepage.privateBanner.ctaAr : homepage.privateBanner.ctaFr}
                  </span>
                </button>
              </div>
            </div>
          </section>
        );

      case 'why_choose_us':
        return (
          <section
            key="why_choose_us"
            id="pourquoi-nous"
            className="py-8 sm:py-14 bg-white border-t border-slate-100"
          >
            <div className="max-w-7xl mx-auto px-3 sm:px-6">
              <div className="text-center max-w-2xl mx-auto mb-5 sm:mb-9 px-1 sm:px-0">
                <p
                  className={`text-[10.5px] sm:text-xs font-bold text-[#2D73A5] mb-1.5 ${
                    !isRtl ? 'uppercase tracking-[0.07em]' : ''
                  }`}
                >
                  {lang === 'ar'
                    ? homepage.whyChooseUs.eyebrowAr
                    : homepage.whyChooseUs.eyebrowFr}
                </p>
                <h2 className="text-[20px] sm:text-3xl lg:text-4xl font-extrabold text-slate-900 tracking-tight leading-[1.2] text-balance">
                  {lang === 'ar' ? homepage.whyChooseUs.titleAr : homepage.whyChooseUs.titleFr}
                </h2>
                <p className="mt-2 sm:mt-2.5 text-[12.5px] sm:text-base text-slate-600 leading-[1.45] sm:leading-relaxed">
                  {lang === 'ar'
                    ? homepage.whyChooseUs.subtitleAr
                    : homepage.whyChooseUs.subtitleFr}
                </p>
              </div>

              <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-5 items-stretch">
                {homepage.whyChooseUs.items.map((item, idx) => {
                  const Icon = ICON_MAP[item.icon] || Compass;
                  const accent = getFeatureAccent(item.icon, idx);
                  const fullDescription = lang === 'ar' ? item.descriptionAr : item.descriptionFr;
                  const compactOverride = COMPACT_MOBILE_WHY_DESCRIPTIONS[item.id];
                  const mobileDescription = compactOverride
                    ? lang === 'ar'
                      ? compactOverride.ar
                      : compactOverride.fr
                    : fullDescription;
                  return (
                    <div
                      key={item.id}
                      className={`group rounded-xl sm:rounded-2xl border border-slate-200/80 bg-white p-3 sm:p-5 flex flex-col shadow-[0_1px_2px_rgba(15,23,42,0.03)] transition-colors ${accent.cardHover}`}
                    >
                      <div
                        className={`w-7 h-7 sm:w-9 sm:h-9 rounded-lg sm:rounded-xl flex items-center justify-center mb-2 sm:mb-3 shrink-0 transition-transform group-hover:scale-105 ${accent.iconBox}`}
                      >
                        <Icon className="w-3.5 h-3.5 sm:w-[18px] sm:h-[18px]" aria-hidden="true" />
                      </div>
                      <h3 className="text-[12.5px] sm:text-[15px] font-bold text-slate-900 leading-[1.25] mb-1 sm:mb-1.5 break-words">
                        {lang === 'ar' ? item.titleAr : item.titleFr}
                      </h3>
                      <p className="sm:hidden text-[11px] text-slate-600 leading-[1.38]">
                        {mobileDescription}
                      </p>
                      <p className="hidden sm:block text-[13.5px] text-slate-600 leading-relaxed">
                        {fullDescription}
                      </p>
                    </div>
                  );
                })}
              </div>
            </div>
          </section>
        );

      case 'team':
        if (data.team.length === 0) return null;
        return (
          <section
            key="team"
            id="equipe"
            className="py-10 sm:py-16 bg-white border-t border-slate-100"
          >
            <div className="max-w-[740px] mx-auto px-4 sm:px-6">
              <div className="text-center max-w-xl mx-auto mb-6 sm:mb-10">
                <p
                  className={`text-[11px] font-bold text-[#2D73A5] mb-2 ${
                    !isRtl ? 'uppercase tracking-[0.12em]' : ''
                  }`}
                >
                  {t.team.eyebrow}
                </p>
                <h2 className="text-[24px] sm:text-3xl lg:text-4xl font-extrabold text-slate-900 tracking-tight leading-tight">
                  {t.team.title}
                </h2>
                <p className="mt-2.5 text-[13px] sm:text-sm text-slate-500 leading-[1.5]">
                  {t.team.subtitle}
                </p>
              </div>

              <div className="space-y-3 sm:space-y-3.5">
                {data.team.map((member) => {
                  const instagramHref = getValidInstagramUrl(member.instagramUrl);
                  const memberRole = lang === 'ar' ? member.roleAr : member.roleFr;
                  const memberBio = lang === 'ar' ? member.bioAr : member.bioFr;

                  return (
                    <div
                      key={member.id}
                      role="button"
                      tabIndex={0}
                      onClick={() => setSelectedTeamMember(member)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          setSelectedTeamMember(member);
                        }
                      }}
                      aria-label={`${member.fullName} — ${memberRole}`}
                      className="group relative bg-white rounded-2xl border border-[#E2ECF4] hover:border-[#2D73A5]/45 px-3.5 py-3.5 sm:px-5 sm:py-4 flex items-center gap-3.5 sm:gap-4 shadow-[0_1px_3px_rgba(15,23,42,0.03)] hover:shadow-[0_6px_16px_-6px_rgba(45,115,165,0.14)] transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2D73A5] focus-visible:ring-offset-2"
                    >
                      {/* Circular Profile Photo */}
                      <div className="w-[68px] h-[68px] sm:w-[76px] sm:h-[76px] rounded-full overflow-hidden border-2 border-[#EEF4F9] bg-[#F8FAFC] text-[#2D73A5] flex items-center justify-center font-bold text-base shrink-0">
                        {member.photoUrl ? (
                          <SmartImage
                            src={member.photoUrl}
                            alt={member.fullName}
                            className="w-full h-full object-cover object-center"
                          />
                        ) : (
                          <span>{getInitials(member.fullName)}</span>
                        )}
                      </div>

                      {/* Center Name, Role & 2-Line Bio Preview */}
                      <div className="flex-1 min-w-0 text-start">
                        <h3 className="text-[15px] sm:text-base font-bold text-slate-900 leading-snug truncate">
                          {member.fullName}
                        </h3>
                        <p className="text-[12px] sm:text-[13px] font-semibold text-[#2D73A5] leading-snug mt-0.5 truncate">
                          {memberRole}
                        </p>
                        <p className="mt-1.5 text-[11.5px] sm:text-[12.5px] text-slate-600 leading-[1.45] line-clamp-2">
                          {memberBio}
                        </p>
                      </div>

                      {/* Right Actions: Instagram Link + Chevron */}
                      <div className="flex flex-col items-center justify-between self-stretch shrink-0 ps-0.5">
                        {instagramHref ? (
                          <a
                            href={instagramHref}
                            target="_blank"
                            rel="noopener noreferrer"
                            onClick={(e) => e.stopPropagation()}
                            aria-label={`${member.fullName} — Instagram`}
                            className="w-7 h-7 rounded-full border border-[#F3D9E7] bg-[#FDF7FA] text-[#E64980] hover:bg-pink-50 hover:border-pink-300 flex items-center justify-center transition-colors"
                          >
                            <Instagram className="w-3.5 h-3.5" aria-hidden="true" />
                          </a>
                        ) : (
                          <span className="h-7" aria-hidden="true" />
                        )}
                        <span className="flex-1 flex items-center justify-center pt-1">
                          <ChevronRight
                            className={`w-4 h-4 text-slate-400 group-hover:text-[#2D73A5] transition-colors ${
                              isRtl ? 'rotate-180' : ''
                            }`}
                            aria-hidden="true"
                          />
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </section>
        );

      case 'pillars':
        return (
          <section
            key="pillars"
            className="hidden md:block py-12 sm:py-14 bg-white border-t border-slate-100"
          >
            <div className="max-w-5xl mx-auto px-4 sm:px-6">
              <h2 className="text-2xl sm:text-3xl font-extrabold text-slate-900 text-center mb-8">
                {lang === 'ar' ? homepage.pillars.titleAr : homepage.pillars.titleFr}
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                {homepage.pillars.items.map((pillar, idx) => {
                  const Icon = ICON_MAP[pillar.icon] || Compass;
                  const accent = getFeatureAccent(pillar.icon, idx);
                  return (
                    <div
                      key={pillar.id}
                      className={`group relative rounded-2xl border border-slate-200/80 bg-white p-5 transition-colors ${accent.cardHover}`}
                    >
                      <span
                        aria-hidden="true"
                        className={`absolute top-5 end-5 w-2 h-2 rounded-full ${accent.dot}`}
                      />
                      <div
                        className={`w-10 h-10 rounded-xl flex items-center justify-center mb-3 transition-transform group-hover:scale-105 ${accent.iconBox}`}
                      >
                        <Icon className="w-5 h-5" aria-hidden="true" />
                      </div>
                      <h3 className="text-base font-bold text-slate-900 mb-1.5">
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
        const activeIdx = ((reviewSlideIdx % reviews.length) + reviews.length) % reviews.length;
        const activeReview = reviews[activeIdx];
        const isReviewArabic = /[\u0600-\u06FF]/.test(activeReview.reviewText);

        const goPrevReview = () =>
          setReviewSlideIdx((i) => (i - 1 + reviews.length) % reviews.length);
        const goNextReview = () =>
          setReviewSlideIdx((i) => (i + 1) % reviews.length);

        const handleReviewTouchStart = (e: React.TouchEvent) => {
          reviewTouchStartXRef.current = e.touches[0]?.clientX ?? null;
        };

        const handleReviewTouchEnd = (e: React.TouchEvent) => {
          if (reviewTouchStartXRef.current === null || reviews.length <= 1) return;
          const endX = e.changedTouches[0]?.clientX ?? reviewTouchStartXRef.current;
          const delta = endX - reviewTouchStartXRef.current;
          reviewTouchStartXRef.current = null;
          if (Math.abs(delta) < 40) return;
          if (delta < 0) {
            isRtl ? goPrevReview() : goNextReview();
          } else {
            isRtl ? goNextReview() : goPrevReview();
          }
        };

        return (
          <section
            key="testimonials"
            className="py-10 sm:py-16 bg-[#F7FAFC] border-t border-slate-200/70"
          >
            <div className="max-w-[740px] mx-auto px-4 sm:px-6">
              {/* Centered Section Heading */}
              <div className="text-center max-w-xl mx-auto mb-5 sm:mb-7">
                <div className="inline-flex items-center justify-center gap-1.5 rounded-full bg-[#EFF6FB] border border-[#CFE3F1] px-3 py-1 mb-2.5">
                  <MessageSquare className="w-3.5 h-3.5 text-[#2D73A5] shrink-0" aria-hidden="true" />
                  <span
                    className={`text-[11px] font-bold text-[#2D73A5] leading-none ${
                      !isRtl ? 'uppercase tracking-[0.06em]' : ''
                    }`}
                  >
                    {t.testimonials.eyebrow}
                  </span>
                </div>
                <h2 className="text-[24px] sm:text-3xl lg:text-4xl font-extrabold text-slate-900 tracking-tight leading-tight">
                  {t.testimonials.title}
                </h2>
                <p className="mt-2 text-[13px] sm:text-sm text-slate-500 leading-relaxed">
                  {t.testimonials.subtitle}
                </p>
              </div>

              {/* Overall Rating Summary & Horizontal Prev/Next Controls */}
              <div className="flex items-center justify-center gap-2 sm:gap-3 mb-5 sm:mb-6">
                <div className="flex-1 sm:flex-none min-w-0 rounded-2xl border border-slate-200/85 bg-white px-3.5 py-2.5 sm:px-4 sm:py-2.5 shadow-[0_1px_3px_rgba(15,23,42,0.04)] flex items-center justify-center sm:justify-start gap-2.5 sm:gap-3">
                  <div className="flex items-center gap-0.5 text-amber-400 shrink-0">
                    {[1, 2, 3, 4, 5].map((s) => (
                      <Star key={s} className="w-3.5 h-3.5 sm:w-4 sm:h-4 fill-current" aria-hidden="true" />
                    ))}
                  </div>
                  <div className="text-start min-w-0">
                    <p className="text-[13px] sm:text-sm font-extrabold text-slate-900 leading-tight tabular-nums">
                      {avgRating.toFixed(1)} / 5
                    </p>
                    <p className="text-[11px] sm:text-xs text-slate-500 leading-tight truncate">
                      {t.testimonials.verifiedLabel}
                    </p>
                  </div>
                </div>

                {reviews.length > 1 && (
                  <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
                    <button
                      type="button"
                      aria-label={lang === 'ar' ? 'التقييم السابق' : 'Avis précédent'}
                      onClick={goPrevReview}
                      className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl border border-slate-200/90 bg-white text-slate-700 hover:bg-slate-50 hover:border-[#2D73A5]/40 shadow-[0_1px_2px_rgba(15,23,42,0.04)] flex items-center justify-center transition-colors cursor-pointer"
                    >
                      <ChevronLeft
                        className={`w-4 h-4 ${isRtl ? 'rotate-180' : ''}`}
                        aria-hidden="true"
                      />
                    </button>
                    <button
                      type="button"
                      aria-label={lang === 'ar' ? 'التقييم التالي' : 'Avis suivant'}
                      onClick={goNextReview}
                      className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl border border-slate-200/90 bg-white text-slate-700 hover:bg-slate-50 hover:border-[#2D73A5]/40 shadow-[0_1px_2px_rgba(15,23,42,0.04)] flex items-center justify-center transition-colors cursor-pointer"
                    >
                      <ChevronRight
                        className={`w-4 h-4 ${isRtl ? 'rotate-180' : ''}`}
                        aria-hidden="true"
                      />
                    </button>
                  </div>
                )}
              </div>

              {/* Single-Review Carousel Card */}
              <div
                onTouchStart={handleReviewTouchStart}
                onTouchEnd={handleReviewTouchEnd}
                className="select-none"
              >
                <article
                  key={activeReview.id}
                  className="bg-white rounded-2xl border border-slate-200/85 p-5 sm:p-7 shadow-[0_2px_10px_-4px_rgba(15,23,42,0.06)] transition-opacity duration-200"
                >
                  {/* Top Row: Stars on Start, Date + Subtle Quote Icon on End */}
                  <div className="flex items-center justify-between gap-3 mb-4">
                    <div className="flex items-center gap-0.5 text-amber-400">
                      {Array.from({ length: activeReview.rating }).map((__, sIdx) => (
                        <Star key={sIdx} className="w-4 h-4 fill-current" aria-hidden="true" />
                      ))}
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="text-xs text-slate-400 tabular-nums">
                        {activeReview.reviewDate}
                      </span>
                      <Quote className="w-5 h-5 text-slate-200 shrink-0" aria-hidden="true" />
                    </div>
                  </div>

                  {/* Full Review Content (Preserves Original Language Direction) */}
                  <p
                    dir={isReviewArabic ? 'rtl' : 'ltr'}
                    className={`text-[14px] sm:text-[15.5px] text-slate-700 leading-[1.7] whitespace-pre-line ${
                      isReviewArabic ? 'text-right' : 'text-left'
                    }`}
                  >
                    « {activeReview.reviewText} »
                  </p>

                  {/* Divider */}
                  <div className="my-4 sm:my-5 border-t border-slate-100" aria-hidden="true" />

                  {/* Reviewer Information */}
                  <div className="flex items-center gap-3">
                    {activeReview.avatarUrl?.trim() ? (
                      <div className="w-11 h-11 rounded-full overflow-hidden border border-slate-200/80 bg-slate-100 shrink-0">
                        <SmartImage
                          src={activeReview.avatarUrl}
                          alt={activeReview.customerName}
                          className="w-full h-full object-cover object-center"
                        />
                      </div>
                    ) : (
                      <div className="w-11 h-11 rounded-full bg-[#2D73A5]/12 text-[#2D73A5] font-bold text-sm flex items-center justify-center shrink-0">
                        {getInitials(activeReview.customerName)}
                      </div>
                    )}
                    <div className="min-w-0 text-start">
                      <p className="text-sm sm:text-[15px] font-bold text-slate-900 flex items-center gap-1.5">
                        <span className="truncate">{activeReview.customerName}</span>
                        {activeReview.isVerified && (
                          <CheckCircle2
                            className="w-4 h-4 text-[#2D73A5] shrink-0"
                            aria-hidden="true"
                          />
                        )}
                      </p>
                      <p className="text-xs text-slate-500 mt-0.5 flex flex-wrap items-center gap-x-1.5">
                        <span>{activeReview.city}</span>
                        {activeReview.tripReference && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="text-[#2D73A5] font-medium">
                              {activeReview.tripReference}
                            </span>
                          </>
                        )}
                      </p>
                    </div>
                  </div>
                </article>
              </div>

              {/* Pagination Indicators */}
              {reviews.length > 1 && (
                <div
                  className="mt-4 sm:mt-5 flex items-center justify-center gap-1.5"
                  role="tablist"
                  aria-label={lang === 'ar' ? 'التنقل بين التقييمات' : 'Navigation des avis'}
                >
                  {reviews.map((rev, idx) => {
                    const isActive = idx === activeIdx;
                    return (
                      <button
                        key={rev.id}
                        type="button"
                        role="tab"
                        aria-selected={isActive}
                        aria-label={
                          lang === 'ar'
                            ? `عرض التقييم ${idx + 1} من ${reviews.length}`
                            : `Afficher l’avis ${idx + 1} sur ${reviews.length}`
                        }
                        onClick={() => setReviewSlideIdx(idx)}
                        className="p-1 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2D73A5] rounded-full"
                      >
                        <span
                          className={`block h-2 rounded-full transition-all duration-200 ${
                            isActive
                              ? 'w-6 bg-[#2D73A5]'
                              : 'w-2 bg-slate-300 hover:bg-slate-400'
                          }`}
                        />
                      </button>
                    );
                  })}
                </div>
              )}

              {/* Centered Leave Review Button */}
              <div className="mt-4 sm:mt-5 text-center">
                <button
                  type="button"
                  onClick={() => {
                    setRevDone(false);
                    setRevErr(null);
                    setShowReviewModal(true);
                  }}
                  className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200/90 bg-white px-5 py-2.5 text-xs sm:text-sm font-semibold text-slate-800 hover:bg-slate-50 shadow-[0_1px_3px_rgba(15,23,42,0.04)] transition-colors cursor-pointer"
                >
                  <Pencil className="w-3.5 h-3.5 text-[#2D73A5] shrink-0" aria-hidden="true" />
                  <span>{t.testimonials.leaveReview}</span>
                </button>
              </div>
            </div>
          </section>
        );
      }

      case 'instagram_gallery': {
        if (data.gallery.length === 0) return null;
        const instagramProfileUrl = getValidInstagramUrl(settings?.instagramUrl);
        return (
          <section
            key="instagram_gallery"
            className="py-10 sm:py-[72px] bg-white border-t border-slate-100"
          >
            <div className="max-w-[1220px] mx-auto px-4 sm:px-6">
              <div className="text-center max-w-2xl mx-auto mb-6 sm:mb-9">
                <div className="mb-2 sm:mb-2.5 flex justify-center">
                  {instagramProfileUrl ? (
                    <a
                      href={instagramProfileUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className={`inline-flex items-center gap-1.5 text-[11px] font-bold text-[#2D73A5] hover:opacity-85 transition-opacity ${
                        !isRtl ? 'uppercase tracking-[0.06em]' : ''
                      }`}
                    >
                      <Instagram className="w-3.5 h-3.5 text-[#E95999] shrink-0" aria-hidden="true" />
                      <span>{t.gallery.eyebrow}</span>
                      <ExternalLink className="w-3 h-3 text-[#2D73A5]/65 shrink-0" aria-hidden="true" />
                    </a>
                  ) : (
                    <p
                      className={`inline-flex items-center gap-1.5 text-[11px] font-bold text-[#2D73A5] ${
                        !isRtl ? 'uppercase tracking-[0.06em]' : ''
                      }`}
                    >
                      <Instagram className="w-3.5 h-3.5 text-[#E95999] shrink-0" aria-hidden="true" />
                      <span>{t.gallery.eyebrow}</span>
                    </p>
                  )}
                </div>
                <h2 className="text-[26px] sm:text-[34px] font-extrabold text-slate-900 tracking-tight leading-tight">
                  {t.gallery.title}
                </h2>
                <p className="mt-2 sm:mt-2.5 text-[13px] sm:text-sm text-slate-500 leading-relaxed">
                  {t.gallery.subtitle}
                </p>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5 sm:gap-3">
                {data.gallery.map((item) => {
                  const tileHref = getValidInstagramUrl(item.instagramLink) || instagramProfileUrl;
                  const caption = lang === 'ar' ? item.captionAr : item.captionFr;
                  const trimmedCaption = caption.trim();
                  const hasLikes =
                    typeof item.likesCount === 'number' && Number.isFinite(item.likesCount);
                  const hasComments =
                    typeof item.commentsCount === 'number' && Number.isFinite(item.commentsCount);
                  const hasStats = hasLikes || hasComments;
                  const showHoverOverlay = Boolean(trimmedCaption || hasStats);
                  const isTileActive = activeGalleryTileId === item.id;

                  const tileBody = (
                    <>
                      <SmartImage
                        src={item.thumbnailUrl || item.imageUrl}
                        alt={caption}
                        sizes="(max-width: 639px) calc(50vw - 22px), (max-width: 1023px) calc(33vw - 24px), 192px"
                        className="w-full h-full object-cover object-center transition-transform duration-300 motion-reduce:transition-none group-hover:scale-[1.03]"
                      />
                      <span
                        aria-hidden="true"
                        className="pointer-events-none absolute top-2 end-2 sm:top-[6px] sm:end-[6px] z-10 w-7 h-7 sm:w-6 sm:h-6 rounded-full bg-slate-900/55 backdrop-blur-[1px] text-white flex items-center justify-center"
                      >
                        <Instagram className="w-3.5 h-3.5 sm:w-3 sm:h-3" />
                      </span>
                      {showHoverOverlay && (
                        <div
                          className={`pointer-events-none absolute inset-0 z-[8] bg-gradient-to-t from-slate-950/85 via-slate-950/35 to-transparent transition-opacity duration-200 flex flex-col justify-end px-2.5 pb-2 pt-6 ${
                            isTileActive
                              ? 'opacity-100'
                              : 'opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100'
                          }`}
                        >
                          {trimmedCaption && (
                            <p
                              className={`text-[11px] leading-snug font-medium text-white line-clamp-2 ${
                                hasStats ? 'mb-1.5' : ''
                              }`}
                            >
                              {trimmedCaption}
                            </p>
                          )}
                          {hasStats && (
                            <div className="flex items-center justify-between gap-2 text-[11px] font-semibold text-white leading-none tabular-nums">
                              {hasLikes && (
                                <span className="inline-flex items-center gap-1 drop-shadow-sm">
                                  <Heart
                                    className="w-3 h-3 text-white fill-white shrink-0"
                                    aria-hidden="true"
                                  />
                                  <span>{item.likesCount}</span>
                                </span>
                              )}
                              {hasComments && (
                                <span className="inline-flex items-center gap-1 ms-auto drop-shadow-sm">
                                  <MessageCircle
                                    className="w-3 h-3 text-white fill-white shrink-0"
                                    aria-hidden="true"
                                  />
                                  <span>{item.commentsCount}</span>
                                </span>
                              )}
                            </div>
                          )}
                        </div>
                      )}
                    </>
                  );

                  const tileClasses =
                    'group relative w-full min-w-0 aspect-square rounded-xl overflow-hidden bg-slate-100 block focus:outline-none focus-visible:ring-2 focus-visible:ring-[#2D73A5] focus-visible:ring-offset-2';

                  const interactionHandlers = {
                    'data-gallery-tile': item.id,
                    onPointerDown: (e: React.PointerEvent<HTMLElement>) => {
                      if (e.pointerType !== 'mouse') {
                        setActiveGalleryTileId(item.id);
                      }
                    },
                    onMouseEnter: () => {
                      if (activeGalleryTileId && activeGalleryTileId !== item.id) {
                        setActiveGalleryTileId(null);
                      }
                    },
                    onMouseLeave: () => {
                      if (activeGalleryTileId === item.id) {
                        setActiveGalleryTileId(null);
                      }
                    },
                    onBlur: (e: React.FocusEvent<HTMLElement>) => {
                      if (
                        !e.currentTarget.contains(e.relatedTarget as Node | null) &&
                        activeGalleryTileId === item.id
                      ) {
                        setActiveGalleryTileId(null);
                      }
                    },
                  };

                  return tileHref ? (
                    <a
                      key={item.id}
                      href={tileHref}
                      target="_blank"
                      rel="noopener noreferrer"
                      className={tileClasses}
                      {...interactionHandlers}
                    >
                      {tileBody}
                    </a>
                  ) : (
                    <div key={item.id} className={tileClasses} {...interactionHandlers}>
                      {tileBody}
                    </div>
                  );
                })}
              </div>

              {instagramProfileUrl && (
                <div className="mt-7 sm:mt-10 text-center">
                  <a
                    href={instagramProfileUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center justify-center gap-2 sm:gap-2.5 rounded-full bg-gradient-to-r from-[#9810FA] via-[#E60076] to-[#FC8F00] px-6 py-3 sm:px-7 sm:py-3.5 text-[13px] sm:text-sm font-semibold text-white whitespace-nowrap shadow-lg shadow-pink-500/25 hover:brightness-105 active:scale-[0.99] transition-all max-w-full"
                  >
                    <Instagram className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>{t.gallery.followCta}</span>
                  </a>
                </div>
              )}
            </div>
          </section>
        );
      }

      case 'faq':
        if (data.faqs.length === 0) return null;
        return (
          <section
            key="faq"
            id="faq"
            className="py-14 sm:py-[68px] bg-white border-t border-b border-slate-100"
          >
            <div className="max-w-[716px] mx-auto px-4 sm:px-6">
              <div className="text-center mb-9 sm:mb-10">
                <p className="inline-flex items-center justify-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.08em] text-[#2D73A5] mb-2.5">
                  <HelpCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>{t.faq.eyebrow}</span>
                </p>
                <h2 className="text-[26px] sm:text-[28px] font-extrabold text-slate-900 tracking-tight leading-tight">
                  {t.faq.title}
                </h2>
                <p className="mt-2.5 text-xs sm:text-[13px] text-slate-500 leading-relaxed max-w-lg mx-auto">
                  {t.faq.subtitle}
                </p>
              </div>

              <div className="space-y-3">
                {data.faqs.map((faq, idx) => {
                  const isOpen = openFaqId === faq.id;
                  return (
                    <div
                      key={faq.id}
                      className="bg-white rounded-[10px] border border-[#E2ECF4] overflow-hidden"
                    >
                      <button
                        type="button"
                        onClick={() => setOpenFaqId(isOpen ? null : faq.id)}
                        aria-expanded={isOpen}
                        className="w-full flex items-center justify-between gap-3 px-4 sm:px-5 py-3 text-start cursor-pointer hover:bg-slate-50/40 transition-colors"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <span className="w-[22px] h-[22px] rounded-full bg-[#EBF4FA] text-[#2D73A5] text-[11px] font-bold flex items-center justify-center shrink-0 tabular-nums">
                            {idx + 1}
                          </span>
                          <span className="font-bold text-slate-900 text-[13px] sm:text-[13.5px] leading-snug">
                            {lang === 'ar' ? faq.questionAr : faq.questionFr}
                          </span>
                        </div>
                        <ChevronDown
                          className={`w-4 h-4 text-[#2D73A5]/65 shrink-0 transition-transform duration-200 ${
                            isOpen ? 'rotate-180 text-[#2D73A5]' : ''
                          }`}
                          aria-hidden="true"
                        />
                      </button>
                      {isOpen && (
                        <div className="border-t border-[#F1F5F9] px-4 sm:px-5 py-3.5 text-xs sm:text-[13px] text-slate-600 leading-relaxed">
                          {lang === 'ar' ? faq.answerAr : faq.answerFr}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              <div className="mt-8 rounded-xl bg-[#EFF5FD] border border-[#E0EEF7] px-5 py-4 sm:px-6 sm:py-[18px] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <p className="text-[13.5px] sm:text-sm font-bold text-slate-900">
                    {t.faq.contactTitle}
                  </p>
                  <p className="mt-0.5 text-xs text-slate-600">{t.faq.contactSubtitle}</p>
                </div>
                <a
                  href={buildWhatsappLink()}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#009966] hover:bg-[#008256] px-4 py-2 text-xs font-semibold text-white transition-colors shrink-0"
                >
                  <MessageCircle className="w-3.5 h-3.5 fill-white text-white shrink-0" aria-hidden="true" />
                  <span>{t.faq.contactCta}</span>
                </a>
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

      {/* Team Member Details Modal */}
      {selectedTeamMember && (() => {
        const memberInstagram = getValidInstagramUrl(selectedTeamMember.instagramUrl);
        return (
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="team-member-modal-name"
            onMouseDown={(e) => {
              if (e.target === e.currentTarget) {
                setSelectedTeamMember(null);
              }
            }}
            className={`fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 bg-slate-950/55 backdrop-blur-md transition-opacity duration-200 ${
              teamModalVisible ? 'opacity-100' : 'opacity-0'
            }`}
          >
            <div
              className={`relative w-full max-w-[360px] sm:max-w-[400px] max-h-[90dvh] overflow-y-auto rounded-[24px] bg-white shadow-2xl border border-slate-200/75 text-center transition-all duration-200 ${
                teamModalVisible ? 'opacity-100 scale-100 translate-y-0' : 'opacity-0 scale-95 translate-y-1.5'
              }`}
            >
              {/* Light-Blue Decorative Header with Subtle Curved Dotted Line */}
              <div className="relative h-[78px] sm:h-[86px] bg-gradient-to-b from-[#E7F4FA] to-[#F2F9FC] overflow-hidden">
                <svg
                  aria-hidden="true"
                  viewBox="0 0 400 86"
                  fill="none"
                  className="absolute inset-0 w-full h-full pointer-events-none"
                  preserveAspectRatio="none"
                >
                  <path
                    d="M-10 38 C 95 14, 185 68, 285 44 C 335 32, 375 44, 412 58"
                    stroke="#B9DCEB"
                    strokeWidth="1.5"
                    strokeDasharray="4 4"
                  />
                  <ellipse
                    cx="296"
                    cy="50"
                    rx="20"
                    ry="11"
                    stroke="#CBE5F0"
                    strokeWidth="1.25"
                    strokeDasharray="3 3"
                  />
                </svg>
                <button
                  type="button"
                  onClick={() => setSelectedTeamMember(null)}
                  aria-label={t.nav.close}
                  className="absolute top-3 end-3 w-8 h-8 rounded-full bg-white/95 border border-slate-200/80 text-slate-500 hover:text-slate-900 hover:bg-white shadow-xs flex items-center justify-center transition-colors cursor-pointer z-10"
                >
                  <X className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>

              {/* Overlapping Circular Profile Photograph */}
              <div className="-mt-12 sm:-mt-13 relative z-10 flex justify-center">
                <div className="w-24 h-24 sm:w-[104px] sm:h-[104px] rounded-full overflow-hidden border-[4px] border-white bg-[#F8FAFC] text-[#2D73A5] shadow-[0_4px_14px_rgba(15,23,42,0.12)] flex items-center justify-center font-bold text-xl">
                  {selectedTeamMember.photoUrl ? (
                    <SmartImage
                      src={selectedTeamMember.photoUrl}
                      alt={selectedTeamMember.fullName}
                      className="w-full h-full object-cover object-center"
                    />
                  ) : (
                    <span>{getInitials(selectedTeamMember.fullName)}</span>
                  )}
                </div>
              </div>

              {/* Member Details & Full Biography */}
              <div className="px-6 pt-3 pb-7 sm:px-7 sm:pb-8">
                <h3
                  id="team-member-modal-name"
                  className="text-lg sm:text-xl font-extrabold text-slate-900 leading-snug"
                >
                  {selectedTeamMember.fullName}
                </h3>
                <p className="text-xs sm:text-[13px] font-semibold text-[#2D73A5] mt-1">
                  {lang === 'ar' ? selectedTeamMember.roleAr : selectedTeamMember.roleFr}
                </p>

                {memberInstagram && (
                  <a
                    href={memberInstagram}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="mt-3.5 inline-flex items-center justify-center gap-1.5 rounded-full border border-slate-200 bg-white hover:bg-slate-50 px-4 py-1.5 text-xs font-semibold text-slate-700 shadow-[0_1px_2px_rgba(15,23,42,0.04)] transition-colors"
                  >
                    <Instagram className="w-3.5 h-3.5 text-[#E64980]" aria-hidden="true" />
                    <span>Instagram</span>
                  </a>
                )}

                <div className="w-12 h-px bg-slate-200 mx-auto my-4" aria-hidden="true" />

                <p className="text-[13px] sm:text-sm text-slate-600 leading-[1.65] whitespace-pre-line">
                  {lang === 'ar' ? selectedTeamMember.bioAr : selectedTeamMember.bioFr}
                </p>
              </div>
            </div>
          </div>
        );
      })()}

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

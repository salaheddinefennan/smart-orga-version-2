import type {
  ActivityLog,
  AdminUserRecord,
  BookingRequest,
  DepartureCityRecord,
  Destination,
  EmailTemplatesConfig,
  FaqItem,
  GalleryItem,
  HeaderNavConfig,
  HomepageConfig,
  HomepageTravelSection,
  ImageOptimizationSettings,
  LegalPage,
  MediaAsset,
  MeetingPointRecord,
  PrivateTripRequest,
  SiteAnalytics,
  SiteSettings,
  TeamMember,
  Testimonial,
  Trip,
  TripCategory,
  TripRegion,
} from '../src/types/smartorga.ts';
import { DEFAULT_REGIONS } from '../src/lib/tripScheduling.ts';
import {
  createInitialDepartureCitiesSeed,
  createInitialMeetingPointsSeed,
} from '../src/lib/departureLibrary.ts';

export const IMG_IMLIL = '/src/assets/images/hero_imlil_agafay_1796692158384.jpg';
export const IMG_OUZOUD = '/src/assets/images/trip_ouzoud_waterfalls_1796692159827.jpg';
export const IMG_MERZOUGA = '/src/assets/images/trip_merzouga_sahara_1796692160073.jpg';
export const IMG_OUARZAZATE = '/src/assets/images/trip_ouarzazate_aitbenhaddou_1796692160770.jpg';
export const IMG_DAKHLA = '/src/assets/images/trip_dakhla_lagoon_1796692159794.jpg';
export const IMG_CHEFCHAOUEN = '/src/assets/images/trip_chefchaouen_belyounech_1796692164715.jpg';

export interface PersistentDatabase {
  settings: SiteSettings;
  homepage: HomepageConfig;
  headerNav: HeaderNavConfig;
  travelSections: HomepageTravelSection[];
  emailTemplates: EmailTemplatesConfig;
  imageOptimization: ImageOptimizationSettings;
  adminUsers: AdminUserRecord[];
  analytics: SiteAnalytics;
  categories: TripCategory[];
  regions: TripRegion[];
  destinations: Destination[];
  trips: Trip[];
  team: TeamMember[];
  testimonials: Testimonial[];
  faqs: FaqItem[];
  gallery: GalleryItem[];
  media: MediaAsset[];
  legalPages: LegalPage[];
  bookings: BookingRequest[];
  privateRequests: PrivateTripRequest[];
  departureCitiesLibrary: DepartureCityRecord[];
  meetingPointsLibrary: MeetingPointRecord[];
  activityLogs: ActivityLog[];
  featuredSectionSeeded?: boolean;
  adminAuth?: {
    email: string;
    passwordHash: string;
    salt: string;
    createdAt: string;
  };
}

export function createDefaultRegions(): TripRegion[] {
  return DEFAULT_REGIONS.map((r) => ({ ...r }));
}

export function createDefaultFeaturedSection(trips: Trip[]): HomepageTravelSection {
  const now = new Date().toISOString();
  const bySlug = (slug: string) => trips.find((t) => t.slug === slug)?.id;
  const activePublishedIds = trips
    .filter((t) => t.status === 'published' && t.isAvailable !== false)
    .map((t) => t.id);

  const featuredIds = [
    bySlug('voyage-merzouga-desert-aventure'),
    bySlug('excursion-marrakech-imlil-agafay'),
    bySlug('grand-nord-tanger-belyounech-chefchaouen'),
    bySlug('dakhla-la-dune-blanche'),
    bySlug('voyage-ouzoud-marrakech-beni-mellal'),
  ].filter((id): id is string => Boolean(id && activePublishedIds.includes(id)));

  return {
    id: 'sec-featured-trips',
    slug: 'voyages-a-la-une',
    titleFr: 'Voyages à la une',
    titleAr: 'رحلات مميزة في الواجهة',
    subtitleFr:
      'Une sélection de nos séjours phares, plébiscités pour leurs itinéraires d’exception et leur excellent rapport qualité-prix.',
    subtitleAr:
      'مجموعة مختارة من أبرز رحلاتنا المفضلة بمسارات استثنائية وأفضل قيمة مقابل السعر.',
    isActive: true,
    sortOrder: 1,
    sortMode: 'manual',
    maxVisible: 8,
    showViewAll: true,
    viewAllLabelFr: 'Voir tous les voyages',
    viewAllLabelAr: 'عرض جميع الرحلات',
    viewAllHref: '/sejours',
    scrollDirection: 'ltr',
    autoplayEnabled: true,
    autoplaySpeed: 4200,
    cardImageFit: 'auto',
    presentation: 'featured_highlight',
    backgroundColor: '#FBF4E8',
    tripIds: featuredIds.length > 0 ? featuredIds : activePublishedIds.slice(0, 5),
    viewCount: 0,
    createdAt: now,
    updatedAt: now,
  };
}

export function createDefaultTravelSections(trips: Trip[]): HomepageTravelSection[] {
  const now = new Date().toISOString();
  const bySlug = (slug: string) => trips.find((t) => t.slug === slug)?.id;
  const allIds = trips.filter((t) => t.status === 'published').map((t) => t.id);

  const weeklyIds = [
    bySlug('excursion-marrakech-imlil-agafay'),
    bySlug('voyage-ouzoud-marrakech-beni-mellal'),
    bySlug('voyage-merzouga-desert-aventure'),
    bySlug('grand-nord-tanger-belyounech-chefchaouen'),
  ].filter(Boolean) as string[];

  const desertIds = [
    bySlug('voyage-merzouga-desert-aventure'),
    bySlug('aux-portes-du-desert-merzouga-ouarzazate'),
    bySlug('dakhla-la-dune-blanche'),
    bySlug('excursion-marrakech-imlil-agafay'),
  ].filter(Boolean) as string[];

  const offersIds = [
    bySlug('voyage-ouzoud-marrakech-beni-mellal'),
    bySlug('voyage-merzouga-desert-aventure'),
    bySlug('grand-nord-tanger-belyounech-chefchaouen'),
    bySlug('dakhla-la-dune-blanche'),
  ].filter(Boolean) as string[];

  return [
    createDefaultFeaturedSection(trips),
    {
      id: 'sec-weekly-trips',
      slug: 'voyages-de-la-semaine',
      titleFr: 'Voyages de la Semaine',
      titleAr: 'رحلات هذا الأسبوع',
      subtitleFr: 'Départs chaque vendredi depuis Casablanca et Rabat.',
      subtitleAr: 'انطلاقات كل يوم جمعة من الدار البيضاء والرباط.',
      isActive: true,
      sortOrder: 2,
      sortMode: 'manual',
      maxVisible: 8,
      showViewAll: true,
      viewAllLabelFr: 'Voir tous les voyages',
      viewAllLabelAr: 'عرض جميع الرحلات',
      viewAllHref: '/sejours',
      scrollDirection: 'ltr',
      autoplayEnabled: true,
      autoplaySpeed: 4200,
      cardImageFit: 'auto',
      presentation: 'standard',
      backgroundColor: '',
      tripIds: weeklyIds.length > 0 ? weeklyIds : allIds.slice(0, 4),
      viewCount: 184,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'sec-desert-adventure',
      slug: 'desert-et-grand-sud',
      titleFr: 'Désert, Sahara & Grand Sud',
      titleAr: 'الصحراء والجنوب المغربي',
      subtitleFr: 'Merzouga, Ouarzazate, Dakhla et nuits étoilées.',
      subtitleAr: 'مرزوكة، ورزازات، الداخلة وليالي ساحرة تحت النجوم.',
      isActive: true,
      sortOrder: 3,
      sortMode: 'manual',
      maxVisible: 8,
      showViewAll: true,
      viewAllLabelFr: 'Explorer tous les séjours',
      viewAllLabelAr: 'استكشف كل الرحلات',
      viewAllHref: '/sejours',
      scrollDirection: 'rtl',
      autoplayEnabled: true,
      autoplaySpeed: 4600,
      cardImageFit: 'auto',
      presentation: 'standard',
      backgroundColor: '',
      tripIds: desertIds.length > 0 ? desertIds : allIds.slice(0, 4),
      viewCount: 142,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'sec-special-offers',
      slug: 'offres-speciales',
      titleFr: 'Offres Spéciales & Bons Plans',
      titleAr: 'عروض خاصة وأفضل الأسعار',
      subtitleFr: 'Profitez de nos meilleurs tarifs et offres du moment.',
      subtitleAr: 'استفد من أفضل الأسعار وعروضنا الحالية.',
      isActive: true,
      sortOrder: 4,
      sortMode: 'price_asc',
      maxVisible: 6,
      showViewAll: true,
      viewAllLabelFr: 'Voir toutes les offres',
      viewAllLabelAr: 'عرض جميع العروض',
      viewAllHref: '/sejours',
      scrollDirection: 'ltr',
      autoplayEnabled: false,
      autoplaySpeed: 4500,
      cardImageFit: 'auto',
      presentation: 'standard',
      backgroundColor: '',
      tripIds: offersIds.length > 0 ? offersIds : allIds,
      viewCount: 119,
      createdAt: now,
      updatedAt: now,
    },
  ];
}

export function createDefaultEmailTemplates(): EmailTemplatesConfig {
  const now = new Date().toISOString();
  return {
    agencyBooking: {
      subjectFr: '[Smart Orga] Nouvelle demande {{reference}} — {{tripTitle}}',
      subjectAr: '[Smart Orga] طلب حجز جديد {{reference}} — {{tripTitle}}',
      bodyFr:
        'Une nouvelle demande de réservation a été soumise sur le site par {{fullName}} ({{phone}}).\nSéjour : {{tripTitle}}\nDépart souhaité : {{preferredDeparture}} ({{departureCity}})\nVoyageurs : {{travelersCount}}\nFormule : {{pricingOptionLabel}} ({{pricingOptionPrice}} MAD)\n\nConnectez-vous à /admin pour confirmer et contacter le client.',
      bodyAr:
        'تم استلام طلب حجز جديد عبر الموقع من {{fullName}} ({{phone}}).\nالرحلة: {{tripTitle}}\nتاريخ الانطلاق المفضل: {{preferredDeparture}} ({{departureCity}})\nعدد المسافرين: {{travelersCount}}\nالباقة: {{pricingOptionLabel}} ({{pricingOptionPrice}} درهم)\n\nيرجى فتح لوحة التحكم /admin للتواصل وتأكيد الحجز.',
    },
    customerConfirmation: {
      subjectFr: 'Smart Orga — Demande de réservation reçue ({{reference}})',
      subjectAr: 'Smart Orga — تأكيد استلام طلب الحجز ({{reference}})',
      bodyFr:
        'Bonjour {{fullName}},\n\nMerci pour votre confiance ! Votre demande de pré-réservation pour le séjour « {{tripTitle}} » a bien été enregistrée sous la référence {{reference}}.\n\nUn conseiller Smart Orga vous contactera très prochainement par téléphone ou WhatsApp pour confirmer la disponibilité et finaliser votre place.',
      bodyAr:
        'مرحباً {{fullName}}،\n\nشكراً لثقتك في سمارت أورغا! تم تسجيل طلب الحجز المبدئي الخاص بك لرحلة « {{tripTitle}} » تحت الرقم المرجعي {{reference}}.\n\nسيتواصل معك أحد مستشارينا قريباً عبر الهاتف أو واتساب لتأكيد التوفر وإتمام الحجز.',
    },
    privateQuote: {
      subjectFr: '[Smart Orga] Devis sur-mesure {{reference}} — {{destination}}',
      subjectAr: '[Smart Orga] طلب عرض سعر خاص {{reference}} — {{destination}}',
      bodyFr:
        'Nouvelle demande de voyage privé / entreprise soumise par {{fullName}} ({{phone}}).\nDestination souhaitée : {{destination}}\nGroupe : {{groupSize}} personnes · Dates : {{preferredDates}}\nBudget estimé : {{budget}}',
      bodyAr:
        'طلب جديد لرحلة خاصة أو للشركات من {{fullName}} ({{phone}}).\nالوجهة المطلوبة: {{destination}}\nعدد المشاركين: {{groupSize}} · التواريخ: {{preferredDates}}\nالميزانية: {{budget}}',
    },
    updatedAt: now,
  };
}

export function createDefaultHeaderNav(): HeaderNavConfig {
  const now = new Date().toISOString();
  return {
    showTopBar: true,
    showLanguageSwitcher: true,
    showPrimaryCta: true,
    primaryCtaLabelFr: 'Réserver sur WhatsApp',
    primaryCtaLabelAr: 'احجز عبر واتساب',
    primaryCtaHref: '/sejours',
    links: [
      { id: 'nav-home', labelFr: 'Accueil', labelAr: 'الرئيسية', href: '/', isVisible: true, sortOrder: 1 },
      { id: 'nav-trips', labelFr: 'Tous les séjours', labelAr: 'جميع الرحلات', href: '/sejours', isVisible: true, sortOrder: 2 },
      { id: 'nav-private', labelFr: 'Voyage Privé', labelAr: 'رحلة خاصة', href: '/devis-prive', isVisible: true, sortOrder: 3 },
      { id: 'nav-about', labelFr: 'À propos', labelAr: 'من نحن', href: '/a-propos', isVisible: true, sortOrder: 4 },
      { id: 'nav-contact', labelFr: 'Contact', labelAr: 'اتصل بنا', href: '/contact', isVisible: true, sortOrder: 5 },
    ],
    updatedAt: now,
  };
}

export function createDefaultImageOptimization(): ImageOptimizationSettings {
  return {
    preferredFormat: 'webp',
    quality: 0.82,
    maxWidth: 1600,
    maxHeight: 1600,
    thumbnailWidth: 480,
    skipAlreadyOptimized: true,
    autoDeduplicate: true,
    updatedAt: new Date().toISOString(),
  };
}

export function createDefaultAdminUsers(primaryEmail?: string): AdminUserRecord[] {
  const now = new Date().toISOString();
  return [
    {
      id: 'adm-owner',
      email: primaryEmail || 'contact@smartorga.ma',
      fullName: 'Direction Smart Orga',
      role: 'super_admin',
      status: 'active',
      lastLoginAt: now,
      createdAt: now,
    },
  ];
}

export function createDefaultAnalytics(): SiteAnalytics {
  const today = new Date().toISOString().slice(0, 10);
  return {
    totalVisits: 1240,
    dailyVisits: [{ date: today, visits: 42, bookings: 0 }],
    searchTerms: [
      { term: 'merzouga', count: 64, lastSearchedAt: new Date().toISOString() },
      { term: 'imlil', count: 48, lastSearchedAt: new Date().toISOString() },
      { term: 'ouzoud', count: 41, lastSearchedAt: new Date().toISOString() },
      { term: 'dakhla', count: 35, lastSearchedAt: new Date().toISOString() },
      { term: 'chefchaouen', count: 29, lastSearchedAt: new Date().toISOString() },
    ],
    updatedAt: new Date().toISOString(),
  };
}

const nowIso = new Date().toISOString();

export function createInitialSeedData(): PersistentDatabase {
  const settings: SiteSettings = {
    companyName: 'Smart Orga',
    logoUrl: '',
    faviconUrl: '/icon.svg',
    defaultLanguage: 'fr',
    availableLanguages: ['fr', 'ar'],
    currency: 'MAD',
    primaryWhatsapp: '+212 663-400968',
    secondaryWhatsapp: '+212 690-060366',
    defaultWhatsappMessageFr:
      'Bonjour Smart Orga, je souhaite obtenir plus d’informations pour réserver un voyage organisé.',
    defaultWhatsappMessageAr:
      'السلام عليكم سمارت أورغا، أرغب في الحصول على مزيد من المعلومات لحجز رحلة منظمة.',
    contactEmail: 'contact@smartorga.ma',
    notificationEmail: 'contact@smartorga.ma',
    sendCustomerConfirmation: true,
    instagramUrl: 'https://www.instagram.com/smart_orga/',
    facebookUrl: '',
    tiktokUrl: '',
    addressFr: 'Casablanca & Rabat, Maroc',
    addressAr: 'الدار البيضاء والرباط، المغرب',
    topBarDepartureFr: 'Départs Garantis de Casablanca & Rabat',
    topBarDepartureAr: 'انطلاقات مضمونة من الدار البيضاء والرباط',
    topBarDestinationsFr: 'Maroc : Désert, Plages, Montagnes & Cités Impériales',
    topBarDestinationsAr: 'المغرب: الصحراء، الشواطئ، الجبال والمدن العتيقة',
    seoTitleFr: 'Smart Orga — Voyages Organisés au Maroc & Séjours Sur-Mesure',
    seoTitleAr: 'سمارت أورغا — رحلات منظمة في المغرب وأسفار حسب الطلب',
    seoDescriptionFr:
      'Découvrez des voyages organisés en groupe à travers le Maroc : Merzouga, Imlil, Ouzoud, Dakhla et Chefchaouen. Départs garantis de Casablanca et Rabat.',
    seoDescriptionAr:
      'اكتشفوا رحلات جماعية منظمة عبر المغرب: مرزوكة، إمليل، أوزود، الداخلة وشفشاون. انطلاقات مضمونة من الدار البيضاء والرباط.',
    seoOgImage: IMG_IMLIL,
    footerDescriptionFr:
      'Agence marocaine spécialisée dans les voyages organisés en groupe, circuits authentiques au Maroc et séjours privatisés sur-mesure au départ de Casablanca et Rabat.',
    footerDescriptionAr:
      'وكالة مغربية متخصصة في الرحلات الجماعية المنظمة والجولات الأصيلة عبر المغرب والرحلات الخاصة المصممة حسب الطلب انطلاقاً من الدار البيضاء والرباط.',
    departureCities: [
      'Casablanca',
      'Rabat',
      'Mohammedia',
      'Kenitra',
      'Marrakech',
      'Tanger',
      'Fès',
      'Agadir',
    ],
    updatedAt: nowIso,
  };

  const homepage: HomepageConfig = {
    sectionOrder: [
      'hero',
      'trips',
      'recently_viewed',
      'private_banner',
      'why_choose_us',
      'team',
      'pillars',
      'testimonials',
      'instagram_gallery',
      'faq',
    ],
    sectionVisibility: {
      hero: true,
      trips: true,
      recently_viewed: true,
      private_banner: true,
      why_choose_us: true,
      team: true,
      pillars: true,
      testimonials: true,
      instagram_gallery: true,
      faq: true,
    },
    hero: {
      kickerFr: 'Voyagez en toute quiétude',
      kickerAr: 'سافر بكل طمأنينة وراحة بال',
      headlineFr: 'Voyagez en groupe',
      headlineAccentFr: 'et Créez des souvenirs',
      headlineSuffixFr: 'avec Smart Orga',
      headlineAr: 'سافر في مجموعة',
      headlineAccentAr: 'واصنع أجمل الذكريات',
      headlineSuffixAr: 'مع سمارت أورغا',
      descriptionFr:
        'Découvrez des voyages organisés à travers le Maroc : désert, montagnes, plages, villes impériales et aventures inoubliables. Formules clé en main au départ de Casablanca et Rabat avec transport touristique et hébergement de charme.',
      descriptionAr:
        'اكتشف رحلات منظمة عبر ربوع المغرب: الصحراء، الجبال، الشواطئ، المدن العتيقة ومغامرات لا تُنسى. باقات متكاملة انطلاقاً من الدار البيضاء والرباط مع نقل سياحي مريح وإقامة مميزة.',
      primaryCtaFr: 'Découvrir nos séjours',
      primaryCtaAr: 'اكتشف رحلاتنا',
      secondaryCtaFr: 'Voyages Populaires',
      secondaryCtaAr: 'الرحلات الأكثر طلباً',
      taglineFr: 'Plus qu’un voyage, une histoire à partager',
      taglineAr: 'أكثر من مجرد رحلة، قصة تستحق المشاركة',
      featuredTripSlugs: [
        'excursion-marrakech-imlil-agafay',
        'voyage-merzouga-desert-aventure',
        'dakhla-la-dune-blanche',
      ],
      heroImageUrl: IMG_IMLIL,
      mobileHeroImageUrl: IMG_IMLIL,
      mobileHeroPreviousImageUrl: '',
      mobileHeroPositionX: 50,
      mobileHeroPositionY: 50,
      mobileHeroOverlayEnabledFr: true,
      mobileHeroOverlayOpacityFr: 52,
      mobileHeroOverlayPosXFr: 16,
      mobileHeroOverlayPosYFr: 38,
      mobileHeroOverlaySizeFr: 58,
      mobileHeroImageUrlAr: '',
      mobileHeroPreviousImageUrlAr: '',
      mobileHeroPositionXAr: 50,
      mobileHeroPositionYAr: 50,
      mobileHeroOverlayEnabledAr: true,
      mobileHeroOverlayOpacityAr: 52,
      mobileHeroOverlayPosXAr: 84,
      mobileHeroOverlayPosYAr: 38,
      mobileHeroOverlaySizeAr: 58,
    },
    trustStats: [
      { id: 'stat-1', value: '4 500+', labelFr: 'Voyageurs ravis', labelAr: 'مسافر سعيد' },
      { id: 'stat-2', value: '4.9 / 5', labelFr: 'Avis vérifiés', labelAr: 'تقييمات موثقة' },
      { id: 'stat-3', value: '100%', labelFr: 'Authentique Maroc', labelAr: 'المغرب الأصيل' },
    ],
    privateBanner: {
      eyebrowFr: 'Voyage privatisé ou d’entreprise',
      eyebrowAr: 'رحلة خاصة أو رحلة للشركات',
      titleFr: 'Vous souhaitez privatiser un séjour ou créer un itinéraire sur-mesure ?',
      titleAr: 'هل ترغب في حجز رحلة خاصة أو تصميم برنامج سفر حسب الطلب؟',
      descriptionFr:
        'Idéal pour les groupes d’amis, anniversaires, comités d’entreprise (CE) et team-buildings. Itinéraire, dates et budget 100% personnalisables.',
      descriptionAr:
        'مثالي لمجموعات الأصدقاء، المناسبات الخاصة، لجان الشركات وبرامج بناء الفريق. المسار، التواريخ والميزانية قابلة للتخصيص بالكامل.',
      ctaFr: 'Demander un devis sur-mesure',
      ctaAr: 'اطلب عرض سعر خاص',
    },
    whyChooseUs: {
      eyebrowFr: 'L’excellence du voyage organisé',
      eyebrowAr: 'التميّز في تنظيم الرحلات',
      titleFr: 'Pourquoi Choisir Smart Orga pour votre Aventure ?',
      titleAr: 'لماذا تختار سمارت أورغا لمغامرتك القادمة؟',
      subtitleFr:
        'Depuis plus de 5 ans, nous sélectionnons les meilleurs itinéraires pour vous offrir une expérience marocaine authentique et sereine.',
      subtitleAr:
        'منذ أكثر من 5 سنوات، نختار بعناية أفضل المسارات لنمنحكم تجربة مغربية أصيلة ومنظمة بكل احترافية.',
      items: [
        {
          id: 'why-1',
          icon: 'bus',
          titleFr: 'Transport Touristique Confort',
          titleAr: 'نقل سياحي مريح وآمن',
          descriptionFr:
            'Minibus et autocars récents tout confort, climatisés avec chauffeurs professionnels chevronnés.',
          descriptionAr:
            'حافلات وميني باص سياحية حديثة ومكيفة مع سائقين محترفين ذوي خبرة عالية.',
        },
        {
          id: 'why-2',
          icon: 'hotel',
          titleFr: 'Hôtels & Bivouacs Contrôlés',
          titleAr: 'فنادق ومخيمات مختارة بعناية',
          descriptionFr:
            'Chambres privatisées, bivouacs supérieurs dans le désert avec sanitaires et eau chaude garantie.',
          descriptionAr:
            'غرف مريحة ومخيمات صحراوية عالية الجودة مجهزة بكافة وسائل الراحة والنظافة.',
        },
        {
          id: 'why-3',
          icon: 'users',
          titleFr: 'Ambiance de Groupe Conviviale',
          titleAr: 'أجواء جماعية دافئة وودودة',
          descriptionFr:
            'Une communauté bienveillante de voyageurs où chacun se sent chez soi et noue des amitiés durables.',
          descriptionAr:
            'مجتمع مترابط من المسافرين حيث يشعر الجميع بالراحة ويكوّن صداقات جميلة تدوم.',
        },
        {
          id: 'why-4',
          icon: 'shield',
          titleFr: 'Tarifs 100% Transparents',
          titleAr: 'أسعار شفافة 100%',
          descriptionFr:
            'Tout ce qui est inclus est clairement listé à l’avance. Zéro mauvaise surprise ou frais cachés sur place.',
          descriptionAr:
            'كل ما يشمله البرنامج موضح مسبقاً بدقة. بدون أي مصاريف مخفية أو مفاجآت.',
        },
        {
          id: 'why-5',
          icon: 'heart',
          titleFr: 'Guides & Accompagnateurs Locaux',
          titleAr: 'مرشدون ومرافقون محليون',
          descriptionFr:
            'Des passionnés natifs des régions visitées pour vous faire découvrir les secrets et légendes du Maroc.',
          descriptionAr:
            'شغوفون من أبناء المناطق المزورة لاكتشاف أسرار وثقافة وجمال كل وجهة مغربية.',
        },
        {
          id: 'why-6',
          icon: 'phone',
          titleFr: 'Support WhatsApp 7j/7',
          titleAr: 'دعم واتساب 7 أيام في الأسبوع',
          descriptionFr:
            'Une équipe réactive à votre écoute pour préparer vos bagages, vérifier vos horaires et vous assister.',
          descriptionAr:
            'فريق سريع الاستجابة رهن إشارتكم لمساعدتكم قبل وأثناء وبعد الرحلة.',
        },
      ],
    },
    pillars: {
      titleFr: 'Nos 4 Piliers Fondamentaux',
      titleAr: 'ركائزنا الأربع الأساسية',
      items: [
        {
          id: 'pillar-1',
          icon: 'compass',
          titleFr: 'Authenticité & Racines',
          titleAr: 'الأصالة والجذور',
          descriptionFr:
            'Des rencontres vraies chez l’habitant, des nuits sous tentes nomades et des repas traditionnels cuisinés avec amour.',
          descriptionAr:
            'لقاءات حقيقية مع السكان المحليين، ليالٍ تحت الخيام الصحراوية وأطباق تقليدية أصيلة.',
        },
        {
          id: 'pillar-2',
          icon: 'shield',
          titleFr: 'Sécurité & Confort Absolu',
          titleAr: 'الأمان والراحة التامة',
          descriptionFr:
            'Véhicules touristiques récents et climatisés, chauffeurs professionnels et assurances complètes.',
          descriptionAr:
            'مركبات سياحية حديثة ومكيفة، سائقون محترفون وتنظيم يضع سلامتكم أولاً.',
        },
        {
          id: 'pillar-3',
          icon: 'heart',
          titleFr: 'Esprit de Groupe & Bienveillance',
          titleAr: 'روح المجموعة والودّ',
          descriptionFr:
            'Que vous voyagiez seul(e), en couple ou entre amis, vous êtes immédiatement intégré(e) à une grande famille.',
          descriptionAr:
            'سواء كنت تسافر بمفردك أو مع أصدقائك أو شريكك، ستشعر فوراً بأنك جزء من عائلة كبيرة.',
        },
        {
          id: 'pillar-4',
          icon: 'leaf',
          titleFr: 'Écotourisme Responsable',
          titleAr: 'السياحة البيئية المسؤولة',
          descriptionFr:
            'Soutien direct aux coopératives féminines, aux muletiers locaux et respect strict des écosystèmes fragiles.',
          descriptionAr:
            'دعم مباشر للتعاونيات المحلية واحترام تام للطبيعة والبيئة في كل الوجهات.',
        },
      ],
    },
  };

  const categories: TripCategory[] = [
    { id: 'cat-1', slug: 'nature-randonnee', nameFr: 'Nature & Randonnée', nameAr: 'الطبيعة والمشي الجبلي', icon: 'trees', sortOrder: 1, isVisible: true },
    { id: 'cat-2', slug: 'desert-aventure', nameFr: 'Désert & Aventure', nameAr: 'الصحراء والمغامرة', icon: 'sun', sortOrder: 2, isVisible: true },
    { id: 'cat-3', slug: 'plage-detente', nameFr: 'Plage & Détente', nameAr: 'الشاطئ والاستجمام', icon: 'waves', sortOrder: 3, isVisible: true },
    { id: 'cat-4', slug: 'montagne-trekking', nameFr: 'Montagne & Trekking', nameAr: 'الجبال والرحلات الجبلية', icon: 'mountain', sortOrder: 4, isVisible: true },
    { id: 'cat-5', slug: 'camping-bivouac', nameFr: 'Camping & Bivouac', nameAr: 'التخييم والمبيت الصحراوي', icon: 'tent', sortOrder: 5, isVisible: true },
    { id: 'cat-6', slug: 'culture-patrimoine', nameFr: 'Culture & Patrimoine', nameAr: 'الثقافة والتراث', icon: 'landmark', sortOrder: 6, isVisible: true },
  ];

  const destinations: Destination[] = [
    {
      id: 'dest-1',
      slug: 'ouzoud-marrakech-beni-mellal',
      regionKey: 'atlas',
      nameFr: 'Ouzoud, Marrakech & Bin El Ouidane',
      nameAr: 'أوزود، مراكش وبين الويدان',
      descriptionFr: 'Cascades spectaculaires, lac émeraude de Bin El Ouidane et effervescence de Marrakech.',
      descriptionAr: 'شلالات أوزود الساحرة وبحيرة بين الويدان الزمردية وسحر مدينة مراكش.',
      coverImageUrl: IMG_OUZOUD,
      isPublished: true,
      sortOrder: 1,
    },
    {
      id: 'dest-2',
      slug: 'imlil-marrakech-agafay',
      regionKey: 'atlas',
      nameFr: 'Imlil, Agafay & Marrakech',
      nameAr: 'إمليل، أكفاي ومراكش',
      descriptionFr: 'Vallées verdoyantes du Haut Atlas, désert minéral d’Agafay et palmeraie de Marrakech.',
      descriptionAr: 'وديان الأطلس الكبير الخضراء وصحراء أكفاي الصخرية ونخيل مراكش.',
      coverImageUrl: IMG_IMLIL,
      isPublished: true,
      sortOrder: 2,
    },
    {
      id: 'dest-3',
      slug: 'merzouga-sahara',
      regionKey: 'desert',
      nameFr: 'Merzouga, Erfoud & Rissani',
      nameAr: 'مرزوكة، أرفود والريصاني',
      descriptionFr: 'Les dunes dorées de l’Erg Chebbi, nuit sous les étoiles et excursions en 4x4.',
      descriptionAr: 'كثبان عرق الشبي الذهبية، ليالي تحت النجوم وجولات بسيارات الدفع الرباعي.',
      coverImageUrl: IMG_MERZOUGA,
      isPublished: true,
      sortOrder: 3,
    },
    {
      id: 'dest-4',
      slug: 'ouarzazate-merzouga',
      regionKey: 'desert',
      nameFr: 'Ouarzazate, Toudgha & Merzouga',
      nameAr: 'ورزازات، تودغى ومرزوكة',
      descriptionFr: 'La route des mille kasbahs : Aït Ben Haddou, Gorges de Toudgha, Tinghir et Sahara.',
      descriptionAr: 'طريق الألف قصبة: آيت بن حدو، مضايق تودغى، تنغير وصحراء مرزوكة.',
      coverImageUrl: IMG_OUARZAZATE,
      isPublished: true,
      sortOrder: 4,
    },
    {
      id: 'dest-5',
      slug: 'dakhla',
      regionKey: 'south',
      nameFr: 'Dakhla & La Dune Blanche',
      nameAr: 'الداخلة والكثيب الأبيض',
      descriptionFr: 'Lagune turquoise atlantique, Dune Blanche et atmosphère unique du grand Sud marocain.',
      descriptionAr: 'بحيرة الداخلة الفيروزية والكثيب الأبيض وأجواء الجنوب المغربي الساحر.',
      coverImageUrl: IMG_DAKHLA,
      isPublished: true,
      sortOrder: 5,
    },
    {
      id: 'dest-6',
      slug: 'nord-maroc-chefchaouen-belyounech',
      regionKey: 'north',
      nameFr: 'Tanger, Belyounech & Chefchaouen',
      nameAr: 'طنجة، بليونش وشفشاون',
      descriptionFr: 'La Perle Bleue du Rif, les cascades d’Akchour et les eaux cristallines de Belyounech.',
      descriptionAr: 'الجوهرة الزرقاء شفشاون، شلالات أقشور والمياه الصافية لبليونش وطنجة.',
      coverImageUrl: IMG_CHEFCHAOUEN,
      isPublished: true,
      sortOrder: 6,
    },
  ];

  const trips: Trip[] = [
    {
      id: 'trip-1',
      slug: 'voyage-ouzoud-marrakech-beni-mellal',
      categorySlug: 'montagne-trekking',
      destinationSlug: 'ouzoud-marrakech-beni-mellal',
      regionKey: 'atlas',
      status: 'published',
      isFeatured: false,
      isPopular: true,
      titleFr: 'Voyage de Ouzoud, Marrakech et Béni Mellal – 3 jours de nature, détente et découverte',
      titleAr: 'رحلة أوزود، مراكش وبني ملال — 3 أيام من الطبيعة والاسترخاء والاكتشاف',
      locationLabelFr: 'Marrakech · Ouzoud · Béni Mellal · Bin El Ouidane',
      locationLabelAr: 'مراكش · أوزود · بني ملال · بين الويدان',
      shortDescriptionFr:
        'Un week-end complet entre Marrakech by Night, les cascades d’Ouzoud et le lac turquoise de Bin El Ouidane.',
      shortDescriptionAr:
        'عطلة نهاية أسبوع متكاملة بين مراكش ليلاً وشلالات أوزود وبحيرة بين الويدان الساحرة.',
      fullDescriptionFr:
        'Évadez-vous le temps d’un week-end organisé de 3 jours et 2 nuits au cœur du Moyen et Haut Atlas. Ce circuit clé en main combine la découverte des célèbres cascades d’Ouzoud avec balade en barque traditionnelle, les paysages apaisants du lac de Bin El Ouidane et une soirée animée à Marrakech autour de Jamaâ El Fna.',
      fullDescriptionAr:
        'استمتع بعطلة منظمة لمدة 3 أيام وليلتين في قلب الأطلس. يجمع هذا البرنامج المتكامل بين استكشاف شلالات أوزود الشهيرة مع جولة بالقارب التقليدي، والمناظر الخلابة لبحيرة بين الويدان، وأمسية مميزة في ساحة جامع الفنا بمراكش.',
      durationFr: '3 jours / 2 nuits',
      durationAr: '3 أيام / ليلتان',
      departureFrequencyFr: 'Chaque vendredi',
      departureFrequencyAr: 'كل يوم جمعة',
      upcomingDates: ['Vendredi prochain', 'Vendredi suivant', 'Départ fin de mois'],
      departureCities: ['Rabat', 'Mohammedia', 'Casablanca'],
      meetingPointsFr: 'Rabat (Gare Rabat Ville) · Mohammedia (Station Shell) · Casablanca (Gare Casa Voyageurs)',
      meetingPointsAr: 'الرباط (محطة الرباط المدينة) · المحمدية · الدار البيضاء (محطة المسافرين)',
      groupSizeLabelFr: '1 à 48 personnes',
      groupSizeLabelAr: 'من 1 إلى 48 شخصاً',
      maxCapacity: 48,
      startingPrice: 650,
      previousPrice: 750,
      currency: 'MAD',
      highlightsFr: [
        'Marrakech by Night & Jamaâ El Fna',
        'Cascades d’Ouzoud & balade en barque',
        'Lac de Bin El Ouidane & paysages naturels',
      ],
      highlightsAr: [
        'مراكش ليلاً وساحة جامع الفنا',
        'شلالات أوزود وجولة بالقارب التقليدي',
        'بحيرة بين الويدان والمناظر الطبيعية الخلابة',
      ],
      inclusionsFr: [
        'Transport touristique climatisé aller-retour',
        'Hébergement confortable (2 nuits)',
        'Petits déjeuners selon programme',
        'Accompagnement et animation Smart Orga durant tout le séjour',
      ],
      inclusionsAr: [
        'النقل السياحي المكيف ذهاباً وإياباً',
        'إقامة مريحة لمدة ليلتين',
        'وجبات الإفطار حسب البرنامج',
        'المرافقة والتنشيط طوال الرحلة مع فريق سمارت أورغا',
      ],
      exclusionsFr: [
        'Déjeuners et dîners libres',
        'Activités optionnelles (balade en barque, radeau)',
        'Dépenses personnelles',
      ],
      exclusionsAr: [
        'وجبات الغداء والعشاء الحرة',
        'الأنشطة الاختيارية (جولة القارب)',
        'المصاريف الشخصية',
      ],
      itinerary: [
        {
          dayNumber: 1,
          titleFr: 'Départ & Soirée Marrakech by Night',
          titleAr: 'الانطلاق وأمسية مراكش ليلاً',
          descriptionFr:
            'Départ en soirée depuis Rabat, Mohammedia et Casablanca en autocar touristique climatisé. Arrivée et installation, temps libre pour découvrir l’ambiance de Jamaâ El Fna.',
          descriptionAr:
            'الانطلاق مساءً من الرباط والمحمدية والدار البيضاء في حافلة سياحية مكيفة. الوصول والاستقرار ثم جولة مسائية في ساحة جامع الفنا.',
        },
        {
          dayNumber: 2,
          titleFr: 'Cascades d’Ouzoud & Randonnée panoramique',
          titleAr: 'شلالات أوزود وجولة بانورامية',
          descriptionFr:
            'Petit-déjeuner puis route vers les majestueuses Cascades d’Ouzoud. Descente guidée au pied des chutes, rencontre avec les macaques de Barbarie, balade en barque optionnelle et déjeuner vue cascades.',
          descriptionAr:
            'وجبة الإفطار ثم التوجه إلى شلالات أوزود. جولة مشي للاستمتاع بإطلالة الشلالات وإمكانية ركوب القارب التقليدي وتناول الغداء.',
        },
        {
          dayNumber: 3,
          titleFr: 'Béni Mellal, Aïn Asserdoune & Lac Bin El Ouidane',
          titleAr: 'بني ملال، عين أسردون وبحيرة بين الويدان',
          descriptionFr:
            'Découverte du lac émeraude de Bin El Ouidane, pause photos panoramiques et visite de la source Aïn Asserdoune à Béni Mellal avant le retour en fin d’après-midi.',
          descriptionAr:
            'استكشاف بحيرة بين الويدان الساحرة، التوقف لالتقاط الصور التذكارية وزيارة عين أسردون ببني ملال قبل العودة مساءً.',
        },
      ],
      pricingOptions: [
        {
          id: 'ouzoud-standard',
          labelFr: 'Formule Standard — Transport & Hébergement',
          labelAr: 'الباقة الأساسية — النقل والإقامة',
          descriptionFr: 'Transport touristique climatisé, 2 nuits, petits déjeuners et accompagnement.',
          descriptionAr: 'نقل سياحي مكيف، ليلتان مع الإفطار ومرافقة الفريق.',
          price: 650,
          previousPrice: 750,
          isDefault: true,
        },
      ],
      accommodationFr: 'Hôtel et auberge sélectionnés en chambres doubles ou triples confortables avec sanitaires privés.',
      accommodationAr: 'فندق ونُزل مختاران بعناية في غرف ثنائية أو ثلاثية مريحة.',
      transportFr: 'Autocar ou minibus touristique récent, climatisé et agréé avec chauffeur professionnel.',
      transportAr: 'حافلة سياحية حديثة ومكيفة مع سائق محترف.',
      cancellationPolicyFr:
        'Annulation gratuite ou report selon les délais communiqués lors de la confirmation. Contactez notre équipe au moins 72h avant le départ pour toute modification.',
      cancellationPolicyAr:
        'إمكانية التعديل أو التأجيل وفق الشروط المحددة عند تأكيد الحجز. يرجى التواصل مع فريقنا قبل 72 ساعة على الأقل من موعد الانطلاق.',
      importantInfoFr:
        'Prévoir des chaussures de marche confortables, une veste légère pour la soirée et votre pièce d’identité nationale (CIN) ou passeport.',
      importantInfoAr:
        'يُنصح بإحضار حذاء مريح للمشي، سترة خفيفة للمساء وبطاقة التعريف الوطنية أو جواز السفر.',
      specialOfferFr: 'Tarif promotionnel : -100 MAD par personne',
      specialOfferAr: 'عرض خاص: تخفيض 100 درهم للشخص',
      coverImageUrl: IMG_OUZOUD,
      thumbnailUrl: IMG_OUZOUD,
      gallery: [
        { id: 'g-ouz-1', url: IMG_OUZOUD, thumbnailUrl: IMG_OUZOUD, altFr: 'Cascades d’Ouzoud au Maroc', altAr: 'شلالات أوزود بالمغرب' },
        { id: 'g-ouz-2', url: IMG_IMLIL, thumbnailUrl: IMG_IMLIL, altFr: 'Paysages de l’Atlas', altAr: 'مناظر جبال الأطلس' },
      ],
      whatsappSlot: 'secondary',
      seoTitleFr: 'Voyage Ouzoud, Marrakech & Béni Mellal (3 jours) — Smart Orga',
      seoTitleAr: 'رحلة أوزود ومراكش وبني ملال (3 أيام) — سمارت أورغا',
      seoDescriptionFr: 'Réservez votre voyage organisé de 3 jours aux Cascades d’Ouzoud, Bin El Ouidane et Marrakech dès 650 MAD au départ de Casablanca et Rabat.',
      seoDescriptionAr: 'احجز رحلتك المنظمة لمدة 3 أيام إلى شلالات أوزود وبين الويدان ومراكش ابتداءً من 650 درهم.',
      viewCount: 342,
      sortOrder: 1,
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      id: 'trip-2',
      slug: 'excursion-marrakech-imlil-agafay',
      categorySlug: 'montagne-trekking',
      destinationSlug: 'imlil-marrakech-agafay',
      regionKey: 'atlas',
      status: 'published',
      isFeatured: true,
      isPopular: true,
      titleFr: 'Excursion Magique : Marrakech & Imlil – Agafay / Dar El Fallah / Palmeraie',
      titleAr: 'رحلة ساحرة: مراكش وإمليل — صحراء أكفاي، دار الفلاح والنخيل',
      locationLabelFr: 'Marrakech · Imlil · Agafay · Palmeraie · Dar El Fallah',
      locationLabelAr: 'مراكش · إمليل · أكفاي · النخيل · دار الفلاح',
      shortDescriptionFr:
        'Entre randonnée au cœur d’Imlil, soirée magique sous les étoiles à Agafay et charme de Marrakech.',
      shortDescriptionAr:
        'بين جولة مشي في قلب إمليل، وأمسية ساحرة تحت النجوم في أكفاي وسحر مدينة مراكش.',
      fullDescriptionFr:
        'Préparez-vous pour une aventure unique entre les montagnes verdoyantes d’Imlil, le désert minéral d’Agafay et le charme intemporel de Marrakech. Ce séjour de 3 jours et 2 nuits inclut 1 nuit à l’hôtel et 1 nuit en auberge, 2 petits déjeuners, le transport touristique et l’accompagnement de notre équipe.',
      fullDescriptionAr:
        'استعد لمغامرة استثنائية تجمع بين جبال إمليل الخضراء وصحراء أكفاي الصخرية وسحر مدينة مراكش. يشمل هذا البرنامج ليلة في الفندق وليلة في نُزل تقليدي مع وجبتي إفطار والنقل السياحي ومرافقة الفريق.',
      durationFr: '3 jours / 2 nuits',
      durationAr: '3 أيام / ليلتان',
      departureFrequencyFr: 'Chaque vendredi',
      departureFrequencyAr: 'كل يوم جمعة',
      upcomingDates: ['Vendredi prochain', 'Vendredi suivant', 'Départ week-end prolongé'],
      departureCities: ['Casablanca', 'Rabat'],
      meetingPointsFr: 'Rabat (Gare Rabat Ville) · Casablanca (Casa Voyageurs)',
      meetingPointsAr: 'الرباط (محطة الرباط المدينة) · الدار البيضاء (محطة المسافرين)',
      groupSizeLabelFr: '1 à 45 personnes',
      groupSizeLabelAr: 'من 1 إلى 45 شخصاً',
      maxCapacity: 45,
      startingPrice: 900,
      previousPrice: 1100,
      currency: 'MAD',
      highlightsFr: [
        'Randonnée guidée au cœur d’Imlil',
        'Soirée magique sous les étoiles à Agafay',
        'Vol en montgolfière au lever du soleil (option)',
      ],
      highlightsAr: [
        'جولة مشي مؤطرة في قلب جبال إمليل',
        'أمسية ساحرة تحت النجوم في صحراء أكفاي',
        'تجربة المنطاد عند شروق الشمس (اختياري)',
      ],
      inclusionsFr: [
        'Transport touristique climatisé',
        '1 Nuit à l’Hôtel + 1 Nuit à l’Auberge',
        '2 Petits déjeuners',
        'Accompagnement & animation Smart Orga',
      ],
      inclusionsAr: [
        'النقل السياحي المكيف',
        'ليلة في الفندق + ليلة في النُزل',
        'وجبتا إفطار',
        'المرافقة والتنشيط طوال الرحلة',
      ],
      exclusionsFr: [
        'Quad, balade à dos de dromadaire et vol en montgolfière (en option)',
        'Déjeuners et boissons personnelles',
      ],
      exclusionsAr: [
        'ركوب الكواد والجمال والمنطاد (أنشطة اختيارية)',
        'وجبات الغداء والمشروبات الشخصية',
      ],
      itinerary: [
        {
          dayNumber: 1,
          titleFr: 'Départ & Installation à Marrakech',
          titleAr: 'الانطلاق والوصول إلى مراكش',
          descriptionFr:
            'Départ de Rabat et Casablanca. Arrivée à Marrakech, installation à l’hôtel et première soirée conviviale.',
          descriptionAr:
            'الانطلاق من الرباط والدار البيضاء، الوصول إلى مراكش والاستقرار في الفندق مع أمسية تعارفية.',
        },
        {
          dayNumber: 2,
          titleFr: 'Vallée d’Imlil, Dar El Fallah & Désert d’Agafay',
          titleAr: 'وادي إمليل وصحراء أكفاي',
          descriptionFr:
            'Excursion vers Imlil au pied du Toubkal, randonnée panoramique entre villages berbères et cascades, puis cap vers le désert d’Agafay pour le coucher du soleil et une soirée animée sous les étoiles.',
          descriptionAr:
            'رحلة إلى إمليل وجولة مشي وسط القرى الأمازيغية، ثم التوجه إلى صحراء أكفاي لمشاهدة الغروب والاستمتاع بسهرة مميزة تحت النجوم.',
        },
        {
          dayNumber: 3,
          titleFr: 'Palmeraie de Marrakech & Retour',
          titleAr: 'نخيل مراكش والعودة',
          descriptionFr:
            'Matinée libre ou activités optionnelles (montgolfière, quad dans la Palmeraie), déjeuner convivial puis retour vers Casablanca et Rabat.',
          descriptionAr:
            'صباح حر أو أنشطة اختيارية في النخيل، ثم العودة مساءً إلى الدار البيضاء والرباط.',
        },
      ],
      pricingOptions: [
        {
          id: 'imlil-standard',
          labelFr: 'Formule Complète (Hôtel + Auberge)',
          labelAr: 'الباقة الكاملة (فندق + نُزل)',
          descriptionFr: 'Transport touristique, 1 nuit hôtel, 1 nuit auberge, 2 petits déjeuners et accompagnement.',
          descriptionAr: 'النقل السياحي، ليلة بالفندق، ليلة بالنُزل، وجبتا إفطار ومرافقة.',
          price: 900,
          previousPrice: 1100,
          isDefault: true,
        },
      ],
      accommodationFr: '1 nuit à l’hôtel à Marrakech et 1 nuit en auberge de charme en montagne.',
      accommodationAr: 'ليلة في فندق بمراكش وليلة في نُزل جبلي ساحر.',
      transportFr: 'Transport touristique climatisé grand confort avec chauffeur expérimenté.',
      transportAr: 'نقل سياحي حديث ومكيف مع سائق محترف.',
      cancellationPolicyFr:
        'Modification ou report possible en contactant notre équipe au moins 72 heures avant le départ.',
      cancellationPolicyAr:
        'يمكن تعديل أو تأجيل الحجز بالتواصل مع فريقنا قبل 72 ساعة على الأقل من موعد الانطلاق.',
      importantInfoFr:
        'Tenue sportive recommandée pour Imlil et vêtements chauds pour la soirée en plein air à Agafay.',
      importantInfoAr:
        'يُنصح بملابس رياضية مريحة لجولة إمليل وملابس دافئة لأمسية أكفاي.',
      specialOfferFr: 'Économisez 200 MAD sur les départs de la saison',
      specialOfferAr: 'وفر 200 درهم على رحلات هذا الموسم',
      coverImageUrl: IMG_IMLIL,
      thumbnailUrl: IMG_IMLIL,
      gallery: [
        { id: 'g-iml-1', url: IMG_IMLIL, thumbnailUrl: IMG_IMLIL, altFr: 'Vallée d’Imlil dans le Haut Atlas', altAr: 'وادي إمليل في الأطلس الكبير' },
        { id: 'g-iml-2', url: IMG_OUARZAZATE, thumbnailUrl: IMG_OUARZAZATE, altFr: 'Architecture traditionnelle du Sud', altAr: 'العمارة التقليدية المغربية' },
      ],
      whatsappSlot: 'primary',
      seoTitleFr: 'Excursion Marrakech, Imlil & Agafay (3 jours / 2 nuits) — Smart Orga',
      seoTitleAr: 'رحلة مراكش وإمليل وأكفاي (3 أيام / ليلتان) — سمارت أورغا',
      seoDescriptionFr: 'Séjour organisé à Imlil, Agafay et Marrakech dès 900 MAD avec transport touristique, 2 nuits et accompagnement Smart Orga.',
      seoDescriptionAr: 'رحلة منظمة إلى إمليل وأكفاي ومراكش ابتداءً من 900 درهم شاملة النقل والإقامة والمرافقة.',
      viewCount: 518,
      sortOrder: 2,
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      id: 'trip-3',
      slug: 'voyage-merzouga-desert-aventure',
      categorySlug: 'desert-aventure',
      destinationSlug: 'merzouga-sahara',
      regionKey: 'desert',
      status: 'published',
      isFeatured: true,
      isPopular: true,
      titleFr: 'Voyage de rêve à Merzouga : Luxe, aventure et magie du désert',
      titleAr: 'رحلة الأحلام إلى مرزوكة: فخامة ومغامرة وسحر الصحراء',
      locationLabelFr: 'Merzouga · Rissani · Arfoud · Aïn El Ati',
      locationLabelAr: 'مرزوكة · الريصاني · أرفود · عين العاطي',
      shortDescriptionFr:
        'Coucher de soleil sur les dunes dorées de l’Erg Chebbi, safari 4×4 et balade en dromadaire.',
      shortDescriptionAr:
        'غروب الشمس فوق الكثبان الذهبية، سفاري بسيارات الدفع الرباعي وركوب الجمال في قلب مرزوكة.',
      fullDescriptionFr:
        'Vivez la magie absolue du Sahara marocain avec notre séjour organisé à Merzouga, Arfoud et Rissani. Profitez d’un hébergement confortable, d’une excursion en 4×4 à travers les dunes, d’une méharée en dromadaire au coucher du soleil et d’une ambiance inoubliable autour du feu de camp.',
      fullDescriptionAr:
        'عش سحر الصحراء المغربية في رحلة منظمة إلى مرزوكة وأرفود والريصاني. استمتع بإقامة مريحة، جولة سفاري 4×4 وسط الكثبان، ركوب الجمال عند الغروب وسهرة صحراوية لا تُنسى.',
      durationFr: '3 jours / 1 nuit',
      durationAr: '3 أيام / ليلة واحدة',
      departureFrequencyFr: 'Chaque vendredi',
      departureFrequencyAr: 'كل يوم جمعة',
      upcomingDates: ['Vendredi prochain', 'Vendredi suivant'],
      departureCities: ['Casablanca', 'Rabat'],
      meetingPointsFr: 'Casablanca (Casa Voyageurs) · Rabat (Rabat Ville)',
      meetingPointsAr: 'الدار البيضاء (محطة المسافرين) · الرباط (محطة الرباط المدينة)',
      groupSizeLabelFr: '1 à 45 personnes',
      groupSizeLabelAr: 'من 1 إلى 45 شخصاً',
      maxCapacity: 45,
      startingPrice: 990,
      previousPrice: 1300,
      currency: 'MAD',
      highlightsFr: [
        'Coucher de soleil sur les dunes dorées',
        'Excursion en 4×4 dans le désert',
        'Aventure en dromadaire au cœur de Merzouga',
      ],
      highlightsAr: [
        'غروب الشمس فوق الكثبان الذهبية',
        'جولة سفاري 4×4 في قلب الصحراء',
        'مغامرة ركوب الجمال في مرزوكة',
      ],
      inclusionsFr: [
        'Transport touristique climatisé',
        'Hébergement à l’hôtel / bivouac selon formule choisie',
        'Petits déjeuners et dîner saharien selon programme',
        'Accompagnement et encadrement Smart Orga',
      ],
      inclusionsAr: [
        'النقل السياحي المكيف',
        'الإقامة في الفندق أو المخيم حسب الباقة المختارة',
        'وجبات الإفطار والعشاء الصحراوي حسب البرنامج',
        'مرافقة وتأطير فريق سمارت أورغا',
      ],
      exclusionsFr: [
        'Activités optionnelles (quad, buggy, sandboard)',
        'Déjeuners en cours de route et dépenses personnelles',
      ],
      exclusionsAr: [
        'الأنشطة الاختيارية (الكواد والتزحلق على الرمال)',
        'وجبات الغداء في الطريق والمصاريف الشخصية',
      ],
      itinerary: [
        {
          dayNumber: 1,
          titleFr: 'Départ vers le Tafilalet & Merzouga',
          titleAr: 'الانطلاق نحو تافيلالت ومرزوكة',
          descriptionFr:
            'Départ en soirée vers Errachidia et la vallée du Ziz avec pauses confort tout au long du trajet.',
          descriptionAr:
            'الانطلاق مساءً نحو الرشيدية ووادي زيز مع وقفات استراحة مريحة طوال الطريق.',
        },
        {
          dayNumber: 2,
          titleFr: 'Erfoud, Rissani & Dunes de Merzouga',
          titleAr: 'أرفود، الريصاني وكثبان مرزوكة',
          descriptionFr:
            'Arrivée dans le Tafilalet, visite d’Erfoud et Rissani, installation et détente, puis départ pour admirer le coucher du soleil sur les dunes de l’Erg Chebbi suivi d’une soirée conviviale.',
          descriptionAr:
            'الوصول إلى تافيلالت، زيارة أرفود والريصاني، الاستقرار ثم الاستمتاع بغروب الشمس فوق كثبان مرزوكة وسهرة جماعية.',
        },
        {
          dayNumber: 3,
          titleFr: 'Lever du soleil, Aïn El Ati & Retour',
          titleAr: 'شروق الشمس وعين العاطي والعودة',
          descriptionFr:
            'Lever du soleil sur le désert, petit-déjeuner, arrêt photos à Aïn El Ati et retour vers Rabat et Casablanca.',
          descriptionAr:
            'مشاهدة شروق الشمس، وجبة الإفطار، توقف للصور في عين العاطي ثم العودة إلى الرباط والدار البيضاء.',
        },
      ],
      pricingOptions: [
        {
          id: 'merzouga-bus',
          labelFr: 'Formule Bus Confort (3 jours / 1 nuit)',
          labelAr: 'باقة الحافلة المريحة (3 أيام / ليلة)',
          descriptionFr: 'Transport touristique, hébergement hôtel/bivouac, repas inclus au programme et encadrement.',
          descriptionAr: 'نقل سياحي مريح، إقامة مع الوجبات المحددة ومرافقة الفريق.',
          price: 990,
          previousPrice: 1300,
          isDefault: true,
        },
        {
          id: 'merzouga-avion',
          labelFr: 'Formule Vol Aller-Retour + Transfert + Hôtel 4★',
          labelAr: 'باقة الطائرة ذهاباً وإياباً + فندق 4 نجوم',
          descriptionFr: 'Vol aller-retour, transfert touristique, 1 nuit hôtel 4★, 2 petits déjeuners + déjeuner + dîner.',
          descriptionAr: 'تذكرة الطائرة ذهاباً وإياباً، النقل السياحي، إقامة بفندق 4 نجوم مع الوجبات.',
          price: 2290,
          previousPrice: 2590,
          isDefault: false,
        },
      ],
      accommodationFr: 'Hôtel sélectionné avec piscine face aux dunes ou bivouac supérieur équipé.',
      accommodationAr: 'فندق مختار بمسبح مقابل الكثبان أو مخيم صحراوي مجهز بالكامل.',
      transportFr: 'Autocar touristique climatisé ou option vol Royal Air Maroc + transfert privé.',
      transportAr: 'حافلة سياحية مكيفة أو خيار الرحلة الجوية مع النقل المحلي.',
      cancellationPolicyFr:
        'Les conditions d’annulation dépendent de la formule choisie (bus ou vol). Détails confirmés par notre équipe lors de la réservation.',
      cancellationPolicyAr:
        'تعتمد شروط الإلغاء على الباقة المختارة (الحافلة أو الطائرة) ويتم تأكيدها مع فريقنا عند الحجز.',
      importantInfoFr:
        'Emportez un chèche ou foulard, lunettes de soleil, crème solaire et vêtements chauds pour la nuit dans le désert.',
      importantInfoAr:
        'يُرجى إحضار وشاح صحراوي، نظارات شمسية، واقٍ من الشمس وملابس دافئة لليالي الصحراء.',
      specialOfferFr: 'Offre Spéciale Sahara : -310 MAD en formule bus',
      specialOfferAr: 'عرض الصحراء الخاص: تخفيض 310 دراهم',
      coverImageUrl: IMG_MERZOUGA,
      thumbnailUrl: IMG_MERZOUGA,
      gallery: [
        { id: 'g-mer-1', url: IMG_MERZOUGA, thumbnailUrl: IMG_MERZOUGA, altFr: 'Dunes de Merzouga au coucher du soleil', altAr: 'كثبان مرزوكة عند الغروب' },
        { id: 'g-mer-2', url: IMG_OUARZAZATE, thumbnailUrl: IMG_OUARZAZATE, altFr: 'Route du Sud marocain', altAr: 'طريق الجنوب المغربي' },
      ],
      whatsappSlot: 'primary',
      seoTitleFr: 'Voyage Merzouga & Sahara (3 jours) — Smart Orga',
      seoTitleAr: 'رحلة مرزوكة والصحراء (3 أيام) — سمارت أورغا',
      seoDescriptionFr: 'Découvrez les dunes de Merzouga dès 990 MAD avec Smart Orga : safari 4x4, dromadaire, soirée désert et départ de Casablanca et Rabat.',
      seoDescriptionAr: 'اكتشف كثبان مرزوكة ابتداءً من 990 درهم مع سمارت أورغا: سفاري 4x4 وركوب الجمال وسهرة صحراوية.',
      viewCount: 625,
      sortOrder: 3,
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      id: 'trip-4',
      slug: 'aux-portes-du-desert-merzouga-ouarzazate',
      categorySlug: 'desert-aventure',
      destinationSlug: 'ouarzazate-merzouga',
      regionKey: 'desert',
      status: 'published',
      isFeatured: false,
      isPopular: true,
      titleFr: 'Aux Portes du Désert 4 Jours : Merzouga & Ouarzazate – Une aventure inoubliable',
      titleAr: 'على أبواب الصحراء 4 أيام: مرزوكة وورزازات — مغامرة لا تُنسى',
      locationLabelFr: 'Merzouga · Erfoud · Rissani · Gorges de Toudgha · Tinghir · Kalaat M’Gouna · Ouarzazate · Aït Ben Haddou',
      locationLabelAr: 'مرزوكة · أرفود · الريصاني · مضايق تودغى · تنغير · قلعة مكونة · ورزازات · آيت بن حدو',
      shortDescriptionFr:
        'Grand Trip du Sud en 4 jours avec 3 formules au choix : Bus/Bus, Bus Tout Compris ou Avion Aller / Retour Bus.',
      shortDescriptionAr:
        'الرحلة الكبرى للجنوب لمدة 4 أيام بثلاث باقات مرنة: حافلة، حافلة شاملة أو طائرة ذهاباً وحافلة إياباً.',
      fullDescriptionFr:
        'Le Grand Trip du Sud de Smart Orga vous emmène de Merzouga jusqu’à Ouarzazate en passant par Erfoud, Rissani, les Gorges de Toudgha, Tinghir, la Vallée des Roses à Kalaat M’Gouna, le Ksar d’Aït Ben Haddou et le col du Tizi N’Tichka. Choisissez parmi trois options flexibles selon votre confort et votre budget.',
      fullDescriptionAr:
        'الرحلة الكبرى للجنوب مع سمارت أورغا تأخذك من مرزوكة إلى ورزازات مروراً بأرفود والريصاني ومضايق تودغى وتنغير وقلعة مكونة وقصر آيت بن حدو وممر تيزي نتيشكا، مع ثلاث خيارات مرنة تناسب ميزانيتك.',
      durationFr: '4 jours / 2 nuits',
      durationAr: '4 أيام / ليلتان',
      departureFrequencyFr: 'Chaque jeudi',
      departureFrequencyAr: 'كل يوم خميس',
      upcomingDates: ['Jeudi prochain', 'Jeudi suivant'],
      departureCities: ['Rabat', 'Casablanca'],
      meetingPointsFr: 'Rabat (Gare Rabat Ville) · Casablanca (Casa Voyageurs)',
      meetingPointsAr: 'الرباط (محطة الرباط المدينة) · الدار البيضاء (محطة المسافرين)',
      groupSizeLabelFr: '1 à 45 personnes',
      groupSizeLabelAr: 'من 1 إلى 45 شخصاً',
      maxCapacity: 45,
      startingPrice: 1400,
      previousPrice: 1600,
      currency: 'MAD',
      highlightsFr: [
        'Dunes de Merzouga, Erfoud & Rissani',
        'Gorges de Toudgha, Tinghir & Kalaat M’Gouna',
        'Ouarzazate, Ksar Aït Ben Haddou & Tizi N’Tichka',
      ],
      highlightsAr: [
        'كثبان مرزوكة وأرفود والريصاني',
        'مضايق تودغى وتنغير وقلعة مكونة',
        'ورزازات وقصر آيت بن حدو وممر تيزي نتيشكا',
      ],
      inclusionsFr: [
        'Transport touristique climatisé (ou vol aller selon formule 3)',
        '2 nuits à l’hôtel (3 nuits sur la formule Avion)',
        '3 Petits déjeuners + 2 Dîners',
        'Accompagnement & animation durant tout le circuit',
      ],
      inclusionsAr: [
        'النقل السياحي المكيف (أو رحلة جوية ذهاباً حسب الباقة الثالثة)',
        'ليلتان في الفندق (3 ليالٍ في باقة الطائرة)',
        '3 وجبات إفطار + وجبتا عشاء',
        'مرافقة وتنشيط طوال المسار',
      ],
      exclusionsFr: [
        'Déjeuners et boissons hors programme',
        'Activités optionnelles (quad, 4×4 sur option de base)',
      ],
      exclusionsAr: [
        'وجبات الغداء والمشروبات غير المدرجة',
        'الأنشطة الاختيارية حسب الباقة',
      ],
      itinerary: [
        {
          dayNumber: 1,
          titleFr: 'Départ jeudi soir vers Errachidia & Merzouga',
          titleAr: 'الانطلاق مساء الخميس نحو الرشيدية ومرزوكة',
          descriptionFr:
            'Départ de Rabat et Casablanca. Trajet nocturne confortable vers les portes du Sahara.',
          descriptionAr:
            'الانطلاق من الرباط والدار البيضاء في رحلة ليلية مريحة نحو بوابة الصحراء.',
        },
        {
          dayNumber: 2,
          titleFr: 'Erfoud, Rissani & Expérience Merzouga',
          titleAr: 'أرفود، الريصاني وتجربة مرزوكة',
          descriptionFr:
            'Arrivée à Erfoud et Rissani, installation, coucher de soleil sur les dunes de Merzouga et dîner convivial.',
          descriptionAr:
            'الوصول إلى أرفود والريصاني، الاستقرار ومشاهدة غروب الشمس فوق كثبان مرزوكة مع وجبة عشاء جماعية.',
        },
        {
          dayNumber: 3,
          titleFr: 'Gorges de Toudgha, Tinghir & Vallée des Roses',
          titleAr: 'مضايق تودغى، تنغير وقلعة مكونة',
          descriptionFr:
            'Route spectaculaire vers les Gorges de Toudgha à Tinghir, pause à Kalaat M’Gouna et arrivée à Ouarzazate pour la deuxième nuit à l’hôtel.',
          descriptionAr:
            'التوجه نحو مضايق تودغى بتنغير وقلعة مكونة ثم الوصول إلى ورزازات للمبيت في الفندق.',
        },
        {
          dayNumber: 4,
          titleFr: 'Ouarzazate, Aït Ben Haddou, Tizi N’Tichka & Retour',
          titleAr: 'ورزازات، آيت بن حدو وتيزي نتيشكا والعودة',
          descriptionFr:
            'Visite du Ksar Aït Ben Haddou classé UNESCO, traversée panoramique du col de Tizi N’Tichka et retour vers Casablanca et Rabat.',
          descriptionAr:
            'زيارة قصر آيت بن حدو التراثي وعبور ممر تيزي نتيشكا البانورامي والعودة إلى الدار البيضاء والرباط.',
        },
      ],
      pricingOptions: [
        {
          id: 'grand-sud-bus',
          labelFr: 'Option 1 : Formule Bus / Bus',
          labelAr: 'الخيار 1: باقة الحافلة ذهاباً وإياباً',
          descriptionFr: 'Transport touristique aller-retour, 2 nuits à l’hôtel, 3 petits déjeuners + 2 dîners, accompagnement.',
          descriptionAr: 'نقل سياحي ذهاباً وإياباً، ليلتان بالفندق، 3 إفطارات وعشاءان ومرافقة.',
          price: 1400,
          previousPrice: 1600,
          isDefault: true,
        },
        {
          id: 'grand-sud-bus-all',
          labelFr: 'Option 2 : Formule Bus / Bus Tout Compris',
          labelAr: 'الخيار 2: باقة الحافلة شاملة الأنشطة',
          descriptionFr: 'Inclut la formule Bus/Bus + excursions et activités principales du programme.',
          descriptionAr: 'تشمل باقة الحافلة بالإضافة إلى الأنشطة والجولات الأساسية في البرنامج.',
          price: 1550,
          previousPrice: 1750,
          isDefault: false,
        },
        {
          id: 'grand-sud-avion-bus',
          labelFr: 'Option 3 : Départ Avion / Retour Bus Tout Compris (4j / 3 nuits)',
          labelAr: 'الخيار 3: ذهاب بالطائرة وعودة بالحافلة شامل (4 أيام / 3 ليالٍ)',
          descriptionFr: 'Départ via avion, 3 nuits d’hébergement, programme tout compris et retour en autocar touristique.',
          descriptionAr: 'الذهاب بالطائرة، إقامة 3 ليالٍ، برنامج شامل والعودة بالحافلة السياحية.',
          price: 2450,
          previousPrice: 2700,
          isDefault: false,
        },
      ],
      accommodationFr: '2 nuits en hôtels sélectionnés (3 nuits pour la formule départ Avion).',
      accommodationAr: 'ليلتان في فنادق مختارة (3 ليالٍ لباقة الذهاب بالطائرة).',
      transportFr: 'Autocar touristique grand confort ou combinaison Vol aller + Autocar retour.',
      transportAr: 'حافلة سياحية مريحة أو خيار الطائرة ذهاباً والحافلة إياباً.',
      cancellationPolicyFr:
        'Merci de confirmer votre choix de formule (1, 2 ou 3) dès l’inscription afin de garantir la disponibilité aérienne le cas échéant.',
      cancellationPolicyAr:
        'يرجى تأكيد اختيار الباقة (1 أو 2 أو 3) عند التسجيل لضمان توفر التذاكر والغرف.',
      importantInfoFr:
        'Départ chaque jeudi. Idéal pour découvrir en un seul voyage le Sahara et la route des Kasbahs.',
      importantInfoAr:
        'الانطلاق كل يوم خميس. برنامج مثالي لاكتشاف الصحراء وطريق القصبات في رحلة واحدة.',
      specialOfferFr: '3 formules flexibles à partir de 1400 MAD',
      specialOfferAr: '3 باقات مرنة ابتداءً من 1400 درهم',
      coverImageUrl: IMG_OUARZAZATE,
      thumbnailUrl: IMG_OUARZAZATE,
      gallery: [
        { id: 'g-oua-1', url: IMG_OUARZAZATE, thumbnailUrl: IMG_OUARZAZATE, altFr: 'Ksar Aït Ben Haddou à Ouarzazate', altAr: 'قصر آيت بن حدو بورزازات' },
        { id: 'g-oua-2', url: IMG_MERZOUGA, thumbnailUrl: IMG_MERZOUGA, altFr: 'Dunes de Merzouga', altAr: 'كثبان مرزوكة' },
      ],
      whatsappSlot: 'secondary',
      seoTitleFr: 'Circuit Merzouga & Ouarzazate 4 Jours — Smart Orga',
      seoTitleAr: 'رحلة مرزوكة وورزازات 4 أيام — سمارت أورغا',
      seoDescriptionFr: 'Grand Trip du Sud 4 jours à Merzouga, Gorges de Toudgha, Ouarzazate et Aït Ben Haddou dès 1400 MAD avec 3 options de voyage.',
      seoDescriptionAr: 'الرحلة الكبرى للجنوب لمدة 4 أيام إلى مرزوكة ومضايق تودغى وورزازات وآيت بن حدو ابتداءً من 1400 درهم.',
      viewCount: 410,
      sortOrder: 4,
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      id: 'trip-5',
      slug: 'dakhla-la-dune-blanche',
      categorySlug: 'desert-aventure',
      destinationSlug: 'dakhla',
      regionKey: 'south',
      status: 'published',
      isFeatured: true,
      isPopular: true,
      titleFr: 'Dakhla & La Dune Blanche – Entre lagune turquoise et désert atlantique',
      titleAr: 'الداخلة والكثيب الأبيض — بين البحيرة الفيروزية والصحراء الأطلسية',
      locationLabelFr: 'Dakhla · La Dune Blanche · Île du Dragon · Plage Porto Rico',
      locationLabelAr: 'الداخلة · الكثيب الأبيض · جزيرة التنين · شاطئ بورتوريكو',
      shortDescriptionFr:
        'Un séjour d’exception dans la perle du Sud : La Dune Blanche, l’Île du Dragon et des paysages uniques au monde.',
      shortDescriptionAr:
        'رحلة استثنائية إلى جوهرة الجنوب: الكثيب الأبيض، جزيرة التنين وشاطئ بورتوريكو الساحر.',
      fullDescriptionFr:
        'Partez à la découverte de Dakhla, là où les dunes de sable blanc plongent dans une lagune turquoise. Ce séjour organisé réunit excursions en 4×4 vers La Dune Blanche, la plage de Porto Rico, la source thermale d’Asnaa, l’Île du Dragon et une ambiance conviviale signée Smart Orga.',
      fullDescriptionAr:
        'انطلق لاكتشاف مدينة الداخلة حيث تلتقي الكثبان الرملية البيضاء بمياه البحيرة الفيروزية. يشمل البرنامج جولات 4×4 إلى الكثيب الأبيض وشاطئ بورتوريكو ومنبع أسنا وجزيرة التنين مع أجواء سمارت أورغا المميزة.',
      durationFr: '4 jours / 3 nuits',
      durationAr: '4 أيام / 3 ليالٍ',
      departureFrequencyFr: 'Départs programmés chaque mois',
      departureFrequencyAr: 'رحلات مبرمجة شهرياً',
      upcomingDates: ['Prochain départ du mois', 'Vacances scolaires'],
      departureCities: ['Casablanca', 'Rabat'],
      meetingPointsFr: 'Casablanca · Rabat (selon formule vol ou circuit organisé)',
      meetingPointsAr: 'الدار البيضاء · الرباط',
      groupSizeLabelFr: '1 à 30 personnes',
      groupSizeLabelAr: 'من 1 إلى 30 شخصاً',
      maxCapacity: 30,
      startingPrice: 2500,
      previousPrice: 2900,
      currency: 'MAD',
      highlightsFr: [
        'Excursion 4×4 à La Dune Blanche & source Asnaa',
        'Découverte de l’Île du Dragon & plage Porto Rico',
        'Ambiance de groupe & accompagnement complet',
      ],
      highlightsAr: [
        'جولة 4×4 إلى الكثيب الأبيض ومنبع أسنا',
        'استكشاف جزيرة التنين وشاطئ بورتوريكو',
        'أجواء جماعية رائعة ومرافقة متكاملة',
      ],
      inclusionsFr: [
        'Hébergement confortable 3 nuits à Dakhla',
        'Petits déjeuners et excursions 4×4 mentionnées au programme',
        'Transferts locaux et accompagnement Smart Orga',
      ],
      inclusionsAr: [
        'إقامة مريحة لمدة 3 ليالٍ في الداخلة',
        'وجبات الإفطار وجولات 4×4 المذكورة في البرنامج',
        'التنقلات المحلية ومرافقة فريق سمارت أورغا',
      ],
      exclusionsFr: [
        'Activités nautiques optionnelles (kitesurf, catamaran)',
        'Repas non mentionnés et dépenses personnelles',
      ],
      exclusionsAr: [
        'الأنشطة البحرية الاختيارية (الكايت سورف)',
        'الوجبات غير المدرجة والمصاريف الشخصية',
      ],
      itinerary: [
        {
          dayNumber: 1,
          titleFr: 'Arrivée à Dakhla & Installation',
          titleAr: 'الوصول إلى الداخلة والاستقرار',
          descriptionFr:
            'Accueil du groupe, installation à l’hôtel et promenade découverte sur la corniche de Dakhla.',
          descriptionAr:
            'استقبال المجموعة والاستقرار في الفندق مع جولة استكشافية على كورنيش الداخلة.',
        },
        {
          dayNumber: 2,
          titleFr: 'Safari 4×4 : La Dune Blanche, Asnaa & Porto Rico',
          titleAr: 'سفاري 4×4: الكثيب الأبيض ومنبع أسنا وبورتوريكو',
          descriptionFr:
            'Journée complète en 4×4 à la découverte de la célèbre Dune Blanche, détente à la source thermale d’Asnaa et coucher de soleil sur la plage sauvage de Porto Rico.',
          descriptionAr:
            'يوم كامل بسيارات الدفع الرباعي لزيارة الكثيب الأبيض ومنبع أسنا وشاطئ بورتوريكو الساحر.',
        },
        {
          dayNumber: 3,
          titleFr: 'Île du Dragon & Lagune de Dakhla',
          titleAr: 'جزيرة التنين وبحيرة الداخلة',
          descriptionFr:
            'Sortie sur la lagune vers l’Île du Dragon, baignade, découverte des parcs à huîtres et soirée conviviale.',
          descriptionAr:
            'جولة في البحيرة نحو جزيرة التنين للسباحة والاستجمام تليها أمسية جماعية.',
        },
        {
          dayNumber: 4,
          titleFr: 'Temps libre, Artisanat & Retour',
          titleAr: 'وقت حر والتسوق والعودة',
          descriptionFr:
            'Petit-déjeuner, derniers achats de souvenirs et retour.',
          descriptionAr:
            'وجبة الإفطار، جولة أخيرة لاقتناء التذكارات ثم العودة.',
        },
      ],
      pricingOptions: [
        {
          id: 'dakhla-pack',
          labelFr: 'Formule Séjour Dakhla Tout Compris',
          labelAr: 'باقة إقامة الداخلة الشاملة',
          descriptionFr: '3 nuits d’hébergement, transferts, excursions 4×4 et accompagnement.',
          descriptionAr: 'إقامة 3 ليالٍ، التنقلات المحلية، جولات 4×4 والمرافقة.',
          price: 2500,
          previousPrice: 2900,
          isDefault: true,
        },
      ],
      accommodationFr: 'Hôtel sélectionné à Dakhla avec chambres confortables et petit-déjeuner inclus.',
      accommodationAr: 'فندق مختار في الداخلة بغرف مريحة مع وجبة الإفطار.',
      transportFr: 'Véhicules 4×4 et minibus touristique pour l’ensemble des excursions sur place.',
      transportAr: 'سيارات دفع رباعي وحافلات سياحية لجميع الجولات.',
      cancellationPolicyFr:
        'Conditions de modification et d’annulation communiquées clairement lors de la validation de votre dossier.',
      cancellationPolicyAr:
        'تُحدد شروط التعديل والإلغاء بوضوح عند تأكيد الحجز مع فريقنا.',
      importantInfoFr:
        'Prévoyez maillot de bain, coupe-vent léger pour la lagune et protection solaire.',
      importantInfoAr:
        'يُنصح بإحضار ملابس السباحة وسترة خفيفة ضد الرياح وواقي الشمس.',
      specialOfferFr: 'Remise de 400 MAD sur les places disponibles',
      specialOfferAr: 'تخفيض 400 درهم على المقاعد المتاحة',
      coverImageUrl: IMG_DAKHLA,
      thumbnailUrl: IMG_DAKHLA,
      gallery: [
        { id: 'g-dak-1', url: IMG_DAKHLA, thumbnailUrl: IMG_DAKHLA, altFr: 'La Dune Blanche à Dakhla', altAr: 'الكثيب الأبيض في الداخلة' },
      ],
      whatsappSlot: 'primary',
      seoTitleFr: 'Voyage Dakhla & La Dune Blanche — Smart Orga',
      seoTitleAr: 'رحلة الداخلة والكثيب الأبيض — سمارت أورغا',
      seoDescriptionFr: 'Séjour organisé à Dakhla et La Dune Blanche dès 2500 MAD : excursions 4x4, Île du Dragon, Porto Rico et accompagnement Smart Orga.',
      seoDescriptionAr: 'رحلة منظمة إلى الداخلة والكثيب الأبيض ابتداءً من 2500 درهم شاملة الجولات والإقامة.',
      viewCount: 389,
      sortOrder: 5,
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      id: 'trip-6',
      slug: 'tanger-belyounech-chefchaouen-akchour',
      categorySlug: 'plage-detente',
      destinationSlug: 'nord-maroc-chefchaouen-belyounech',
      regionKey: 'north',
      status: 'published',
      isFeatured: false,
      isPopular: true,
      titleFr: 'Tour du Nord : Tanger, Belyounech, Chefchaouen & Cascades d’Akchour',
      titleAr: 'جولة الشمال: طنجة، بليونش، شفشاون وشلالات أقشور',
      locationLabelFr: 'Tanger · Belyounech · Chefchaouen · Cascades d’Akchour',
      locationLabelAr: 'طنجة · بليونش · شفشاون · شلالات أقشور',
      shortDescriptionFr:
        'La magie de la ville bleue, les piscines naturelles d’Akchour et les criques turquoise de Belyounech.',
      shortDescriptionAr:
        'سحر المدينة الزرقاء، المسابح الطبيعية لأقشور ومياه بليونش الفيروزية الصافية.',
      fullDescriptionFr:
        'Explorez les plus beaux joyaux du Nord marocain lors d’un week-end organisé entre mer et montagne. Flânez dans les ruelles bleues de Chefchaouen, randonnez jusqu’au Pont de Dieu et aux piscines émeraude d’Akchour, et profitez de la côte méditerranéenne entre Tanger et Belyounech.',
      fullDescriptionAr:
        'اكتشف أجمل جواهر الشمال المغربي في عطلة نهاية أسبوع منظمة تجمع بين البحر والجبل. تجول في أزقة شفشاون الزرقاء، واستمتع بطبيعة شلالات أقشور وساحل بليونش وطنجة.',
      durationFr: '3 jours / 2 nuits',
      durationAr: '3 أيام / ليلتان',
      departureFrequencyFr: 'Chaque vendredi',
      departureFrequencyAr: 'كل يوم جمعة',
      upcomingDates: ['Vendredi prochain', 'Vendredi suivant'],
      departureCities: ['Casablanca', 'Rabat'],
      meetingPointsFr: 'Casablanca (Casa Voyageurs) · Rabat (Rabat Ville)',
      meetingPointsAr: 'الدار البيضاء · الرباط',
      groupSizeLabelFr: '1 à 45 personnes',
      groupSizeLabelAr: 'من 1 إلى 45 شخصاً',
      maxCapacity: 45,
      startingPrice: 850,
      previousPrice: 990,
      currency: 'MAD',
      highlightsFr: [
        'Médina bleue de Chefchaouen & Ras El Maa',
        'Randonnée aux Cascades d’Akchour',
        'Belyounech, Cap Spartel & Grottes d’Hercule à Tanger',
      ],
      highlightsAr: [
        'المدينة الزرقاء شفشاون ورأس الماء',
        'جولة مشي في شلالات أقشور',
        'بليونش وكاب سبارطيل ومغارة هرقل بطنجة',
      ],
      inclusionsFr: [
        'Transport touristique climatisé aller-retour',
        '2 nuits d’hébergement confortable',
        '2 petits déjeuners',
        'Accompagnement & animation Smart Orga',
      ],
      inclusionsAr: [
        'النقل السياحي المكيف ذهاباً وإياباً',
        'إقامة مريحة لمدة ليلتين',
        'وجبتا إفطار',
        'مرافقة وتنشيط فريق سمارت أورغا',
      ],
      exclusionsFr: [
        'Déjeuners et dîners libres',
        'Activités nautiques optionnelles (kayak, bateau à Belyounech)',
      ],
      exclusionsAr: [
        'وجبات الغداء والعشاء الحرة',
        'الأنشطة البحرية الاختيارية (الكاياك والقارب)',
      ],
      itinerary: [
        {
          dayNumber: 1,
          titleFr: 'Départ & Soirée à Tanger / Nord',
          titleAr: 'الانطلاق والوصول إلى الشمال',
          descriptionFr:
            'Départ de Casablanca et Rabat en soirée, arrivée et installation confortable.',
          descriptionAr:
            'الانطلاق من الدار البيضاء والرباط مساءً، الوصول والاستقرار في الفندق.',
        },
        {
          dayNumber: 2,
          titleFr: 'Cascades d’Akchour & Chefchaouen',
          titleAr: 'شلالات أقشور وشفشاون',
          descriptionFr:
            'Matinée nature dans la vallée d’Akchour et ses piscines couleur émeraude, puis après-midi découverte et photos dans la médina bleue de Chefchaouen.',
          descriptionAr:
            'صباح في أحضان طبيعة أقشور ومسابحها الزمردية، ثم جولة مسائية في أزقة شفشاون الزرقاء.',
        },
        {
          dayNumber: 3,
          titleFr: 'Belyounech, Tanger & Retour',
          titleAr: 'بليونش وطنجة والعودة',
          descriptionFr:
            'Cap sur les eaux limpides de Belyounech et découverte panoramique de Tanger (Cap Spartel) avant le retour.',
          descriptionAr:
            'التوجه إلى شاطئ بليونش وزيارة كاب سبارطيل بطنجة قبل رحلة العودة.',
        },
      ],
      pricingOptions: [
        {
          id: 'nord-standard',
          labelFr: 'Formule Tour du Nord (3 jours / 2 nuits)',
          labelAr: 'باقة جولة الشمال (3 أيام / ليلتان)',
          descriptionFr: 'Transport touristique, 2 nuits d’hébergement, petits déjeuners et accompagnement.',
          descriptionAr: 'نقل سياحي مريح، ليلتان مع الإفطار ومرافقة الفريق.',
          price: 850,
          previousPrice: 990,
          isDefault: true,
        },
      ],
      accommodationFr: 'Hôtel confortable sélectionné dans la région de Chefchaouen / Tétouan.',
      accommodationAr: 'فندق مريح مختار في منطقة شفشاون / تطوان.',
      transportFr: 'Autocar ou minibus touristique climatisé grand confort.',
      transportAr: 'حافلة سياحية حديثة ومكيفة.',
      cancellationPolicyFr:
        'Contactez notre équipe au moins 72h avant le départ pour toute demande de report ou modification.',
      cancellationPolicyAr:
        'يرجى التواصل معنا قبل 72 ساعة على الأقل من موعد الانطلاق لأي تعديل.',
      importantInfoFr:
        'Chaussures antidérapantes conseillées pour les sentiers d’Akchour et maillot de bain pour Belyounech.',
      importantInfoAr:
        'يُنصح بحذاء مناسب للمشي في أقشور وملابس السباحة لبليونش.',
      specialOfferFr: 'Tarif spécial week-end Nord : -140 MAD',
      specialOfferAr: 'سعر خاص لعطلة الشمال: تخفيض 140 درهم',
      coverImageUrl: IMG_CHEFCHAOUEN,
      thumbnailUrl: IMG_CHEFCHAOUEN,
      gallery: [
        { id: 'g-nor-1', url: IMG_CHEFCHAOUEN, thumbnailUrl: IMG_CHEFCHAOUEN, altFr: 'Chefchaouen la Perle Bleue', altAr: 'شفشاون المدينة الزرقاء' },
      ],
      whatsappSlot: 'primary',
      seoTitleFr: 'Voyage Chefchaouen, Akchour & Belyounech — Smart Orga',
      seoTitleAr: 'رحلة شفشاون وأقشور وبليونش — سمارت أورغا',
      seoDescriptionFr: 'Partez en voyage organisé dans le Nord du Maroc : Chefchaouen, Cascades d’Akchour, Belyounech et Tanger dès 850 MAD.',
      seoDescriptionAr: 'انطلق في رحلة منظمة إلى شمال المغرب: شفشاون، شلالات أقشور، بليونش وطنجة ابتداءً من 850 درهم.',
      viewCount: 476,
      sortOrder: 6,
      createdAt: nowIso,
      updatedAt: nowIso,
    },
  ];

  const team: TeamMember[] = [
    {
      id: 'team-1',
      fullName: 'Salaheddine Fennan',
      roleFr: 'Fondateur & Organisateur',
      roleAr: 'المؤسس ومنظم الرحلات',
      bioFr:
        'Passionné par le voyage et la découverte, Salaheddine imagine et organise des expériences uniques à travers le Maroc. Il veille à chaque détail pour offrir aux voyageurs des séjours authentiques, bien organisés et riches en beaux souvenirs.',
      bioAr:
        'شغوف بالسفر والاكتشاف، يبتكر صلاح الدين وينظم تجارب سفر فريدة عبر المغرب ويحرص على أدق التفاصيل لتقديم رحلات أصيلة ومنظمة مليئة بالذكريات الجميلة.',
      photoUrl: '/assets/team/salaheddine-fennan.jpg',
      instagramUrl: 'https://www.instagram.com/smart_orga/',
      isPublished: true,
      sortOrder: 1,
    },
    {
      id: 'team-2',
      fullName: 'Chaimaa Ouardi',
      roleFr: 'Co-fondatrice & Expérience Voyageurs',
      roleAr: 'شريكة مؤسسة ومسؤولة تجربة المسافرين',
      bioFr:
        'Dévouée à votre bien-être avant et pendant le séjour. Elle sélectionne avec soin les riads d’exception et veille à chaque détail du voyage.',
      bioAr:
        'مكرسة لراحتكم قبل وأثناء الرحلة، تختار بعناية أفضل الرياضات والإقامات وتحرص على جودة كل تفصيل في التجربة.',
      photoUrl: '/assets/team/chaimaa-ouardi.jpg',
      instagramUrl: 'https://www.instagram.com/smart_orga/',
      isPublished: true,
      sortOrder: 2,
    },
    {
      id: 'team-3',
      fullName: 'Hatim Benziti',
      roleFr: 'Graphiste & Photographe',
      roleAr: 'مصمم غرافيك ومصور فوتوغرافي',
      bioFr:
        'Passionné par la création visuelle et la photographie, Hatim apporte son expertise graphique et son regard créatif à Smart Orga.',
      bioAr:
        'شغوف بالإبداع البصري والتصوير الفوتوغرافي، يضفي حاتم لمسته الإبداعية لتوثيق أجمل لحظات رحلات سمارت أورغا.',
      photoUrl: '/assets/team/hatim-benziti.jpg',
      instagramUrl: 'https://www.instagram.com/smart_orga/',
      isPublished: true,
      sortOrder: 3,
    },
    {
      id: 'team-4',
      fullName: 'Wissal Belachqer',
      roleFr: 'Animatrice & Accompagnement Voyageurs',
      roleAr: 'منشطة ومرافقة المسافرين',
      bioFr:
        'Dynamique et attentive, Wissal veille à créer une ambiance chaleureuse et conviviale tout au long de nos voyages. Elle accompagne les voyageurs avec enthousiasme, bonne humeur et bienveillance pour faire de chaque séjour une expérience mémorable.',
      bioAr:
        'نشيطة ومهتمة بالتفاصيل، تسهر وصال على خلق أجواء دافئة ومليئة بالبهجة طوال الرحلة لمرافقة المسافرين بكل ودّ وحيوية.',
      photoUrl: '/assets/team/wissal-belachqer.jpg',
      instagramUrl: 'https://www.instagram.com/smart_orga/',
      isPublished: true,
      sortOrder: 4,
    },
    {
      id: 'team-5',
      fullName: 'Reda Chabal',
      roleFr: 'Animateur & Accompagnement Voyageurs',
      roleAr: 'منشط ومرافق المسافرين',
      bioFr:
        'Sociable et doté d’un grand sens de l’humour, Reda sait créer une ambiance joyeuse et pleine d’énergie positive. Il favorise les échanges et la convivialité entre les voyageurs pour rendre chaque voyage plus agréable et mémorable.',
      bioAr:
        'اجتماعي ويتمتع بروح مرحة، يخلق رضا أجواء إيجابية مليئة بالحيوية ويشجع التعارف بين المسافرين لجعل كل رحلة لا تُنسى.',
      photoUrl: '/assets/team/reda-chabal.jpg',
      instagramUrl: 'https://www.instagram.com/smart_orga/',
      isPublished: true,
      sortOrder: 5,
    },
  ];

  const testimonials: Testimonial[] = [
    {
      id: 'rev-1',
      customerName: 'Halima Gata',
      city: 'El Jadida',
      rating: 5,
      reviewText:
        'كتبقى أحسن اجونص ممكن تسافر معاها هي سمارت اورغا، وتعيش معاهم واحد التجربة رااائعة من البداية حتى للنهاية. التنظيم كيكون ممتاز والأجواء كلها ضحك وفرح. الله يسهل عليك أسي صلاح، والله يسر ليك يا ربي، والله يلاقينا في سفر آخر إن شاء الله.',
      tripSlug: 'tanger-belyounech-chefchaouen-akchour',
      tripReference: 'Chefchaouen & Cascades d’Akchour',
      reviewDate: '22 oct. 2026',
      isVerified: true,
      isApproved: true,
      isPublished: true,
      createdAt: nowIso,
    },
    {
      id: 'rev-2',
      customerName: 'Yassmin Erradi',
      city: 'Rabat',
      rating: 5,
      reviewText:
        'Une magnifique expérience du début à la fin ! Très bonne organisation, une équipe sympathique et une super ambiance pendant tout le séjour. Dakhla était incroyable, je recommande vivement Smart Orga !',
      tripSlug: 'dakhla-la-dune-blanche',
      tripReference: 'Dakhla & La Dune Blanche',
      reviewDate: '22 sept. 2026',
      isVerified: true,
      isApproved: true,
      isPublished: true,
      createdAt: nowIso,
    },
    {
      id: 'rev-3',
      customerName: 'Chaimae Khaloufi',
      city: 'Casablanca',
      rating: 5,
      reviewText:
        'Organisation au top pour notre Tour du Nord ! L’équipe est à l’écoute, ponctuelle et crée une super cohésion de groupe dès le premier kilomètre.',
      tripSlug: 'tanger-belyounech-chefchaouen-akchour',
      tripReference: 'Tour du Nord',
      reviewDate: '14 sept. 2026',
      isVerified: true,
      isApproved: true,
      isPublished: true,
      createdAt: nowIso,
    },
    {
      id: 'rev-4',
      customerName: 'Fatimaezzahra',
      city: 'Casablanca',
      rating: 5,
      reviewText:
        'Séjour inoubliable à Akchour et Chefchaouen. Paysages splendides, très bonne ambiance et tout était parfaitement géré.',
      tripSlug: 'tanger-belyounech-chefchaouen-akchour',
      tripReference: 'Akchour – Chefchaouen',
      reviewDate: '05 sept. 2026',
      isVerified: true,
      isApproved: true,
      isPublished: true,
      createdAt: nowIso,
    },
  ];

  const faqs: FaqItem[] = [
    {
      id: 'faq-1',
      questionFr: 'Comment réserver un séjour avec Smart Orga ?',
      questionAr: 'كيف يمكنني حجز رحلة مع سمارت أورغا؟',
      answerFr:
        'Pour réserver, consultez nos voyages et leurs programmes détaillés sur notre site. Une fois votre séjour choisi, remplissez le formulaire de demande de réservation sur la page du séjour ou cliquez sur « Réserver WhatsApp ». Notre équipe vous contactera rapidement pour finaliser votre inscription.',
      answerAr:
        'للحجز، تصفح رحلاتنا وبرامجها المفصلة على الموقع. بعد اختيار رحلتك، يمكنك إرسال طلب حجز مباشرة عبر صفحة الرحلة أو الضغط على زر « الحجز عبر واتساب » وسيتواصل معك فريقنا فوراً لتأكيد مكانك.',
      isPublished: true,
      sortOrder: 1,
    },
    {
      id: 'faq-2',
      questionFr: 'Quelles sont les villes de départ disponibles ?',
      questionAr: 'ما هي مدن الانطلاق المتوفرة؟',
      answerFr:
        'La majorité de nos départs hebdomadaires sont garantis depuis Casablanca et Rabat, avec des arrêts possibles à Mohammedia ou Marrakech selon l’itinéraire du circuit.',
      answerAr:
        'تتم أغلب انطلاقاتنا الأسبوعية المضمونة من الدار البيضاء والرباط، مع إمكانية التوقف في المحمدية أو مراكش حسب مسار الرحلة.',
      isPublished: true,
      sortOrder: 2,
    },
    {
      id: 'faq-3',
      questionFr: 'Puis-je voyager seul(e) avec Smart Orga ?',
      questionAr: 'هل يمكنني السفر بمفردي مع سمارت أورغا؟',
      answerFr:
        'Oui, tout à fait ! De nombreux voyageurs rejoignent nos groupes en solo. Nos accompagnateurs veillent à une ambiance conviviale et bienveillante dès le départ pour que chacun se sente immédiatement intégré.',
      answerAr:
        'نعم بكل تأكيد! ينضم إلينا العديد من المسافرين بشكل فردي، ويحرص مرافقونا على خلق أجواء عائلية وودودة منذ اللحظة الأولى.',
      isPublished: true,
      sortOrder: 3,
    },
    {
      id: 'faq-4',
      questionFr: 'Une demande de réservation en ligne confirme-t-elle immédiatement ma place ?',
      questionAr: 'هل يؤكد إرسال طلب الحجز عبر الموقع مقعدي فوراً؟',
      answerFr:
        'L’envoi du formulaire enregistre votre demande avec une référence unique et notifie immédiatement notre équipe. Votre place est définitivement confirmée après validation des disponibilités et confirmation avec un conseiller Smart Orga.',
      answerAr:
        'إرسال الطلب يسجل حجزك برقم مرجعي خاص ويبلغ فريقنا فوراً. يتم التأكيد النهائي للمقعد بعد التحقق من التوفر والتواصل مع مستشار سمارت أورغا.',
      isPublished: true,
      sortOrder: 4,
    },
    {
      id: 'faq-5',
      questionFr: 'Organisez-vous des voyages privés ou d’entreprise (Team Building) ?',
      questionAr: 'هل تنظمون رحلات خاصة أو رحلات للشركات؟',
      answerFr:
        'Oui. Nous concevons des circuits 100% personnalisés pour les groupes d’amis, familles, associations et entreprises (CE et team-building). Utilisez notre formulaire « Demander un devis sur-mesure » pour recevoir une proposition adaptée.',
      answerAr:
        'نعم، نصمم برامج سفر مخصصة بالكامل لمجموعات الأصدقاء والعائلات والشركات. استخدم نموذج « طلب عرض سعر خاص » للحصول على عرض مناسب.',
      isPublished: true,
      sortOrder: 5,
    },
  ];

  const gallery: GalleryItem[] = [
    {
      id: 'gal-1',
      imageUrl: '/assets/gallery/gal-1-karaoke.jpg',
      thumbnailUrl: '/assets/gallery/gal-1-karaoke.jpg',
      captionFr: 'Soirée Karaoké & ambiance conviviale à bord',
      captionAr: 'سهرة كاريوكي وأجواء حماسية رفقة المجموعة',
      instagramLink: 'https://www.instagram.com/smart_orga/',
      likesCount: 97,
      commentsCount: 6,
      isPublished: true,
      sortOrder: 1,
    },
    {
      id: 'gal-2',
      imageUrl: '/assets/gallery/gal-2-chefchaouen.jpg',
      thumbnailUrl: '/assets/gallery/gal-2-chefchaouen.jpg',
      captionFr: 'Ruelles bleues et couleurs artistiques à Chefchaouen',
      captionAr: 'أزقة شفشاون الزرقاء وذكريات التصوير',
      instagramLink: 'https://www.instagram.com/smart_orga/',
      likesCount: null,
      commentsCount: null,
      isPublished: true,
      sortOrder: 2,
    },
    {
      id: 'gal-3',
      imageUrl: '/assets/gallery/gal-3-akchour-bridge.jpg',
      thumbnailUrl: '/assets/gallery/gal-3-akchour-bridge.jpg',
      captionFr: 'Entraide et baignade dans les eaux turquoise d’Akchour',
      captionAr: 'روح المجموعة والسباحة في مياه أقشور الزمردية',
      instagramLink: 'https://www.instagram.com/smart_orga/',
      likesCount: null,
      commentsCount: null,
      isPublished: true,
      sortOrder: 3,
    },
    {
      id: 'gal-4',
      imageUrl: '/assets/gallery/gal-4-merzouga-dune.jpg',
      thumbnailUrl: '/assets/gallery/gal-4-merzouga-dune.jpg',
      captionFr: 'Ascension des grandes dunes dorées de Merzouga',
      captionAr: 'تسلق كثبان مرزوكة الذهبية في الصحراء',
      instagramLink: 'https://www.instagram.com/smart_orga/',
      likesCount: null,
      commentsCount: null,
      isPublished: true,
      sortOrder: 4,
    },
    {
      id: 'gal-5',
      imageUrl: '/assets/gallery/gal-5-snow-sled.jpg',
      thumbnailUrl: '/assets/gallery/gal-5-snow-sled.jpg',
      captionFr: 'Glisse et sensations hivernales dans la neige',
      captionAr: 'متعة التزحلق والأجواء الشتوية وسط الثلوج',
      instagramLink: 'https://www.instagram.com/smart_orga/',
      likesCount: null,
      commentsCount: null,
      isPublished: true,
      sortOrder: 5,
    },
    {
      id: 'gal-6',
      imageUrl: '/assets/gallery/gal-6-akchour-heart.jpg',
      thumbnailUrl: '/assets/gallery/gal-6-akchour-heart.jpg',
      captionFr: 'Piscines naturelles couleur émeraude et vibe d’Akchour',
      captionAr: 'أجمل اللحظات في قلب الورود بأقشور',
      instagramLink: 'https://www.instagram.com/smart_orga/',
      likesCount: 23,
      commentsCount: 5,
      isPublished: true,
      sortOrder: 6,
    },
  ];

  const media: MediaAsset[] = [
    { id: 'med-1', fileName: 'imlil-atlas.jpg', storagePath: 'trips/imlil-atlas.jpg', publicUrl: IMG_IMLIL, thumbnailUrl: IMG_IMLIL, folder: 'trips', altFr: 'Vallée d’Imlil', altAr: 'وادي إمليل', mimeType: 'image/jpeg', sizeBytes: 184200, width: 1200, height: 900, sha256Hash: 'seed-imlil', createdAt: nowIso },
    { id: 'med-2', fileName: 'ouzoud-cascades.jpg', storagePath: 'trips/ouzoud-cascades.jpg', publicUrl: IMG_OUZOUD, thumbnailUrl: IMG_OUZOUD, folder: 'trips', altFr: 'Cascades d’Ouzoud', altAr: 'شلالات أوزود', mimeType: 'image/jpeg', sizeBytes: 192400, width: 1200, height: 900, sha256Hash: 'seed-ouzoud', createdAt: nowIso },
    { id: 'med-3', fileName: 'merzouga-sahara.jpg', storagePath: 'trips/merzouga-sahara.jpg', publicUrl: IMG_MERZOUGA, thumbnailUrl: IMG_MERZOUGA, folder: 'trips', altFr: 'Sahara Merzouga', altAr: 'صحراء مرزوكة', mimeType: 'image/jpeg', sizeBytes: 175600, width: 1200, height: 900, sha256Hash: 'seed-merzouga', createdAt: nowIso },
    { id: 'med-4', fileName: 'ouarzazate-kasbah.jpg', storagePath: 'trips/ouarzazate-kasbah.jpg', publicUrl: IMG_OUARZAZATE, thumbnailUrl: IMG_OUARZAZATE, folder: 'trips', altFr: 'Aït Ben Haddou Ouarzazate', altAr: 'آيت بن حدو ورزازات', mimeType: 'image/jpeg', sizeBytes: 188900, width: 1200, height: 900, sha256Hash: 'seed-ouarzazate', createdAt: nowIso },
    { id: 'med-5', fileName: 'dakhla-dune-blanche.jpg', storagePath: 'trips/dakhla-dune-blanche.jpg', publicUrl: IMG_DAKHLA, thumbnailUrl: IMG_DAKHLA, folder: 'trips', altFr: 'Dakhla Dune Blanche', altAr: 'الداخلة الكثيب الأبيض', mimeType: 'image/jpeg', sizeBytes: 162300, width: 1200, height: 900, sha256Hash: 'seed-dakhla', createdAt: nowIso },
    { id: 'med-6', fileName: 'chefchaouen-nord.jpg', storagePath: 'trips/chefchaouen-nord.jpg', publicUrl: IMG_CHEFCHAOUEN, thumbnailUrl: IMG_CHEFCHAOUEN, folder: 'trips', altFr: 'Chefchaouen Nord', altAr: 'شفشاون الشمال', mimeType: 'image/jpeg', sizeBytes: 179100, width: 1200, height: 900, sha256Hash: 'seed-chefchaouen', createdAt: nowIso },
  ];

  const legalPages: LegalPage[] = [
    {
      slug: 'about',
      titleFr: 'À propos de Smart Orga',
      titleAr: 'من نحن — سمارت أورغا',
      contentFr:
        'Smart Orga est une équipe marocaine passionnée par l’organisation de voyages en groupe, d’excursions et de séjours privés sur-mesure à travers tout le Maroc.\n\nDepuis plus de 5 ans, nous sélectionnons des itinéraires authentiques, des hébergements contrôlés et des transports touristiques confortables au départ de Casablanca et Rabat, afin que chaque voyageur vive une aventure humaine sereine et inoubliable.\n\n[Information éditable depuis le tableau de bord /admin — ajoutez ici vos informations légales officielles : RC, ICE, patente, licence si applicable.]',
      contentAr:
        'سمارت أورغا فريق مغربي شغوف بتنظيم الرحلات الجماعية والجولات السياحية والرحلات الخاصة المصممة حسب الطلب عبر مختلف ربوع المغرب.\n\nمنذ أكثر من 5 سنوات، نختار أفضل المسارات الأصيلة والإقامات المريحة والنقل السياحي الحديث انطلاقاً من الدار البيضاء والرباط لنقدم لكل مسافر تجربة إنسانية منظمة ولا تُنسى.\n\n[نص قابل للتعديل بالكامل من لوحة التحكم /admin — يمكن إضافة البيانات القانونية الرسمية هنا.]',
      updatedAt: nowIso,
    },
    {
      slug: 'terms',
      titleFr: 'Conditions Générales de Vente et d’Utilisation',
      titleAr: 'الشروط والأحكام العامة',
      contentFr:
        '1. Objet\nLes présentes conditions régissent les demandes de réservation et l’organisation des séjours proposés sur smartorga.ma.\n\n2. Demande de réservation\nToute soumission via le site constitue une demande de pré-réservation. La confirmation définitive intervient après vérification des places disponibles et validation par un conseiller Smart Orga.\n\n3. Tarifs et prestations\nLes prestations incluses et non incluses sont détaillées sur chaque fiche séjour.\n\n[À compléter et valider par la direction de Smart Orga dans /admin > Pages légales.]',
      contentAr:
        '1. الموضوع\nتنظم هذه الشروط طلبات الحجز وتنظيم الرحلات المعروضة عبر موقع smartorga.ma.\n\n2. طلب الحجز\nكل طلب يُرسل عبر الموقع يُعد طلباً مبدئياً، ويتم التأكيد النهائي بعد التحقق من توفر المقاعد والتواصل مع مستشار سمارت أورغا.\n\n3. الأسعار والخدمات\nتُوضح الخدمات المشمولة وغير المشمولة بدقة في صفحة كل رحلة.\n\n[قابل للتحديث والمراجعة القانونية عبر لوحة التحكم /admin.]',
      updatedAt: nowIso,
    },
    {
      slug: 'privacy',
      titleFr: 'Politique de Confidentialité',
      titleAr: 'سياسة الخصوصية وحماية البيانات',
      contentFr:
        '1. Données collectées\nNous collectons uniquement les données strictement nécessaires au traitement de votre demande de réservation ou de devis privé : nom complet, numéro de téléphone, adresse e-mail, ville de départ et préférences de voyage.\n\n2. Utilisation et conservation\nVos informations ne sont jamais revendues à des tiers et restent strictement accessibles aux administrateurs autorisés de Smart Orga.\n\n3. Stockage local\nL’historique des séjours récemment consultés est enregistré uniquement sur votre navigateur (localStorage) sans transfert vers nos serveurs.\n\n4. Contact\nPour toute demande de modification ou suppression de vos données, contactez-nous à l’adresse configurée sur la page Contact.\n\n[À vérifier par votre responsable de traitement dans /admin.]',
      contentAr:
        '1. البيانات التي نجمعها\nنجمع فقط البيانات الضرورية لمعالجة طلب الحجز أو عرض السعر الخاص: الاسم الكامل، رقم الهاتف، البريد الإلكتروني، مدينة الانطلاق وتفضيلات الرحلة.\n\n2. استخدام البيانات\nلا نشارك بياناتكم مع أي طرف ثالث لأغراض تجارية وتظل محمية ومقصورة على الإدارة المخولة في سمارت أورغا.\n\n3. التخزين المحلي\nتُحفظ قائمة الرحلات التي تمت مشاهدتها مؤخراً في متصفحك فقط دون إرسالها إلى الخادم.\n\n[قابلة للتعديل من لوحة التحكم /admin.]',
      updatedAt: nowIso,
    },
    {
      slug: 'cancellation',
      titleFr: 'Politique d’Annulation et de Remboursement',
      titleAr: 'سياسة الإلغاء والاسترجاع',
      contentFr:
        'Les conditions d’annulation, de report ou de remboursement dépendent de la nature du séjour (circuit bus ou formule incluant un vol aérien) et des délais de prévenance avant le départ.\n\nChaque fiche séjour précise les modalités applicables. Pour toute demande de modification, merci de contacter notre service client dès que possible via WhatsApp ou e-mail.\n\n[Personnalisez ici vos barèmes officiels d’annulation depuis /admin > Pages légales.]',
      contentAr:
        'تختلف شروط الإلغاء أو التأجيل أو الاسترجاع حسب نوع الرحلة (رحلة بالحافلة أو باقة تتضمن تذكرة طائرة) والمدة الزمنية قبل موعد الانطلاق.\n\nتوضح كل صفحة رحلة الشروط المطبقة، ويمكن التواصل معنا عبر واتساب أو البريد الإلكتروني لأي تعديل.\n\n[يمكن تخصيص جدول شروط الإلغاء الرسمي عبر لوحة التحكم /admin.]',
      updatedAt: nowIso,
    },
    {
      slug: 'contact',
      titleFr: 'Contact & Assistance Smart Orga',
      titleAr: 'اتصل بنا — دعم سمارت أورغا',
      contentFr:
        'Notre équipe est disponible 7j/7 sur WhatsApp et par e-mail pour vous accompagner dans le choix de votre séjour organisé ou la création d’un voyage privé sur-mesure.\n\nDéparts réguliers depuis Casablanca et Rabat.',
      contentAr:
        'فريقنا رهن إشارتكم 7 أيام في الأسبوع عبر واتساب والبريد الإلكتروني لمساعدتكم في اختيار رحلتكم المنظمة أو تصميم رحلة خاصة حسب الطلب.\n\nانطلاقات منتظمة من الدار البيضاء والرباط.',
      updatedAt: nowIso,
    },
  ];

  // Add default nextDepartureDate and imageDisplayMode metadata to seeded trips
  const enrichedTrips: Trip[] = trips.map((trip, index) => {
    const dep = new Date();
    dep.setDate(dep.getDate() + ((index + 1) * 7));
    return {
      ...trip,
      isAvailable: trip.isAvailable ?? true,
      imageDisplayMode: trip.imageDisplayMode ?? 'cover',
      nextDepartureDate: trip.nextDepartureDate || dep.toISOString().slice(0, 10),
    };
  });

  return {
    settings,
    homepage,
    headerNav: createDefaultHeaderNav(),
    travelSections: createDefaultTravelSections(enrichedTrips),
    featuredSectionSeeded: true,
    emailTemplates: createDefaultEmailTemplates(),
    imageOptimization: createDefaultImageOptimization(),
    adminUsers: createDefaultAdminUsers(settings.contactEmail),
    analytics: createDefaultAnalytics(),
    categories,
    regions: createDefaultRegions(),
    destinations,
    trips: enrichedTrips,
    team,
    testimonials,
    faqs,
    gallery,
    media,
    legalPages,
    bookings: [],
    privateRequests: [],
    departureCitiesLibrary: createInitialDepartureCitiesSeed(nowIso),
    meetingPointsLibrary: createInitialMeetingPointsSeed(nowIso),
    activityLogs: [
      {
        id: 'log-init',
        actorEmail: 'system@smartorga.ma',
        action: 'SYSTEM_INIT',
        entityType: 'platform',
        details: 'Initialisation des données de référence Smart Orga',
        createdAt: nowIso,
      },
    ],
  };
}

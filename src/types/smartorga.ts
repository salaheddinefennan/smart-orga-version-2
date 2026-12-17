export type Language = 'fr' | 'ar';

export type BookingStatus =
  | 'new'
  | 'contacted'
  | 'pending_confirmation'
  | 'confirmed'
  | 'cancelled'
  | 'completed';

export type EmailDeliveryStatus = 'pending' | 'sent' | 'failed' | 'not_configured';

export type MediaFolder =
  | 'trips'
  | 'destinations'
  | 'team'
  | 'testimonials'
  | 'homepage'
  | 'gallery'
  | 'branding';

export interface SiteSettings {
  companyName: string;
  logoUrl: string;
  faviconUrl: string;
  defaultLanguage: Language;
  availableLanguages: Language[];
  currency: string;
  primaryWhatsapp: string;
  secondaryWhatsapp: string;
  defaultWhatsappMessageFr: string;
  defaultWhatsappMessageAr: string;
  contactEmail: string;
  notificationEmail: string;
  sendCustomerConfirmation: boolean;
  instagramUrl: string;
  facebookUrl: string;
  tiktokUrl: string;
  addressFr: string;
  addressAr: string;
  topBarDepartureFr: string;
  topBarDepartureAr: string;
  topBarDestinationsFr: string;
  topBarDestinationsAr: string;
  seoTitleFr: string;
  seoTitleAr: string;
  seoDescriptionFr: string;
  seoDescriptionAr: string;
  seoOgImage: string;
  footerDescriptionFr: string;
  footerDescriptionAr: string;
  departureCities?: string[];
  updatedAt: string;
}

export interface TrustStat {
  id: string;
  value: string;
  labelFr: string;
  labelAr: string;
}

export interface BenefitItem {
  id: string;
  icon: string;
  titleFr: string;
  titleAr: string;
  descriptionFr: string;
  descriptionAr: string;
}

export interface HomepageConfig {
  sectionOrder: string[];
  sectionVisibility: Record<string, boolean>;
  hero: {
    kickerFr: string;
    kickerAr: string;
    headlineFr: string;
    headlineAccentFr: string;
    headlineSuffixFr: string;
    headlineAr: string;
    headlineAccentAr: string;
    headlineSuffixAr: string;
    descriptionFr: string;
    descriptionAr: string;
    primaryCtaFr: string;
    primaryCtaAr: string;
    secondaryCtaFr: string;
    secondaryCtaAr: string;
    taglineFr: string;
    taglineAr: string;
    featuredTripSlugs: string[];
    heroImageUrl: string;
    mobileHeroImageUrl?: string;
    mobileHeroPreviousImageUrl?: string;
    mobileHeroPositionX?: number;
    mobileHeroPositionY?: number;
    mobileHeroOverlayEnabledFr?: boolean;
    mobileHeroOverlayOpacityFr?: number;
    mobileHeroOverlayPosXFr?: number;
    mobileHeroOverlayPosYFr?: number;
    mobileHeroOverlaySizeFr?: number;
    mobileHeroImageUrlAr?: string;
    mobileHeroPreviousImageUrlAr?: string;
    mobileHeroPositionXAr?: number;
    mobileHeroPositionYAr?: number;
    mobileHeroOverlayEnabledAr?: boolean;
    mobileHeroOverlayOpacityAr?: number;
    mobileHeroOverlayPosXAr?: number;
    mobileHeroOverlayPosYAr?: number;
    mobileHeroOverlaySizeAr?: number;
  };
  trustStats: TrustStat[];
  privateBanner: {
    eyebrowFr: string;
    eyebrowAr: string;
    titleFr: string;
    titleAr: string;
    descriptionFr: string;
    descriptionAr: string;
    ctaFr: string;
    ctaAr: string;
  };
  whyChooseUs: {
    eyebrowFr: string;
    eyebrowAr: string;
    titleFr: string;
    titleAr: string;
    subtitleFr: string;
    subtitleAr: string;
    items: BenefitItem[];
  };
  pillars: {
    titleFr: string;
    titleAr: string;
    items: BenefitItem[];
  };
}

export interface TripCategory {
  id: string;
  slug: string;
  nameFr: string;
  nameAr: string;
  icon: string;
  sortOrder: number;
  isVisible: boolean;
}

export interface TripRegion {
  id: string;
  key: string;
  nameFr: string;
  nameAr: string;
  isVisible: boolean;
  sortOrder: number;
}

export interface Destination {
  id: string;
  slug: string;
  regionKey: string;
  nameFr: string;
  nameAr: string;
  descriptionFr: string;
  descriptionAr: string;
  coverImageUrl: string;
  isPublished: boolean;
  sortOrder: number;
}

export interface TripPricingOption {
  id: string;
  labelFr: string;
  labelAr: string;
  descriptionFr: string;
  descriptionAr: string;
  price: number;
  previousPrice?: number | null;
  isDefault: boolean;
  benefitsFr?: string[];
  benefitsAr?: string[];
}

export interface TripItineraryDay {
  dayNumber: number;
  titleFr: string;
  titleAr: string;
  descriptionFr: string;
  descriptionAr: string;
}

export interface TripGalleryImage {
  id: string;
  url: string;
  thumbnailUrl?: string;
  altFr: string;
  altAr: string;
}

export type AccommodationType =
  | 'hotel'
  | 'appartements_touristiques'
  | 'riad'
  | 'maison_hotes'
  | 'camp_touristique'
  | 'bivouac'
  | 'bungalow'
  | 'villa'
  | 'auberge'
  | 'multiple'
  | 'autre';

export interface TripAccommodationDetails {
  type: AccommodationType | '';
  customTypeFr?: string;
  customTypeAr?: string;
  establishmentName?: string;
  nights?: number | null;
  descriptionFr?: string;
  descriptionAr?: string;
  detailsFr?: string;
  detailsAr?: string;
  photos?: TripGalleryImage[];
}

export type TransportType =
  | 'autocar_touristique'
  | 'minibus'
  | 'voiture_privee'
  | 'avion'
  | 'train'
  | 'transport_mixte'
  | 'autre';

export interface TripTransportDetails {
  types: TransportType[];
  customTypeFr?: string;
  customTypeAr?: string;
  descriptionFr?: string;
  descriptionAr?: string;
  detailsFr?: string;
  detailsAr?: string;
  photos?: TripGalleryImage[];
}

export type TripImageDisplayMode = 'cover' | 'contain';

export type TravelSectionSortMode =
  | 'manual'
  | 'newest'
  | 'nearest_departure'
  | 'popular'
  | 'price_asc'
  | 'price_desc';

export type TravelSectionPresentation = 'standard' | 'featured_highlight';

export interface HomepageTravelSection {
  id: string;
  slug: string;
  titleFr: string;
  titleAr: string;
  subtitleFr: string;
  subtitleAr: string;
  isActive: boolean;
  sortOrder: number;
  sortMode: TravelSectionSortMode;
  maxVisible: number;
  showViewAll: boolean;
  viewAllLabelFr: string;
  viewAllLabelAr: string;
  viewAllHref: string;
  scrollDirection: 'ltr' | 'rtl';
  autoplayEnabled: boolean;
  autoplaySpeed: number; // ms between steps (1500 - 15000)
  cardImageFit: 'auto' | 'cover' | 'contain';
  /** Visual presentation mode: standard alternating carousel or featured warm highlight ("Voyages à la une") */
  presentation?: TravelSectionPresentation;
  /** Optional safe hex background color (e.g. #FBF4E8) used when presentation is featured_highlight */
  backgroundColor?: string;
  /** Ordered list of Trip IDs linked to this section (relational join, never duplicates trips) */
  tripIds: string[];
  viewCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface EmailTemplateItem {
  subjectFr: string;
  subjectAr: string;
  bodyFr: string;
  bodyAr: string;
}

export interface EmailTemplatesConfig {
  agencyBooking: EmailTemplateItem;
  customerConfirmation: EmailTemplateItem;
  privateQuote: EmailTemplateItem;
  updatedAt: string;
}

export interface HeaderNavLink {
  id: string;
  labelFr: string;
  labelAr: string;
  href: string;
  isVisible: boolean;
  sortOrder: number;
}

export interface HeaderNavConfig {
  showTopBar: boolean;
  showLanguageSwitcher: boolean;
  showPrimaryCta: boolean;
  primaryCtaLabelFr: string;
  primaryCtaLabelAr: string;
  primaryCtaHref: string;
  links: HeaderNavLink[];
  updatedAt: string;
}

export interface ImageOptimizationSettings {
  preferredFormat: 'webp' | 'avif';
  quality: number; // 0.5 - 0.95
  maxWidth: number;
  maxHeight: number;
  thumbnailWidth: number;
  skipAlreadyOptimized: boolean;
  autoDeduplicate: boolean;
  updatedAt: string;
}

export type AdminRole = 'super_admin' | 'admin' | 'editor';

export interface AdminUserRecord {
  id: string;
  email: string;
  fullName: string;
  role: AdminRole;
  status: 'active' | 'invited' | 'disabled';
  lastLoginAt?: string;
  createdAt: string;
}

export interface SiteAnalytics {
  totalVisits: number;
  dailyVisits: Array<{ date: string; visits: number; bookings: number }>;
  searchTerms: Array<{ term: string; count: number; lastSearchedAt: string }>;
  updatedAt: string;
}

export interface TripDestinationStop {
  id: string;
  slug?: string;
  nameFr: string;
  nameAr: string;
  isPrimary: boolean;
  sortOrder: number;
}

export type WeekdayKey = 'mon' | 'tue' | 'wed' | 'thu' | 'fri' | 'sat' | 'sun';

export type TripDepartureMode = 'single_date' | 'multiple_dates' | 'recurring_weekly';

export interface DepartureCityRecord {
  id: string;
  name: string;
  nameAr?: string;
  normalizedName: string;
  isActive: boolean;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
}

export interface MeetingPointRecord {
  id: string;
  cityId: string;
  cityName: string;
  name: string;
  nameAr?: string;
  defaultTime?: string;
  normalizedKey: string;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface TripMeetingPointAssignment {
  id: string;
  meetingPointId?: string;
  cityId?: string;
  cityName: string;
  meetingPointName: string;
  meetingPointNameAr?: string;
  meetingTime?: string;
}

export interface TripDepartureSchedule {
  mode: TripDepartureMode;
  specificDate?: string;
  specificDates?: string[];
  weekdays?: WeekdayKey[];
  startDate?: string | null;
  endDate?: string | null;
  isPaused?: boolean;
}

export interface Trip {
  id: string;
  slug: string;
  categorySlug: string;
  destinationSlug: string;
  destinationsList?: TripDestinationStop[];
  regionKey: string;
  status: 'draft' | 'published';
  hasBeenPublished?: boolean;
  isFeatured: boolean;
  isPopular: boolean;
  isAvailable?: boolean;
  nextDepartureDate?: string; // ISO YYYY-MM-DD for nearest_departure sorting & filtering
  departureSchedule?: TripDepartureSchedule;
  imageDisplayMode?: TripImageDisplayMode;
  titleFr: string;
  titleAr: string;
  locationLabelFr: string;
  locationLabelAr: string;
  shortDescriptionFr: string;
  shortDescriptionAr: string;
  fullDescriptionFr: string;
  fullDescriptionAr: string;
  durationDays?: number | null;
  durationNights?: number | null;
  durationAutoGenerate?: boolean;
  durationFr: string;
  durationAr: string;
  departureFrequencyFr: string;
  departureFrequencyAr: string;
  upcomingDates: string[];
  departureCities: string[];
  meetingPointAssignments?: TripMeetingPointAssignment[];
  meetingPointsAutoSync?: boolean;
  meetingPointsFr: string;
  meetingPointsAr: string;
  groupSizeLabelFr: string;
  groupSizeLabelAr: string;
  maxCapacity: number;
  startingPrice: number;
  previousPrice?: number | null;
  currency: string;
  highlightsFr: string[];
  highlightsAr: string[];
  inclusionsFr: string[];
  inclusionsAr: string[];
  exclusionsFr: string[];
  exclusionsAr: string[];
  itinerary: TripItineraryDay[];
  programFr?: string;
  programAr?: string;
  pricingOptions: TripPricingOption[];
  accommodationFr: string;
  accommodationAr: string;
  accommodation?: TripAccommodationDetails;
  transportFr: string;
  transportAr: string;
  transport?: TripTransportDetails;
  cancellationPolicyFr: string;
  cancellationPolicyAr: string;
  useDefaultCancellationPolicy?: boolean;
  importantInfoFr: string;
  importantInfoAr: string;
  specialOfferFr?: string;
  specialOfferAr?: string;
  coverImageUrl: string;
  thumbnailUrl: string;
  gallery: TripGalleryImage[];
  whatsappSlot: 'primary' | 'secondary';
  seoTitleFr: string;
  seoTitleAr: string;
  seoDescriptionFr: string;
  seoDescriptionAr: string;
  viewCount: number;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
}

export interface BookingRequest {
  id: string;
  bookingReference: string;
  idempotencyKey?: string;
  tripId: string;
  tripSlug: string;
  tripTitle: string;
  fullName: string;
  phone: string;
  email: string;
  preferredDeparture: string;
  departureCity: string;
  meetingPointId?: string;
  meetingPointName?: string;
  travelersCount: number;
  pricingOptionLabel: string;
  pricingOptionPrice: number;
  notes: string;
  language: Language;
  privacyAccepted: boolean;
  status: BookingStatus;
  internalNotes: string;
  emailStatus: EmailDeliveryStatus;
  emailError?: string;
  resendMessageId?: string;
  createdAt: string;
  updatedAt: string;
}

export interface PrivateTripRequest {
  id: string;
  requestReference: string;
  idempotencyKey?: string;
  fullName: string;
  phone: string;
  email: string;
  groupSize: number;
  desiredDestination: string;
  preferredDates: string;
  budget: string;
  tripType: string;
  requirements: string;
  language: Language;
  status: BookingStatus;
  internalNotes: string;
  emailStatus: EmailDeliveryStatus;
  emailError?: string;
  createdAt: string;
  updatedAt: string;
}

export interface TeamMember {
  id: string;
  fullName: string;
  roleFr: string;
  roleAr: string;
  bioFr: string;
  bioAr: string;
  photoUrl: string;
  instagramUrl: string;
  isPublished: boolean;
  sortOrder: number;
}

export interface Testimonial {
  id: string;
  customerName: string;
  city: string;
  rating: number;
  reviewText: string;
  tripSlug?: string;
  tripReference: string;
  reviewDate: string;
  avatarUrl?: string;
  isVerified: boolean;
  isApproved: boolean;
  isPublished: boolean;
  createdAt: string;
}

export interface FaqItem {
  id: string;
  questionFr: string;
  questionAr: string;
  answerFr: string;
  answerAr: string;
  isPublished: boolean;
  sortOrder: number;
}

export interface GalleryItem {
  id: string;
  imageUrl: string;
  thumbnailUrl: string;
  captionFr: string;
  captionAr: string;
  instagramLink: string;
  likesCount?: number | null;
  commentsCount?: number | null;
  isPublished: boolean;
  sortOrder: number;
}

export interface MediaAsset {
  id: string;
  fileName: string;
  storagePath: string;
  publicUrl: string;
  thumbnailUrl: string;
  folder: MediaFolder;
  altFr: string;
  altAr: string;
  mimeType: string;
  sizeBytes: number;
  width: number;
  height: number;
  sha256Hash: string;
  createdAt: string;
}

export interface LegalPage {
  slug: 'about' | 'terms' | 'privacy' | 'cancellation' | 'contact';
  titleFr: string;
  titleAr: string;
  contentFr: string;
  contentAr: string;
  updatedAt: string;
}

export interface ActivityLog {
  id: string;
  actorEmail: string;
  action: string;
  entityType: string;
  entityId?: string;
  details: string;
  createdAt: string;
}

export interface IntegrationStatus {
  supabaseDatabase: boolean;
  supabaseAuth: boolean;
  supabaseStorage: boolean;
  resendEmail: boolean;
  storageMode: 'supabase' | 'local_preview';
}

export interface PublicSiteBootstrap {
  settings: SiteSettings;
  homepage: HomepageConfig;
  headerNav: HeaderNavConfig;
  travelSections: HomepageTravelSection[];
  categories: TripCategory[];
  regions: TripRegion[];
  destinations: Destination[];
  trips: Trip[];
  team: TeamMember[];
  testimonials: Testimonial[];
  faqs: FaqItem[];
  gallery: GalleryItem[];
  legalPages: LegalPage[];
  tripDepartureOccupancy?: Record<string, Record<string, number>>;
  meta?: {
    dataSource: 'supabase' | 'local_preview';
    isEmptyDatabase: boolean;
  };
}

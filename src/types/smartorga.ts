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

export interface Trip {
  id: string;
  slug: string;
  categorySlug: string;
  destinationSlug: string;
  regionKey: 'north' | 'south' | 'atlas' | 'desert' | 'abroad';
  status: 'draft' | 'published';
  isFeatured: boolean;
  isPopular: boolean;
  titleFr: string;
  titleAr: string;
  locationLabelFr: string;
  locationLabelAr: string;
  shortDescriptionFr: string;
  shortDescriptionAr: string;
  fullDescriptionFr: string;
  fullDescriptionAr: string;
  durationFr: string;
  durationAr: string;
  departureFrequencyFr: string;
  departureFrequencyAr: string;
  upcomingDates: string[];
  departureCities: string[];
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
  pricingOptions: TripPricingOption[];
  accommodationFr: string;
  accommodationAr: string;
  transportFr: string;
  transportAr: string;
  cancellationPolicyFr: string;
  cancellationPolicyAr: string;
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
  categories: TripCategory[];
  destinations: Destination[];
  trips: Trip[];
  team: TeamMember[];
  testimonials: Testimonial[];
  faqs: FaqItem[];
  gallery: GalleryItem[];
  legalPages: LegalPage[];
}

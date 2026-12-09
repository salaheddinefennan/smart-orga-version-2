import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  Bus,
  CheckCircle2,
  ChevronDown,
  ChevronsDownUp,
  ChevronsUpDown,
  ChevronUp,
  Clock,
  Copy,
  Edit3,
  ExternalLink,
  Hotel,
  Image as ImageIcon,
  Info,
  Layers,
  ListChecks,
  Plus,
  Save,
  Send,
  Sparkles,
  Tag,
  Trash2,
  X,
} from 'lucide-react';
import { RichTextEditor } from '../components/RichTextEditor';
import { SmartImage } from '../components/SmartImage';
import { useSite } from '../context/SiteContext';
import {
  ACCOMMODATION_TYPE_OPTIONS,
  formatLegacyItineraryAsHtml,
  TRANSPORT_TYPE_OPTIONS,
} from '../lib/tripContent';
import {
  analyzeTripCompletion,
  syncPricingWithPackages,
  type SectionStatusSummary,
  type TripSectionId,
} from '../lib/tripEditorChecklist';
import { generateUniqueTripSlug } from '../lib/tripSlug';
import {
  DEFAULT_REGIONS,
  computeNextDepartureDate,
  extractDurationNumbersFromText,
  generateDepartureFrequencyLabels,
  generateDurationLabels,
  getOrderedDestinations,
  inferScheduleFromLegacyTrip,
  syncTripDestinationFields,
} from '../lib/tripScheduling';
import type {
  AccommodationType,
  BookingRequest,
  DepartureCityRecord,
  Destination,
  HomepageTravelSection,
  MediaAsset,
  MeetingPointRecord,
  SiteSettings,
  TransportType,
  Trip,
  TripAccommodationDetails,
  TripCategory,
  TripDepartureSchedule,
  TripDestinationStop,
  TripGalleryImage,
  TripImageDisplayMode,
  TripMeetingPointAssignment,
  TripRegion,
  TripTransportDetails,
} from '../types/smartorga';
import {
  formatMeetingPointsSummary,
  normalizeLibraryText,
} from '../lib/departureLibrary';
import { useAdminAuth } from './AdminAuthContext';
import { MediaPickerModal } from './MediaPickerModal';
import {
  EditableStringList,
  EXCLUSION_TEMPLATES,
  INCLUSION_TEMPLATES,
  PhotoArrayManager,
} from './TripListHelpers';
import {
  DepartureCitiesSelector,
  DepartureScheduleBuilder,
  DurationAutoGenerator,
  MeetingPointsLibrarySelector,
  MultiDestinationBuilder,
} from './TripSchedulingBuilder';

interface AdminTripsTabProps {
  trips: Trip[];
  categories: TripCategory[];
  regions?: TripRegion[];
  destinations?: Destination[];
  media: MediaAsset[];
  travelSections?: HomepageTravelSection[];
  settings?: SiteSettings;
  bookings?: BookingRequest[];
  departureCitiesLibrary?: DepartureCityRecord[];
  meetingPointsLibrary?: MeetingPointRecord[];
  onRefresh: () => Promise<void>;
  onNotify: (msg: string) => void;
}

type TripDraft = Omit<Trip, 'id' | 'viewCount' | 'createdAt' | 'updatedAt'>;

type PickerContext =
  | { kind: 'cover' }
  | { kind: 'gallery' }
  | { kind: 'accommodation' }
  | { kind: 'transport' }
  | { kind: 'richtext'; insertFn: (url: string, alt?: string) => void };

function createDefaultAccommodation(): TripAccommodationDetails {
  return {
    type: '',
    customTypeFr: '',
    customTypeAr: '',
    establishmentName: '',
    nights: null,
    descriptionFr: '',
    descriptionAr: '',
    detailsFr: '',
    detailsAr: '',
    photos: [],
  };
}

function createDefaultTransport(): TripTransportDetails {
  return {
    types: [],
    customTypeFr: '',
    customTypeAr: '',
    descriptionFr: '',
    descriptionAr: '',
    detailsFr: '',
    detailsAr: '',
    photos: [],
  };
}

const ALL_SECTION_IDS: TripSectionId[] = [
  'general',
  'duration',
  'scheduling',
  'presentation',
  'highlights',
  'program',
  'media',
  'pricing',
  'accommodation',
  'transport',
  'services',
  'logistics_seo',
];

function createDefaultOpenSections(isNew: boolean): Record<TripSectionId, boolean> {
  return {
    general: true,
    duration: isNew,
    scheduling: isNew,
    presentation: false,
    highlights: false,
    program: false,
    media: isNew,
    pricing: isNew,
    accommodation: false,
    transport: false,
    services: false,
    logistics_seo: false,
  };
}

function createBlankTrip(
  categories: TripCategory[],
  regions: TripRegion[],
  _media: MediaAsset[],
): TripDraft {
  const initialStops: TripDestinationStop[] = [
    {
      id: 'stop-1',
      nameFr: '',
      nameAr: '',
      isPrimary: true,
      sortOrder: 0,
    },
  ];
  const initialSchedule: TripDepartureSchedule = {
    mode: 'recurring_weekly',
    weekdays: ['fri'],
    startDate: null,
    endDate: null,
    isPaused: false,
  };
  const initialFreq = generateDepartureFrequencyLabels(initialSchedule);
  const initialDur = generateDurationLabels(3, 2)!;
  const defaultRegionKey = regions[0]?.key || 'atlas';

  return {
    slug: '',
    categorySlug: categories[0]?.slug || 'nature-randonnee',
    destinationSlug: '',
    destinationsList: initialStops,
    regionKey: defaultRegionKey,
    status: 'draft',
    hasBeenPublished: false,
    isFeatured: false,
    isPopular: false,
    isAvailable: true,
    imageDisplayMode: 'cover',
    nextDepartureDate: computeNextDepartureDate(initialSchedule),
    departureSchedule: initialSchedule,
    titleFr: '',
    titleAr: '',
    locationLabelFr: '',
    locationLabelAr: '',
    shortDescriptionFr: '',
    shortDescriptionAr: '',
    fullDescriptionFr: '',
    fullDescriptionAr: '',
    durationDays: 3,
    durationNights: 2,
    durationAutoGenerate: true,
    durationFr: initialDur.durationFr,
    durationAr: initialDur.durationAr,
    departureFrequencyFr: initialFreq.departureFrequencyFr,
    departureFrequencyAr: initialFreq.departureFrequencyAr,
    upcomingDates: [],
    departureCities: ['Casablanca', 'Rabat'],
    meetingPointAssignments: [],
    meetingPointsAutoSync: true,
    meetingPointsFr: '',
    meetingPointsAr: '',
    groupSizeLabelFr: '1 à 45 personnes',
    groupSizeLabelAr: 'من 1 إلى 45 شخصاً',
    maxCapacity: 45,
    startingPrice: 900,
    previousPrice: null,
    currency: 'MAD',
    highlightsFr: [],
    highlightsAr: [],
    inclusionsFr: [],
    inclusionsAr: [],
    exclusionsFr: [],
    exclusionsAr: [],
    itinerary: [],
    programFr: '',
    programAr: '',
    pricingOptions: [],
    accommodationFr: '',
    accommodationAr: '',
    accommodation: createDefaultAccommodation(),
    transportFr: '',
    transportAr: '',
    transport: createDefaultTransport(),
    cancellationPolicyFr: '',
    cancellationPolicyAr: '',
    useDefaultCancellationPolicy: true,
    importantInfoFr: '',
    importantInfoAr: '',
    specialOfferFr: '',
    specialOfferAr: '',
    coverImageUrl: '',
    thumbnailUrl: '',
    gallery: [],
    whatsappSlot: 'primary',
    seoTitleFr: '',
    seoTitleAr: '',
    seoDescriptionFr: '',
    seoDescriptionAr: '',
    sortOrder: 10,
  };
}

interface EditorSectionProps {
  id: TripSectionId;
  title: string;
  subtitle?: string;
  icon: React.ReactNode;
  isOpen: boolean;
  onToggle: () => void;
  summary?: SectionStatusSummary;
  isAr: boolean;
  children: React.ReactNode;
}

const EditorSection: React.FC<EditorSectionProps> = ({
  id,
  title,
  subtitle,
  icon,
  isOpen,
  onToggle,
  summary,
  isAr,
  children,
}) => {
  const countText = summary
    ? isAr
      ? summary.countBadgeAr
      : summary.countBadgeFr
    : undefined;

  return (
    <section
      id={`trip-section-${id}`}
      className={`scroll-mt-36 rounded-xl border bg-white overflow-hidden transition-colors ${
        summary?.status === 'warning'
          ? 'border-amber-300'
          : 'border-slate-200'
      }`}
    >
      <button
        type="button"
        aria-expanded={isOpen}
        onClick={onToggle}
        className="w-full flex items-center justify-between gap-3 px-4 sm:px-5 py-3 bg-slate-50/70 hover:bg-slate-50 text-start cursor-pointer"
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <span className="text-[#2D73A5] shrink-0">{icon}</span>
          <div className="min-w-0">
            <h3 className="text-sm font-bold text-slate-900 truncate">{title}</h3>
            {subtitle && <p className="text-[11px] text-slate-500 truncate">{subtitle}</p>}
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {countText && (
            <span className="hidden sm:inline-block rounded-md bg-white border border-slate-200 px-2 py-0.5 text-[11px] font-medium text-slate-600 tabular-nums">
              {countText}
            </span>
          )}
          {summary?.status === 'complete' && (
            <span
              title={isAr ? 'مكتمل' : 'Complet'}
              className="inline-flex items-center gap-1 rounded-md bg-emerald-50 border border-emerald-200 px-2 py-0.5 text-[11px] font-semibold text-[#119C63]"
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span className="hidden md:inline">{isAr ? 'مكتمل' : 'Complet'}</span>
            </span>
          )}
          {summary?.status === 'warning' && (
            <span className="inline-flex items-center gap-1 rounded-md bg-amber-50 border border-amber-200 px-2 py-0.5 text-[11px] font-semibold text-amber-800 tabular-nums">
              <AlertTriangle className="w-3.5 h-3.5 text-amber-600" />
              <span>
                {summary.missingItems.length}{' '}
                {isAr ? 'مطلوب' : summary.missingItems.length > 1 ? 'requis' : 'requis'}
              </span>
            </span>
          )}
          {summary?.status === 'optional_filled' && (
            <span
              title={isAr ? 'تمت التعبئة' : 'Renseigné'}
              className="inline-flex items-center gap-1 text-[#119C63]"
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
            </span>
          )}
          {summary?.languageGap && summary.status !== 'warning' && (
            <span
              title={isAr ? summary.languageGap.labelAr : summary.languageGap.labelFr}
              className="rounded-md bg-amber-50 border border-amber-200 px-1.5 py-0.5 text-[10px] font-semibold text-amber-700"
            >
              FR/AR
            </span>
          )}
          {isOpen ? (
            <ChevronUp className="w-4 h-4 text-slate-400 shrink-0" />
          ) : (
            <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" />
          )}
        </div>
      </button>
      {isOpen && <div className="p-4 sm:p-5 space-y-4 border-t border-slate-100">{children}</div>}
    </section>
  );
};

export const AdminTripsTab: React.FC<AdminTripsTabProps> = ({
  trips,
  categories,
  regions = [],
  destinations = [],
  media,
  travelSections = [],
  settings,
  bookings = [],
  departureCitiesLibrary = [],
  meetingPointsLibrary = [],
  onRefresh,
  onNotify,
}) => {
  const { lang } = useSite();
  const isAr = lang === 'ar';
  const { adminFetch } = useAdminAuth();

  const availableRegions = useMemo(
    () => (regions && regions.length > 0 ? regions : DEFAULT_REGIONS),
    [regions],
  );

  const [libraryCities, setLibraryCities] = useState<DepartureCityRecord[]>(departureCitiesLibrary);
  const [libraryMeetingPoints, setLibraryMeetingPoints] =
    useState<MeetingPointRecord[]>(meetingPointsLibrary);

  useEffect(() => {
    setLibraryCities(departureCitiesLibrary);
  }, [departureCitiesLibrary]);

  useEffect(() => {
    setLibraryMeetingPoints(meetingPointsLibrary);
  }, [meetingPointsLibrary]);

  const libraryCityMap = useMemo(
    () => new Map(libraryCities.map((c) => [c.id, c])),
    [libraryCities],
  );

  const saveCityToLibrary = async (cityName: string): Promise<DepartureCityRecord | null> => {
    const resp = await adminFetch('/api/admin/departure-library/cities', {
      method: 'POST',
      body: JSON.stringify({ name: cityName, upsertIfExists: true }),
    });
    const json = await resp.json().catch(() => ({}));
    if (resp.ok && json.city) {
      const saved = json.city as DepartureCityRecord;
      setLibraryCities((prev) => {
        const exists = prev.some((c) => c.id === saved.id);
        return exists ? prev.map((c) => (c.id === saved.id ? saved : c)) : [...prev, saved];
      });
      void onRefresh();
      return saved;
    }
    return null;
  };

  const saveMeetingPointToLibrary = async (params: {
    cityId: string;
    name: string;
    nameAr?: string;
    defaultTime?: string;
  }): Promise<MeetingPointRecord | null> => {
    const resp = await adminFetch('/api/admin/departure-library/meeting-points', {
      method: 'POST',
      body: JSON.stringify({ ...params, upsertIfExists: true }),
    });
    const json = await resp.json().catch(() => ({}));
    if (resp.ok && json.meetingPoint) {
      const saved = json.meetingPoint as MeetingPointRecord;
      setLibraryMeetingPoints((prev) => {
        const exists = prev.some((m) => m.id === saved.id);
        return exists ? prev.map((m) => (m.id === saved.id ? saved : m)) : [...prev, saved];
      });
      onNotify(
        json.duplicate
          ? isAr
            ? `تم ربط نقطة التجمع الموجودة « ${saved.name} » من المكتبة.`
            : `Point existant « ${saved.name} » réutilisé depuis la bibliothèque.`
          : isAr
            ? `تم حفظ « ${saved.name} » في المكتبة المركزية للرحلات القادمة.`
            : `« ${saved.name} » enregistré dans la bibliothèque centrale pour les prochains séjours.`,
      );
      void onRefresh();
      return saved;
    }
    return null;
  };

  const [editingId, setEditingId] = useState<string | 'new' | null>(null);
  const [draft, setDraft] = useState<TripDraft | null>(null);
  const [slugLocked, setSlugLocked] = useState(false);
  const [assignedSectionIds, setAssignedSectionIds] = useState<string[]>([]);
  const [openSections, setOpenSections] = useState<Record<TripSectionId, boolean>>(() =>
    createDefaultOpenSections(true),
  );
  const [savedSnapshot, setSavedSnapshot] = useState<string>('');
  const [confirmLeave, setConfirmLeave] = useState<boolean>(false);
  const [saving, setSaving] = useState(false);
  const [duplicatingId, setDuplicatingId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [pendingDelete, setPendingDelete] = useState<Trip | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [pickerContext, setPickerContext] = useState<PickerContext | null>(null);

  const otherTripSlugs = useMemo(
    () => trips.filter((t) => t.id !== editingId).map((t) => t.slug),
    [trips, editingId],
  );

  const buildSnapshot = (d: TripDraft | null, secIds: string[]): string => {
    if (!d) return '';
    return JSON.stringify({
      draft: d,
      assignedSectionIds: [...secIds].sort(),
    });
  };

  const isDirty = useMemo(() => {
    if (!editingId || !draft || !savedSnapshot) return false;
    return buildSnapshot(draft, assignedSectionIds) !== savedSnapshot;
  }, [editingId, draft, assignedSectionIds, savedSnapshot]);

  useEffect(() => {
    if (!isDirty) return;
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [isDirty]);

  const completion = useMemo(
    () => (draft ? analyzeTripCompletion(draft) : null),
    [draft],
  );

  const toggleSectionOpen = (sectionId: TripSectionId) => {
    setOpenSections((prev) => ({ ...prev, [sectionId]: !prev[sectionId] }));
  };

  const expandAllSections = () => {
    const next = {} as Record<TripSectionId, boolean>;
    for (const id of ALL_SECTION_IDS) next[id] = true;
    setOpenSections(next);
  };

  const collapseAllSections = () => {
    const next = {} as Record<TripSectionId, boolean>;
    for (const id of ALL_SECTION_IDS) next[id] = false;
    setOpenSections(next);
  };

  const navigateToSection = (sectionId: TripSectionId) => {
    setOpenSections((prev) => ({ ...prev, [sectionId]: true }));
    window.requestAnimationFrame(() => {
      const el = document.getElementById(`trip-section-${sectionId}`);
      el?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  };

  const forceCloseEditor = () => {
    setConfirmLeave(false);
    setEditingId(null);
    setDraft(null);
    setSlugLocked(false);
    setSavedSnapshot('');
    setErrorMsg(null);
  };

  const requestCloseEditor = () => {
    if (isDirty) {
      setConfirmLeave(true);
      return;
    }
    forceCloseEditor();
  };

  const openEditor = (trip?: Trip) => {
    setErrorMsg(null);
    setConfirmLeave(false);
    if (trip) {
      const { id: _id, viewCount: _vc, createdAt: _ca, updatedAt: _ua, ...rest } = trip;
      const cloned: TripDraft = JSON.parse(
        JSON.stringify({
          isAvailable: true,
          imageDisplayMode: 'cover',
          nextDepartureDate: '',
          useDefaultCancellationPolicy: true,
          ...rest,
        }),
      );

      // Hydrate general program from legacy itinerary if no explicit programFr/Ar was saved yet
      if (cloned.programFr === undefined && cloned.programAr === undefined && cloned.itinerary?.length) {
        cloned.programFr = formatLegacyItineraryAsHtml(cloned.itinerary, 'fr');
        cloned.programAr = formatLegacyItineraryAsHtml(cloned.itinerary, 'ar');
      } else {
        cloned.programFr = cloned.programFr ?? '';
        cloned.programAr = cloned.programAr ?? '';
      }

      // Hydrate structured accommodation if missing (do NOT guess 'hotel')
      if (!cloned.accommodation) {
        cloned.accommodation = {
          ...createDefaultAccommodation(),
          descriptionFr: cloned.accommodationFr || '',
          descriptionAr: cloned.accommodationAr || '',
        };
      } else {
        cloned.accommodation = {
          ...createDefaultAccommodation(),
          ...cloned.accommodation,
          photos: cloned.accommodation.photos || [],
        };
      }

      // Hydrate structured transport if missing
      if (!cloned.transport) {
        cloned.transport = {
          ...createDefaultTransport(),
          descriptionFr: cloned.transportFr || '',
          descriptionAr: cloned.transportAr || '',
        };
      } else {
        cloned.transport = {
          ...createDefaultTransport(),
          ...cloned.transport,
          types: cloned.transport.types || [],
          photos: cloned.transport.photos || [],
        };
      }

      cloned.pricingOptions = (cloned.pricingOptions || []).map((opt) => ({
        ...opt,
        benefitsFr: opt.benefitsFr || [],
        benefitsAr: opt.benefitsAr || [],
      }));

      // Hydrate structured multi-destinations, departure schedule, and duration numbers cleanly
      if (!cloned.destinationsList || cloned.destinationsList.length === 0) {
        cloned.destinationsList = getOrderedDestinations(trip, destinations);
      }
      if (!cloned.departureSchedule) {
        cloned.departureSchedule = inferScheduleFromLegacyTrip(trip);
      }
      if (cloned.durationDays === undefined || cloned.durationDays === null) {
        const parsedDur = extractDurationNumbersFromText(cloned.durationFr, cloned.durationAr);
        cloned.durationDays = parsedDur.days;
        cloned.durationNights = parsedDur.nights;
      }
      if (cloned.durationAutoGenerate === undefined) {
        cloned.durationAutoGenerate = true;
      }
      if (!cloned.meetingPointAssignments) {
        cloned.meetingPointAssignments = [];
      }
      if (cloned.meetingPointsAutoSync === undefined) {
        cloned.meetingPointsAutoSync =
          cloned.meetingPointAssignments.length > 0 || !cloned.meetingPointsFr?.trim();
      }

      const nextSections = travelSections
        .filter((s) => s.tripIds.includes(trip.id))
        .map((s) => s.id);
      const analysis = analyzeTripCompletion(cloned);
      const initialOpen = createDefaultOpenSections(false);
      for (const id of ALL_SECTION_IDS) {
        if (analysis.sections[id].status === 'warning') {
          initialOpen[id] = true;
        }
      }

      const isLocked = trip.status === 'published' || Boolean(trip.hasBeenPublished);
      setSlugLocked(isLocked);
      setEditingId(trip.id);
      setDraft(cloned);
      setAssignedSectionIds(nextSections);
      setOpenSections(initialOpen);
      setSavedSnapshot(buildSnapshot(cloned, nextSections));
    } else {
      const blank = createBlankTrip(categories, availableRegions, media);
      setSlugLocked(false);
      setEditingId('new');
      setDraft(blank);
      setAssignedSectionIds([]);
      setOpenSections(createDefaultOpenSections(true));
      setSavedSnapshot(buildSnapshot(blank, []));
    }
  };

  const toggleSectionAssignment = (sectionId: string) => {
    setAssignedSectionIds((prev) =>
      prev.includes(sectionId) ? prev.filter((id) => id !== sectionId) : [...prev, sectionId],
    );
  };

  const saveTripWithStatus = async (
    targetStatus: 'draft' | 'published',
    options?: { closeAfterDraft?: boolean },
  ) => {
    if (!draft) return;
    setSaving(true);
    setErrorMsg(null);
    try {
      if (
        typeof draft.durationDays === 'number' &&
        typeof draft.durationNights === 'number' &&
        draft.durationNights > draft.durationDays
      ) {
        setErrorMsg(
          isAr
            ? 'لا يمكن أن يتجاوز عدد الليالي عدد الأيام.'
            : 'Le nombre de nuits ne peut pas dépasser le nombre de jours.',
        );
        navigateToSection('duration');
        return;
      }

      const activeSchedule: TripDepartureSchedule =
        draft.departureSchedule || inferScheduleFromLegacyTrip(draft);
      if (
        activeSchedule.mode === 'recurring_weekly' &&
        activeSchedule.startDate &&
        activeSchedule.endDate &&
        activeSchedule.endDate < activeSchedule.startDate
      ) {
        setErrorMsg(
          isAr
            ? 'يجب أن يكون تاريخ نهاية التكرار مساوياً لتاريخ البداية أو بعده.'
            : 'La date de fin de récurrence doit être postérieure ou égale à la date de début.',
        );
        navigateToSection('scheduling');
        return;
      }

      const syncedDestinations = syncTripDestinationFields(
        draft.destinationsList || [],
        draft.destinationSlug || draft.regionKey || 'maroc',
        destinations,
      );

      if (targetStatus === 'published' && syncedDestinations.destinationsList.length === 0) {
        setErrorMsg(
          isAr
            ? 'يرجى إضافة وجهة واحدة على الأقل (بالفرنسية والعربية) قبل النشر.'
            : 'Veuillez ajouter au moins une destination (FR et AR) avant de publier.',
        );
        navigateToSection('general');
        return;
      }

      const acc = draft.accommodation || createDefaultAccommodation();
      const tr = draft.transport || createDefaultTransport();
      const cleanedPricingInput = draft.pricingOptions.map((opt) => ({
        ...opt,
        labelFr: opt.labelFr.trim(),
        labelAr: opt.labelAr.trim(),
        benefitsFr: (opt.benefitsFr || []).map((s) => s.trim()).filter(Boolean),
        benefitsAr: (opt.benefitsAr || []).map((s) => s.trim()).filter(Boolean),
      }));
      const syncedPricing = syncPricingWithPackages(
        draft.startingPrice,
        draft.previousPrice,
        cleanedPricingInput,
      );

      const computedNextDate = draft.departureSchedule
        ? computeNextDepartureDate(activeSchedule)
        : computeNextDepartureDate(activeSchedule) || draft.nextDepartureDate || '';

      const finalSlug =
        slugLocked && draft.slug
          ? draft.slug
          : generateUniqueTripSlug(
              draft.titleFr || draft.slug || '',
              otherTripSlugs,
              syncedDestinations.destinationsList[0]?.nameFr ||
                draft.regionKey ||
                'sejour',
            );

      const cleaned: TripDraft = {
        ...draft,
        slug: finalSlug,
        status: targetStatus,
        hasBeenPublished: slugLocked || targetStatus === 'published',
        destinationSlug:
          syncedDestinations.destinationSlug || draft.destinationSlug || draft.regionKey || 'maroc',
        destinationsList:
          syncedDestinations.destinationsList.length > 0
            ? syncedDestinations.destinationsList
            : draft.destinationsList || [],
        locationLabelFr:
          syncedDestinations.destinationsList.length > 0
            ? syncedDestinations.locationLabelFr
            : '',
        locationLabelAr:
          syncedDestinations.destinationsList.length > 0
            ? syncedDestinations.locationLabelAr
            : '',
        departureSchedule: activeSchedule,
        nextDepartureDate: computedNextDate,
        departureCities: draft.departureCities.map((c) => c.trim()).filter(Boolean),
        upcomingDates: draft.upcomingDates.map((d) => d.trim()).filter(Boolean),
        highlightsFr: draft.highlightsFr.map((s) => s.trim()).filter(Boolean),
        highlightsAr: draft.highlightsAr.map((s) => s.trim()).filter(Boolean),
        inclusionsFr: draft.inclusionsFr.map((s) => s.trim()).filter(Boolean),
        inclusionsAr: draft.inclusionsAr.map((s) => s.trim()).filter(Boolean),
        exclusionsFr: draft.exclusionsFr.map((s) => s.trim()).filter(Boolean),
        exclusionsAr: draft.exclusionsAr.map((s) => s.trim()).filter(Boolean),
        programFr: draft.programFr ?? '',
        programAr: draft.programAr ?? '',
        startingPrice: syncedPricing.startingPrice,
        previousPrice: syncedPricing.previousPrice,
        pricingOptions: syncedPricing.pricingOptions,
        accommodation: {
          ...acc,
          nights: acc.nights && acc.nights > 0 ? Number(acc.nights) : null,
          photos: acc.photos || [],
        },
        accommodationFr: acc.descriptionFr || '',
        accommodationAr: acc.descriptionAr || '',
        transport: {
          ...tr,
          types: tr.types || [],
          photos: tr.photos || [],
        },
        transportFr: tr.descriptionFr || '',
        transportAr: tr.descriptionAr || '',
      };

      if (targetStatus === 'published') {
        const check = analyzeTripCompletion(cleaned);
        if (!check.readyToPublish) {
          const previewLabels = check.missingRequired
            .slice(0, 4)
            .map((m) => (isAr ? m.labelAr : m.labelFr))
            .join(' • ');
          const extraCount = check.missingRequired.length - 4;
          setErrorMsg(
            isAr
              ? `لا يمكن النشر قبل إكمال الحقول المطلوبة: ${previewLabels}${extraCount > 0 ? ` (+${extraCount})` : ''}`
              : `Impossible de publier tant que des champs obligatoires manquent : ${previewLabels}${extraCount > 0 ? ` (+${extraCount} autre(s))` : ''}`,
          );
          navigateToSection(check.missingRequired[0].sectionId);
          return;
        }
      }

      const isNew = editingId === 'new';
      const resp = await adminFetch(isNew ? '/api/admin/trips' : `/api/admin/trips/${editingId}`, {
        method: isNew ? 'POST' : 'PUT',
        body: JSON.stringify(cleaned),
      });
      const json = await resp.json();
      if (!resp.ok) {
        const fieldErrs = json.fieldErrors
          ? Object.entries(json.fieldErrors)
              .map(([k, v]) => `${k}: ${(v as string[]).join(', ')}`)
              .join(' | ')
          : '';
        setErrorMsg(
          [json.error, fieldErrs].filter(Boolean).join(' — ') ||
            (isAr
              ? 'يرجى التحقق من صحة الحقول المدخلة.'
              : 'Vérifiez les champs saisis avant d’enregistrer.'),
        );
        return;
      }

      const savedTrip: Trip | undefined = json.trip;
      const savedTripId: string | undefined =
        savedTrip?.id || (isNew ? undefined : editingId || undefined);

      if (savedTripId && travelSections.length > 0) {
        const sectionUpdates = travelSections.filter((sec) => {
          const currentlyIn = sec.tripIds.includes(savedTripId);
          const shouldBeIn = assignedSectionIds.includes(sec.id);
          return currentlyIn !== shouldBeIn;
        });

        for (const sec of sectionUpdates) {
          const shouldBeIn = assignedSectionIds.includes(sec.id);
          const nextTripIds = shouldBeIn
            ? [...sec.tripIds, savedTripId]
            : sec.tripIds.filter((id) => id !== savedTripId);
          const { id: _sid, createdAt: _sc, updatedAt: _su, viewCount: _sv, ...secPayload } = sec;
          await adminFetch(`/api/admin/travel-sections/${sec.id}`, {
            method: 'PUT',
            body: JSON.stringify({ ...secPayload, tripIds: nextTripIds }),
          });
        }
      }

      await onRefresh();

      if (targetStatus === 'draft') {
        if (options?.closeAfterDraft) {
          forceCloseEditor();
        } else {
          const persistedDraft: TripDraft = savedTrip
            ? (() => {
                const { id: _i, viewCount: _v, createdAt: _c, updatedAt: _u, ...rest } = savedTrip;
                return { ...cleaned, ...rest, status: 'draft' };
              })()
            : cleaned;
          if (savedTripId) {
            setEditingId(savedTripId);
          }
          if (savedTrip && (savedTrip.status === 'published' || savedTrip.hasBeenPublished)) {
            setSlugLocked(true);
          }
          setDraft(persistedDraft);
          setSavedSnapshot(buildSnapshot(persistedDraft, assignedSectionIds));
        }
        onNotify(
          isAr
            ? 'تم حفظ المسودة بنجاح. يمكنك متابعة التعديل في أي وقت.'
            : 'Brouillon enregistré. Vous pouvez continuer à modifier ou revenir plus tard.',
        );
      } else {
        forceCloseEditor();
        onNotify(
          isNew
            ? isAr
              ? 'تم نشر الرحلة الجديدة بنجاح.'
              : 'Nouveau séjour publié avec succès.'
            : isAr
              ? 'تم تحديث الرحلة ونشرها.'
              : 'Séjour mis à jour et publié.',
        );
      }
    } finally {
      setSaving(false);
    }
  };

  const handleDuplicateById = async (sourceId: string, sourceTitle: string) => {
    if (duplicatingId) return;
    setDuplicatingId(sourceId);
    setErrorMsg(null);
    try {
      const resp = await adminFetch(`/api/admin/trips/${sourceId}/duplicate`, {
        method: 'POST',
      });
      const json = await resp.json().catch(() => ({}));
      if (!resp.ok || !json.trip) {
        const msg =
          json.error ||
          (isAr ? 'تعذر نسخ الرحلة.' : 'Impossible de dupliquer ce séjour.');
        setErrorMsg(msg);
        onNotify(msg);
        return;
      }
      await onRefresh();
      openEditor(json.trip as Trip);
      onNotify(
        isAr
          ? `تم نسخ « ${sourceTitle} » كمسودة مستقلة.`
          : `Séjour « ${sourceTitle} » dupliqué en brouillon indépendant (aucune réservation copiée).`,
      );
    } finally {
      setDuplicatingId(null);
    }
  };

  const confirmDelete = async () => {
    if (!pendingDelete) return;
    setDeleting(true);
    try {
      const resp = await adminFetch(`/api/admin/trips/${pendingDelete.id}`, { method: 'DELETE' });
      if (resp.ok) {
        await onRefresh();
        onNotify(isAr ? 'تم حذف الرحلة.' : 'Séjour supprimé.');
      }
    } finally {
      setDeleting(false);
      setPendingDelete(null);
    }
  };

  const toggleQuickStatus = async (trip: Trip) => {
    const { id, viewCount: _v, createdAt: _c, updatedAt: _u, ...rest } = trip;
    const nextStatus = trip.status === 'published' ? 'draft' : 'published';
    const resp = await adminFetch(`/api/admin/trips/${id}`, {
      method: 'PUT',
      body: JSON.stringify({ ...rest, status: nextStatus }),
    });
    const json = await resp.json().catch(() => ({}));
    if (resp.ok) {
      await onRefresh();
      onNotify(
        isAr
          ? `تم تغيير حالة الرحلة إلى: ${nextStatus === 'published' ? 'منشورة' : 'مسودة'}.`
          : `Séjour passé en statut : ${nextStatus === 'published' ? 'Publié' : 'Brouillon'}.`,
      );
    } else {
      const fieldErrs = json.fieldErrors
        ? Object.values(json.fieldErrors).flat().slice(0, 2).join(' ')
        : '';
      onNotify(
        [json.error, fieldErrs].filter(Boolean).join(' — ') ||
          (isAr
            ? 'تعذر النشر: افتح المسودة لإكمال الحقول الإلزامية.'
            : 'Publication impossible : ouvrez ce brouillon pour compléter les champs requis.'),
      );
    }
  };

  const handlePickerSelect = (
    items: Array<{ url: string; thumbnailUrl?: string; altFr: string; altAr: string }>,
  ) => {
    if (!draft || !pickerContext || items.length === 0) return;

    if (pickerContext.kind === 'cover') {
      const chosen = items[0];
      setDraft({
        ...draft,
        coverImageUrl: chosen.url,
        thumbnailUrl: chosen.thumbnailUrl || chosen.url,
      });
      return;
    }

    const toGalleryItems: TripGalleryImage[] = items.map((item, idx) => ({
      id: `img-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 6)}`,
      url: item.url,
      thumbnailUrl: item.thumbnailUrl || item.url,
      altFr: item.altFr,
      altAr: item.altAr,
    }));

    if (pickerContext.kind === 'gallery') {
      setDraft({ ...draft, gallery: [...draft.gallery, ...toGalleryItems] });
    } else if (pickerContext.kind === 'accommodation') {
      const prevAcc = draft.accommodation || createDefaultAccommodation();
      setDraft({
        ...draft,
        accommodation: {
          ...prevAcc,
          photos: [...(prevAcc.photos || []), ...toGalleryItems],
        },
      });
    } else if (pickerContext.kind === 'transport') {
      const prevTr = draft.transport || createDefaultTransport();
      setDraft({
        ...draft,
        transport: {
          ...prevTr,
          photos: [...(prevTr.photos || []), ...toGalleryItems],
        },
      });
    } else if (pickerContext.kind === 'richtext') {
      const first = items[0];
      pickerContext.insertFn(first.url, first.altFr || first.altAr || '');
    }
  };

  if (editingId && draft && completion) {
    const acc = draft.accommodation || createDefaultAccommodation();
    const tr = draft.transport || createDefaultTransport();
    const hasPackages = draft.pricingOptions.length > 0;
    const syncedPricingPreview = syncPricingWithPackages(
      draft.startingPrice,
      draft.previousPrice,
      draft.pricingOptions,
    );

    const toggleTransportType = (typeVal: TransportType) => {
      const current = tr.types || [];
      const exists = current.includes(typeVal);
      const nextTypes = exists
        ? current.filter((tItem) => tItem !== typeVal)
        : [...current, typeVal];
      setDraft({
        ...draft,
        transport: { ...tr, types: nextTypes },
      });
    };

    const appendServiceTemplate = (
      kind: 'inclusion' | 'exclusion',
      tpl: { fr: string; ar: string },
    ) => {
      if (kind === 'inclusion') {
        const nextFr = draft.inclusionsFr.includes(tpl.fr)
          ? draft.inclusionsFr
          : [...draft.inclusionsFr, tpl.fr];
        const nextAr = draft.inclusionsAr.includes(tpl.ar)
          ? draft.inclusionsAr
          : [...draft.inclusionsAr, tpl.ar];
        setDraft({ ...draft, inclusionsFr: nextFr, inclusionsAr: nextAr });
      } else {
        const nextFr = draft.exclusionsFr.includes(tpl.fr)
          ? draft.exclusionsFr
          : [...draft.exclusionsFr, tpl.fr];
        const nextAr = draft.exclusionsAr.includes(tpl.ar)
          ? draft.exclusionsAr
          : [...draft.exclusionsAr, tpl.ar];
        setDraft({ ...draft, exclusionsFr: nextFr, exclusionsAr: nextAr });
      }
    };

    const switchPricingMode = (mode: 'single' | 'packages') => {
      if (mode === 'single') {
        const synced = syncPricingWithPackages(
          draft.startingPrice,
          draft.previousPrice,
          draft.pricingOptions,
        );
        setDraft({
          ...draft,
          startingPrice: synced.startingPrice,
          previousPrice: synced.previousPrice,
          pricingOptions: [],
        });
      } else if (draft.pricingOptions.length === 0) {
        const starterPrice = Math.max(0, Number(draft.startingPrice) || 0);
        setDraft({
          ...draft,
          pricingOptions: [
            {
              id: `opt-${Date.now()}`,
              labelFr: 'Standard',
              labelAr: 'الباقة الأساسية',
              descriptionFr: '',
              descriptionAr: '',
              price: starterPrice,
              previousPrice: draft.previousPrice ?? null,
              isDefault: true,
              benefitsFr: [],
              benefitsAr: [],
            },
          ],
        });
      }
    };

    return (
      <form
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          void saveTripWithStatus(draft.status);
        }}
        className="space-y-4"
      >
        <MediaPickerModal
          isOpen={Boolean(pickerContext)}
          onClose={() => setPickerContext(null)}
          media={media}
          multiSelect={
            pickerContext?.kind === 'gallery' ||
            pickerContext?.kind === 'accommodation' ||
            pickerContext?.kind === 'transport'
          }
          onSelect={handlePickerSelect}
          onMediaRefresh={onRefresh}
          isAr={isAr}
        />

        {/* Compact Sticky Save & Status Bar */}
        <div className="bg-white/95 backdrop-blur-sm rounded-xl border border-slate-200 px-4 sm:px-5 py-3 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3 sticky top-16 z-20 shadow-sm">
          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-sm sm:text-base font-bold text-slate-900 truncate max-w-md">
                {editingId === 'new'
                  ? isAr
                    ? 'إنشاء رحلة جديدة'
                    : 'Créer un nouveau séjour'
                  : isAr
                    ? `تعديل : ${draft.titleAr || draft.titleFr || 'مسودة بدون عنوان'}`
                    : `Modifier : ${draft.titleFr || draft.titleAr || 'Brouillon sans titre'}`}
              </h2>
              <span
                className={`inline-flex items-center rounded-md px-2 py-0.5 text-[11px] font-bold ${
                  draft.status === 'published'
                    ? 'bg-emerald-50 text-[#119C63] border border-emerald-200'
                    : 'bg-slate-100 text-slate-700 border border-slate-200'
                }`}
              >
                {draft.status === 'published'
                  ? isAr
                    ? 'منشور'
                    : 'Publié'
                  : isAr
                    ? 'مسودة'
                    : 'Brouillon'}
              </span>
              {isDirty && (
                <span className="inline-flex items-center gap-1 rounded-md bg-amber-50 border border-amber-200 px-2 py-0.5 text-[11px] font-semibold text-amber-800">
                  <Clock className="w-3 h-3" />
                  <span>{isAr ? 'تغييرات غير محفوظة' : 'Non enregistré'}</span>
                </span>
              )}
            </div>
            <p className="text-[11px] text-slate-500">
              {isAr
                ? 'يمكنك حفظ المسودة في أي وقت؛ الحقول الإلزامية تُطلب فقط عند النشر.'
                : 'Enregistrez en brouillon à tout moment ; les champs obligatoires sont vérifiés uniquement à la publication.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {editingId !== 'new' && (
              <>
                <a
                  href={`/sejours/${draft.slug}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">{isAr ? 'معاينة' : 'Aperçu'}</span>
                </a>
                <button
                  type="button"
                  disabled={duplicatingId === editingId}
                  onClick={() =>
                    handleDuplicateById(
                      editingId,
                      draft.titleFr || draft.titleAr || draft.slug,
                    )
                  }
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer disabled:opacity-60"
                >
                  <Copy className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">
                    {duplicatingId === editingId
                      ? isAr
                        ? 'جاري النسخ...'
                        : 'Copie...'
                      : isAr
                        ? 'نسخ'
                        : 'Dupliquer'}
                  </span>
                </button>
              </>
            )}

            <button
              type="button"
              onClick={requestCloseEditor}
              className="inline-flex items-center gap-1 rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
              <span>{isAr ? 'إغلاق' : 'Fermer'}</span>
            </button>

            <button
              type="button"
              disabled={saving}
              onClick={() => void saveTripWithStatus('draft')}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#2D73A5] bg-white px-3.5 py-2 text-xs font-semibold text-[#2D73A5] hover:bg-[#EEF5FA] disabled:opacity-60 cursor-pointer"
            >
              <Save className="w-3.5 h-3.5" />
              <span>
                {saving
                  ? isAr
                    ? 'جاري الحفظ...'
                    : 'Enregistrement...'
                  : isAr
                    ? 'حفظ كمسودة'
                    : 'Enregistrer brouillon'}
              </span>
            </button>

            <button
              type="button"
              disabled={saving}
              onClick={() => void saveTripWithStatus('published')}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#2D73A5] px-4 py-2 text-xs font-semibold text-white hover:bg-[#235D87] disabled:opacity-60 cursor-pointer"
            >
              <Send className="w-3.5 h-3.5" />
              <span>
                {draft.status === 'published'
                  ? isAr
                    ? 'حفظ ونشر'
                    : 'Mettre à jour (Publié)'
                  : isAr
                    ? 'نشر الرحلة'
                    : 'Publier'}
              </span>
            </button>
          </div>
        </div>

        {/* Trip Completion Summary & Quick Jump */}
        <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-3">
              <div
                className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-bold ${
                  completion.readyToPublish
                    ? 'bg-emerald-50 text-[#119C63] border border-emerald-200'
                    : 'bg-amber-50 text-amber-800 border border-amber-200'
                }`}
              >
                {completion.readyToPublish ? (
                  <CheckCircle2 className="w-4 h-4" />
                ) : (
                  <AlertTriangle className="w-4 h-4 text-amber-600" />
                )}
                <span>
                  {completion.readyToPublish
                    ? isAr
                      ? 'جاهز للنشر'
                      : 'Prêt pour publication'
                    : isAr
                      ? `${completion.missingRequired.length} حقل إلزامي ناقص`
                      : `${completion.missingRequired.length} élément(s) requis manquant(s)`}
                </span>
              </div>

              <div className="text-xs text-slate-600 flex flex-wrap items-center gap-3 tabular-nums">
                <span>
                  <strong className="text-slate-900">
                    {completion.requiredSectionsCompleted}/{completion.requiredSectionsTotal}
                  </strong>{' '}
                  {isAr ? 'أقسام إلزامية مكتملة' : 'sections obligatoires'}
                </span>
                <span className="text-slate-300">•</span>
                <span>
                  <strong className="text-slate-900">
                    {completion.optionalSectionsFilled}/{completion.optionalSectionsTotal}
                  </strong>{' '}
                  {isAr ? 'أقسام اختيارية مملوءة' : 'sections optionnelles renseignées'}
                </span>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={expandAllSections}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                <ChevronsUpDown className="w-3.5 h-3.5" />
                <span>{isAr ? 'فتح الكل' : 'Tout déplier'}</span>
              </button>
              <button
                type="button"
                onClick={collapseAllSections}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                <ChevronsDownUp className="w-3.5 h-3.5" />
                <span>{isAr ? 'طي الكل' : 'Tout replier'}</span>
              </button>
            </div>
          </div>

          {completion.missingRequired.length > 0 && (
            <div className="rounded-lg border border-amber-200 bg-amber-50/70 p-2.5 space-y-1.5">
              <p className="text-[11px] font-bold text-amber-900">
                {isAr
                  ? 'انقر على أي عنصر للانتقال مباشرة إلى قسمه (اختياري للمسودة، إجباري للنشر):'
                  : 'Cliquez sur un élément pour accéder directement à sa section (facultatif en brouillon, requis pour publier) :'}
              </p>
              <div className="flex flex-wrap gap-1.5">
                {completion.missingRequired.map((item) => (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => navigateToSection(item.sectionId)}
                    className="inline-flex items-center gap-1 rounded-md border border-amber-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-amber-900 hover:bg-amber-100 cursor-pointer"
                  >
                    <AlertCircle className="w-3 h-3 text-amber-600 shrink-0" />
                    <span>{isAr ? item.labelAr : item.labelFr}</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {completion.languageGaps.length > 0 && (
            <div className="rounded-lg border border-sky-200 bg-sky-50/60 p-2.5 flex flex-wrap items-center gap-2">
              <span className="text-[11px] font-bold text-sky-900">
                {isAr ? 'تنبيه الترجمة FR/AR :' : 'Équilibre FR/AR :'}
              </span>
              {completion.languageGaps.map((gap) => (
                <button
                  key={gap.key}
                  type="button"
                  onClick={() => navigateToSection(gap.sectionId)}
                  className="inline-flex items-center gap-1 rounded-md border border-sky-200 bg-white px-2 py-0.5 text-[11px] font-medium text-sky-900 hover:bg-sky-100 cursor-pointer"
                >
                  <span>{isAr ? gap.labelAr : gap.labelFr}</span>
                </button>
              ))}
            </div>
          )}
        </div>

        {errorMsg && (
          <div className="rounded-xl border border-red-200 bg-red-50 p-3.5 text-xs text-red-800 flex items-start gap-2">
            <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
            <span>{errorMsg}</span>
          </div>
        )}

        {/* 1. General Trip Information & Destinations */}
        <EditorSection
          id="general"
          title={isAr ? '1. المعلومات العامة والوجهات' : '1. Informations générales & Destinations'}
          subtitle={
            isAr
              ? 'الوجهات، العنوان والوصف المختصر (FR / AR)'
              : 'Destinations multiples, titres, descriptions courtes et mise en avant'
          }
          icon={<Info className="w-4 h-4" />}
          isOpen={openSections.general}
          onToggle={() => toggleSectionOpen('general')}
          summary={completion.sections.general}
          isAr={isAr}
        >
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                {isAr ? 'الفئة' : 'Catégorie'}
              </label>
              <select
                value={draft.categorySlug}
                onChange={(e) => setDraft({ ...draft, categorySlug: e.target.value })}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs"
              >
                {categories.map((c) => (
                  <option key={c.id} value={c.slug}>
                    {isAr ? c.nameAr : c.nameFr}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                {isAr ? 'المنطقة' : 'Région'}
              </label>
              <select
                value={draft.regionKey}
                onChange={(e) =>
                  setDraft({ ...draft, regionKey: e.target.value })
                }
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs"
              >
                {availableRegions.map((reg) => (
                  <option key={reg.id} value={reg.key}>
                    {isAr ? reg.nameAr : reg.nameFr}
                  </option>
                ))}
                {draft.regionKey &&
                  !availableRegions.some((r) => r.key === draft.regionKey) && (
                    <option value={draft.regionKey}>{draft.regionKey}</option>
                  )}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                {isAr ? 'خط واتساب' : 'Ligne WhatsApp'}
              </label>
              <select
                value={draft.whatsappSlot}
                onChange={(e) =>
                  setDraft({ ...draft, whatsappSlot: e.target.value as 'primary' | 'secondary' })
                }
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs"
              >
                <option value="primary">Numéro Principal</option>
                <option value="secondary">Numéro Secondaire</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 bg-slate-50 rounded-xl p-4 border border-slate-200">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Affichage image carte
              </label>
              <select
                value={draft.imageDisplayMode || 'cover'}
                onChange={(e) =>
                  setDraft({ ...draft, imageDisplayMode: e.target.value as TripImageDisplayMode })
                }
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs"
              >
                <option value="cover">Photo paysage (remplir le cadre — cover)</option>
                <option value="contain">Affiche promo (sans rognage — contain)</option>
              </select>
            </div>
            <div className="flex flex-wrap items-center gap-4 pt-2 md:pt-5 text-xs">
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={draft.isAvailable !== false}
                  onChange={(e) => setDraft({ ...draft, isAvailable: e.target.checked })}
                />
                <span className="font-semibold text-slate-700">Places disponibles</span>
              </label>
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={draft.isPopular}
                  onChange={(e) => setDraft({ ...draft, isPopular: e.target.checked })}
                />
                <span className="font-semibold text-slate-700">Populaire</span>
              </label>
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={draft.isFeatured}
                  onChange={(e) => setDraft({ ...draft, isFeatured: e.target.checked })}
                />
                <span className="font-semibold text-slate-700">À la une (Hero)</span>
              </label>
            </div>
          </div>

          <MultiDestinationBuilder
            stops={draft.destinationsList || []}
            isAr={isAr}
            onChange={(nextStops) => {
              const synced = syncTripDestinationFields(
                nextStops,
                draft.destinationSlug || draft.regionKey || 'maroc',
                destinations,
              );
              setDraft({
                ...draft,
                destinationsList: nextStops,
                destinationSlug: synced.destinationSlug,
                locationLabelFr: synced.locationLabelFr,
                locationLabelAr: synced.locationLabelAr,
              });
            }}
          />

          {travelSections.length > 0 && (
            <div className="rounded-xl border border-slate-200 p-3.5 space-y-2">
              <div className="flex items-center gap-2">
                <Layers className="w-4 h-4 text-[#2D73A5]" />
                <span className="text-xs font-bold text-slate-900">
                  Sections de la page d’accueil (optionnel)
                </span>
              </div>
              <div className="flex flex-wrap gap-2">
                {travelSections.map((sec) => {
                  const checked = assignedSectionIds.includes(sec.id);
                  return (
                    <label
                      key={sec.id}
                      className={`inline-flex items-center gap-2 rounded-lg border px-3 py-1.5 text-xs font-semibold cursor-pointer transition-colors ${
                        checked
                          ? 'border-[#2D73A5] bg-[#2D73A5]/10 text-[#2D73A5]'
                          : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleSectionAssignment(sec.id)}
                      />
                      <span>{isAr ? sec.titleAr : sec.titleFr}</span>
                    </label>
                  );
                })}
              </div>
            </div>
          )}

          {/* Side-by-side FR (LTR) and AR (RTL) titles & short descriptions */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-2.5" dir="ltr">
              <h4 className="text-xs font-bold text-[#2D73A5]">Français (FR)</h4>
              <div>
                <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                  Titre du séjour (FR) <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  placeholder="Ex : Évasion Imlil & Désert d’Agafay"
                  value={draft.titleFr}
                  onChange={(e) => {
                    const nextTitleFr = e.target.value;
                    setDraft((prev) => {
                      if (!prev) return prev;
                      if (slugLocked) {
                        return { ...prev, titleFr: nextTitleFr };
                      }
                      const nextSlug = nextTitleFr.trim()
                        ? generateUniqueTripSlug(
                            nextTitleFr,
                            otherTripSlugs,
                            prev.destinationSlug || 'sejour',
                          )
                        : '';
                      return { ...prev, titleFr: nextTitleFr, slug: nextSlug };
                    });
                  }}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                  Résumé carte (FR) <span className="text-red-500">*</span>
                </label>
                <textarea
                  rows={2}
                  placeholder="Résumé affiché sur la carte du séjour..."
                  value={draft.shortDescriptionFr}
                  onChange={(e) => setDraft({ ...draft, shortDescriptionFr: e.target.value })}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                  Badge offre spéciale (FR, optionnel)
                </label>
                <input
                  type="text"
                  placeholder="Ex : -15% Early Booking"
                  value={draft.specialOfferFr || ''}
                  onChange={(e) => setDraft({ ...draft, specialOfferFr: e.target.value })}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs"
                />
              </div>
            </div>

            <div className="space-y-2.5" dir="rtl">
              <h4 className="text-xs font-bold text-[#119C63]">العربية (AR)</h4>
              <div>
                <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                  عنوان الرحلة بالعربية <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  placeholder="مثال: رحلة إمليل وصحراء أكافاي"
                  value={draft.titleAr}
                  onChange={(e) => setDraft({ ...draft, titleAr: e.target.value })}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                  وصف مختصر للبطاقة بالعربية <span className="text-red-500">*</span>
                </label>
                <textarea
                  rows={2}
                  placeholder="وصف مختصر يظهر على بطاقة الرحلة..."
                  value={draft.shortDescriptionAr}
                  onChange={(e) => setDraft({ ...draft, shortDescriptionAr: e.target.value })}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                  عرض خاص بالعربية (اختياري)
                </label>
                <input
                  type="text"
                  placeholder="مثال: خصم الحجز المبكر"
                  value={draft.specialOfferAr || ''}
                  onChange={(e) => setDraft({ ...draft, specialOfferAr: e.target.value })}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs"
                />
              </div>
            </div>
          </div>
        </EditorSection>

        {/* 2. Duration & Automatic Translations */}
        <EditorSection
          id="duration"
          title={isAr ? '2. المدة الزمنية والترجمة التلقائية' : '2. Durée du voyage & Traductions automatiques'}
          subtitle={
            isAr
              ? 'توليد تلقائي للمدة بالفرنسية والعربية مع حفظ التعديلات اليدوية'
              : 'Calcul jours/nuits avec génération FR/AR et protection des libellés personnalisés'
          }
          icon={<Clock className="w-4 h-4" />}
          isOpen={openSections.duration}
          onToggle={() => toggleSectionOpen('duration')}
          summary={completion.sections.duration}
          isAr={isAr}
        >
          <DurationAutoGenerator
            durationDays={draft.durationDays}
            durationNights={draft.durationNights}
            durationAutoGenerate={draft.durationAutoGenerate !== false}
            durationFr={draft.durationFr}
            durationAr={draft.durationAr}
            isAr={isAr}
            onChange={(patch) => setDraft({ ...draft, ...patch })}
          />

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-1">
            <div dir="ltr">
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Taille du groupe (FR, optionnel)
              </label>
              <input
                type="text"
                value={draft.groupSizeLabelFr}
                onChange={(e) => setDraft({ ...draft, groupSizeLabelFr: e.target.value })}
                placeholder="Ex : 1 à 45 personnes"
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs"
              />
            </div>
            <div dir="rtl">
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                حجم المجموعة (AR، اختياري)
              </label>
              <input
                type="text"
                value={draft.groupSizeLabelAr}
                onChange={(e) => setDraft({ ...draft, groupSizeLabelAr: e.target.value })}
                placeholder="مثال: من 1 إلى 45 شخصاً"
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs"
              />
            </div>
          </div>
        </EditorSection>

        {/* 3. Departure Scheduling & Availability */}
        <EditorSection
          id="scheduling"
          title={isAr ? '3. برمجة الانطلاقات والسعة' : '3. Planification des départs & Disponibilité'}
          subtitle={
            isAr
              ? 'تاريخ محدد، تواريخ متعددة، أو تكرار أسبوعي مستمر مع سعة مستقلة لكل موعد'
              : 'Date unique, dates multiples ou récurrence hebdomadaire (capacité indépendante par date)'
          }
          icon={<Clock className="w-4 h-4" />}
          isOpen={openSections.scheduling}
          onToggle={() => toggleSectionOpen('scheduling')}
          summary={completion.sections.scheduling}
          isAr={isAr}
        >
          <DepartureScheduleBuilder
            tripId={editingId !== 'new' ? editingId : undefined}
            schedule={draft.departureSchedule || inferScheduleFromLegacyTrip(draft)}
            departureFrequencyFr={draft.departureFrequencyFr}
            departureFrequencyAr={draft.departureFrequencyAr}
            maxCapacity={draft.maxCapacity}
            bookings={bookings}
            isAr={isAr}
            onChange={(patch) => setDraft({ ...draft, ...patch })}
          />
        </EditorSection>

        {/* 4. General Trip Description */}
        <EditorSection
          id="presentation"
          title={isAr ? '4. تقديم الرحلة (وصف عام)' : '4. Présentation générale du voyage'}
          subtitle={
            isAr
              ? 'اختياري : محتوى غني بالفرنسية والعربية (يُخفى إذا تُرك فارغاً)'
              : 'Optionnel : contenu libre et structuré FR/AR (masqué sur la page publique si vide)'
          }
          icon={<Edit3 className="w-4 h-4" />}
          isOpen={openSections.presentation}
          onToggle={() => toggleSectionOpen('presentation')}
          summary={completion.sections.presentation}
          isAr={isAr}
        >
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <RichTextEditor
              label="Présentation du voyage (FR)"
              value={draft.fullDescriptionFr}
              onChange={(val) => setDraft({ ...draft, fullDescriptionFr: val })}
              placeholder="Décrivez l’esprit du voyage, son ambiance, ce qui le rend unique..."
              onOpenMediaPicker={(insertFn) =>
                setPickerContext({ kind: 'richtext', insertFn })
              }
            />
            <RichTextEditor
              label="تقديم الرحلة (AR)"
              dir="rtl"
              value={draft.fullDescriptionAr}
              onChange={(val) => setDraft({ ...draft, fullDescriptionAr: val })}
              placeholder="صف أجواء الرحلة وتجربتها المميزة..."
              onOpenMediaPicker={(insertFn) =>
                setPickerContext({ kind: 'richtext', insertFn })
              }
            />
          </div>
        </EditorSection>

        {/* 5. Highlights / Key Points */}
        <EditorSection
          id="highlights"
          title={isAr ? '5. أبرز المميزات' : '5. Points forts'}
          subtitle={
            isAr
              ? 'اختياري : أضف، عدّل، احذف أو أعد ترتيب المميزات'
              : 'Optionnel : ajoutez, modifiez, supprimez et réorganisez les points forts'
          }
          icon={<Sparkles className="w-4 h-4" />}
          isOpen={openSections.highlights}
          onToggle={() => toggleSectionOpen('highlights')}
          summary={completion.sections.highlights}
          isAr={isAr}
        >
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            <EditableStringList
              title="Points forts (FR)"
              items={draft.highlightsFr}
              onChange={(next) => setDraft({ ...draft, highlightsFr: next })}
              placeholder="Ex : Nuit sous les étoiles dans le désert"
              addLabel="Ajouter un point fort"
            />
            <EditableStringList
              title="أبرز المميزات (AR)"
              dir="rtl"
              items={draft.highlightsAr}
              onChange={(next) => setDraft({ ...draft, highlightsAr: next })}
              placeholder="مثال: ليلة تحت النجوم في الصحراء"
              addLabel="إضافة ميزة"
            />
          </div>
        </EditorSection>

        {/* 6. General Itinerary */}
        <EditorSection
          id="program"
          title={isAr ? '6. البرنامج العام للرحلة' : '6. Programme général'}
          subtitle={
            isAr
              ? 'اختياري : برنامج حر بدون قيود الأيام (يُخفى إذا تُرك فارغاً)'
              : 'Optionnel : programme libre sans contrainte Jour 1 / Jour 2 (masqué si vide)'
          }
          icon={<ListChecks className="w-4 h-4" />}
          isOpen={openSections.program}
          onToggle={() => toggleSectionOpen('program')}
          summary={completion.sections.program}
          isAr={isAr}
        >
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <RichTextEditor
              label="Programme du voyage (FR)"
              value={draft.programFr ?? ''}
              onChange={(val) => setDraft({ ...draft, programFr: val })}
              placeholder="Rédigez le programme librement (étapes, activités, temps forts, horaires...)"
              onOpenMediaPicker={(insertFn) =>
                setPickerContext({ kind: 'richtext', insertFn })
              }
            />
            <RichTextEditor
              label="برنامج الرحلة (AR)"
              dir="rtl"
              value={draft.programAr ?? ''}
              onChange={(val) => setDraft({ ...draft, programAr: val })}
              placeholder="اكتب برنامج الرحلة بحرية كاملة..."
              onOpenMediaPicker={(insertFn) =>
                setPickerContext({ kind: 'richtext', insertFn })
              }
            />
          </div>
        </EditorSection>

        {/* 7. Trip Images & Gallery */}
        <EditorSection
          id="media"
          title={isAr ? '7. الصور ومعرض الرحلة' : '7. Images & Galerie du voyage'}
          subtitle={
            isAr
              ? 'صورة الغلاف الرئيسية (إجبارية للنشر) ومعرض الصور الاختياري'
              : 'Image principale (requise pour publier) et galerie réorganisable'
          }
          icon={<ImageIcon className="w-4 h-4" />}
          isOpen={openSections.media}
          onToggle={() => toggleSectionOpen('media')}
          summary={completion.sections.media}
          isAr={isAr}
        >
          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-bold text-slate-800">
                Image de couverture <span className="text-red-500">*</span>
              </span>
              <button
                type="button"
                onClick={() => setPickerContext({ kind: 'cover' })}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#2D73A5] px-3 py-1.5 text-xs font-semibold text-white cursor-pointer"
              >
                <ImageIcon className="w-3.5 h-3.5" />
                <span>Choisir / Téléverser</span>
              </button>
            </div>
            <div className="flex flex-col sm:flex-row items-start sm:items-center gap-3">
              <div className="w-32 h-22 rounded-lg overflow-hidden bg-slate-200 border border-slate-200 shrink-0 flex items-center justify-center">
                {draft.coverImageUrl ? (
                  <SmartImage
                    src={draft.coverImageUrl}
                    alt={draft.titleFr || 'Couverture'}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <ImageIcon className="w-6 h-6 text-slate-400" />
                )}
              </div>
              <input
                type="text"
                dir="ltr"
                placeholder="https://... ou choisissez depuis la médiathèque"
                value={draft.coverImageUrl}
                onChange={(e) =>
                  setDraft({ ...draft, coverImageUrl: e.target.value, thumbnailUrl: e.target.value })
                }
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs"
              />
            </div>
          </div>

          <PhotoArrayManager
            title={`Galerie du séjour (${draft.gallery.length} photo(s))`}
            photos={draft.gallery}
            onChange={(next) => setDraft({ ...draft, gallery: next })}
            onAddClick={() => setPickerContext({ kind: 'gallery' })}
            coverImageUrl={draft.coverImageUrl}
            onSetCover={(img) =>
              setDraft({
                ...draft,
                coverImageUrl: img.url,
                thumbnailUrl: img.thumbnailUrl || img.url,
              })
            }
          />
        </EditorSection>

        {/* 8. Pricing & Packages */}
        <EditorSection
          id="pricing"
          title={isAr ? '8. الأسعار والباقات' : '8. Tarifs & Formules'}
          subtitle={
            isAr
              ? 'اختر بين سعر واحد بسيط أو باقات متعددة (يتم توحيد السعر تلقائياً دون تعارض)'
              : 'Choisissez un tarif unique ou plusieurs formules — le prix « dès » est synchronisé automatiquement'
          }
          icon={<Tag className="w-4 h-4" />}
          isOpen={openSections.pricing}
          onToggle={() => toggleSectionOpen('pricing')}
          summary={completion.sections.pricing}
          isAr={isAr}
        >
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-3">
            <div className="inline-flex rounded-lg border border-slate-200 bg-white p-1 gap-1">
              <button
                type="button"
                onClick={() => switchPricingMode('single')}
                className={`rounded-md px-3 py-1.5 text-xs font-semibold cursor-pointer transition-colors ${
                  !hasPackages
                    ? 'bg-[#2D73A5] text-white'
                    : 'text-slate-600 hover:bg-slate-50'
                }`}
              >
                {isAr ? 'سعر واحد' : 'Tarif unique'}
              </button>
              <button
                type="button"
                onClick={() => switchPricingMode('packages')}
                className={`rounded-md px-3 py-1.5 text-xs font-semibold cursor-pointer transition-colors ${
                  hasPackages
                    ? 'bg-[#2D73A5] text-white'
                    : 'text-slate-600 hover:bg-slate-50'
                }`}
              >
                {isAr ? 'باقات متعددة' : 'Plusieurs formules'}
              </button>
            </div>

            <div className="text-xs text-slate-600 tabular-nums">
              {hasPackages ? (
                <span>
                  {isAr ? 'السعر الابتدائي المحسوب تلقائياً :' : 'Prix affiché sur les cartes (auto) :'}{' '}
                  <strong className="text-slate-900">
                    {syncedPricingPreview.startingPrice} {draft.currency || 'MAD'}
                  </strong>
                </span>
              ) : (
                <span>
                  {isAr
                    ? 'لا توجد باقات إضافية — يظهر السعر الرئيسي فقط.'
                    : 'Mode tarif simple : aucune carte de formule affichée publiquement.'}
                </span>
              )}
            </div>
          </div>

          {!hasPackages ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 max-w-xl">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Prix principal (MAD) <span className="text-red-500">*</span>
                </label>
                <input
                  type="number"
                  min={0}
                  value={draft.startingPrice}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      startingPrice: Math.max(0, Number(e.target.value) || 0),
                    })
                  }
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs tabular-nums"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Ancien prix barré (optionnel)
                </label>
                <input
                  type="number"
                  min={0}
                  value={draft.previousPrice ?? ''}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      previousPrice: e.target.value ? Number(e.target.value) : null,
                    })
                  }
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs tabular-nums"
                />
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs text-slate-500">
                  {isAr
                    ? 'البطاقات العامة تعرض أرخص باقة كسعر ابتدائي تلقائياً لمنع أي تضارب في الأسعار.'
                    : 'Le tarif « dès » des cartes publiques reprend automatiquement le prix de la formule la plus avantageuse.'}
                </p>
                <button
                  type="button"
                  onClick={() => {
                    const nextOptions = [
                      ...draft.pricingOptions,
                      {
                        id: `opt-${Date.now()}`,
                        labelFr: '',
                        labelAr: '',
                        descriptionFr: '',
                        descriptionAr: '',
                        price: syncedPricingPreview.startingPrice,
                        previousPrice: null,
                        isDefault: draft.pricingOptions.length === 0,
                        benefitsFr: [],
                        benefitsAr: [],
                      },
                    ];
                    const synced = syncPricingWithPackages(
                      draft.startingPrice,
                      draft.previousPrice,
                      nextOptions,
                    );
                    setDraft({
                      ...draft,
                      startingPrice: synced.startingPrice,
                      previousPrice: synced.previousPrice,
                      pricingOptions: synced.pricingOptions,
                    });
                  }}
                  className="inline-flex items-center gap-1 rounded-lg bg-[#2D73A5] px-3 py-1.5 text-xs font-semibold text-white cursor-pointer shrink-0"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>{isAr ? 'إضافة باقة' : 'Ajouter une formule'}</span>
                </button>
              </div>

              {draft.pricingOptions.map((opt, idx) => {
                const updatePackage = (patch: Partial<typeof opt>) => {
                  const next = draft.pricingOptions.map((item, i) =>
                    i === idx ? { ...item, ...patch } : item,
                  );
                  const synced = syncPricingWithPackages(
                    draft.startingPrice,
                    draft.previousPrice,
                    next,
                  );
                  setDraft({
                    ...draft,
                    startingPrice: synced.startingPrice,
                    previousPrice: synced.previousPrice,
                    pricingOptions: synced.pricingOptions,
                  });
                };

                return (
                  <div
                    key={opt.id}
                    className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-3"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
                        <input
                          type="radio"
                          name="default-formula"
                          checked={opt.isDefault}
                          onChange={() => {
                            const next = draft.pricingOptions.map((o, i) => ({
                              ...o,
                              isDefault: i === idx,
                            }));
                            setDraft({ ...draft, pricingOptions: next });
                          }}
                        />
                        <span>Formule par défaut</span>
                      </label>
                      <button
                        type="button"
                        onClick={() => {
                          const remaining = draft.pricingOptions.filter((_, i) => i !== idx);
                          const synced = syncPricingWithPackages(
                            draft.startingPrice,
                            draft.previousPrice,
                            remaining,
                          );
                          setDraft({
                            ...draft,
                            startingPrice: synced.startingPrice,
                            previousPrice: synced.previousPrice,
                            pricingOptions: synced.pricingOptions,
                          });
                        }}
                        className="inline-flex items-center gap-1 text-xs font-semibold text-red-600 hover:underline cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Supprimer cette formule</span>
                      </button>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5">
                      <input
                        type="text"
                        placeholder="Nom formule FR (ex: VIP) *"
                        value={opt.labelFr}
                        onChange={(e) => updatePackage({ labelFr: e.target.value })}
                        className="rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs"
                      />
                      <input
                        type="text"
                        dir="rtl"
                        placeholder="اسم الباقة بالعربية *"
                        value={opt.labelAr}
                        onChange={(e) => updatePackage({ labelAr: e.target.value })}
                        className="rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs"
                      />
                      <input
                        type="number"
                        min={0}
                        placeholder="Prix MAD *"
                        value={opt.price}
                        onChange={(e) =>
                          updatePackage({ price: Math.max(0, Number(e.target.value) || 0) })
                        }
                        className="rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs tabular-nums"
                      />
                      <input
                        type="number"
                        min={0}
                        placeholder="Ancien prix (opt.)"
                        value={opt.previousPrice ?? ''}
                        onChange={(e) =>
                          updatePackage({
                            previousPrice: e.target.value ? Number(e.target.value) : null,
                          })
                        }
                        className="rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs tabular-nums"
                      />
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                      <input
                        type="text"
                        placeholder="Description courte (FR, optionnel)"
                        value={opt.descriptionFr}
                        onChange={(e) => updatePackage({ descriptionFr: e.target.value })}
                        className="rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs"
                      />
                      <input
                        type="text"
                        dir="rtl"
                        placeholder="وصف مختصر للباقة بالعربية (اختياري)"
                        value={opt.descriptionAr}
                        onChange={(e) => updatePackage({ descriptionAr: e.target.value })}
                        className="rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs"
                      />
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2 border-t border-slate-200/70">
                      <EditableStringList
                        title="Avantages inclus (FR)"
                        items={opt.benefitsFr || []}
                        onChange={(nextB) => updatePackage({ benefitsFr: nextB })}
                        placeholder="Ex : Chambre single ou vue mer"
                        addLabel="Ajouter"
                      />
                      <EditableStringList
                        title="المزايا المشمولة (AR)"
                        dir="rtl"
                        items={opt.benefitsAr || []}
                        onChange={(nextB) => updatePackage({ benefitsAr: nextB })}
                        placeholder="مثال: غرفة فردية أو إطلالة بحرية"
                        addLabel="إضافة"
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </EditorSection>

        {/* 9. Accommodation */}
        <EditorSection
          id="accommodation"
          title={isAr ? '9. الإقامة' : '9. Hébergement'}
          subtitle={
            isAr
              ? 'اختياري (فندق، رياض، مخيم صحراوي، أنواع متعددة...) — يُخفى إذا تُرك فارغاً'
              : 'Optionnel : Hôtel, Appartement, Riad, Camp du désert, Bivouac, Plusieurs types... (masqué si vide)'
          }
          icon={<Hotel className="w-4 h-4" />}
          isOpen={openSections.accommodation}
          onToggle={() => toggleSectionOpen('accommodation')}
          summary={completion.sections.accommodation}
          isAr={isAr}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] text-slate-500">
              {isAr
                ? 'جميع حقول الإقامة اختيارية وتُدار بشكل مستقل عن النقل.'
                : 'Tous les champs d’hébergement sont facultatifs et indépendants du transport.'}
            </span>
            {completion.sections.accommodation.status === 'optional_filled' && (
              <button
                type="button"
                onClick={() =>
                  setDraft({
                    ...draft,
                    accommodation: createDefaultAccommodation(),
                    accommodationFr: '',
                    accommodationAr: '',
                  })
                }
                className="text-[11px] font-semibold text-red-600 hover:underline cursor-pointer"
              >
                {isAr ? 'مسح الإقامة' : 'Effacer l’hébergement'}
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Type d’hébergement (optionnel)
              </label>
              <select
                value={acc.type}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    accommodation: {
                      ...acc,
                      type: e.target.value as AccommodationType | '',
                    },
                  })
                }
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs"
              >
                <option value="">— Aucun / Non spécifié —</option>
                {ACCOMMODATION_TYPE_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {isAr ? opt.labelAr : opt.labelFr}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Nom de l’établissement (optionnel)
              </label>
              <input
                type="text"
                placeholder="Ex : Riad Atlas / Camp Dunes..."
                value={acc.establishmentName || ''}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    accommodation: { ...acc, establishmentName: e.target.value },
                  })
                }
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Nombre de nuits (optionnel)
              </label>
              <input
                type="number"
                min={0}
                max={90}
                placeholder="Ex : 2"
                value={acc.nights ?? ''}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    accommodation: {
                      ...acc,
                      nights: e.target.value ? Number(e.target.value) : null,
                    },
                  })
                }
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs tabular-nums"
              />
            </div>
          </div>

          {(acc.type === 'autre' || acc.type === 'multiple') && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 bg-sky-50/70 p-3 rounded-xl border border-sky-200">
              <input
                type="text"
                placeholder={
                  acc.type === 'multiple'
                    ? 'Précisez les hébergements (FR, opt.) — ex : Riad + Bivouac'
                    : 'Type personnalisé (FR) — ex : Refuge de montagne'
                }
                value={acc.customTypeFr || ''}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    accommodation: { ...acc, customTypeFr: e.target.value },
                  })
                }
                className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs"
              />
              <input
                type="text"
                dir="rtl"
                placeholder={
                  acc.type === 'multiple'
                    ? 'توضيح أنواع الإقامة (AR، اختياري)'
                    : 'نوع الإقامة المخصص (AR)'
                }
                value={acc.customTypeAr || ''}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    accommodation: { ...acc, customTypeAr: e.target.value },
                  })
                }
                className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs"
              />
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-2" dir="ltr">
              <textarea
                rows={2}
                placeholder="Description de l’hébergement (FR, optionnel)"
                value={acc.descriptionFr || ''}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    accommodation: { ...acc, descriptionFr: e.target.value },
                  })
                }
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs"
              />
              <textarea
                rows={2}
                placeholder="Détails complémentaires : confort, chambres, vue, pension... (FR, opt.)"
                value={acc.detailsFr || ''}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    accommodation: { ...acc, detailsFr: e.target.value },
                  })
                }
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs"
              />
            </div>
            <div className="space-y-2" dir="rtl">
              <textarea
                rows={2}
                placeholder="وصف الإقامة بالعربية (اختياري)"
                value={acc.descriptionAr || ''}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    accommodation: { ...acc, descriptionAr: e.target.value },
                  })
                }
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs"
              />
              <textarea
                rows={2}
                placeholder="تفاصيل إضافية: الغرف، الوجبات، التجهيزات... (اختياري)"
                value={acc.detailsAr || ''}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    accommodation: { ...acc, detailsAr: e.target.value },
                  })
                }
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs"
              />
            </div>
          </div>

          <PhotoArrayManager
            title={`Photos de l’hébergement (${(acc.photos || []).length})`}
            photos={acc.photos || []}
            onChange={(nextPhotos) =>
              setDraft({
                ...draft,
                accommodation: { ...acc, photos: nextPhotos },
              })
            }
            onAddClick={() => setPickerContext({ kind: 'accommodation' })}
            emptyLabel="Aucune photo d’hébergement (optionnel)."
          />
        </EditorSection>

        {/* 10. Transportation */}
        <EditorSection
          id="transport"
          title={isAr ? '10. النقل والمواصلات' : '10. Transport'}
          subtitle={
            isAr
              ? 'اختياري ومستقل عن الإقامة — يُخفى تلقائياً إذا تُرك فارغاً'
              : 'Optionnel et indépendant de l’hébergement — masqué si vide'
          }
          icon={<Bus className="w-4 h-4" />}
          isOpen={openSections.transport}
          onToggle={() => toggleSectionOpen('transport')}
          summary={completion.sections.transport}
          isAr={isAr}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="block text-xs font-semibold text-slate-700">
              Modes de transport inclus (optionnel)
            </span>
            {completion.sections.transport.status === 'optional_filled' && (
              <button
                type="button"
                onClick={() =>
                  setDraft({
                    ...draft,
                    transport: createDefaultTransport(),
                    transportFr: '',
                    transportAr: '',
                  })
                }
                className="text-[11px] font-semibold text-red-600 hover:underline cursor-pointer"
              >
                {isAr ? 'مسح النقل' : 'Effacer le transport'}
              </button>
            )}
          </div>

          <div className="flex flex-wrap gap-2">
            {TRANSPORT_TYPE_OPTIONS.map((opt) => {
              const checked = (tr.types || []).includes(opt.value);
              return (
                <label
                  key={opt.value}
                  className={`inline-flex items-center gap-2 rounded-lg border px-3 py-1.5 text-xs font-semibold cursor-pointer transition-colors ${
                    checked
                      ? 'border-[#2D73A5] bg-[#2D73A5]/10 text-[#2D73A5]'
                      : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => toggleTransportType(opt.value)}
                  />
                  <span>{isAr ? opt.labelAr : opt.labelFr}</span>
                </label>
              );
            })}
          </div>

          {(tr.types || []).includes('autre') && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 bg-sky-50/70 p-3 rounded-xl border border-sky-200">
              <input
                type="text"
                placeholder="Autre moyen de transport (FR) — ex : 4x4 Sahara"
                value={tr.customTypeFr || ''}
                onChange={(e) =>
                  setDraft({ ...draft, transport: { ...tr, customTypeFr: e.target.value } })
                }
                className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs"
              />
              <input
                type="text"
                dir="rtl"
                placeholder="وسيلة نقل أخرى (AR)"
                value={tr.customTypeAr || ''}
                onChange={(e) =>
                  setDraft({ ...draft, transport: { ...tr, customTypeAr: e.target.value } })
                }
                className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs"
              />
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-2" dir="ltr">
              <textarea
                rows={2}
                placeholder="Description du transport (FR, optionnel)"
                value={tr.descriptionFr || ''}
                onChange={(e) =>
                  setDraft({ ...draft, transport: { ...tr, descriptionFr: e.target.value } })
                }
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs"
              />
              <textarea
                rows={2}
                placeholder="Détails complémentaires (climatisation, transferts, bagages... FR)"
                value={tr.detailsFr || ''}
                onChange={(e) =>
                  setDraft({ ...draft, transport: { ...tr, detailsFr: e.target.value } })
                }
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs"
              />
            </div>
            <div className="space-y-2" dir="rtl">
              <textarea
                rows={2}
                placeholder="وصف النقل بالعربية (اختياري)"
                value={tr.descriptionAr || ''}
                onChange={(e) =>
                  setDraft({ ...draft, transport: { ...tr, descriptionAr: e.target.value } })
                }
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs"
              />
              <textarea
                rows={2}
                placeholder="تفاصيل إضافية للنقل بالعربية (اختياري)"
                value={tr.detailsAr || ''}
                onChange={(e) =>
                  setDraft({ ...draft, transport: { ...tr, detailsAr: e.target.value } })
                }
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs"
              />
            </div>
          </div>

          <PhotoArrayManager
            title={`Photos du transport (${(tr.photos || []).length})`}
            photos={tr.photos || []}
            onChange={(nextPhotos) =>
              setDraft({ ...draft, transport: { ...tr, photos: nextPhotos } })
            }
            onAddClick={() => setPickerContext({ kind: 'transport' })}
            emptyLabel="Aucune photo de transport (optionnel)."
          />
        </EditorSection>

        {/* 11. Included & Excluded Services */}
        <EditorSection
          id="services"
          title={isAr ? '11. الخدمات المشمولة وغير المشمولة' : '11. Services inclus & non inclus'}
          subtitle={
            isAr
              ? 'اختياري : أضف، عدّل، احذف أو أعد الترتيب بحرية (يُخفى إذا تُرك فارغاً)'
              : 'Optionnel : aucune valeur imposée par défaut ; masqué sur la page publique si vide'
          }
          icon={<ListChecks className="w-4 h-4" />}
          isOpen={openSections.services}
          onToggle={() => toggleSectionOpen('services')}
          summary={completion.sections.services}
          isAr={isAr}
        >
          <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3 space-y-2">
            <p className="text-[11px] font-semibold text-slate-600">
              {isAr
                ? 'اقتراحات اختيارية (أضف بنقرة واحدة بالفرنسية والعربية معاً) :'
                : 'Suggestions facultatives (clic pour ajouter en FR + AR) :'}
            </p>
            <div className="flex flex-wrap gap-1.5">
              {INCLUSION_TEMPLATES.map((tpl) => (
                <button
                  key={tpl.fr}
                  type="button"
                  onClick={() => appendServiceTemplate('inclusion', tpl)}
                  className="inline-flex items-center gap-1 rounded-md border border-emerald-200 bg-white px-2 py-1 text-[11px] font-medium text-emerald-800 hover:bg-emerald-50 cursor-pointer"
                >
                  <Plus className="w-3 h-3" />
                  <span>{isAr ? tpl.ar : tpl.fr}</span>
                </button>
              ))}
              {EXCLUSION_TEMPLATES.map((tpl) => (
                <button
                  key={tpl.fr}
                  type="button"
                  onClick={() => appendServiceTemplate('exclusion', tpl)}
                  className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-100 cursor-pointer"
                >
                  <Plus className="w-3 h-3" />
                  <span>
                    {isAr ? `غير مشمول: ${tpl.ar}` : `Non inclus : ${tpl.fr}`}
                  </span>
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <EditableStringList
              title="Ce qui est inclus (FR)"
              items={draft.inclusionsFr}
              onChange={(next) => setDraft({ ...draft, inclusionsFr: next })}
              placeholder="Ex : Transport touristique climatisé"
              addLabel="Ajouter un élément inclus"
            />
            <EditableStringList
              title="ما يشمله البرنامج (AR)"
              dir="rtl"
              items={draft.inclusionsAr}
              onChange={(next) => setDraft({ ...draft, inclusionsAr: next })}
              placeholder="مثال: النقل السياحي المكيف"
              addLabel="إضافة عنصر مشمول"
            />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-4 border-t border-slate-100">
            <EditableStringList
              title="Non inclus (FR)"
              items={draft.exclusionsFr}
              onChange={(next) => setDraft({ ...draft, exclusionsFr: next })}
              placeholder="Ex : Dépenses personnelles"
              addLabel="Ajouter un élément non inclus"
            />
            <EditableStringList
              title="غير مشمول في السعر (AR)"
              dir="rtl"
              items={draft.exclusionsAr}
              onChange={(next) => setDraft({ ...draft, exclusionsAr: next })}
              placeholder="مثال: المصاريف الشخصية"
              addLabel="إضافة عنصر غير مشمول"
            />
          </div>
        </EditorSection>

        {/* 12. Departure Cities, Meeting Points & SEO */}
        <EditorSection
          id="logistics_seo"
          title={
            isAr
              ? '12. مدن الانطلاق، نقاط التجمع و SEO'
              : '12. Villes de départ, Points de rencontre & SEO'
          }
          subtitle={
            isAr
              ? 'مدن الانطلاق (إجباري للنشر) والمعلومات العملية و SEO الاختيارية'
              : 'Villes de départ (requises pour publier), points de rendez-vous et métadonnées SEO'
          }
          icon={<Info className="w-4 h-4" />}
          isOpen={openSections.logistics_seo}
          onToggle={() => toggleSectionOpen('logistics_seo')}
          summary={completion.sections.logistics_seo}
          isAr={isAr}
        >
          <DepartureCitiesSelector
            selectedCities={draft.departureCities}
            globalCities={settings?.departureCities}
            libraryCities={libraryCities}
            onSaveCityToLibrary={saveCityToLibrary}
            onChange={(nextCities) => setDraft({ ...draft, departureCities: nextCities })}
            isAr={isAr}
          />

          <MeetingPointsLibrarySelector
            assignments={draft.meetingPointAssignments || []}
            selectedCities={draft.departureCities}
            libraryCities={libraryCities}
            libraryMeetingPoints={libraryMeetingPoints}
            autoSyncText={draft.meetingPointsAutoSync !== false}
            onToggleAutoSyncText={(nextAuto) => {
              const currentAssignments = draft.meetingPointAssignments || [];
              if (nextAuto && currentAssignments.length > 0) {
                setDraft({
                  ...draft,
                  meetingPointsAutoSync: true,
                  meetingPointsFr: formatMeetingPointsSummary(
                    currentAssignments,
                    'fr',
                    libraryCityMap,
                  ),
                  meetingPointsAr: formatMeetingPointsSummary(
                    currentAssignments,
                    'ar',
                    libraryCityMap,
                  ),
                });
              } else {
                setDraft({ ...draft, meetingPointsAutoSync: nextAuto });
              }
            }}
            onChangeAssignments={(nextAssignments, ensuredCityName) => {
              setDraft((prev) => {
                if (!prev) return prev;
                const nextCities =
                  ensuredCityName &&
                  !prev.departureCities.some(
                    (c) => normalizeLibraryText(c) === normalizeLibraryText(ensuredCityName),
                  )
                    ? [...prev.departureCities, ensuredCityName]
                    : prev.departureCities;
                const shouldSync = prev.meetingPointsAutoSync !== false;
                return {
                  ...prev,
                  departureCities: nextCities,
                  meetingPointAssignments: nextAssignments,
                  ...(shouldSync
                    ? {
                        meetingPointsFr: formatMeetingPointsSummary(
                          nextAssignments,
                          'fr',
                          libraryCityMap,
                        ),
                        meetingPointsAr: formatMeetingPointsSummary(
                          nextAssignments,
                          'ar',
                          libraryCityMap,
                        ),
                      }
                    : {}),
                };
              });
            }}
            onSaveCityToLibrary={saveCityToLibrary}
            onSaveMeetingPointToLibrary={saveMeetingPointToLibrary}
            isAr={isAr}
          />

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <textarea
              rows={2}
              dir="ltr"
              placeholder="Points de rendez-vous & horaires (FR, optionnel)"
              value={draft.meetingPointsFr}
              onChange={(e) =>
                setDraft({
                  ...draft,
                  meetingPointsFr: e.target.value,
                  meetingPointsAutoSync: false,
                })
              }
              className="rounded-lg border border-slate-200 px-3 py-2 text-xs"
            />
            <textarea
              rows={2}
              dir="rtl"
              placeholder="نقاط التجمع ومواعيد الانطلاق (AR، اختياري)"
              value={draft.meetingPointsAr}
              onChange={(e) =>
                setDraft({
                  ...draft,
                  meetingPointsAr: e.target.value,
                  meetingPointsAutoSync: false,
                })
              }
              className="rounded-lg border border-slate-200 px-3 py-2 text-xs"
            />
            <textarea
              rows={2}
              dir="ltr"
              placeholder="Informations pratiques (équipement, tenue, documents... FR, opt.)"
              value={draft.importantInfoFr}
              onChange={(e) => setDraft({ ...draft, importantInfoFr: e.target.value })}
              className="rounded-lg border border-slate-200 px-3 py-2 text-xs"
            />
            <textarea
              rows={2}
              dir="rtl"
              placeholder="معلومات مهمة للمسافر (AR، اختياري)"
              value={draft.importantInfoAr}
              onChange={(e) => setDraft({ ...draft, importantInfoAr: e.target.value })}
              className="rounded-lg border border-slate-200 px-3 py-2 text-xs"
            />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-2 border-t border-slate-100">
            <input
              type="text"
              dir="ltr"
              placeholder="Titre SEO (FR, optionnel)"
              value={draft.seoTitleFr}
              onChange={(e) => setDraft({ ...draft, seoTitleFr: e.target.value })}
              className="rounded-lg border border-slate-200 px-3 py-2 text-xs"
            />
            <input
              type="text"
              dir="rtl"
              placeholder="عنوان SEO بالعربية (اختياري)"
              value={draft.seoTitleAr}
              onChange={(e) => setDraft({ ...draft, seoTitleAr: e.target.value })}
              className="rounded-lg border border-slate-200 px-3 py-2 text-xs"
            />
            <input
              type="text"
              dir="ltr"
              placeholder="Méta description SEO (FR, optionnel)"
              value={draft.seoDescriptionFr}
              onChange={(e) => setDraft({ ...draft, seoDescriptionFr: e.target.value })}
              className="rounded-lg border border-slate-200 px-3 py-2 text-xs"
            />
            <input
              type="text"
              dir="rtl"
              placeholder="وصف SEO بالعربية (اختياري)"
              value={draft.seoDescriptionAr}
              onChange={(e) => setDraft({ ...draft, seoDescriptionAr: e.target.value })}
              className="rounded-lg border border-slate-200 px-3 py-2 text-xs"
            />
          </div>
        </EditorSection>

        {/* Bottom Save Actions */}
        <div className="flex flex-wrap items-center justify-end gap-3 pt-2">
          <button
            type="button"
            onClick={requestCloseEditor}
            className="rounded-xl border border-slate-200 bg-white px-5 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
          >
            {isAr ? 'إلغاء' : 'Annuler'}
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={() => void saveTripWithStatus('draft')}
            className="inline-flex items-center gap-2 rounded-xl border border-[#2D73A5] bg-white px-5 py-2.5 text-xs font-semibold text-[#2D73A5] hover:bg-[#EEF5FA] disabled:opacity-60 cursor-pointer"
          >
            <Save className="w-4 h-4" />
            <span>{isAr ? 'حفظ كمسودة' : 'Enregistrer brouillon'}</span>
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={() => void saveTripWithStatus('published')}
            className="inline-flex items-center gap-2 rounded-xl bg-[#2D73A5] px-6 py-2.5 text-xs font-semibold text-white hover:bg-[#235D87] disabled:opacity-60 cursor-pointer"
          >
            <Send className="w-4 h-4" />
            <span>
              {draft.status === 'published'
                ? isAr
                  ? 'حفظ التغييرات'
                  : 'Mettre à jour (Publié)'
                : isAr
                  ? 'نشر الرحلة'
                  : 'Publier le séjour'}
            </span>
          </button>
        </div>

        {/* Unsaved Changes Leave Confirmation Modal */}
        {confirmLeave && (
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="leave-trip-editor-title"
            className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4"
          >
            <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl border border-slate-200 space-y-4">
              <h3 id="leave-trip-editor-title" className="text-base font-bold text-slate-900">
                {isAr ? 'تغييرات غير محفوظة' : 'Modifications non enregistrées'}
              </h3>
              <p className="text-sm text-slate-600">
                {isAr
                  ? 'لديك تعديلات غير محفوظة. هل تريد المغادرة دون حفظ أم حفظها كمسودة أولاً؟'
                  : 'Vous avez des modifications non enregistrées. Souhaitez-vous enregistrer ce séjour en brouillon avant de quitter ?'}
              </p>
              <div className="flex flex-wrap justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setConfirmLeave(false)}
                  className="rounded-xl border border-slate-200 px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  {isAr ? 'متابعة التعديل' : 'Continuer l’édition'}
                </button>
                <button
                  type="button"
                  onClick={forceCloseEditor}
                  className="rounded-xl border border-red-200 px-3.5 py-2 text-xs font-semibold text-red-600 hover:bg-red-50 cursor-pointer"
                >
                  {isAr ? 'تجاهل التغييرات' : 'Quitter sans enregistrer'}
                </button>
                <button
                  type="button"
                  disabled={saving}
                  onClick={async () => {
                    setConfirmLeave(false);
                    await saveTripWithStatus('draft', { closeAfterDraft: true });
                  }}
                  className="rounded-xl bg-[#2D73A5] px-4 py-2 text-xs font-semibold text-white hover:bg-[#235D87] cursor-pointer"
                >
                  {isAr ? 'حفظ كمسودة والمغادرة' : 'Enregistrer brouillon et quitter'}
                </button>
              </div>
            </div>
          </div>
        )}
      </form>
    );
  }

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between gap-4">
        <p className="text-xs text-slate-500">
          {trips.length} séjour(s) configuré(s) — chaque séjour publié possède automatiquement sa propre page SEO dédiée{' '}
          <code>/sejours/slug</code>.
        </p>
        <button
          type="button"
          onClick={() => openEditor()}
          className="inline-flex items-center gap-1.5 rounded-xl bg-[#2D73A5] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#235D87] cursor-pointer whitespace-nowrap"
        >
          <Plus className="w-4 h-4" />
          <span>Nouveau séjour</span>
        </button>
      </div>

      <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-start text-xs">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
              <tr>
                <th className="px-4 py-3 font-semibold text-start">Séjour</th>
                <th className="px-4 py-3 font-semibold text-start">Statut</th>
                <th className="px-4 py-3 font-semibold text-end">Tarif</th>
                <th className="px-4 py-3 font-semibold text-end">Vues</th>
                <th className="px-4 py-3 font-semibold text-end">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {trips.map((trip) => {
                const displayTitle =
                  (isAr ? trip.titleAr || trip.titleFr : trip.titleFr || trip.titleAr) ||
                  (isAr ? 'مسودة بدون عنوان' : 'Brouillon sans titre');
                const thumbSrc =
                  trip.thumbnailUrl || trip.coverImageUrl || '/smart-orga-logo.png';
                return (
                  <tr key={trip.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-3">
                        <div className="w-14 h-10 rounded-lg overflow-hidden bg-slate-100 shrink-0">
                          <SmartImage
                            src={thumbSrc}
                            alt={displayTitle}
                            className="w-full h-full object-cover"
                          />
                        </div>
                        <div className="min-w-0">
                          <p className="font-bold text-slate-900 truncate max-w-sm">
                            {displayTitle}
                          </p>
                          <p className="text-[11px] text-slate-500">
                            {(isAr ? trip.locationLabelAr || trip.locationLabelFr : trip.locationLabelFr) || '—'}{' '}
                            · {(isAr ? trip.durationAr || trip.durationFr : trip.durationFr) || '—'}{' '}
                            · {(isAr ? trip.departureFrequencyAr || trip.departureFrequencyFr : trip.departureFrequencyFr) || '—'}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => toggleQuickStatus(trip)}
                        className={`px-2.5 py-1 rounded-md text-[11px] font-semibold cursor-pointer ${
                          trip.status === 'published'
                            ? 'bg-emerald-50 text-[#119C63]'
                            : 'bg-slate-100 text-slate-600'
                        }`}
                      >
                        {trip.status === 'published' ? 'Publié' : 'Brouillon'}
                      </button>
                    </td>
                    <td className="px-4 py-3 text-end font-mono-tabular font-bold text-slate-900 whitespace-nowrap">
                      {trip.startingPrice} {trip.currency}
                    </td>
                    <td className="px-4 py-3 text-end font-mono-tabular text-slate-600">
                      {trip.viewCount || 0}
                    </td>
                    <td className="px-4 py-3 text-end whitespace-nowrap space-x-1">
                      <a
                        href={`/sejours/${trip.slug}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        title="Ouvrir la fiche publique"
                        className="inline-flex items-center justify-center w-8 h-8 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-100"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                      </a>
                      <button
                        type="button"
                        onClick={() => openEditor(trip)}
                        title="Modifier"
                        className="inline-flex items-center justify-center w-8 h-8 rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-100 cursor-pointer"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={duplicatingId === trip.id}
                        onClick={() => handleDuplicateById(trip.id, displayTitle)}
                        title="Dupliquer"
                        className="inline-flex items-center justify-center w-8 h-8 rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-100 cursor-pointer disabled:opacity-50"
                      >
                        <Copy className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setPendingDelete(trip)}
                        title="Supprimer"
                        className="inline-flex items-center justify-center w-8 h-8 rounded-lg border border-red-200 text-red-600 hover:bg-red-50 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {pendingDelete && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-trip-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4"
        >
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl border border-slate-200 space-y-4">
            <h3 id="delete-trip-title" className="text-base font-bold text-slate-900">
              Confirmer la suppression
            </h3>
            <p className="text-sm text-slate-600">
              Voulez-vous supprimer définitivement le séjour « {pendingDelete.titleFr || pendingDelete.titleAr || pendingDelete.slug} » ? Cette action est irréversible.
            </p>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setPendingDelete(null)}
                disabled={deleting}
                className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                Annuler
              </button>
              <button
                type="button"
                onClick={confirmDelete}
                disabled={deleting}
                className="rounded-xl bg-red-600 px-4 py-2 text-xs font-semibold text-white hover:bg-red-700 disabled:opacity-60 cursor-pointer"
              >
                {deleting ? 'Suppression...' : 'Supprimer définitivement'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

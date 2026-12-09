import React, { useState } from 'react';
import {
  Bus,
  ChevronDown,
  ChevronUp,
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
import type {
  AccommodationType,
  Destination,
  HomepageTravelSection,
  MediaAsset,
  TransportType,
  Trip,
  TripAccommodationDetails,
  TripCategory,
  TripGalleryImage,
  TripImageDisplayMode,
  TripTransportDetails,
} from '../types/smartorga';
import { useAdminAuth } from './AdminAuthContext';
import { MediaPickerModal } from './MediaPickerModal';
import { EditableStringList, PhotoArrayManager } from './TripListHelpers';

interface AdminTripsTabProps {
  trips: Trip[];
  categories: TripCategory[];
  destinations: Destination[];
  media: MediaAsset[];
  travelSections?: HomepageTravelSection[];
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

function createBlankTrip(
  categories: TripCategory[],
  destinations: Destination[],
  media: MediaAsset[],
): TripDraft {
  const defaultImg = media[0]?.publicUrl || '/src/assets/images/hero_imlil_agafay_1796692158384.jpg';
  return {
    slug: `nouveau-sejour-${Date.now().toString().slice(-4)}`,
    categorySlug: categories[0]?.slug || 'nature-randonnee',
    destinationSlug: destinations[0]?.slug || 'imlil-marrakech-agafay',
    regionKey: 'atlas',
    status: 'draft',
    isFeatured: false,
    isPopular: false,
    isAvailable: true,
    imageDisplayMode: 'cover',
    nextDepartureDate: '',
    titleFr: '',
    titleAr: '',
    locationLabelFr: '',
    locationLabelAr: '',
    shortDescriptionFr: '',
    shortDescriptionAr: '',
    fullDescriptionFr: '',
    fullDescriptionAr: '',
    durationFr: '3 jours / 2 nuits',
    durationAr: '3 أيام / ليلتان',
    departureFrequencyFr: 'Chaque vendredi',
    departureFrequencyAr: 'كل يوم جمعة',
    upcomingDates: ['Vendredi prochain'],
    departureCities: ['Casablanca', 'Rabat'],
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
    coverImageUrl: defaultImg,
    thumbnailUrl: defaultImg,
    gallery: [{ id: 'g-1', url: defaultImg, thumbnailUrl: defaultImg, altFr: '', altAr: '' }],
    whatsappSlot: 'primary',
    seoTitleFr: '',
    seoTitleAr: '',
    seoDescriptionFr: '',
    seoDescriptionAr: '',
    sortOrder: 10,
  };
}

interface EditorSectionProps {
  title: string;
  subtitle?: string;
  icon: React.ReactNode;
  defaultOpen?: boolean;
  children: React.ReactNode;
}

const EditorSection: React.FC<EditorSectionProps> = ({
  title,
  subtitle,
  icon,
  defaultOpen = true,
  children,
}) => {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <section className="rounded-xl border border-slate-200 bg-white overflow-hidden">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="w-full flex items-center justify-between gap-3 px-5 py-3.5 bg-slate-50/70 hover:bg-slate-50 text-start cursor-pointer"
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <span className="text-[#2D73A5] shrink-0">{icon}</span>
          <div className="min-w-0">
            <h3 className="text-sm font-bold text-slate-900">{title}</h3>
            {subtitle && <p className="text-[11px] text-slate-500 truncate">{subtitle}</p>}
          </div>
        </div>
        {open ? (
          <ChevronUp className="w-4 h-4 text-slate-400 shrink-0" />
        ) : (
          <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" />
        )}
      </button>
      {open && <div className="p-5 space-y-4 border-t border-slate-100">{children}</div>}
    </section>
  );
};

export const AdminTripsTab: React.FC<AdminTripsTabProps> = ({
  trips,
  categories,
  destinations,
  media,
  travelSections = [],
  onRefresh,
  onNotify,
}) => {
  const { lang } = useSite();
  const isAr = lang === 'ar';
  const { adminFetch } = useAdminAuth();

  const [editingId, setEditingId] = useState<string | 'new' | null>(null);
  const [draft, setDraft] = useState<TripDraft | null>(null);
  const [assignedSectionIds, setAssignedSectionIds] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [pendingDelete, setPendingDelete] = useState<Trip | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [pickerContext, setPickerContext] = useState<PickerContext | null>(null);
  const [newCityInput, setNewCityInput] = useState('');

  const openEditor = (trip?: Trip) => {
    setErrorMsg(null);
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

      // Hydrate structured accommodation if missing (do NOT guess 'hotel'!)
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

      setEditingId(trip.id);
      setDraft(cloned);
      setAssignedSectionIds(
        travelSections.filter((s) => s.tripIds.includes(trip.id)).map((s) => s.id),
      );
    } else {
      setEditingId('new');
      setDraft(createBlankTrip(categories, destinations, media));
      setAssignedSectionIds([]);
    }
  };

  const toggleSectionAssignment = (sectionId: string) => {
    setAssignedSectionIds((prev) =>
      prev.includes(sectionId) ? prev.filter((id) => id !== sectionId) : [...prev, sectionId],
    );
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!draft) return;
    setSaving(true);
    setErrorMsg(null);
    try {
      const acc = draft.accommodation || createDefaultAccommodation();
      const tr = draft.transport || createDefaultTransport();
      const cleanedPricing = draft.pricingOptions.map((opt) => ({
        ...opt,
        benefitsFr: (opt.benefitsFr || []).map((s) => s.trim()).filter(Boolean),
        benefitsAr: (opt.benefitsAr || []).map((s) => s.trim()).filter(Boolean),
      }));

      const cleaned = {
        ...draft,
        nextDepartureDate: draft.nextDepartureDate || '',
        departureCities:
          draft.departureCities.filter(Boolean).length > 0
            ? draft.departureCities.filter(Boolean)
            : ['Casablanca'],
        upcomingDates: draft.upcomingDates.map((d) => d.trim()).filter(Boolean),
        highlightsFr: draft.highlightsFr.map((s) => s.trim()).filter(Boolean),
        highlightsAr: draft.highlightsAr.map((s) => s.trim()).filter(Boolean),
        inclusionsFr: draft.inclusionsFr.map((s) => s.trim()).filter(Boolean),
        inclusionsAr: draft.inclusionsAr.map((s) => s.trim()).filter(Boolean),
        exclusionsFr: draft.exclusionsFr.map((s) => s.trim()).filter(Boolean),
        exclusionsAr: draft.exclusionsAr.map((s) => s.trim()).filter(Boolean),
        programFr: draft.programFr ?? '',
        programAr: draft.programAr ?? '',
        pricingOptions: cleanedPricing,
        accommodation: {
          ...acc,
          nights: acc.nights && acc.nights > 0 ? Number(acc.nights) : null,
          photos: acc.photos || [],
        },
        // Keep legacy plain fields synced for compatibility without forcing hotel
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
              ? 'يرجى التحقق من الحقول الإلزامية بالفرنسية والعربية.'
              : 'Vérifiez les champs obligatoires (FR et AR).'),
        );
        return;
      }

      const savedTripId: string | undefined =
        json.trip?.id || (isNew ? undefined : editingId || undefined);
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
      setEditingId(null);
      setDraft(null);
      onNotify(
        isNew
          ? isAr
            ? 'تم إنشاء الرحلة الجديدة.'
            : 'Nouveau séjour créé.'
          : isAr
            ? 'تم تحديث الرحلة.'
            : 'Séjour mis à jour.',
      );
    } finally {
      setSaving(false);
    }
  };

  const handleDuplicate = async (trip: Trip) => {
    const resp = await adminFetch(`/api/admin/trips/${trip.id}/duplicate`, { method: 'POST' });
    if (resp.ok) {
      await onRefresh();
      onNotify(
        isAr
          ? `تم نسخ « ${trip.titleAr || trip.titleFr} » كمسودة.`
          : `Séjour « ${trip.titleFr} » dupliqué en brouillon.`,
      );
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
    if (resp.ok) {
      await onRefresh();
      onNotify(
        isAr
          ? `تم تغيير حالة الرحلة إلى: ${nextStatus === 'published' ? 'منشورة' : 'مسودة'}.`
          : `Séjour passé en statut : ${nextStatus === 'published' ? 'Publié' : 'Brouillon'}.`,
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

  if (editingId && draft) {
    const acc = draft.accommodation || createDefaultAccommodation();
    const tr = draft.transport || createDefaultTransport();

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

    return (
      <form onSubmit={handleSave} className="space-y-5">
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

        {/* Sticky Top Editor Header */}
        <div className="bg-white rounded-xl border border-slate-200 px-5 py-4 flex flex-wrap items-center justify-between gap-3 sticky top-16 z-20 shadow-sm">
          <div>
            <h2 className="text-base font-bold text-slate-900">
              {editingId === 'new'
                ? isAr
                  ? 'إنشاء رحلة جديدة'
                  : 'Créer un nouveau séjour'
                : isAr
                  ? `تعديل: ${draft.titleAr || draft.titleFr}`
                  : `Modifier : ${draft.titleFr}`}
            </h2>
            <p className="text-[11px] text-slate-500">
              {isAr
                ? 'الأقسام الفارغة تختفي تلقائياً من صفحة الرحلة العامة.'
                : 'Les sections laissées vides sont automatiquement masquées sur la page publique.'}
            </p>
          </div>
          <div className="flex items-center gap-2.5">
            {editingId !== 'new' && (
              <a
                href={`/sejours/${draft.slug}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                <span>{isAr ? 'معاينة' : 'Aperçu'}</span>
              </a>
            )}
            <button
              type="button"
              onClick={() => {
                setEditingId(null);
                setDraft(null);
              }}
              className="inline-flex items-center gap-1 rounded-xl border border-slate-200 px-3.5 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" /> {isAr ? 'إغلاق' : 'Fermer'}
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#2D73A5] px-5 py-2 text-xs font-semibold text-white hover:bg-[#235D87] disabled:opacity-60 cursor-pointer"
            >
              <Save className="w-3.5 h-3.5" />
              <span>{saving ? (isAr ? 'جاري الحفظ...' : 'Enregistrement...') : isAr ? 'حفظ' : 'Enregistrer'}</span>
            </button>
          </div>
        </div>

        {errorMsg && (
          <div className="rounded-xl border border-red-200 bg-red-50 p-3.5 text-xs text-red-800">
            {errorMsg}
          </div>
        )}

        {/* 1. General Trip Information */}
        <EditorSection
          title={isAr ? '1. المعلومات العامة والنشر' : '1. Informations générales & publication'}
          subtitle="Slug, catégorie, destination, titres, tarif de base et sections d’accueil"
          icon={<Info className="w-4 h-4" />}
          defaultOpen
        >
          <div className="grid grid-cols-1 md:grid-cols-5 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Slug URL (/sejours/...) *
              </label>
              <input
                type="text"
                required
                pattern="[a-z0-9-]+"
                value={draft.slug}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    slug: e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, '-'),
                  })
                }
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs font-mono-tabular"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Statut</label>
              <select
                value={draft.status}
                onChange={(e) => setDraft({ ...draft, status: e.target.value as 'draft' | 'published' })}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs"
              >
                <option value="published">{isAr ? 'منشور' : 'Publié'}</option>
                <option value="draft">{isAr ? 'مسودة' : 'Brouillon'}</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Catégorie</label>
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
              <label className="block text-xs font-semibold text-slate-700 mb-1">Destination</label>
              <select
                value={draft.destinationSlug}
                onChange={(e) => setDraft({ ...draft, destinationSlug: e.target.value })}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs"
              >
                {destinations.map((d) => (
                  <option key={d.id} value={d.slug}>
                    {isAr ? d.nameAr : d.nameFr}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Région</label>
              <select
                value={draft.regionKey}
                onChange={(e) =>
                  setDraft({ ...draft, regionKey: e.target.value as Trip['regionKey'] })
                }
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs"
              >
                <option value="atlas">Région de l’Atlas</option>
                <option value="desert">Désert du Maroc</option>
                <option value="north">Nord du Maroc</option>
                <option value="south">Sud du Maroc</option>
                <option value="abroad">Voyage à l’étranger</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 bg-slate-50 rounded-xl p-4 border border-slate-200">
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
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Prochaine date de départ
              </label>
              <input
                type="date"
                value={draft.nextDepartureDate || ''}
                onChange={(e) => setDraft({ ...draft, nextDepartureDate: e.target.value })}
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs tabular-nums"
              />
            </div>
            <div className="flex flex-wrap items-center gap-4 pt-4 text-xs">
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

          {travelSections.length > 0 && (
            <div className="rounded-xl border border-slate-200 p-3.5 space-y-2">
              <div className="flex items-center gap-2">
                <Layers className="w-4 h-4 text-[#2D73A5]" />
                <span className="text-xs font-bold text-slate-900">
                  Sections de la page d’accueil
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

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-2.5">
              <h4 className="text-xs font-bold text-[#2D73A5]">Français (FR)</h4>
              <input
                type="text"
                required
                placeholder="Titre du séjour (FR) *"
                value={draft.titleFr}
                onChange={(e) => setDraft({ ...draft, titleFr: e.target.value })}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs"
              />
              <input
                type="text"
                required
                placeholder="Destination / étapes (FR) *"
                value={draft.locationLabelFr}
                onChange={(e) => setDraft({ ...draft, locationLabelFr: e.target.value })}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs"
              />
              <textarea
                rows={2}
                required
                placeholder="Résumé carte (description courte FR) *"
                value={draft.shortDescriptionFr}
                onChange={(e) => setDraft({ ...draft, shortDescriptionFr: e.target.value })}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs"
              />
              <input
                type="text"
                placeholder="Offre spéciale badge (optionnel FR)"
                value={draft.specialOfferFr || ''}
                onChange={(e) => setDraft({ ...draft, specialOfferFr: e.target.value })}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs"
              />
            </div>

            <div className="space-y-2.5" dir="rtl">
              <h4 className="text-xs font-bold text-[#119C63]">العربية (AR)</h4>
              <input
                type="text"
                required
                placeholder="عنوان الرحلة بالعربية *"
                value={draft.titleAr}
                onChange={(e) => setDraft({ ...draft, titleAr: e.target.value })}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs"
              />
              <input
                type="text"
                required
                placeholder="الوجهة والمحطات بالعربية *"
                value={draft.locationLabelAr}
                onChange={(e) => setDraft({ ...draft, locationLabelAr: e.target.value })}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs"
              />
              <textarea
                rows={2}
                required
                placeholder="وصف مختصر للبطاقة بالعربية *"
                value={draft.shortDescriptionAr}
                onChange={(e) => setDraft({ ...draft, shortDescriptionAr: e.target.value })}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs"
              />
              <input
                type="text"
                placeholder="عرض خاص بالعربية (اختياري)"
                value={draft.specialOfferAr || ''}
                onChange={(e) => setDraft({ ...draft, specialOfferAr: e.target.value })}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 md:grid-cols-6 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Prix dès (MAD) *</label>
              <input
                type="number"
                required
                min={0}
                value={draft.startingPrice}
                onChange={(e) => setDraft({ ...draft, startingPrice: Number(e.target.value) || 0 })}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Ancien prix</label>
              <input
                type="number"
                min={0}
                value={draft.previousPrice ?? ''}
                onChange={(e) =>
                  setDraft({ ...draft, previousPrice: e.target.value ? Number(e.target.value) : null })
                }
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Durée (FR) *</label>
              <input
                type="text"
                required
                value={draft.durationFr}
                onChange={(e) => setDraft({ ...draft, durationFr: e.target.value })}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">المدة (AR) *</label>
              <input
                type="text"
                dir="rtl"
                required
                value={draft.durationAr}
                onChange={(e) => setDraft({ ...draft, durationAr: e.target.value })}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Fréquence (FR) *</label>
              <input
                type="text"
                required
                value={draft.departureFrequencyFr}
                onChange={(e) => setDraft({ ...draft, departureFrequencyFr: e.target.value })}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Capacité max *</label>
              <input
                type="number"
                required
                min={1}
                value={draft.maxCapacity}
                onChange={(e) => setDraft({ ...draft, maxCapacity: Number(e.target.value) || 1 })}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs tabular-nums"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">الإنطلاقات (AR) *</label>
              <input
                type="text"
                dir="rtl"
                required
                value={draft.departureFrequencyAr}
                onChange={(e) => setDraft({ ...draft, departureFrequencyAr: e.target.value })}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Taille groupe (FR)</label>
              <input
                type="text"
                value={draft.groupSizeLabelFr}
                onChange={(e) => setDraft({ ...draft, groupSizeLabelFr: e.target.value })}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Ligne WhatsApp</label>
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
        </EditorSection>

        {/* 2. Trip Presentation (General Rich Text) */}
        <EditorSection
          title={isAr ? '2. تقديم الرحلة (وصف عام مرن)' : '2. Présentation du voyage'}
          subtitle="Contenu libre et structuré (titres, paragraphes, gras, listes, liens, images)"
          icon={<Edit3 className="w-4 h-4" />}
          defaultOpen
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

        {/* 3. Trip Highlights */}
        <EditorSection
          title={isAr ? '3. أبرز المميزات' : '3. Les points forts'}
          subtitle="Ajoutez, modifiez, supprimez et réorganisez les points forts"
          icon={<Sparkles className="w-4 h-4" />}
          defaultOpen={false}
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

        {/* 4. General Trip Program (Flexible Rich Text, No Mandatory Days) */}
        <EditorSection
          title={isAr ? '4. برنامج الرحلة (مرن)' : '4. Programme du voyage'}
          subtitle="Programme libre sans contrainte Jour 1 / Jour 2. Masqué si vide."
          icon={<ListChecks className="w-4 h-4" />}
          defaultOpen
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

        {/* 5. Cover Image & Photo Gallery */}
        <EditorSection
          title={isAr ? '5. الصور ومعرض الرحلة' : '5. Image principale & Galerie photos'}
          subtitle="Téléversez de nouvelles photos, choisissez depuis la médiathèque et réorganisez l’ordre"
          icon={<ImageIcon className="w-4 h-4" />}
          defaultOpen={false}
        >
          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-bold text-slate-800">Image de couverture *</span>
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
              <div className="w-32 h-22 rounded-lg overflow-hidden bg-slate-200 border border-slate-200 shrink-0">
                <SmartImage
                  src={draft.coverImageUrl}
                  alt={draft.titleFr || 'Couverture'}
                  className="w-full h-full object-cover"
                />
              </div>
              <input
                type="text"
                required
                dir="ltr"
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

        {/* 6. Pricing Formulas */}
        <EditorSection
          title={isAr ? '6. الباقات والأسعار' : '6. Formules & Tarifs'}
          subtitle="Optionnel : laissez vide pour un tarif unique, ou ajoutez plusieurs formules (Économique, Standard, VIP...)"
          icon={<Tag className="w-4 h-4" />}
          defaultOpen={false}
        >
          <div className="flex items-center justify-between">
            <p className="text-xs text-slate-500">
              {draft.pricingOptions.length === 0
                ? 'Tarif de base unique appliqué (' + draft.startingPrice + ' ' + draft.currency + ').'
                : `${draft.pricingOptions.length} formule(s) configurée(s).`}
            </p>
            <button
              type="button"
              onClick={() =>
                setDraft({
                  ...draft,
                  pricingOptions: [
                    ...draft.pricingOptions,
                    {
                      id: `opt-${Date.now()}`,
                      labelFr: 'Nouvelle formule',
                      labelAr: 'باقة جديدة',
                      descriptionFr: '',
                      descriptionAr: '',
                      price: draft.startingPrice,
                      previousPrice: null,
                      isDefault: draft.pricingOptions.length === 0,
                      benefitsFr: [],
                      benefitsAr: [],
                    },
                  ],
                })
              }
              className="inline-flex items-center gap-1 rounded-lg bg-[#2D73A5] px-3 py-1.5 text-xs font-semibold text-white cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Ajouter une formule</span>
            </button>
          </div>

          <div className="space-y-4">
            {draft.pricingOptions.map((opt, idx) => (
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
                    onClick={() =>
                      setDraft({
                        ...draft,
                        pricingOptions: draft.pricingOptions.filter((_, i) => i !== idx),
                      })
                    }
                    className="inline-flex items-center gap-1 text-xs font-semibold text-red-600 hover:underline cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Supprimer cette formule</span>
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5">
                  <input
                    type="text"
                    placeholder="Nom formule FR (ex: VIP)"
                    value={opt.labelFr}
                    onChange={(e) => {
                      const next = [...draft.pricingOptions];
                      next[idx] = { ...opt, labelFr: e.target.value };
                      setDraft({ ...draft, pricingOptions: next });
                    }}
                    className="rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs"
                  />
                  <input
                    type="text"
                    dir="rtl"
                    placeholder="اسم الباقة بالعربية"
                    value={opt.labelAr}
                    onChange={(e) => {
                      const next = [...draft.pricingOptions];
                      next[idx] = { ...opt, labelAr: e.target.value };
                      setDraft({ ...draft, pricingOptions: next });
                    }}
                    className="rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs"
                  />
                  <input
                    type="number"
                    min={0}
                    placeholder="Prix MAD"
                    value={opt.price}
                    onChange={(e) => {
                      const next = [...draft.pricingOptions];
                      next[idx] = { ...opt, price: Number(e.target.value) || 0 };
                      setDraft({ ...draft, pricingOptions: next });
                    }}
                    className="rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs tabular-nums"
                  />
                  <input
                    type="number"
                    min={0}
                    placeholder="Ancien prix (opt.)"
                    value={opt.previousPrice ?? ''}
                    onChange={(e) => {
                      const next = [...draft.pricingOptions];
                      next[idx] = {
                        ...opt,
                        previousPrice: e.target.value ? Number(e.target.value) : null,
                      };
                      setDraft({ ...draft, pricingOptions: next });
                    }}
                    className="rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs tabular-nums"
                  />
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                  <input
                    type="text"
                    placeholder="Description courte (FR)"
                    value={opt.descriptionFr}
                    onChange={(e) => {
                      const next = [...draft.pricingOptions];
                      next[idx] = { ...opt, descriptionFr: e.target.value };
                      setDraft({ ...draft, pricingOptions: next });
                    }}
                    className="rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs"
                  />
                  <input
                    type="text"
                    dir="rtl"
                    placeholder="وصف مختصر للباقة بالعربية"
                    value={opt.descriptionAr}
                    onChange={(e) => {
                      const next = [...draft.pricingOptions];
                      next[idx] = { ...opt, descriptionAr: e.target.value };
                      setDraft({ ...draft, pricingOptions: next });
                    }}
                    className="rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs"
                  />
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2 border-t border-slate-200/70">
                  <EditableStringList
                    title="Avantages inclus (FR)"
                    items={opt.benefitsFr || []}
                    onChange={(nextB) => {
                      const next = [...draft.pricingOptions];
                      next[idx] = { ...opt, benefitsFr: nextB };
                      setDraft({ ...draft, pricingOptions: next });
                    }}
                    placeholder="Ex : Chambre single ou vue mer"
                    addLabel="Ajouter"
                  />
                  <EditableStringList
                    title="المزايا المشمولة (AR)"
                    dir="rtl"
                    items={opt.benefitsAr || []}
                    onChange={(nextB) => {
                      const next = [...draft.pricingOptions];
                      next[idx] = { ...opt, benefitsAr: nextB };
                      setDraft({ ...draft, pricingOptions: next });
                    }}
                    placeholder="مثال: غرفة فردية أو إطلالة بحرية"
                    addLabel="إضافة"
                  />
                </div>
              </div>
            ))}
          </div>
        </EditorSection>

        {/* 7. Dynamic Accommodation Management */}
        <EditorSection
          title={isAr ? '7. الإقامة الديناميكية' : '7. Hébergement (dynamique)'}
          subtitle="Choisissez le type réel (Hôtel, Riad, Appartement, Bivouac...) ou laissez vide pour masquer"
          icon={<Hotel className="w-4 h-4" />}
          defaultOpen
        >
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Type d’hébergement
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

          {acc.type === 'autre' && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 bg-sky-50/70 p-3 rounded-xl border border-sky-200">
              <input
                type="text"
                placeholder="Type personnalisé (FR) — ex : Refuge de montagne"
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
                placeholder="نوع الإقامة المخصص (AR)"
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
            <div className="space-y-2">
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

        {/* 8. Dynamic Transport Information */}
        <EditorSection
          title={isAr ? '8. النقل (متعدد الخيارات)' : '8. Transport (multi-options)'}
          subtitle="Sélectionnez 1 ou plusieurs modes de transport ou laissez vide pour masquer"
          icon={<Bus className="w-4 h-4" />}
          defaultOpen={false}
        >
          <div className="space-y-2">
            <span className="block text-xs font-semibold text-slate-700">
              Modes de transport inclus
            </span>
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
            <div className="space-y-2">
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

        {/* 9. Included & Excluded Services */}
        <EditorSection
          title={isAr ? '9. ما يشمله البرنامج وما لا يشمله' : '9. Services inclus & non inclus'}
          subtitle="Ajoutez, modifiez, supprimez et réorganisez chaque liste librement. Si une liste est vide, elle est masquée."
          icon={<ListChecks className="w-4 h-4" />}
          defaultOpen={false}
        >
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

        {/* 10. Departure Cities, Meeting Points, Practical Info, Cancellation, SEO */}
        <EditorSection
          title={
            isAr
              ? '10. مدن الانطلاق، المعلومات العملية، الإلغاء و SEO'
              : '10. Villes de départ, Infos pratiques, Annulation & SEO'
          }
          subtitle="Champs optionnels : masqués automatiquement s’ils sont vides"
          icon={<Info className="w-4 h-4" />}
          defaultOpen={false}
        >
          {/* Departure Cities Builder */}
          <div className="space-y-2">
            <label className="block text-xs font-bold text-slate-700">
              Villes de départ disponibles *
            </label>
            <div className="flex flex-wrap items-center gap-2">
              {draft.departureCities.map((city, idx) => (
                <span
                  key={`${city}-${idx}`}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-slate-100 border border-slate-200 px-2.5 py-1 text-xs font-semibold text-slate-800"
                >
                  <span>{city}</span>
                  {draft.departureCities.length > 1 && (
                    <button
                      type="button"
                      onClick={() =>
                        setDraft({
                          ...draft,
                          departureCities: draft.departureCities.filter((_, i) => i !== idx),
                        })
                      }
                      className="text-slate-400 hover:text-red-600 cursor-pointer"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  )}
                </span>
              ))}
              <div className="inline-flex items-center gap-1.5">
                <input
                  type="text"
                  placeholder="Ajouter une ville..."
                  value={newCityInput}
                  onChange={(e) => setNewCityInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      const val = newCityInput.trim();
                      if (val && !draft.departureCities.includes(val)) {
                        setDraft({ ...draft, departureCities: [...draft.departureCities, val] });
                      }
                      setNewCityInput('');
                    }
                  }}
                  className="rounded-lg border border-slate-200 px-2.5 py-1 text-xs w-36"
                />
                <button
                  type="button"
                  onClick={() => {
                    const val = newCityInput.trim();
                    if (val && !draft.departureCities.includes(val)) {
                      setDraft({ ...draft, departureCities: [...draft.departureCities, val] });
                    }
                    setNewCityInput('');
                  }}
                  className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-[#2D73A5] cursor-pointer"
                >
                  + Ajouter
                </button>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <textarea
              rows={2}
              placeholder="Points de rendez-vous & horaires (FR, optionnel)"
              value={draft.meetingPointsFr}
              onChange={(e) => setDraft({ ...draft, meetingPointsFr: e.target.value })}
              className="rounded-lg border border-slate-200 px-3 py-2 text-xs"
            />
            <textarea
              rows={2}
              dir="rtl"
              placeholder="نقاط التجمع ومواعيد الانطلاق (AR، اختياري)"
              value={draft.meetingPointsAr}
              onChange={(e) => setDraft({ ...draft, meetingPointsAr: e.target.value })}
              className="rounded-lg border border-slate-200 px-3 py-2 text-xs"
            />
            <textarea
              rows={2}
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

          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-bold text-slate-800">
                Politique d’annulation et de report
              </span>
              <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={draft.useDefaultCancellationPolicy !== false}
                  onChange={(e) =>
                    setDraft({ ...draft, useDefaultCancellationPolicy: e.target.checked })
                  }
                />
                <span>Utiliser la politique globale du site si ces champs sont vides</span>
              </label>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <textarea
                rows={2}
                placeholder="Politique spécifique à ce séjour (FR, optionnel)"
                value={draft.cancellationPolicyFr}
                onChange={(e) => setDraft({ ...draft, cancellationPolicyFr: e.target.value })}
                className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs"
              />
              <textarea
                rows={2}
                dir="rtl"
                placeholder="سياسة الإلغاء الخاصة بهذه الرحلة (AR، اختياري)"
                value={draft.cancellationPolicyAr}
                onChange={(e) => setDraft({ ...draft, cancellationPolicyAr: e.target.value })}
                className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-2 border-t border-slate-100">
            <input
              type="text"
              placeholder="Titre SEO (FR)"
              value={draft.seoTitleFr}
              onChange={(e) => setDraft({ ...draft, seoTitleFr: e.target.value })}
              className="rounded-lg border border-slate-200 px-3 py-2 text-xs"
            />
            <input
              type="text"
              dir="rtl"
              placeholder="عنوان SEO بالعربية"
              value={draft.seoTitleAr}
              onChange={(e) => setDraft({ ...draft, seoTitleAr: e.target.value })}
              className="rounded-lg border border-slate-200 px-3 py-2 text-xs"
            />
            <input
              type="text"
              placeholder="Méta description SEO (FR)"
              value={draft.seoDescriptionFr}
              onChange={(e) => setDraft({ ...draft, seoDescriptionFr: e.target.value })}
              className="rounded-lg border border-slate-200 px-3 py-2 text-xs"
            />
            <input
              type="text"
              dir="rtl"
              placeholder="وصف SEO بالعربية"
              value={draft.seoDescriptionAr}
              onChange={(e) => setDraft({ ...draft, seoDescriptionAr: e.target.value })}
              className="rounded-lg border border-slate-200 px-3 py-2 text-xs"
            />
          </div>
        </EditorSection>

        <div className="flex justify-end gap-3 pt-2">
          <button
            type="button"
            onClick={() => {
              setEditingId(null);
              setDraft(null);
            }}
            className="rounded-xl border border-slate-200 bg-white px-5 py-2.5 text-xs font-semibold text-slate-700 cursor-pointer"
          >
            Annuler
          </button>
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 rounded-xl bg-[#2D73A5] px-6 py-2.5 text-xs font-semibold text-white hover:bg-[#235D87] disabled:opacity-60 cursor-pointer"
          >
            <Save className="w-4 h-4" />
            <span>{saving ? 'Enregistrement...' : 'Enregistrer le séjour'}</span>
          </button>
        </div>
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
              {trips.map((trip) => (
                <tr key={trip.id} className="hover:bg-slate-50/70">
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-3">
                      <div className="w-14 h-10 rounded-lg overflow-hidden bg-slate-100 shrink-0">
                        <SmartImage
                          src={trip.thumbnailUrl || trip.coverImageUrl}
                          alt={trip.titleFr}
                          className="w-full h-full object-cover"
                        />
                      </div>
                      <div className="min-w-0">
                        <p className="font-bold text-slate-900 truncate max-w-sm">{trip.titleFr}</p>
                        <p className="text-[11px] text-slate-500">
                          /sejours/{trip.slug} · {trip.durationFr}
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
                      onClick={() => handleDuplicate(trip)}
                      title="Dupliquer"
                      className="inline-flex items-center justify-center w-8 h-8 rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-100 cursor-pointer"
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
              ))}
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
              Voulez-vous supprimer définitivement le séjour « {pendingDelete.titleFr} » ? Cette action est irréversible.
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

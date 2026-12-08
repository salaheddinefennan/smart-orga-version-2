import React, { useState } from 'react';
import { Copy, Edit3, ExternalLink, Layers, Plus, Save, Trash2, X } from 'lucide-react';
import { SmartImage } from '../components/SmartImage';
import { useSite } from '../context/SiteContext';
import type {
  Destination,
  HomepageTravelSection,
  MediaAsset,
  Trip,
  TripCategory,
  TripImageDisplayMode,
} from '../types/smartorga';
import { useAdminAuth } from './AdminAuthContext';

interface AdminTripsTabProps {
  trips: Trip[];
  categories: TripCategory[];
  destinations: Destination[];
  media: MediaAsset[];
  travelSections?: HomepageTravelSection[];
  onRefresh: () => Promise<void>;
  onNotify: (msg: string) => void;
}

function createBlankTrip(
  categories: TripCategory[],
  destinations: Destination[],
  media: MediaAsset[],
): Omit<Trip, 'id' | 'viewCount' | 'createdAt' | 'updatedAt'> {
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
    meetingPointsFr: 'Casablanca · Rabat',
    meetingPointsAr: 'الدار البيضاء · الرباط',
    groupSizeLabelFr: '1 à 45 personnes',
    groupSizeLabelAr: 'من 1 إلى 45 شخصاً',
    maxCapacity: 45,
    startingPrice: 900,
    previousPrice: null,
    currency: 'MAD',
    highlightsFr: [''],
    highlightsAr: [''],
    inclusionsFr: ['Transport touristique climatisé', 'Hébergement sélectionné', 'Accompagnement Smart Orga'],
    inclusionsAr: ['النقل السياحي المكيف', 'إقامة مريحة', 'مرافقة فريق سمارت أورغا'],
    exclusionsFr: ['Dépenses personnelles'],
    exclusionsAr: ['المصاريف الشخصية'],
    itinerary: [
      { dayNumber: 1, titleFr: 'Départ & Arrivée', titleAr: 'الانطلاق والوصول', descriptionFr: '', descriptionAr: '' },
    ],
    pricingOptions: [
      {
        id: 'opt-standard',
        labelFr: 'Formule Standard',
        labelAr: 'الباقة الأساسية',
        descriptionFr: 'Transport + Hébergement + Accompagnement',
        descriptionAr: 'النقل + الإقامة + المرافقة',
        price: 900,
        previousPrice: null,
        isDefault: true,
      },
    ],
    accommodationFr: '',
    accommodationAr: '',
    transportFr: '',
    transportAr: '',
    cancellationPolicyFr: '',
    cancellationPolicyAr: '',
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
  const [draft, setDraft] = useState<Omit<Trip, 'id' | 'viewCount' | 'createdAt' | 'updatedAt'> | null>(null);
  const [assignedSectionIds, setAssignedSectionIds] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [pendingDelete, setPendingDelete] = useState<Trip | null>(null);
  const [deleting, setDeleting] = useState(false);

  const openEditor = (trip?: Trip) => {
    setErrorMsg(null);
    if (trip) {
      const { id: _id, viewCount: _vc, createdAt: _ca, updatedAt: _ua, ...rest } = trip;
      setEditingId(trip.id);
      setDraft(
        JSON.parse(
          JSON.stringify({
            isAvailable: true,
            imageDisplayMode: 'cover',
            nextDepartureDate: '',
            ...rest,
          }),
        ),
      );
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
      const cleaned = {
        ...draft,
        nextDepartureDate: draft.nextDepartureDate || null,
        highlightsFr: draft.highlightsFr.filter(Boolean),
        highlightsAr: draft.highlightsAr.filter(Boolean),
        inclusionsFr: draft.inclusionsFr.filter(Boolean),
        inclusionsAr: draft.inclusionsAr.filter(Boolean),
        exclusionsFr: draft.exclusionsFr.filter(Boolean),
        exclusionsAr: draft.exclusionsAr.filter(Boolean),
      };
      const isNew = editingId === 'new';
      const resp = await adminFetch(isNew ? '/api/admin/trips' : `/api/admin/trips/${editingId}`, {
        method: isNew ? 'POST' : 'PUT',
        body: JSON.stringify(cleaned),
      });
      const json = await resp.json();
      if (!resp.ok) {
        setErrorMsg(
          json.error ||
            (isAr ? 'يرجى التحقق من الحقول الإلزامية بالفرنسية والعربية.' : 'Vérifiez les champs obligatoires (FR et AR).'),
        );
        return;
      }

      const savedTripId: string | undefined = json.trip?.id || (isNew ? undefined : editingId || undefined);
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

  if (editingId && draft) {
    return (
      <form onSubmit={handleSave} className="bg-white rounded-xl border border-slate-200 p-6 space-y-6">
        <div className="flex items-center justify-between border-b border-slate-100 pb-4">
          <h2 className="text-base font-bold text-slate-900">
            {editingId === 'new'
              ? isAr
                ? 'إنشاء رحلة جديدة'
                : 'Créer un nouveau séjour'
              : isAr
                ? `تعديل: ${draft.titleAr || draft.titleFr}`
                : `Modifier : ${draft.titleFr}`}
          </h2>
          <button
            type="button"
            onClick={() => {
              setEditingId(null);
              setDraft(null);
            }}
            className="inline-flex items-center gap-1 text-xs font-semibold text-slate-500 hover:text-slate-900 cursor-pointer"
          >
            <X className="w-4 h-4" /> {isAr ? 'إغلاق' : 'Fermer'}
          </button>
        </div>

        {errorMsg && (
          <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-800">
            {errorMsg}
          </div>
        )}

        {/* Core Identification & Publishing */}
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              {isAr ? 'الرابط المختصر (/sejours/...)' : 'Slug URL (/sejours/...)'}
            </label>
            <input
              type="text"
              required
              pattern="[a-z0-9-]+"
              value={draft.slug}
              onChange={(e) => setDraft({ ...draft, slug: e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, '-') })}
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs font-mono-tabular"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              {isAr ? 'الحالة' : 'Statut'}
            </label>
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
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              {isAr ? 'الفئة' : 'Catégorie'}
            </label>
            <select
              value={draft.categorySlug}
              onChange={(e) => setDraft({ ...draft, categorySlug: e.target.value })}
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs"
            >
              {categories.map((c) => (
                <option key={c.id} value={c.slug}>{isAr ? c.nameAr : c.nameFr}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              {isAr ? 'المنطقة' : 'Région'}
            </label>
            <select
              value={draft.regionKey}
              onChange={(e) => setDraft({ ...draft, regionKey: e.target.value as Trip['regionKey'] })}
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs"
            >
              <option value="atlas">{isAr ? 'جهة الأطلس' : 'Région de l’Atlas'}</option>
              <option value="desert">{isAr ? 'الصحراء المغربية' : 'Désert du Maroc'}</option>
              <option value="north">{isAr ? 'شمال المغرب' : 'Nord du Maroc'}</option>
              <option value="south">{isAr ? 'جنوب المغرب' : 'Sud du Maroc'}</option>
              <option value="abroad">{isAr ? 'رحلات دولية' : 'Voyage à l’étranger'}</option>
            </select>
          </div>
        </div>

        {/* Display Mode, Next Departure Date & Flags */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 bg-slate-50 rounded-xl p-4 border border-slate-200">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              {isAr ? 'وضع عرض الصورة (بطاقة مربعة 1:1)' : 'Affichage image (carte carrée 1:1)'}
            </label>
            <select
              value={draft.imageDisplayMode || 'cover'}
              onChange={(e) =>
                setDraft({ ...draft, imageDisplayMode: e.target.value as TripImageDisplayMode })
              }
              className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs"
            >
              <option value="cover">
                {isAr ? 'صورة منظر طبيعي (ملء الإطار - cover)' : 'Photo paysage (remplir le cadre — cover)'}
              </option>
              <option value="contain">
                {isAr ? 'ملصق إعلاني بنصوص وأسعار (بدون قص - contain)' : 'Affiche promo avec texte/prix (sans rognage — contain)'}
              </option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              {isAr ? 'تاريخ الانطلاق القادم (للترتيب)' : 'Prochaine date de départ (tri & filtres)'}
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
              <span className="font-semibold text-slate-700">{isAr ? 'متاح للحجز' : 'Places disponibles'}</span>
            </label>
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={draft.isPopular}
                onChange={(e) => setDraft({ ...draft, isPopular: e.target.checked })}
              />
              <span className="font-semibold text-slate-700">{isAr ? 'شائع' : 'Populaire'}</span>
            </label>
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={draft.isFeatured}
                onChange={(e) => setDraft({ ...draft, isFeatured: e.target.checked })}
              />
              <span className="font-semibold text-slate-700">{isAr ? 'مميز (Hero)' : 'À la une (Hero)'}</span>
            </label>
          </div>
        </div>

        {/* Multi-Section Assignment */}
        {travelSections.length > 0 && (
          <div className="rounded-xl border border-slate-200 p-4 space-y-2.5">
            <div className="flex items-center gap-2">
              <Layers className="w-4 h-4 text-[#2D73A5]" />
              <h3 className="text-xs font-bold text-slate-900">
                {isAr
                  ? 'أقسام الصفحة الرئيسية (يمكن ربط نفس الرحلة بعدة أقسام دون تكرارها)'
                  : 'Sections de la page d’accueil (associez ce séjour à 1 ou plusieurs carrousels sans duplication)'}
              </h3>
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
                    {!sec.isActive && (
                      <span className="text-[10px] text-slate-400">({isAr ? 'مخفي' : 'masquée'})</span>
                    )}
                  </label>
                );
              })}
            </div>
          </div>
        )}

        {/* Bilingual Titles & Locations */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="space-y-3">
            <h3 className="text-xs font-bold text-[#2D73A5]">Contenu Français (FR)</h3>
            <input
              type="text"
              required
              placeholder="Titre du séjour (FR)"
              value={draft.titleFr}
              onChange={(e) => setDraft({ ...draft, titleFr: e.target.value })}
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs"
            />
            <input
              type="text"
              required
              placeholder="Destination / étapes (FR)"
              value={draft.locationLabelFr}
              onChange={(e) => setDraft({ ...draft, locationLabelFr: e.target.value })}
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs"
            />
            <textarea
              rows={2}
              required
              placeholder="Description courte (FR)"
              value={draft.shortDescriptionFr}
              onChange={(e) => setDraft({ ...draft, shortDescriptionFr: e.target.value })}
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs"
            />
            <textarea
              rows={4}
              required
              placeholder="Description détaillée (FR)"
              value={draft.fullDescriptionFr}
              onChange={(e) => setDraft({ ...draft, fullDescriptionFr: e.target.value })}
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs"
            />
          </div>

          <div className="space-y-3" dir="rtl">
            <h3 className="text-xs font-bold text-[#119C63]">المحتوى بالعربية (AR)</h3>
            <input
              type="text"
              required
              placeholder="عنوان الرحلة بالعربية"
              value={draft.titleAr}
              onChange={(e) => setDraft({ ...draft, titleAr: e.target.value })}
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs"
            />
            <input
              type="text"
              required
              placeholder="الوجهة والمحطات بالعربية"
              value={draft.locationLabelAr}
              onChange={(e) => setDraft({ ...draft, locationLabelAr: e.target.value })}
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs"
            />
            <textarea
              rows={2}
              required
              placeholder="وصف مختصر بالعربية"
              value={draft.shortDescriptionAr}
              onChange={(e) => setDraft({ ...draft, shortDescriptionAr: e.target.value })}
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs"
            />
            <textarea
              rows={4}
              required
              placeholder="الوصف الكامل بالعربية"
              value={draft.fullDescriptionAr}
              onChange={(e) => setDraft({ ...draft, fullDescriptionAr: e.target.value })}
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs"
            />
          </div>
        </div>

        {/* Pricing, Duration, Capacity, Cover Image */}
        <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Prix dès (MAD)</label>
            <input
              type="number"
              required
              value={draft.startingPrice}
              onChange={(e) => setDraft({ ...draft, startingPrice: Number(e.target.value) || 0 })}
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs tabular-nums"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Ancien prix (opt.)</label>
            <input
              type="number"
              value={draft.previousPrice ?? ''}
              onChange={(e) => setDraft({ ...draft, previousPrice: e.target.value ? Number(e.target.value) : null })}
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs tabular-nums"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Durée (FR)</label>
            <input
              type="text"
              required
              value={draft.durationFr}
              onChange={(e) => setDraft({ ...draft, durationFr: e.target.value })}
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Fréquence (FR)</label>
            <input
              type="text"
              required
              value={draft.departureFrequencyFr}
              onChange={(e) => setDraft({ ...draft, departureFrequencyFr: e.target.value })}
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Capacité max</label>
            <input
              type="number"
              required
              value={draft.maxCapacity}
              onChange={(e) => setDraft({ ...draft, maxCapacity: Number(e.target.value) || 1 })}
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs tabular-nums"
            />
          </div>
        </div>

        {/* Cover Image Selector from Media Library */}
        <div className="space-y-2">
          <label className="block text-xs font-semibold text-slate-700">
            Image principale (sélectionner depuis la médiathèque ou URL)
          </label>
          <div className="flex flex-wrap items-center gap-3">
            <select
              value={draft.coverImageUrl}
              onChange={(e) => {
                const chosen = media.find((m) => m.publicUrl === e.target.value);
                setDraft({
                  ...draft,
                  coverImageUrl: e.target.value,
                  thumbnailUrl: chosen?.thumbnailUrl || e.target.value,
                });
              }}
              className="rounded-lg border border-slate-200 px-3 py-2 text-xs flex-1 min-w-[240px]"
            >
              {media.map((m) => (
                <option key={m.id} value={m.publicUrl}>
                  [{m.folder}] {m.fileName}
                </option>
              ))}
            </select>
            <input
              type="text"
              value={draft.coverImageUrl}
              onChange={(e) => setDraft({ ...draft, coverImageUrl: e.target.value, thumbnailUrl: e.target.value })}
              className="rounded-lg border border-slate-200 px-3 py-2 text-xs flex-1 min-w-[220px]"
            />
          </div>
        </div>

        {/* Flexible Pricing Options Builder */}
        <div className="space-y-2 pt-3 border-t border-slate-100">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-bold text-slate-900">Formules & Options Tarifaires</h3>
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
                      isDefault: false,
                    },
                  ],
                })
              }
              className="text-xs font-semibold text-[#2D73A5] hover:underline cursor-pointer"
            >
              + Ajouter une formule
            </button>
          </div>
          {draft.pricingOptions.map((opt, idx) => (
            <div key={opt.id} className="grid grid-cols-1 md:grid-cols-4 gap-2 bg-slate-50 p-3 rounded-lg">
              <input
                type="text"
                placeholder="Nom formule FR"
                value={opt.labelFr}
                onChange={(e) => {
                  const next = [...draft.pricingOptions];
                  next[idx] = { ...opt, labelFr: e.target.value };
                  setDraft({ ...draft, pricingOptions: next });
                }}
                className="rounded border border-slate-200 bg-white px-2.5 py-1.5 text-xs"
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
                className="rounded border border-slate-200 bg-white px-2.5 py-1.5 text-xs"
              />
              <input
                type="number"
                placeholder="Prix MAD"
                value={opt.price}
                onChange={(e) => {
                  const next = [...draft.pricingOptions];
                  next[idx] = { ...opt, price: Number(e.target.value) || 0 };
                  setDraft({ ...draft, pricingOptions: next });
                }}
                className="rounded border border-slate-200 bg-white px-2.5 py-1.5 text-xs tabular-nums"
              />
              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() =>
                    setDraft({
                      ...draft,
                      pricingOptions: draft.pricingOptions.filter((_, i) => i !== idx),
                    })
                  }
                  className="text-xs text-red-600 hover:underline cursor-pointer"
                >
                  Retirer
                </button>
              </div>
            </div>
          ))}
        </div>

        {/* Daily Itinerary Builder */}
        <div className="space-y-2 pt-3 border-t border-slate-100">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-bold text-slate-900">Itinéraire jour par jour</h3>
            <button
              type="button"
              onClick={() =>
                setDraft({
                  ...draft,
                  itinerary: [
                    ...draft.itinerary,
                    {
                      dayNumber: draft.itinerary.length + 1,
                      titleFr: '',
                      titleAr: '',
                      descriptionFr: '',
                      descriptionAr: '',
                    },
                  ],
                })
              }
              className="text-xs font-semibold text-[#2D73A5] hover:underline cursor-pointer"
            >
              + Ajouter un jour
            </button>
          </div>
          {draft.itinerary.map((day, idx) => (
            <div key={idx} className="grid grid-cols-1 md:grid-cols-2 gap-2 bg-slate-50 p-3 rounded-lg">
              <div className="space-y-1.5">
                <input
                  type="text"
                  placeholder={`Jour ${day.dayNumber} — Titre FR`}
                  value={day.titleFr}
                  onChange={(e) => {
                    const next = [...draft.itinerary];
                    next[idx] = { ...day, titleFr: e.target.value };
                    setDraft({ ...draft, itinerary: next });
                  }}
                  className="w-full rounded border border-slate-200 bg-white px-2.5 py-1.5 text-xs"
                />
                <textarea
                  rows={2}
                  placeholder="Détails de la journée (FR)"
                  value={day.descriptionFr}
                  onChange={(e) => {
                    const next = [...draft.itinerary];
                    next[idx] = { ...day, descriptionFr: e.target.value };
                    setDraft({ ...draft, itinerary: next });
                  }}
                  className="w-full rounded border border-slate-200 bg-white px-2.5 py-1.5 text-xs"
                />
              </div>
              <div className="space-y-1.5" dir="rtl">
                <input
                  type="text"
                  placeholder={`اليوم ${day.dayNumber} — العنوان بالعربية`}
                  value={day.titleAr}
                  onChange={(e) => {
                    const next = [...draft.itinerary];
                    next[idx] = { ...day, titleAr: e.target.value };
                    setDraft({ ...draft, itinerary: next });
                  }}
                  className="w-full rounded border border-slate-200 bg-white px-2.5 py-1.5 text-xs"
                />
                <textarea
                  rows={2}
                  placeholder="تفاصيل اليوم بالعربية"
                  value={day.descriptionAr}
                  onChange={(e) => {
                    const next = [...draft.itinerary];
                    next[idx] = { ...day, descriptionAr: e.target.value };
                    setDraft({ ...draft, itinerary: next });
                  }}
                  className="w-full rounded border border-slate-200 bg-white px-2.5 py-1.5 text-xs"
                />
              </div>
            </div>
          ))}
        </div>

        {/* SEO Meta */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-3 border-t border-slate-100">
          <input
            type="text"
            placeholder="Titre SEO (FR)"
            value={draft.seoTitleFr}
            onChange={(e) => setDraft({ ...draft, seoTitleFr: e.target.value })}
            className="rounded-lg border border-slate-200 px-3 py-2 text-xs"
          />
          <input
            type="text"
            placeholder="Méta description SEO (FR)"
            value={draft.seoDescriptionFr}
            onChange={(e) => setDraft({ ...draft, seoDescriptionFr: e.target.value })}
            className="rounded-lg border border-slate-200 px-3 py-2 text-xs"
          />
        </div>

        <div className="flex justify-end gap-3 pt-4 border-t border-slate-100">
          <button
            type="button"
            onClick={() => {
              setEditingId(null);
              setDraft(null);
            }}
            className="rounded-xl border border-slate-200 px-5 py-2.5 text-xs font-semibold text-slate-700 cursor-pointer"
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
          {trips.length} séjour(s) configuré(s) — chaque séjour publié possède automatiquement sa propre page SEO dédiée <code>/sejours/slug</code>.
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

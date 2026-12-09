import React, { useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Copy,
  Edit3,
  Eye,
  EyeOff,
  GripVertical,
  Layers,
  Plus,
  Save,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { SmartImage } from '../components/SmartImage';
import { TravelSectionCarousel } from '../components/TravelSectionCarousel';
import { useSite } from '../context/SiteContext';
import {
  DEFAULT_FEATURED_SECTION_BG,
  FEATURED_SECTION_BG_PRESETS,
  getSafeSectionBackgroundColor,
  isFeaturedHighlightSection,
} from '../lib/travelSections';
import type {
  HomepageTravelSection,
  TravelSectionPresentation,
  TravelSectionSortMode,
  Trip,
  TripCategory,
} from '../types/smartorga';
import { useAdminAuth } from './AdminAuthContext';

interface AdminTravelSectionsTabProps {
  sections: HomepageTravelSection[];
  trips: Trip[];
  categories: TripCategory[];
  onRefresh: () => Promise<void>;
  onNotify: (msg: string) => void;
}

type SectionDraft = Omit<HomepageTravelSection, 'id' | 'viewCount' | 'createdAt' | 'updatedAt'>;

function createBlankSection(nextOrder: number): SectionDraft {
  return {
    slug: `section-${Date.now().toString().slice(-4)}`,
    titleFr: '',
    titleAr: '',
    subtitleFr: '',
    subtitleAr: '',
    isActive: true,
    sortOrder: nextOrder,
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
    tripIds: [],
  };
}

export const AdminTravelSectionsTab: React.FC<AdminTravelSectionsTabProps> = ({
  sections,
  trips,
  categories,
  onRefresh,
  onNotify,
}) => {
  const { lang } = useSite();
  const isAr = lang === 'ar';
  const { adminFetch } = useAdminAuth();

  const [editingId, setEditingId] = useState<string | 'new' | null>(null);
  const [draft, setDraft] = useState<SectionDraft | null>(null);
  const [showPreview, setShowPreview] = useState(false);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [pickerSearch, setPickerSearch] = useState('');
  const [pickerCategory, setPickerCategory] = useState('');

  // Drag-and-drop state for sections list & selected trips list
  const [dragSectionIdx, setDragSectionIdx] = useState<number | null>(null);
  const [dragTripIdx, setDragTripIdx] = useState<number | null>(null);

  // Safe delete modal
  const [pendingDelete, setPendingDelete] = useState<HomepageTravelSection | null>(null);
  const [deleting, setDeleting] = useState(false);

  const sortedSections = useMemo(
    () => [...sections].sort((a, b) => a.sortOrder - b.sortOrder),
    [sections],
  );

  const tripById = useMemo(() => {
    const map = new Map<string, Trip>();
    for (const tr of trips) map.set(tr.id, tr);
    return map;
  }, [trips]);

  const categoryMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const c of categories) map.set(c.slug, isAr ? c.nameAr : c.nameFr);
    return map;
  }, [categories, isAr]);

  const openEditor = (sec?: HomepageTravelSection) => {
    setErrorMsg(null);
    setShowPreview(false);
    setPickerSearch('');
    setPickerCategory('');
    if (sec) {
      const { id: _i, viewCount: _v, createdAt: _c, updatedAt: _u, ...rest } = sec;
      const resolvedPresentation: TravelSectionPresentation = isFeaturedHighlightSection(sec)
        ? 'featured_highlight'
        : 'standard';
      setEditingId(sec.id);
      setDraft({
        ...rest,
        presentation: resolvedPresentation,
        backgroundColor:
          rest.backgroundColor ||
          (resolvedPresentation === 'featured_highlight' ? DEFAULT_FEATURED_SECTION_BG : ''),
        tripIds: [...rest.tripIds],
      });
    } else {
      setEditingId('new');
      setDraft(createBlankSection(sections.length + 1));
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!draft) return;
    setSaving(true);
    setErrorMsg(null);
    try {
      const isNew = editingId === 'new';
      const resp = await adminFetch(
        isNew ? '/api/admin/travel-sections' : `/api/admin/travel-sections/${editingId}`,
        {
          method: isNew ? 'POST' : 'PUT',
          body: JSON.stringify(draft),
        },
      );
      const json = await resp.json();
      if (!resp.ok) {
        setErrorMsg(
          json.error ||
            (isAr ? 'يرجى التحقق من جميع الحقول المطلوبة.' : 'Veuillez vérifier les champs requis.'),
        );
        return;
      }
      await onRefresh();
      setEditingId(null);
      setDraft(null);
      onNotify(
        isNew
          ? isAr
            ? 'تم إنشاء القسم بنجاح.'
            : 'Nouvelle section créée.'
          : isAr
            ? 'تم تحديث القسم بنجاح.'
            : 'Section mise à jour.',
      );
    } finally {
      setSaving(false);
    }
  };

  const persistSectionOrder = async (nextOrdered: HomepageTravelSection[]) => {
    const resp = await adminFetch('/api/admin/travel-sections/reorder', {
      method: 'PUT',
      body: JSON.stringify({ orderedIds: nextOrdered.map((s) => s.id) }),
    });
    if (resp.ok) {
      await onRefresh();
      onNotify(isAr ? 'تم تحديث ترتيب الأقسام.' : 'Ordre des sections mis à jour.');
    }
  };

  const moveSection = async (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= sortedSections.length) return;
    const next = [...sortedSections];
    [next[idx], next[target]] = [next[target], next[idx]];
    await persistSectionOrder(next);
  };

  const handleSectionDrop = async (targetIdx: number) => {
    if (dragSectionIdx === null || dragSectionIdx === targetIdx) {
      setDragSectionIdx(null);
      return;
    }
    const next = [...sortedSections];
    const [moved] = next.splice(dragSectionIdx, 1);
    next.splice(targetIdx, 0, moved);
    setDragSectionIdx(null);
    await persistSectionOrder(next);
  };

  const toggleActive = async (sec: HomepageTravelSection) => {
    const { id, viewCount: _v, createdAt: _c, updatedAt: _u, ...rest } = sec;
    const resp = await adminFetch(`/api/admin/travel-sections/${id}`, {
      method: 'PUT',
      body: JSON.stringify({ ...rest, isActive: !sec.isActive }),
    });
    if (resp.ok) {
      await onRefresh();
      onNotify(
        !sec.isActive
          ? isAr
            ? 'تم تفعيل القسم على الصفحة الرئيسية.'
            : 'Section activée sur la page d’accueil.'
          : isAr
            ? 'تم إخفاء القسم من الصفحة الرئيسية.'
            : 'Section masquée de la page d’accueil.',
      );
    }
  };

  const duplicateSection = async (sec: HomepageTravelSection) => {
    const resp = await adminFetch(`/api/admin/travel-sections/${sec.id}/duplicate`, {
      method: 'POST',
    });
    if (resp.ok) {
      await onRefresh();
      onNotify(isAr ? 'تم نسخ القسم (مخفي مبدئياً).' : 'Section dupliquée (masquée par défaut).');
    }
  };

  const confirmDelete = async () => {
    if (!pendingDelete) return;
    setDeleting(true);
    try {
      const resp = await adminFetch(`/api/admin/travel-sections/${pendingDelete.id}`, {
        method: 'DELETE',
      });
      if (resp.ok) {
        await onRefresh();
        onNotify(
          isAr
            ? 'تم حذف القسم بنجاح (جميع الرحلات بقيت محفوظة).'
            : 'Section supprimée (tous les séjours restent intacts).',
        );
      }
    } finally {
      setDeleting(false);
      setPendingDelete(null);
    }
  };

  const moveSelectedTrip = (idx: number, dir: -1 | 1) => {
    if (!draft) return;
    const target = idx + dir;
    if (target < 0 || target >= draft.tripIds.length) return;
    const next = [...draft.tripIds];
    [next[idx], next[target]] = [next[target], next[idx]];
    setDraft({ ...draft, tripIds: next });
  };

  const handleTripDrop = (targetIdx: number) => {
    if (!draft || dragTripIdx === null || dragTripIdx === targetIdx) {
      setDragTripIdx(null);
      return;
    }
    const next = [...draft.tripIds];
    const [moved] = next.splice(dragTripIdx, 1);
    next.splice(targetIdx, 0, moved);
    setDragTripIdx(null);
    setDraft({ ...draft, tripIds: next });
  };

  const filteredPickerTrips = useMemo(() => {
    const q = pickerSearch.trim().toLowerCase();
    return trips.filter((tr) => {
      if (pickerCategory && tr.categorySlug !== pickerCategory) return false;
      if (q) {
        const hay = `${tr.titleFr} ${tr.titleAr} ${tr.locationLabelFr} ${tr.slug}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [trips, pickerSearch, pickerCategory]);

  if (editingId && draft) {
    const previewSection: HomepageTravelSection = {
      ...draft,
      id: editingId === 'new' ? 'preview' : editingId,
      viewCount: 0,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    return (
      <form
        onSubmit={handleSave}
        className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 space-y-6"
      >
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
          <div>
            <h2 className="text-base font-bold text-slate-900">
              {editingId === 'new'
                ? isAr
                  ? 'إنشاء قسم رحلات جديد للصفحة الرئيسية'
                  : 'Créer une section de voyages d’accueil'
                : isAr
                  ? `تعديل القسم: ${draft.titleAr || draft.titleFr}`
                  : `Modifier la section : ${draft.titleFr}`}
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              {isAr
                ? 'يمكن ربط نفس الرحلة بعدة أقسام دون تكرار بياناتها. الرحلات المنشورة فقط تظهر للزوار.'
                : 'Un même séjour peut apparaître dans plusieurs sections sans duplication. Seuls les séjours publiés s’affichent publiquement.'}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setShowPreview((p) => !p)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              <Eye className="w-3.5 h-3.5 text-[#2D73A5]" />
              <span>{showPreview ? (isAr ? 'إخفاء المعاينة' : 'Masquer aperçu') : isAr ? 'معاينة مباشرة' : 'Aperçu en direct'}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setEditingId(null);
                setDraft(null);
              }}
              className="inline-flex items-center gap-1 text-xs font-semibold text-slate-500 hover:text-slate-900 cursor-pointer"
            >
              <X className="w-4 h-4" />
              <span>{isAr ? 'إغلاق' : 'Fermer'}</span>
            </button>
          </div>
        </div>

        {errorMsg && (
          <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-800">
            {errorMsg}
          </div>
        )}

        {/* Live Carousel Preview */}
        {showPreview && (
          <div className="rounded-2xl border-2 border-dashed border-[#2D73A5]/40 overflow-hidden bg-slate-50">
            <div className="px-4 py-2 bg-[#EFF6FC] text-[11px] font-bold text-[#2D73A5]">
              {isAr ? 'معاينة حية للقسم كما يظهر للزوار' : 'Aperçu en direct du carrousel public'}
            </div>
            {draft.tripIds.length === 0 ? (
              <p className="p-6 text-xs text-slate-500 text-center">
                {isAr
                  ? 'اختر رحلة واحدة على الأقل أدناه لمعاينة السلايدر.'
                  : 'Sélectionnez au moins un séjour publié ci-dessous pour prévisualiser le carrousel.'}
              </p>
            ) : (
              <TravelSectionCarousel
                section={previewSection}
                allTrips={trips}
                categoryMap={categoryMap}
                isPreview
              />
            )}
          </div>
        )}

        {/* Bilingual Titles & Subtitles */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="space-y-3">
            <h3 className="text-xs font-bold text-[#2D73A5]">
              {isAr ? 'المحتوى بالفرنسية (FR)' : 'Contenu Français (FR)'}
            </h3>
            <input
              type="text"
              required
              placeholder="Titre de section (ex: Voyages de la Semaine)"
              value={draft.titleFr}
              onChange={(e) => {
                const val = e.target.value;
                setDraft((prev) =>
                  prev
                    ? {
                        ...prev,
                        titleFr: val,
                        slug:
                          editingId === 'new' && prev.slug.startsWith('section-')
                            ? val
                                .toLowerCase()
                                .normalize('NFD')
                                .replace(/[\u0300-\u036f]/g, '')
                                .replace(/[^a-z0-9]+/g, '-')
                                .replace(/^-|-$/g, '') || prev.slug
                            : prev.slug,
                      }
                    : prev,
                );
              }}
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs"
            />
            <textarea
              rows={2}
              placeholder="Sous-titre / description (FR)"
              value={draft.subtitleFr}
              onChange={(e) => setDraft({ ...draft, subtitleFr: e.target.value })}
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs"
            />
          </div>

          <div className="space-y-3" dir="rtl">
            <h3 className="text-xs font-bold text-[#119C63]">المحتوى بالعربية (AR)</h3>
            <input
              type="text"
              required
              placeholder="عنوان القسم (مثال: رحلات الأسبوع)"
              value={draft.titleAr}
              onChange={(e) => setDraft({ ...draft, titleAr: e.target.value })}
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs"
            />
            <textarea
              rows={2}
              placeholder="وصف مختصر للقسم بالعربية"
              value={draft.subtitleAr}
              onChange={(e) => setDraft({ ...draft, subtitleAr: e.target.value })}
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs"
            />
          </div>
        </div>

        {/* Display, Sorting & Carousel Controls */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-3 border-t border-slate-100">
          <div>
            <label className="block text-[11px] font-semibold text-slate-600 mb-1">
              Slug unique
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
            <label className="block text-[11px] font-semibold text-slate-600 mb-1">
              {isAr ? 'طريقة ترتيب الرحلات' : 'Mode de tri des séjours'}
            </label>
            <select
              value={draft.sortMode}
              onChange={(e) =>
                setDraft({ ...draft, sortMode: e.target.value as TravelSectionSortMode })
              }
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs"
            >
              <option value="manual">{isAr ? 'ترتيب يدوي (الافتراضي)' : 'Ordre manuel (défaut)'}</option>
              <option value="newest">{isAr ? 'الأحدث إضافة' : 'Plus récents'}</option>
              <option value="nearest_departure">
                {isAr ? 'أقرب تاريخ انطلاق' : 'Départ le plus proche'}
              </option>
              <option value="popular">{isAr ? 'الأكثر شعبية' : 'Les plus populaires'}</option>
              <option value="price_asc">{isAr ? 'السعر: من الأقل للأعلى' : 'Prix croissant'}</option>
              <option value="price_desc">{isAr ? 'السعر: من الأعلى للأقل' : 'Prix décroissant'}</option>
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-slate-600 mb-1">
              {isAr ? 'الحد الأقصى للبطاقات المعروضة' : 'Max de séjours affichés'}
            </label>
            {isFeaturedHighlightSection(draft) ? (
              <div className="w-full rounded-lg border border-amber-200 bg-amber-50/70 px-3 py-2 text-[11px] font-semibold text-amber-900">
                {isAr
                  ? 'غير محدود (عرض جميع الرحلات المنشورة المختارة)'
                  : 'Illimité (tous les séjours publiés sélectionnés)'}
              </div>
            ) : (
              <input
                type="number"
                min={1}
                max={24}
                value={draft.maxVisible}
                onChange={(e) =>
                  setDraft({ ...draft, maxVisible: Math.max(1, Math.min(24, Number(e.target.value) || 8)) })
                }
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs tabular-nums"
              />
            )}
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-slate-600 mb-1">
              {isAr ? 'طريقة عرض صور البطاقات (1:1)' : 'Cadrage image carte (1:1)'}
            </label>
            <select
              value={draft.cardImageFit}
              onChange={(e) =>
                setDraft({
                  ...draft,
                  cardImageFit: e.target.value as HomepageTravelSection['cardImageFit'],
                })
              }
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs"
            >
              <option value="auto">
                {isAr ? 'تلقائي حسب إعداد كل رحلة' : 'Automatique (selon chaque séjour)'}
              </option>
              <option value="cover">{isAr ? 'ملء الإطار (صور فوتوغرافية)' : 'Remplir (cover — photos)'}</option>
              <option value="contain">
                {isAr ? 'إظهار كامل الملصق (إعلانات بأسعار)' : 'Complet (contain — affiches promo)'}
              </option>
            </select>
          </div>
        </div>

        {/* Autoplay, Scroll Direction & View All Button */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 bg-slate-50 rounded-xl p-4 border border-slate-200/80">
          <div>
            <label className="block text-[11px] font-semibold text-slate-600 mb-1">
              {isAr ? 'اتجاه التمرير التلقائي' : 'Direction du défilement'}
            </label>
            <select
              value={draft.scrollDirection}
              onChange={(e) =>
                setDraft({ ...draft, scrollDirection: e.target.value as 'ltr' | 'rtl' })
              }
              className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs"
            >
              <option value="ltr">{isAr ? 'من اليسار إلى اليمين (LTR)' : 'Gauche → Droite (LTR)'}</option>
              <option value="rtl">{isAr ? 'من اليمين إلى اليسار (RTL)' : 'Droite → Gauche (RTL)'}</option>
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-slate-600 mb-1">
              {isAr ? `سرعة التشغيل التلقائي (${(draft.autoplaySpeed / 1000).toFixed(1)} ث)` : `Vitesse autoplay (${(draft.autoplaySpeed / 1000).toFixed(1)}s)`}
            </label>
            <input
              type="range"
              min={1500}
              max={10000}
              step={300}
              value={draft.autoplaySpeed}
              onChange={(e) => setDraft({ ...draft, autoplaySpeed: Number(e.target.value) })}
              className="w-full accent-[#2D73A5] mt-2"
            />
          </div>

          <div className="flex flex-col justify-center gap-2 text-xs">
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={draft.autoplayEnabled}
                onChange={(e) => setDraft({ ...draft, autoplayEnabled: e.target.checked })}
                className="accent-[#2D73A5]"
              />
              <span className="font-semibold text-slate-700">
                {isAr ? 'تشغيل تلقائي (يتوقف عند التفاعل)' : 'Autoplay (pause au survol)'}
              </span>
            </label>
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={draft.isActive}
                onChange={(e) => setDraft({ ...draft, isActive: e.target.checked })}
                className="accent-[#119C63]"
              />
              <span className="font-semibold text-slate-700">
                {isAr ? 'القسم نشط وظاهر' : 'Section active (visible)'}
              </span>
            </label>
          </div>

          <div className="flex flex-col justify-center gap-2 text-xs">
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={draft.showViewAll}
                onChange={(e) => setDraft({ ...draft, showViewAll: e.target.checked })}
                className="accent-[#2D73A5]"
              />
              <span className="font-semibold text-slate-700">
                {isAr ? 'إظهار زر « عرض الكل »' : 'Afficher bouton « Voir tout »'}
              </span>
            </label>
          </div>
        </div>

        {/* Visual Presentation & Conditional Background Color for "Voyages à la une" */}
        <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-4 space-y-3">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 items-end">
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                {isAr ? 'نمط عرض القسم' : 'Style de présentation du carrousel'}
              </label>
              <select
                value={draft.presentation || 'standard'}
                onChange={(e) => {
                  const nextPres = e.target.value as TravelSectionPresentation;
                  setDraft({
                    ...draft,
                    presentation: nextPres,
                    backgroundColor:
                      nextPres === 'featured_highlight'
                        ? draft.backgroundColor || DEFAULT_FEATURED_SECTION_BG
                        : draft.backgroundColor || '',
                  });
                }}
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs"
              >
                <option value="standard">
                  {isAr ? 'قياسي (خلفية بيضاء / رمادية)' : 'Standard (blanc / gris alterné)'}
                </option>
                <option value="featured_highlight">
                  {isAr
                    ? 'عرض مميز « رحلات في الواجهة » (خلفية دافئة)'
                    : 'Mise en avant « Voyages à la une » (fond chaleureux)'}
                </option>
              </select>
            </div>

            {isFeaturedHighlightSection(draft) && (
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  {isAr ? 'لون خلفية القسم' : 'Couleur d’arrière-plan du carrousel'}
                </label>
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    type="color"
                    aria-label={isAr ? 'اختيار لون الخلفية' : 'Choisir la couleur de fond'}
                    value={getSafeSectionBackgroundColor(draft.backgroundColor)}
                    onChange={(e) =>
                      setDraft({ ...draft, backgroundColor: e.target.value.toUpperCase() })
                    }
                    className="h-9 w-11 rounded-lg border border-slate-200 bg-white p-0.5 cursor-pointer"
                  />
                  <input
                    type="text"
                    value={draft.backgroundColor || DEFAULT_FEATURED_SECTION_BG}
                    onChange={(e) => setDraft({ ...draft, backgroundColor: e.target.value })}
                    placeholder="#FBF4E8"
                    maxLength={7}
                    className="w-28 rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs font-mono tabular-nums"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      setDraft({ ...draft, backgroundColor: DEFAULT_FEATURED_SECTION_BG })
                    }
                    className="text-[11px] font-semibold text-[#2D73A5] hover:underline cursor-pointer"
                  >
                    {isAr ? 'افتراضي' : 'Par défaut'}
                  </button>
                </div>
              </div>
            )}
          </div>

          {isFeaturedHighlightSection(draft) && (
            <div className="flex flex-wrap items-center gap-2 pt-1">
              <span className="text-[11px] font-semibold text-slate-500">
                {isAr ? 'ألوان مقترحة :' : 'Nuances suggérées :'}
              </span>
              {FEATURED_SECTION_BG_PRESETS.map((preset) => {
                const currentHex = getSafeSectionBackgroundColor(draft.backgroundColor);
                const selected = currentHex === preset.hex;
                return (
                  <button
                    key={preset.hex}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => setDraft({ ...draft, backgroundColor: preset.hex })}
                    className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition-colors cursor-pointer ${
                      selected
                        ? 'border-[#2D73A5] bg-white text-[#2D73A5]'
                        : 'border-slate-200 bg-white/80 text-slate-700 hover:bg-white'
                    }`}
                  >
                    <span
                      className="w-3.5 h-3.5 rounded border border-slate-300 shrink-0"
                      style={{ backgroundColor: preset.hex }}
                      aria-hidden="true"
                    />
                    <span>{isAr ? preset.labelAr : preset.labelFr}</span>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {draft.showViewAll && (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <input
              type="text"
              placeholder="Texte bouton FR (ex: Voir tous les voyages)"
              value={draft.viewAllLabelFr}
              onChange={(e) => setDraft({ ...draft, viewAllLabelFr: e.target.value })}
              className="rounded-lg border border-slate-200 px-3 py-2 text-xs"
            />
            <input
              type="text"
              dir="rtl"
              placeholder="نص الزر بالعربية (مثال: عرض جميع الرحلات)"
              value={draft.viewAllLabelAr}
              onChange={(e) => setDraft({ ...draft, viewAllLabelAr: e.target.value })}
              className="rounded-lg border border-slate-200 px-3 py-2 text-xs"
            />
            <input
              type="text"
              placeholder="Lien cible (ex: /sejours)"
              value={draft.viewAllHref}
              onChange={(e) => setDraft({ ...draft, viewAllHref: e.target.value })}
              className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-mono-tabular"
            />
          </div>
        )}

        {/* Relational Trip Picker & Manual Drag-and-Drop Order */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 pt-4 border-t border-slate-200">
          {/* Left: Selected Trips with Drag-and-Drop Reorder */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-bold text-slate-900">
                {isAr
                  ? `الرحلات المختارة في هذا القسم (${draft.tripIds.length})`
                  : `Séjours sélectionnés dans cette section (${draft.tripIds.length})`}
              </h3>
              <span className="text-[11px] text-slate-500">
                {isAr ? 'اسحب لإعادة الترتيب' : 'Glisser-déposer pour ordonner'}
              </span>
            </div>

            {draft.tripIds.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 p-6 text-center text-xs text-slate-500">
                {isAr
                  ? 'لم يتم اختيار أي رحلة بعد. اختر من القائمة المقابلة.'
                  : 'Aucun séjour sélectionné. Ajoutez des séjours depuis la liste de droite.'}
              </div>
            ) : (
              <div className="space-y-2 max-h-[380px] overflow-y-auto pe-1">
                {draft.tripIds.map((tripId, idx) => {
                  const tr = tripById.get(tripId);
                  if (!tr) return null;
                  return (
                    <div
                      key={tripId}
                      draggable
                      onDragStart={() => setDragTripIdx(idx)}
                      onDragOver={(e) => e.preventDefault()}
                      onDrop={() => handleTripDrop(idx)}
                      className="flex items-center gap-2.5 rounded-xl border border-slate-200 bg-slate-50/70 p-2.5 hover:bg-white transition-colors"
                    >
                      <GripVertical className="w-4 h-4 text-slate-400 cursor-grab shrink-0" />
                      <div className="w-10 h-10 rounded-lg overflow-hidden bg-slate-200 shrink-0">
                        <SmartImage
                          src={tr.thumbnailUrl || tr.coverImageUrl}
                          alt={tr.titleFr}
                          className="w-full h-full object-cover"
                        />
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-bold text-slate-900 truncate">
                          {isAr ? tr.titleAr : tr.titleFr}
                        </p>
                        <p className="text-[11px] text-slate-500 flex items-center gap-2">
                          <span className="tabular-nums font-semibold">
                            {tr.startingPrice} {tr.currency}
                          </span>
                          <span
                            className={`px-1.5 py-0.2 rounded text-[10px] font-semibold ${
                              tr.status === 'published' && tr.isAvailable !== false
                                ? 'bg-emerald-50 text-[#119C63]'
                                : 'bg-amber-50 text-amber-700'
                            }`}
                          >
                            {tr.status !== 'published'
                              ? isAr
                                ? 'مسودة (مخفي عاماً)'
                                : 'Brouillon (masqué)'
                              : tr.isAvailable === false
                                ? isAr
                                  ? 'متوقف مؤقتاً (مخفي)'
                                  : 'Indisponible (masqué)'
                                : isAr
                                  ? 'منشور ونشط'
                                  : 'Publié & actif'}
                          </span>
                        </p>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => moveSelectedTrip(idx, -1)}
                          disabled={idx === 0}
                          className="p-1 rounded border border-slate-200 bg-white text-slate-600 disabled:opacity-30 cursor-pointer"
                        >
                          <ArrowUp className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => moveSelectedTrip(idx, 1)}
                          disabled={idx === draft.tripIds.length - 1}
                          className="p-1 rounded border border-slate-200 bg-white text-slate-600 disabled:opacity-30 cursor-pointer"
                        >
                          <ArrowDown className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setDraft({
                              ...draft,
                              tripIds: draft.tripIds.filter((id) => id !== tripId),
                            })
                          }
                          className="p-1 rounded border border-red-200 bg-white text-red-600 hover:bg-red-50 cursor-pointer"
                          title={isAr ? 'إزالة من القسم' : 'Retirer de la section'}
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Right: Searchable Catalog to Add Trips */}
          <div className="space-y-3">
            <h3 className="text-xs font-bold text-slate-900">
              {isAr ? 'إضافة رحلات إلى هذا القسم' : 'Catalogue des séjours disponibles'}
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute top-1/2 -translate-y-1/2 start-3" />
                <input
                  type="search"
                  value={pickerSearch}
                  onChange={(e) => setPickerSearch(e.target.value)}
                  placeholder={isAr ? 'بحث عن رحلة...' : 'Rechercher un séjour...'}
                  className="w-full rounded-lg border border-slate-200 ps-8 pe-3 py-1.5 text-xs"
                />
              </div>
              <select
                value={pickerCategory}
                onChange={(e) => setPickerCategory(e.target.value)}
                className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs"
              >
                <option value="">{isAr ? 'كل الفئات' : 'Toutes les catégories'}</option>
                {categories.map((c) => (
                  <option key={c.id} value={c.slug}>
                    {isAr ? c.nameAr : c.nameFr}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-2 max-h-[340px] overflow-y-auto pe-1">
              {filteredPickerTrips.map((tr) => {
                const alreadyAdded = draft.tripIds.includes(tr.id);
                return (
                  <div
                    key={tr.id}
                    className="flex items-center justify-between gap-2.5 rounded-xl border border-slate-200 bg-white p-2.5"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="w-9 h-9 rounded-lg overflow-hidden bg-slate-100 shrink-0">
                        <SmartImage
                          src={tr.thumbnailUrl || tr.coverImageUrl}
                          alt={tr.titleFr}
                          className="w-full h-full object-cover"
                        />
                      </div>
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-slate-900 truncate">
                          {isAr ? tr.titleAr : tr.titleFr}
                        </p>
                        <p className="text-[11px] text-slate-500 tabular-nums">
                          {tr.startingPrice} {tr.currency} · {tr.status === 'published' ? (isAr ? 'منشور' : 'Publié') : isAr ? 'مسودة' : 'Brouillon'}
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={alreadyAdded}
                      onClick={() =>
                        setDraft({ ...draft, tripIds: [...draft.tripIds, tr.id] })
                      }
                      className={`px-2.5 py-1.5 rounded-lg text-[11px] font-semibold shrink-0 cursor-pointer ${
                        alreadyAdded
                          ? 'bg-emerald-50 text-[#119C63] cursor-default'
                          : 'bg-[#2D73A5] text-white hover:bg-[#235D87]'
                      }`}
                    >
                      {alreadyAdded
                        ? isAr
                          ? 'مُضاف'
                          : 'Ajouté'
                        : isAr
                          ? '+ إضافة'
                          : '+ Ajouter'}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* Save Actions */}
        <div className="flex justify-end gap-3 pt-4 border-t border-slate-100">
          <button
            type="button"
            onClick={() => {
              setEditingId(null);
              setDraft(null);
            }}
            className="rounded-xl border border-slate-200 px-5 py-2.5 text-xs font-semibold text-slate-700 cursor-pointer"
          >
            {isAr ? 'إلغاء' : 'Annuler'}
          </button>
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 rounded-xl bg-[#2D73A5] px-6 py-2.5 text-xs font-semibold text-white hover:bg-[#235D87] disabled:opacity-60 cursor-pointer"
          >
            <Save className="w-4 h-4" />
            <span>
              {saving
                ? isAr
                  ? 'جاري الحفظ...'
                  : 'Enregistrement...'
                : isAr
                  ? 'حفظ القسم'
                  : 'Enregistrer la section'}
            </span>
          </button>
        </div>
      </form>
    );
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
            <Layers className="w-4 h-4 text-[#2D73A5]" />
            <span>
              {isAr
                ? `أقسام الرحلات الديناميكية بالصفحة الرئيسية (${sortedSections.length})`
                : `Sections de voyages dynamiques (${sortedSections.length})`}
            </span>
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            {isAr
              ? 'أنشئ عدداً غير محدود من الأقسام، رتبها بالسحب والإفلات، واختر الرحلات وطريقة العرض لكل سلايدر.'
              : 'Créez un nombre illimité de sections, réordonnez-les par glisser-déposer et contrôlez chaque carrousel horizontal.'}
          </p>
        </div>
        <button
          type="button"
          onClick={() => openEditor()}
          className="inline-flex items-center gap-1.5 rounded-xl bg-[#2D73A5] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#235D87] cursor-pointer whitespace-nowrap"
        >
          <Plus className="w-4 h-4" />
          <span>{isAr ? 'إضافة قسم جديد' : 'Nouvelle section'}</span>
        </button>
      </div>

      {/* Sections List with Drag-and-Drop Reorder */}
      <div className="space-y-3">
        {sortedSections.map((sec, idx) => {
          const publishedCount = sec.tripIds.filter(
            (id) => tripById.get(id)?.status === 'published',
          ).length;

          return (
            <div
              key={sec.id}
              draggable
              onDragStart={() => setDragSectionIdx(idx)}
              onDragOver={(e) => e.preventDefault()}
              onDrop={() => handleSectionDrop(idx)}
              className="bg-white rounded-xl border border-slate-200 p-4 flex flex-col md:flex-row md:items-center justify-between gap-4 hover:border-slate-300 transition-colors"
            >
              <div className="flex items-start gap-3 min-w-0">
                <div
                  className="mt-1 text-slate-400 cursor-grab shrink-0"
                  title={isAr ? 'اسحب لتغيير الترتيب' : 'Glisser pour réordonner'}
                >
                  <GripVertical className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-[11px] font-mono-tabular font-bold text-slate-400">
                      #{idx + 1}
                    </span>
                    <h3 className="text-sm font-bold text-slate-900">
                      {isAr ? sec.titleAr : sec.titleFr}
                    </h3>
                    <span
                      className={`px-2 py-0.5 rounded-md text-[10px] font-bold ${
                        sec.isActive
                          ? 'bg-emerald-50 text-[#119C63]'
                          : 'bg-slate-100 text-slate-500'
                      }`}
                    >
                      {sec.isActive
                        ? isAr
                          ? 'نشط'
                          : 'Active'
                        : isAr
                          ? 'مخفي'
                          : 'Masquée'}
                    </span>
                    {isFeaturedHighlightSection(sec) && (
                      <span className="inline-flex items-center gap-1.5 rounded-md border border-amber-300/70 bg-[#FBF4E8] px-2 py-0.5 text-[10px] font-bold text-amber-900">
                        <span
                          className="w-2.5 h-2.5 rounded-sm border border-amber-900/20"
                          style={{
                            backgroundColor: getSafeSectionBackgroundColor(sec.backgroundColor),
                          }}
                          aria-hidden="true"
                        />
                        <span>{isAr ? 'عرض مميز' : 'Présentation à la une'}</span>
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-slate-500 mt-1 line-clamp-1">
                    {isAr ? sec.subtitleAr : sec.subtitleFr}
                  </p>
                  <div className="mt-2 flex flex-wrap items-center gap-3 text-[11px] text-slate-500">
                    <span>
                      <strong className="text-slate-800">{publishedCount}</strong> / {sec.tripIds.length}{' '}
                      {isAr ? 'رحلات منشورة' : 'séjours publiés'}
                    </span>
                    <span>·</span>
                    <span>
                      {isAr ? 'الترتيب:' : 'Tri :'} <strong>{sec.sortMode}</strong>
                    </span>
                    <span>·</span>
                    <span>
                      {isAr ? 'الاتجاه:' : 'Direction :'} <strong>{sec.scrollDirection.toUpperCase()}</strong>
                    </span>
                    <span>·</span>
                    <span>
                      Autoplay:{' '}
                      <strong>
                        {sec.autoplayEnabled ? `${(sec.autoplaySpeed / 1000).toFixed(1)}s` : 'OFF'}
                      </strong>
                    </span>
                    <span>·</span>
                    <span className="tabular-nums">
                      {sec.viewCount || 0} {isAr ? 'مشاهدة' : 'vues'}
                    </span>
                  </div>
                </div>
              </div>

              {/* Action Controls */}
              <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => moveSection(idx, -1)}
                  disabled={idx === 0}
                  title={isAr ? 'تحريك للأعلى' : 'Monter'}
                  className="p-2 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 disabled:opacity-30 cursor-pointer"
                >
                  <ArrowUp className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => moveSection(idx, 1)}
                  disabled={idx === sortedSections.length - 1}
                  title={isAr ? 'تحريك للأسفل' : 'Descendre'}
                  className="p-2 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 disabled:opacity-30 cursor-pointer"
                >
                  <ArrowDown className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => toggleActive(sec)}
                  title={sec.isActive ? (isAr ? 'إخفاء' : 'Masquer') : isAr ? 'إظهار' : 'Afficher'}
                  className="p-2 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 cursor-pointer"
                >
                  {sec.isActive ? <Eye className="w-3.5 h-3.5 text-[#119C63]" /> : <EyeOff className="w-3.5 h-3.5" />}
                </button>
                <button
                  type="button"
                  onClick={() => openEditor(sec)}
                  title={isAr ? 'تعديل' : 'Modifier'}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  <Edit3 className="w-3.5 h-3.5" />
                  <span>{isAr ? 'تعديل' : 'Modifier'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => duplicateSection(sec)}
                  title={isAr ? 'نسخ' : 'Dupliquer'}
                  className="p-2 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 cursor-pointer"
                >
                  <Copy className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setPendingDelete(sec)}
                  title={isAr ? 'حذف القسم' : 'Supprimer'}
                  className="p-2 rounded-lg border border-red-200 text-red-600 hover:bg-red-50 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {/* Safe Delete Confirmation Modal */}
      {pendingDelete && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-section-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4"
        >
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl border border-slate-200 space-y-4">
            <h3 id="delete-section-title" className="text-base font-bold text-slate-900">
              {isAr ? 'تأكيد حذف القسم' : 'Confirmer la suppression de la section'}
            </h3>
            <p className="text-sm text-slate-600 leading-relaxed">
              {isAr
                ? `هل تريد حذف القسم « ${pendingDelete.titleAr} »؟ ستبقى جميع الرحلات المرتبطة به (${pendingDelete.tripIds.length}) محفوظة بالكامل ولن يتم حذف أي رحلة.`
                : `Voulez-vous supprimer la section « ${pendingDelete.titleFr} » ? Tous les séjours liés (${pendingDelete.tripIds.length}) seront conservés intacts dans votre catalogue.`}
            </p>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setPendingDelete(null)}
                disabled={deleting}
                className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                {isAr ? 'إلغاء' : 'Annuler'}
              </button>
              <button
                type="button"
                onClick={confirmDelete}
                disabled={deleting}
                className="rounded-xl bg-red-600 px-4 py-2 text-xs font-semibold text-white hover:bg-red-700 disabled:opacity-60 cursor-pointer"
              >
                {deleting
                  ? isAr
                    ? 'جاري الحذف...'
                    : 'Suppression...'
                  : isAr
                    ? 'حذف القسم فقط'
                    : 'Supprimer la section'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

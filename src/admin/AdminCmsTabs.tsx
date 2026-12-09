import React, { useEffect, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Check,
  Eye,
  EyeOff,
  ImagePlus,
  Instagram,
  Loader2,
  Plus,
  RotateCcw,
  Save,
  SlidersHorizontal,
  Smartphone,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { SmartImage } from '../components/SmartImage';
import { optimizeImageForUpload } from '../lib/imageOptimizer';
import {
  MOBILE_HERO_OVERLAY_DEFAULTS,
  resolveMobileHeroBackground,
} from '../lib/mobileHeroBackground';
import { DEFAULT_DEPARTURE_CITIES, DEFAULT_REGIONS } from '../lib/tripScheduling';
import { getValidInstagramUrl, isSafeHttpOrRelativeUrl } from '../lib/validation';
import type {
  ActivityLog,
  FaqItem,
  GalleryItem,
  HomepageConfig,
  LegalPage,
  MediaAsset,
  SiteSettings,
  TeamMember,
  Testimonial,
  TripCategory,
  TripRegion,
} from '../types/smartorga';
import { useAdminAuth } from './AdminAuthContext';
import { MediaPickerModal } from './MediaPickerModal';

interface SaveableProps {
  onRefresh: () => Promise<void>;
  onNotify: (msg: string) => void;
}

/* =========================== 1. HOMEPAGE TAB =========================== */
export const AdminHomepageTab: React.FC<
  SaveableProps & { homepage: HomepageConfig; media: MediaAsset[] }
> = ({ homepage, media, onRefresh, onNotify }) => {
  const { adminFetch } = useAdminAuth();
  const [draft, setDraft] = useState<HomepageConfig>(homepage);
  const [saving, setSaving] = useState(false);
  const [activeMobileLang, setActiveMobileLang] = useState<'fr' | 'ar'>('fr');
  const [uploadingMobileBg, setUploadingMobileBg] = useState(false);
  const [mobileBgError, setMobileBgError] = useState<string | null>(null);
  const [pickerOpen, setPickerOpen] = useState(false);

  useEffect(() => {
    setDraft(homepage);
  }, [homepage]);

  const moveSection = (idx: number, dir: -1 | 1) => {
    const next = [...draft.sectionOrder];
    const target = idx + dir;
    if (target < 0 || target >= next.length) return;
    [next[idx], next[target]] = [next[target], next[idx]];
    setDraft({ ...draft, sectionOrder: next });
  };

  const applyMobileHeroImage = (newUrl: string, targetLang: 'fr' | 'ar' = activeMobileLang) => {
    const cleanNext = newUrl.trim();
    if (!cleanNext) return;
    setDraft((prev) => {
      if (targetLang === 'ar') {
        const currentUrlAr = (prev.hero.mobileHeroImageUrlAr || '').trim();
        const shouldStorePrevAr = Boolean(currentUrlAr && currentUrlAr !== cleanNext);
        return {
          ...prev,
          hero: {
            ...prev.hero,
            mobileHeroPreviousImageUrlAr: shouldStorePrevAr
              ? currentUrlAr
              : prev.hero.mobileHeroPreviousImageUrlAr || '',
            mobileHeroImageUrlAr: cleanNext,
          },
        };
      }
      const currentUrl = (prev.hero.mobileHeroImageUrl || '').trim();
      const shouldStorePrev = Boolean(currentUrl && currentUrl !== cleanNext);
      return {
        ...prev,
        hero: {
          ...prev.hero,
          mobileHeroPreviousImageUrl: shouldStorePrev
            ? currentUrl
            : prev.hero.mobileHeroPreviousImageUrl || '',
          mobileHeroImageUrl: cleanNext,
        },
      };
    });
  };

  const handleMobileHeroUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const targetLang = activeMobileLang;
    setUploadingMobileBg(true);
    setMobileBgError(null);
    try {
      const optimized = await optimizeImageForUpload(file, { maxWidth: 1600, quality: 0.84 });
      const resp = await adminFetch('/api/admin/media', {
        method: 'POST',
        body: JSON.stringify({
          fileName: optimized.fileName,
          folder: 'homepage',
          mimeType: optimized.mimeType,
          base64Data: optimized.base64Data,
          thumbBase64Data: optimized.thumbBase64Data,
          altFr:
            targetLang === 'ar'
              ? 'Arrière-plan Hero Mobile (Version AR)'
              : 'Arrière-plan Hero Mobile Smart Orga',
          altAr: 'خلفية الواجهة الرئيسية للهاتف',
          width: optimized.width,
          height: optimized.height,
          sha256Hash: optimized.sha256Hash,
        }),
      });
      const json = await resp.json();
      if (!resp.ok) {
        throw new Error(json.error || 'Échec du téléversement de l’image.');
      }
      applyMobileHeroImage(json.asset.publicUrl, targetLang);
      await onRefresh();
      onNotify(
        `Image mobile (${targetLang.toUpperCase()}) téléversée. Cliquez sur « Enregistrer » pour publier.`,
      );
    } catch (err) {
      setMobileBgError(err instanceof Error ? err.message : 'Erreur lors du téléversement.');
    } finally {
      setUploadingMobileBg(false);
    }
  };

  const restorePreviousMobileHero = () => {
    if (activeMobileLang === 'ar') {
      const prevUrlAr = (draft.hero.mobileHeroPreviousImageUrlAr || '').trim();
      if (!prevUrlAr) return;
      const currentUrlAr = (draft.hero.mobileHeroImageUrlAr || '').trim();
      setDraft((prev) => ({
        ...prev,
        hero: {
          ...prev.hero,
          mobileHeroImageUrlAr: prevUrlAr,
          mobileHeroPreviousImageUrlAr:
            currentUrlAr && currentUrlAr !== prevUrlAr ? currentUrlAr : '',
        },
      }));
      onNotify('Image AR précédente restaurée dans l’aperçu. Pensez à enregistrer.');
      return;
    }

    const prevUrl = (draft.hero.mobileHeroPreviousImageUrl || '').trim();
    if (!prevUrl) return;
    const currentUrl = (draft.hero.mobileHeroImageUrl || '').trim();
    setDraft((prev) => ({
      ...prev,
      hero: {
        ...prev.hero,
        mobileHeroImageUrl: prevUrl,
        mobileHeroPreviousImageUrl: currentUrl && currentUrl !== prevUrl ? currentUrl : '',
      },
    }));
    onNotify('Image précédente restaurée dans l’aperçu. Pensez à enregistrer.');
  };

  const clearArabicCustomMobileHero = () => {
    const currentUrlAr = (draft.hero.mobileHeroImageUrlAr || '').trim();
    if (!currentUrlAr) return;
    setDraft((prev) => ({
      ...prev,
      hero: {
        ...prev.hero,
        mobileHeroPreviousImageUrlAr: currentUrlAr,
        mobileHeroImageUrlAr: '',
      },
    }));
    onNotify('La version AR utilise désormais l’image FR par défaut. Pensez à enregistrer.');
  };

  const save = async () => {
    setSaving(true);
    setMobileBgError(null);
    try {
      const resp = await adminFetch('/api/admin/homepage', {
        method: 'PUT',
        body: JSON.stringify(draft),
      });
      const json = await resp.json().catch(() => ({}));
      if (!resp.ok) {
        setMobileBgError(json.error || 'Impossible d’enregistrer la page d’accueil.');
        return;
      }
      await onRefresh();
      onNotify('Configuration de la page d’accueil enregistrée.');
    } finally {
      setSaving(false);
    }
  };

  const isEditingAr = activeMobileLang === 'ar';
  const activeMobileBg = resolveMobileHeroBackground(draft.hero, activeMobileLang);
  const previousMobileUrl = isEditingAr
    ? (draft.hero.mobileHeroPreviousImageUrlAr || '').trim()
    : (draft.hero.mobileHeroPreviousImageUrl || '').trim();
  const currentExplicitUrl = isEditingAr
    ? (draft.hero.mobileHeroImageUrlAr || '').trim()
    : (draft.hero.mobileHeroImageUrl || '').trim();
  const canRestorePreviousMobile = Boolean(
    previousMobileUrl && previousMobileUrl !== currentExplicitUrl,
  );
  const hasCustomArabicImage = Boolean((draft.hero.mobileHeroImageUrlAr || '').trim());

  return (
    <div className="space-y-6">
      <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-5">
        <h2 className="text-sm font-bold text-slate-900">Hero (Bannière principale FR & AR)</h2>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="space-y-2.5">
            <input
              type="text"
              value={draft.hero.headlineFr}
              onChange={(e) => setDraft({ ...draft, hero: { ...draft.hero, headlineFr: e.target.value } })}
              placeholder="Titre principal FR"
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs"
            />
            <input
              type="text"
              value={draft.hero.headlineAccentFr}
              onChange={(e) => setDraft({ ...draft, hero: { ...draft.hero, headlineAccentFr: e.target.value } })}
              placeholder="Partie accentuée bleue FR"
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs"
            />
            <textarea
              rows={3}
              value={draft.hero.descriptionFr}
              onChange={(e) => setDraft({ ...draft, hero: { ...draft.hero, descriptionFr: e.target.value } })}
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs"
            />
          </div>
          <div className="space-y-2.5" dir="rtl">
            <input
              type="text"
              value={draft.hero.headlineAr}
              onChange={(e) => setDraft({ ...draft, hero: { ...draft.hero, headlineAr: e.target.value } })}
              placeholder="العنوان الرئيسي بالعربية"
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs"
            />
            <input
              type="text"
              value={draft.hero.headlineAccentAr}
              onChange={(e) => setDraft({ ...draft, hero: { ...draft.hero, headlineAccentAr: e.target.value } })}
              placeholder="الجزء المبرز بالعربية"
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs"
            />
            <textarea
              rows={3}
              value={draft.hero.descriptionAr}
              onChange={(e) => setDraft({ ...draft, hero: { ...draft.hero, descriptionAr: e.target.value } })}
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs"
            />
          </div>
        </div>

        {/* Independent FR & AR Mobile Hero Background Image + Selective Blur Controls */}
        <div className="pt-4 border-t border-slate-200/80 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
                <Smartphone className="w-4 h-4 text-[#2D73A5]" />
                <span>Arrière-plan & Voile blanc du Hero Mobile (FR / AR indépendants)</span>
              </h3>
              <p className="text-[11px] text-slate-500 mt-0.5">
                Configurez séparément l’image, le recadrage et le dégradé blanc de lisibilité pour le français (gauche / LTR) et l’arabe (droite / RTL).
              </p>
            </div>

            {/* FR / AR Language Config Switcher */}
            <div className="inline-flex items-center rounded-xl border border-slate-200 bg-slate-100/80 p-1 gap-1">
              <button
                type="button"
                onClick={() => setActiveMobileLang('fr')}
                className={`px-3 py-1.5 rounded-lg text-[11px] font-bold transition-colors cursor-pointer ${
                  !isEditingAr
                    ? 'bg-white text-[#2D73A5] shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Français (LTR)
              </button>
              <button
                type="button"
                onClick={() => setActiveMobileLang('ar')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[11px] font-bold transition-colors cursor-pointer ${
                  isEditingAr
                    ? 'bg-white text-[#2D73A5] shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <span>العربية (RTL)</span>
                <span
                  className={`px-1.5 py-0.5 rounded-md text-[9px] font-semibold ${
                    hasCustomArabicImage
                      ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                      : 'bg-slate-200/80 text-slate-600'
                  }`}
                >
                  {hasCustomArabicImage ? 'Dédiée' : 'Repli FR'}
                </span>
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-[240px_minmax(0,1fr)] gap-5 items-start">
            {/* Mobile Hero Live Preview Frame */}
            <div className="w-full max-w-[240px] mx-auto lg:mx-0">
              <div
                dir={isEditingAr ? 'rtl' : 'ltr'}
                className="relative aspect-[9/11] w-full rounded-2xl overflow-hidden border border-slate-200 bg-slate-100 shadow-xs"
              >
                <SmartImage
                  src={activeMobileBg.imageUrl}
                  alt={`Aperçu cadrage Hero Mobile (${activeMobileLang.toUpperCase()})`}
                  style={{ objectPosition: `${activeMobileBg.posX}% ${activeMobileBg.posY}%` }}
                  className="absolute inset-0 w-full h-full object-cover"
                />

                {/* Live Selective White Gradient Overlay Preview (No Blur) */}
                {activeMobileBg.overlayEnabled && activeMobileBg.overlayOpacity > 0 && (
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0"
                    style={{ backgroundImage: activeMobileBg.overlayGradient }}
                  />
                )}

                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-white from-[12%] via-white/65 via-[44%] to-transparent"
                />
                <div className="relative z-10 p-3 flex flex-col justify-between h-full">
                  <div>
                    <span className="inline-block rounded-full border border-[#D4E6F4] bg-white/90 px-2 py-0.5 text-[8px] font-bold uppercase text-[#2D73A5]">
                      {isEditingAr ? draft.hero.kickerAr : draft.hero.kickerFr}
                    </span>
                    <p className="mt-1.5 text-[12px] font-extrabold leading-tight text-slate-900 max-w-[165px]">
                      {isEditingAr ? draft.hero.headlineAr : draft.hero.headlineFr}{' '}
                      <span className="text-[#2D73A5]">
                        {isEditingAr ? draft.hero.headlineAccentAr : draft.hero.headlineAccentFr}
                      </span>
                    </p>
                  </div>
                  <div className="space-y-1 max-w-[130px]">
                    <div className="rounded-full bg-[#2D73A5] px-2.5 py-1 text-[8px] font-bold text-white text-center">
                      {isEditingAr ? draft.hero.primaryCtaAr : draft.hero.primaryCtaFr}
                    </div>
                    <div className="rounded-full bg-white border border-slate-200 px-2.5 py-1 text-[8px] font-bold text-slate-800 text-center">
                      {isEditingAr ? draft.hero.secondaryCtaAr : draft.hero.secondaryCtaFr}
                    </div>
                  </div>
                </div>
              </div>
              <p className="text-[10px] text-slate-400 text-center mt-1.5 tabular-nums">
                {isEditingAr ? 'Aperçu AR (RTL)' : 'Aperçu FR (LTR)'} · Cadrage {activeMobileBg.posX}% /{' '}
                {activeMobileBg.posY}% · Voile{' '}
                {activeMobileBg.overlayEnabled ? `${activeMobileBg.overlayOpacity}%` : 'Désactivé'}
              </p>
            </div>

            {/* Controls: Upload / Replace / Focal Point / White Overlay Settings */}
            <div className="space-y-4">
              {isEditingAr && activeMobileBg.isUsingFallbackImage && (
                <div className="rounded-xl border border-sky-200/80 bg-sky-50/70 px-3.5 py-2.5 text-[11px] text-sky-900">
                  Aucune image arabe dédiée n’est définie : l’image française est utilisée automatiquement comme repli, tout en conservant les réglages du dégradé blanc RTL indépendants.
                </div>
              )}

              <div className="flex flex-wrap items-center gap-2">
                <label className="inline-flex items-center gap-1.5 rounded-xl bg-[#119C63] hover:bg-[#0D8252] px-3.5 py-2 text-xs font-semibold text-white cursor-pointer transition-colors">
                  {uploadingMobileBg ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Upload className="w-3.5 h-3.5" />
                  )}
                  <span>
                    {uploadingMobileBg
                      ? 'Téléversement...'
                      : isEditingAr
                        ? 'Téléverser image AR'
                        : 'Téléverser image FR'}
                  </span>
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp,image/avif"
                    disabled={uploadingMobileBg}
                    onChange={handleMobileHeroUpload}
                    className="hidden"
                  />
                </label>

                <button
                  type="button"
                  onClick={() => setPickerOpen(true)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 px-3.5 py-2 text-xs font-semibold text-slate-800 cursor-pointer transition-colors"
                >
                  <ImagePlus className="w-3.5 h-3.5 text-[#2D73A5]" />
                  <span>Remplacer depuis la médiathèque</span>
                </button>

                {canRestorePreviousMobile && (
                  <button
                    type="button"
                    onClick={restorePreviousMobileHero}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-amber-200 bg-amber-50 hover:bg-amber-100/80 px-3.5 py-2 text-xs font-semibold text-amber-900 cursor-pointer transition-colors"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Restaurer l’image précédente</span>
                  </button>
                )}

                {isEditingAr && hasCustomArabicImage && (
                  <button
                    type="button"
                    onClick={clearArabicCustomMobileHero}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 px-3 py-2 text-xs font-semibold text-slate-700 cursor-pointer transition-colors"
                  >
                    <X className="w-3.5 h-3.5" />
                    <span>Utiliser l’image FR par défaut</span>
                  </button>
                )}
              </div>

              {mobileBgError && (
                <p className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
                  {mobileBgError}
                </p>
              )}

              {/* Focal Point Positioning Sliders */}
              <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-3.5 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-slate-800">
                    Point focal / Recadrage mobile ({activeMobileLang.toUpperCase()})
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setDraft((prev) => ({
                        ...prev,
                        hero: isEditingAr
                          ? { ...prev.hero, mobileHeroPositionXAr: 50, mobileHeroPositionYAr: 50 }
                          : { ...prev.hero, mobileHeroPositionX: 50, mobileHeroPositionY: 50 },
                      }))
                    }
                    className="text-[11px] font-semibold text-[#2D73A5] hover:underline cursor-pointer"
                  >
                    Centrer (50% / 50%)
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <div className="flex items-center justify-between text-[11px] text-slate-600 mb-1 tabular-nums">
                      <label htmlFor={`mobile-hero-pos-x-${activeMobileLang}`}>
                        Position horizontale
                      </label>
                      <span className="font-semibold text-slate-900">{activeMobileBg.posX}%</span>
                    </div>
                    <input
                      id={`mobile-hero-pos-x-${activeMobileLang}`}
                      type="range"
                      min={0}
                      max={100}
                      value={activeMobileBg.posX}
                      onChange={(e) => {
                        const val = Number(e.target.value);
                        setDraft((prev) => ({
                          ...prev,
                          hero: isEditingAr
                            ? { ...prev.hero, mobileHeroPositionXAr: val }
                            : { ...prev.hero, mobileHeroPositionX: val },
                        }));
                      }}
                      className="w-full accent-[#2D73A5] cursor-pointer"
                    />
                  </div>

                  <div>
                    <div className="flex items-center justify-between text-[11px] text-slate-600 mb-1 tabular-nums">
                      <label htmlFor={`mobile-hero-pos-y-${activeMobileLang}`}>
                        Position verticale
                      </label>
                      <span className="font-semibold text-slate-900">{activeMobileBg.posY}%</span>
                    </div>
                    <input
                      id={`mobile-hero-pos-y-${activeMobileLang}`}
                      type="range"
                      min={0}
                      max={100}
                      value={activeMobileBg.posY}
                      onChange={(e) => {
                        const val = Number(e.target.value);
                        setDraft((prev) => ({
                          ...prev,
                          hero: isEditingAr
                            ? { ...prev.hero, mobileHeroPositionYAr: val }
                            : { ...prev.hero, mobileHeroPositionY: val },
                        }));
                      }}
                      className="w-full accent-[#2D73A5] cursor-pointer"
                    />
                  </div>
                </div>
              </div>

              {/* White Gradient Overlay Controls (Independent FR / AR) */}
              <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-3.5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <SlidersHorizontal className="w-3.5 h-3.5 text-[#2D73A5]" />
                    <span className="text-xs font-semibold text-slate-800">
                      Voile / Dégradé blanc ({isEditingAr ? 'AR · Côté droit RTL' : 'FR · Côté gauche LTR'})
                    </span>
                  </div>
                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      onClick={() => {
                        const defs = isEditingAr
                          ? MOBILE_HERO_OVERLAY_DEFAULTS.ar
                          : MOBILE_HERO_OVERLAY_DEFAULTS.fr;
                        setDraft((prev) => ({
                          ...prev,
                          hero: isEditingAr
                            ? {
                                ...prev.hero,
                                mobileHeroOverlayEnabledAr: defs.enabled,
                                mobileHeroOverlayOpacityAr: defs.opacity,
                                mobileHeroOverlayPosXAr: defs.posX,
                                mobileHeroOverlayPosYAr: defs.posY,
                                mobileHeroOverlaySizeAr: defs.size,
                              }
                            : {
                                ...prev.hero,
                                mobileHeroOverlayEnabledFr: defs.enabled,
                                mobileHeroOverlayOpacityFr: defs.opacity,
                                mobileHeroOverlayPosXFr: defs.posX,
                                mobileHeroOverlayPosYFr: defs.posY,
                                mobileHeroOverlaySizeFr: defs.size,
                              },
                        }));
                      }}
                      className="text-[11px] font-semibold text-[#2D73A5] hover:underline cursor-pointer"
                    >
                      Réinitialiser
                    </button>

                    <label className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-slate-700 cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={activeMobileBg.overlayEnabled}
                        onChange={(e) => {
                          const checked = e.target.checked;
                          setDraft((prev) => ({
                            ...prev,
                            hero: isEditingAr
                              ? { ...prev.hero, mobileHeroOverlayEnabledAr: checked }
                              : { ...prev.hero, mobileHeroOverlayEnabledFr: checked },
                          }));
                        }}
                        className="accent-[#2D73A5] w-3.5 h-3.5 cursor-pointer"
                      />
                      <span>{activeMobileBg.overlayEnabled ? 'Activé' : 'Désactivé'}</span>
                    </label>
                  </div>
                </div>

                <div
                  className={`grid grid-cols-1 sm:grid-cols-2 gap-3 transition-opacity ${
                    activeMobileBg.overlayEnabled ? 'opacity-100' : 'opacity-50 pointer-events-none'
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between text-[11px] text-slate-600 mb-1 tabular-nums">
                      <label htmlFor={`mobile-hero-overlay-opacity-${activeMobileLang}`}>
                        Opacité / Intensité du voile
                      </label>
                      <span className="font-semibold text-slate-900">
                        {activeMobileBg.overlayOpacity}%
                      </span>
                    </div>
                    <input
                      id={`mobile-hero-overlay-opacity-${activeMobileLang}`}
                      type="range"
                      min={0}
                      max={100}
                      step={1}
                      value={activeMobileBg.overlayOpacity}
                      onChange={(e) => {
                        const val = Number(e.target.value);
                        setDraft((prev) => ({
                          ...prev,
                          hero: isEditingAr
                            ? { ...prev.hero, mobileHeroOverlayOpacityAr: val }
                            : { ...prev.hero, mobileHeroOverlayOpacityFr: val },
                        }));
                      }}
                      className="w-full accent-[#2D73A5] cursor-pointer"
                    />
                  </div>

                  <div>
                    <div className="flex items-center justify-between text-[11px] text-slate-600 mb-1 tabular-nums">
                      <label htmlFor={`mobile-hero-overlay-size-${activeMobileLang}`}>
                        Taille / Couverture du dégradé
                      </label>
                      <span className="font-semibold text-slate-900">
                        {activeMobileBg.overlaySize}%
                      </span>
                    </div>
                    <input
                      id={`mobile-hero-overlay-size-${activeMobileLang}`}
                      type="range"
                      min={15}
                      max={100}
                      step={1}
                      value={activeMobileBg.overlaySize}
                      onChange={(e) => {
                        const val = Number(e.target.value);
                        setDraft((prev) => ({
                          ...prev,
                          hero: isEditingAr
                            ? { ...prev.hero, mobileHeroOverlaySizeAr: val }
                            : { ...prev.hero, mobileHeroOverlaySizeFr: val },
                        }));
                      }}
                      className="w-full accent-[#2D73A5] cursor-pointer"
                    />
                  </div>

                  <div>
                    <div className="flex items-center justify-between text-[11px] text-slate-600 mb-1 tabular-nums">
                      <label htmlFor={`mobile-hero-overlay-x-${activeMobileLang}`}>
                        Position horizontale (0% gauche · 100% droite)
                      </label>
                      <span className="font-semibold text-slate-900">
                        {activeMobileBg.overlayPosX}%
                      </span>
                    </div>
                    <input
                      id={`mobile-hero-overlay-x-${activeMobileLang}`}
                      type="range"
                      min={0}
                      max={100}
                      step={1}
                      value={activeMobileBg.overlayPosX}
                      onChange={(e) => {
                        const val = Number(e.target.value);
                        setDraft((prev) => ({
                          ...prev,
                          hero: isEditingAr
                            ? { ...prev.hero, mobileHeroOverlayPosXAr: val }
                            : { ...prev.hero, mobileHeroOverlayPosXFr: val },
                        }));
                      }}
                      className="w-full accent-[#2D73A5] cursor-pointer"
                    />
                  </div>

                  <div>
                    <div className="flex items-center justify-between text-[11px] text-slate-600 mb-1 tabular-nums">
                      <label htmlFor={`mobile-hero-overlay-y-${activeMobileLang}`}>
                        Position verticale (0% haut · 100% bas)
                      </label>
                      <span className="font-semibold text-slate-900">
                        {activeMobileBg.overlayPosY}%
                      </span>
                    </div>
                    <input
                      id={`mobile-hero-overlay-y-${activeMobileLang}`}
                      type="range"
                      min={0}
                      max={100}
                      step={1}
                      value={activeMobileBg.overlayPosY}
                      onChange={(e) => {
                        const val = Number(e.target.value);
                        setDraft((prev) => ({
                          ...prev,
                          hero: isEditingAr
                            ? { ...prev.hero, mobileHeroOverlayPosYAr: val }
                            : { ...prev.hero, mobileHeroOverlayPosYFr: val },
                        }));
                      }}
                      className="w-full accent-[#2D73A5] cursor-pointer"
                    />
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      <MediaPickerModal
        isOpen={pickerOpen}
        onClose={() => setPickerOpen(false)}
        media={media}
        defaultFolder="homepage"
        onSelect={(items) => {
          if (items[0]?.url) {
            applyMobileHeroImage(items[0].url, activeMobileLang);
          }
        }}
        onMediaRefresh={onRefresh}
      />

      {/* Trust Indicators */}
      <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-3">
        <h2 className="text-sm font-bold text-slate-900">Indicateurs de confiance</h2>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {draft.trustStats.map((st, idx) => (
            <div key={st.id} className="rounded-lg border border-slate-200 p-3 space-y-2">
              <input
                type="text"
                value={st.value}
                onChange={(e) => {
                  const next = [...draft.trustStats];
                  next[idx] = { ...st, value: e.target.value };
                  setDraft({ ...draft, trustStats: next });
                }}
                className="w-full rounded border border-slate-200 px-2.5 py-1.5 text-xs font-bold"
              />
              <input
                type="text"
                value={st.labelFr}
                onChange={(e) => {
                  const next = [...draft.trustStats];
                  next[idx] = { ...st, labelFr: e.target.value };
                  setDraft({ ...draft, trustStats: next });
                }}
                className="w-full rounded border border-slate-200 px-2.5 py-1.5 text-xs"
              />
              <input
                type="text"
                dir="rtl"
                value={st.labelAr}
                onChange={(e) => {
                  const next = [...draft.trustStats];
                  next[idx] = { ...st, labelAr: e.target.value };
                  setDraft({ ...draft, trustStats: next });
                }}
                className="w-full rounded border border-slate-200 px-2.5 py-1.5 text-xs"
              />
            </div>
          ))}
        </div>
      </div>

      {/* Section Ordering & Visibility */}
      <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-3">
        <h2 className="text-sm font-bold text-slate-900">Ordre et visibilité des sections</h2>
        <div className="divide-y divide-slate-100">
          {draft.sectionOrder.map((key, idx) => {
            const visible = draft.sectionVisibility[key] !== false;
            return (
              <div key={key} className="py-2.5 flex items-center justify-between gap-3 text-xs">
                <span className="font-mono-tabular font-semibold text-slate-800">{key}</span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => moveSection(idx, -1)}
                    className="p-1.5 rounded border border-slate-200 hover:bg-slate-50 cursor-pointer"
                  >
                    <ArrowUp className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => moveSection(idx, 1)}
                    className="p-1.5 rounded border border-slate-200 hover:bg-slate-50 cursor-pointer"
                  >
                    <ArrowDown className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setDraft({
                        ...draft,
                        sectionVisibility: { ...draft.sectionVisibility, [key]: !visible },
                      })
                    }
                    className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded font-semibold cursor-pointer ${
                      visible ? 'bg-emerald-50 text-[#119C63]' : 'bg-slate-100 text-slate-500'
                    }`}
                  >
                    {visible ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                    {visible ? 'Visible' : 'Masquée'}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      <div className="flex justify-end">
        <button
          type="button"
          disabled={saving}
          onClick={save}
          className="inline-flex items-center gap-2 rounded-xl bg-[#2D73A5] px-6 py-2.5 text-xs font-semibold text-white cursor-pointer"
        >
          <Save className="w-4 h-4" />
          <span>{saving ? 'Enregistrement...' : 'Enregistrer la page d’accueil'}</span>
        </button>
      </div>
    </div>
  );
};

/* =================== 2. CATEGORIES & REGIONS TAB =================== */
export const AdminCategoriesTab: React.FC<
  SaveableProps & { categories: TripCategory[]; regions?: TripRegion[] }
> = ({ categories, regions = [], onRefresh, onNotify }) => {
  const { adminFetch } = useAdminAuth();
  const [cats, setCats] = useState<TripCategory[]>(categories);
  const [regs, setRegs] = useState<TripRegion[]>(
    regions.length > 0 ? regions : DEFAULT_REGIONS,
  );
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    setCats(categories);
  }, [categories]);

  useEffect(() => {
    setRegs(regions.length > 0 ? regions : DEFAULT_REGIONS);
  }, [regions]);

  const normalizedKeys = regs.map((r) =>
    r.key
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9_-]+/g, '-')
      .replace(/^-+|-+$/g, ''),
  );
  const duplicateKeyIndices = new Set<number>();
  const seenKeys = new Map<string, number>();
  normalizedKeys.forEach((k, idx) => {
    if (!k) return;
    if (seenKeys.has(k)) {
      duplicateKeyIndices.add(seenKeys.get(k)!);
      duplicateKeyIndices.add(idx);
    } else {
      seenKeys.set(k, idx);
    }
  });
  const hasInvalidRegion =
    duplicateKeyIndices.size > 0 ||
    regs.some((r, idx) => !normalizedKeys[idx] || r.nameFr.trim().length < 2 || r.nameAr.trim().length < 2);

  const addNewRegion = () => {
    const existingSet = new Set(normalizedKeys);
    let n = regs.length + 1;
    let candidate = `region-${n}`;
    while (existingSet.has(candidate)) {
      n += 1;
      candidate = `region-${n}`;
    }
    setRegs([
      ...regs,
      {
        id: `reg-${Date.now()}`,
        key: candidate,
        nameFr: 'Nouvelle région',
        nameAr: 'منطقة جديدة',
        isVisible: true,
        sortOrder: regs.length + 1,
      },
    ]);
  };

  const saveAll = async () => {
    setErrorMsg(null);
    if (duplicateKeyIndices.size > 0) {
      setErrorMsg('Chaque région doit avoir une clé unique (aucun doublon autorisé).');
      return;
    }
    const preparedRegions = regs.map((r, idx) => ({
      ...r,
      key: normalizedKeys[idx] || `region-${idx + 1}`,
      nameFr: r.nameFr.trim(),
      nameAr: r.nameAr.trim(),
      sortOrder: idx + 1,
    }));

    setSaving(true);
    try {
      await adminFetch('/api/admin/categories', {
        method: 'PUT',
        body: JSON.stringify({ categories: cats }),
      });
      await adminFetch('/api/admin/regions', {
        method: 'PUT',
        body: JSON.stringify({ regions: preparedRegions }),
      });
      await onRefresh();
      onNotify('Catégories et régions enregistrées.');
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Erreur lors de l’enregistrement des régions.',
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-bold text-slate-900">Catégories de voyage</h2>
          <button
            type="button"
            onClick={() =>
              setCats([
                ...cats,
                {
                  id: `cat-${Date.now()}`,
                  slug: `categorie-${cats.length + 1}`,
                  nameFr: 'Nouvelle catégorie',
                  nameAr: 'فئة جديدة',
                  icon: 'compass',
                  sortOrder: cats.length + 1,
                  isVisible: true,
                },
              ])
            }
            className="inline-flex items-center gap-1 text-xs font-semibold text-[#2D73A5] cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" /> Ajouter
          </button>
        </div>
        {cats.map((c, idx) => (
          <div key={c.id} className="grid grid-cols-1 sm:grid-cols-4 gap-2 items-center">
            <input
              type="text"
              value={c.slug}
              onChange={(e) => {
                const next = [...cats];
                next[idx] = { ...c, slug: e.target.value };
                setCats(next);
              }}
              className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-mono-tabular"
            />
            <input
              type="text"
              value={c.nameFr}
              onChange={(e) => {
                const next = [...cats];
                next[idx] = { ...c, nameFr: e.target.value };
                setCats(next);
              }}
              className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs"
            />
            <input
              type="text"
              dir="rtl"
              value={c.nameAr}
              onChange={(e) => {
                const next = [...cats];
                next[idx] = { ...c, nameAr: e.target.value };
                setCats(next);
              }}
              className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs"
            />
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  const next = [...cats];
                  next[idx] = { ...c, isVisible: !c.isVisible };
                  setCats(next);
                }}
                className="text-xs font-semibold text-slate-600 cursor-pointer"
              >
                {c.isVisible ? 'Visible' : 'Masquée'}
              </button>
              <button
                type="button"
                onClick={() => setCats(cats.filter((_, i) => i !== idx))}
                className="text-red-500 p-1 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        ))}
      </div>

      <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-3">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <h2 className="text-sm font-bold text-slate-900">Régions (classification géographique)</h2>
            <p className="text-[11px] text-slate-500 mt-0.5">
              Classification géographique unique utilisée pour filtrer les séjours sur le site et dans le formulaire voyage. Les villes et étapes détaillées (Ouzoud, Marrakech, etc.) sont gérées directement dans chaque fiche séjour.
            </p>
          </div>
          <button
            type="button"
            onClick={addNewRegion}
            className="inline-flex items-center gap-1 text-xs font-semibold text-[#2D73A5] cursor-pointer shrink-0"
          >
            <Plus className="w-3.5 h-3.5" /> Ajouter une région
          </button>
        </div>

        <div className="hidden sm:grid sm:grid-cols-4 gap-2 px-1 text-[11px] font-semibold text-slate-500">
          <span>Clé unique (URL)</span>
          <span>Nom (FR)</span>
          <span>Nom (AR)</span>
          <span className="text-end">Visibilité / Action</span>
        </div>

        {regs.map((r, idx) => {
          const isDup = duplicateKeyIndices.has(idx);
          return (
            <div key={r.id} className="grid grid-cols-1 sm:grid-cols-4 gap-2 items-center">
              <input
                type="text"
                value={r.key}
                placeholder="ex : atlas"
                onChange={(e) => {
                  const next = [...regs];
                  next[idx] = { ...r, key: e.target.value.toLowerCase() };
                  setRegs(next);
                }}
                className={`rounded-lg border px-2.5 py-1.5 text-xs font-mono-tabular ${
                  isDup ? 'border-red-400 bg-red-50/40' : 'border-slate-200'
                }`}
              />
              <input
                type="text"
                value={r.nameFr}
                placeholder="Nom en français"
                onChange={(e) => {
                  const next = [...regs];
                  next[idx] = { ...r, nameFr: e.target.value };
                  setRegs(next);
                }}
                className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs"
              />
              <input
                type="text"
                dir="rtl"
                value={r.nameAr}
                placeholder="الاسم بالعربية"
                onChange={(e) => {
                  const next = [...regs];
                  next[idx] = { ...r, nameAr: e.target.value };
                  setRegs(next);
                }}
                className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs"
              />
              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => {
                    const next = [...regs];
                    next[idx] = { ...r, isVisible: !r.isVisible };
                    setRegs(next);
                  }}
                  className={`text-xs font-semibold cursor-pointer ${
                    r.isVisible ? 'text-emerald-700' : 'text-slate-400'
                  }`}
                >
                  {r.isVisible ? 'Visible' : 'Masquée'}
                </button>
                <button
                  type="button"
                  disabled={regs.length <= 1}
                  onClick={() => setRegs(regs.filter((_, i) => i !== idx))}
                  className="text-red-500 p-1 disabled:opacity-30 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          );
        })}

        {duplicateKeyIndices.size > 0 && (
          <p className="text-xs font-medium text-red-600">
            Attention : deux régions utilisent la même clé. Chaque région doit avoir une clé unique.
          </p>
        )}
        {errorMsg && <p className="text-xs font-medium text-red-600">{errorMsg}</p>}
      </div>

      <div className="flex justify-end">
        <button
          type="button"
          disabled={saving || hasInvalidRegion}
          onClick={saveAll}
          className="inline-flex items-center gap-2 rounded-xl bg-[#2D73A5] px-6 py-2.5 text-xs font-semibold text-white disabled:opacity-50 cursor-pointer"
        >
          <Save className="w-4 h-4" />
          <span>{saving ? 'Enregistrement...' : 'Enregistrer'}</span>
        </button>
      </div>
    </div>
  );
};

/* ============================ 3. TEAM TAB ============================= */
export const AdminTeamTab: React.FC<
  SaveableProps & { team: TeamMember[]; media: MediaAsset[] }
> = ({ team, media, onRefresh, onNotify }) => {
  const { adminFetch } = useAdminAuth();
  const [members, setMembers] = useState<TeamMember[]>(() =>
    [...team].sort((a, b) => a.sortOrder - b.sortOrder),
  );
  const [saving, setSaving] = useState(false);
  const [uploadingId, setUploadingId] = useState<string | null>(null);
  const [pickerMemberId, setPickerMemberId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    setMembers([...team].sort((a, b) => a.sortOrder - b.sortOrder));
  }, [team]);

  const reindex = (list: TeamMember[]): TeamMember[] =>
    list.map((item, i) => ({ ...item, sortOrder: i + 1 }));

  const updateMember = (id: string, patch: Partial<TeamMember>) => {
    setMembers((prev) => prev.map((item) => (item.id === id ? { ...item, ...patch } : item)));
  };

  const moveMember = (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= members.length) return;
    const next = [...members];
    [next[idx], next[target]] = [next[target], next[idx]];
    setMembers(reindex(next));
  };

  const changeOrderNumber = (idx: number, desiredOrder: number) => {
    if (!Number.isFinite(desiredOrder)) return;
    const clampedIndex = Math.max(0, Math.min(members.length - 1, Math.round(desiredOrder) - 1));
    if (clampedIndex === idx) return;
    const next = [...members];
    const [moved] = next.splice(idx, 1);
    next.splice(clampedIndex, 0, moved);
    setMembers(reindex(next));
  };

  const handleDirectPhotoUpload = async (
    member: TeamMember,
    e: React.ChangeEvent<HTMLInputElement>,
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setUploadingId(member.id);
    setErrorMsg(null);
    try {
      const optimized = await optimizeImageForUpload(file, { maxWidth: 800, quality: 0.86 });
      const resp = await adminFetch('/api/admin/media', {
        method: 'POST',
        body: JSON.stringify({
          fileName: optimized.fileName,
          folder: 'team',
          mimeType: optimized.mimeType,
          base64Data: optimized.base64Data,
          thumbBase64Data: optimized.thumbBase64Data,
          altFr: member.fullName || file.name.replace(/\.[^.]+$/, ''),
          altAr: member.fullName || '',
          width: optimized.width,
          height: optimized.height,
          sha256Hash: optimized.sha256Hash,
        }),
      });
      const json = await resp.json();
      if (!resp.ok) {
        throw new Error(json.error || 'Échec du téléversement de la photo.');
      }
      updateMember(member.id, { photoUrl: json.asset.publicUrl });
      onNotify('Photo de profil téléversée. Pensez à enregistrer l’équipe.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erreur lors du téléversement.');
    } finally {
      setUploadingId(null);
    }
  };

  const save = async () => {
    setErrorMsg(null);
    const ordered = reindex(members);
    for (const member of ordered) {
      if (!member.fullName.trim()) {
        setErrorMsg('Chaque membre doit avoir un nom complet.');
        return;
      }
      if (member.photoUrl.trim() && !isSafeHttpOrRelativeUrl(member.photoUrl.trim())) {
        setErrorMsg(`URL de photo invalide pour « ${member.fullName} ».`);
        return;
      }
      if (member.instagramUrl.trim() && !getValidInstagramUrl(member.instagramUrl)) {
        setErrorMsg(
          `Lien Instagram invalide pour « ${member.fullName} » (ex : https://www.instagram.com/compte/).`,
        );
        return;
      }
    }

    setSaving(true);
    try {
      const normalized = ordered.map((member) => ({
        ...member,
        fullName: member.fullName.trim(),
        roleFr: member.roleFr.trim(),
        roleAr: member.roleAr.trim(),
        bioFr: member.bioFr.trim(),
        bioAr: member.bioAr.trim(),
        photoUrl: member.photoUrl.trim(),
        instagramUrl: member.instagramUrl.trim()
          ? getValidInstagramUrl(member.instagramUrl) || ''
          : '',
      }));
      const resp = await adminFetch('/api/admin/team', {
        method: 'PUT',
        body: JSON.stringify({ team: normalized }),
      });
      const json = await resp.json().catch(() => ({}));
      if (!resp.ok) {
        setErrorMsg(json.error || 'Impossible d’enregistrer l’équipe.');
        return;
      }
      await onRefresh();
      onNotify('Équipe mise à jour.');
    } finally {
      setSaving(false);
    }
  };

  const getInitials = (name: string) =>
    name
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase() || '')
      .join('');

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap justify-between items-center gap-3">
        <div>
          <p className="text-xs text-slate-600 font-medium">
            Gérez les membres affichés dans la section « L’Équipe Smart Orga » (Instagram uniquement).
          </p>
          <p className="text-[11px] text-slate-400">
            {members.filter((m) => m.isPublished).length} actif(s) •{' '}
            {members.filter((m) => !m.isPublished).length} masqué(s)
          </p>
        </div>
        <button
          type="button"
          onClick={() =>
            setMembers((prev) =>
              reindex([
                ...prev,
                {
                  id: `team-${Date.now()}`,
                  fullName: 'Nouveau membre',
                  roleFr: 'Accompagnateur',
                  roleAr: 'مرافق رحلات',
                  bioFr: '',
                  bioAr: '',
                  photoUrl: '',
                  instagramUrl: '',
                  isPublished: true,
                  sortOrder: prev.length + 1,
                },
              ]),
            )
          }
          className="inline-flex items-center gap-1.5 rounded-lg bg-[#2D73A5] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#235D87] cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" /> Ajouter un membre
        </button>
      </div>

      {errorMsg && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-xs font-medium text-red-700 flex items-center justify-between gap-2">
          <span>{errorMsg}</span>
          <button
            type="button"
            onClick={() => setErrorMsg(null)}
            className="text-red-500 hover:text-red-700 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {members.map((m, idx) => {
        const trimmedIg = m.instagramUrl.trim();
        const validIg = trimmedIg ? getValidInstagramUrl(trimmedIg) : null;
        const igInvalid = Boolean(trimmedIg && !validIg);

        return (
          <div
            key={m.id}
            className={`rounded-xl border p-4 space-y-4 transition-colors ${
              m.isPublished
                ? 'bg-white border-slate-200'
                : 'bg-slate-50/90 border-slate-200/80 opacity-85'
            }`}
          >
            {/* Header controls: Photo preview, status, reorder, hide/restore, delete */}
            <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-100">
              <div className="flex items-center gap-3">
                <div className="w-14 h-14 rounded-full overflow-hidden border-2 border-[#F1F5F9] bg-[#F8FAFC] text-[#2D73A5] flex items-center justify-center font-bold text-sm shrink-0">
                  {m.photoUrl ? (
                    <SmartImage
                      src={m.photoUrl}
                      alt={m.fullName || 'Membre'}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <span>{getInitials(m.fullName || 'SO')}</span>
                  )}
                </div>
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-bold text-slate-900">
                      {m.fullName || 'Sans nom'}
                    </span>
                    <span
                      className={`inline-flex items-center rounded-md px-2 py-0.5 text-[11px] font-semibold ${
                        m.isPublished
                          ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                          : 'bg-amber-50 text-amber-700 border border-amber-200'
                      }`}
                    >
                      {m.isPublished ? 'Actif sur le site' : 'Profil désactivé (masqué)'}
                    </span>
                  </div>
                  <p className="text-xs text-slate-500 mt-0.5">
                    {m.roleFr || 'Poste non renseigné'}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <label className="inline-flex items-center gap-1 text-[11px] text-slate-500 me-1">
                  <span>Ordre</span>
                  <input
                    type="number"
                    min={1}
                    max={Math.max(1, members.length)}
                    value={idx + 1}
                    onChange={(e) => changeOrderNumber(idx, Number(e.target.value))}
                    className="w-12 rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs font-semibold text-center text-slate-700"
                  />
                </label>
                <button
                  type="button"
                  disabled={idx === 0}
                  onClick={() => moveMember(idx, -1)}
                  title="Monter"
                  className="p-1.5 rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 disabled:opacity-40 cursor-pointer disabled:cursor-default"
                >
                  <ArrowUp className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  disabled={idx === members.length - 1}
                  onClick={() => moveMember(idx, 1)}
                  title="Descendre"
                  className="p-1.5 rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 disabled:opacity-40 cursor-pointer disabled:cursor-default"
                >
                  <ArrowDown className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => updateMember(m.id, { isPublished: !m.isPublished })}
                  className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-semibold cursor-pointer ${
                    m.isPublished
                      ? 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                      : 'border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                  }`}
                >
                  {m.isPublished ? (
                    <>
                      <EyeOff className="w-3.5 h-3.5" />
                      <span>Désactiver</span>
                    </>
                  ) : (
                    <>
                      <Eye className="w-3.5 h-3.5" />
                      <span>Restaurer</span>
                    </>
                  )}
                </button>
                {confirmDeleteId === m.id ? (
                  <div className="inline-flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => {
                        setMembers((prev) => reindex(prev.filter((item) => item.id !== m.id)));
                        setConfirmDeleteId(null);
                      }}
                      className="rounded-lg bg-red-600 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-red-700 cursor-pointer"
                    >
                      Confirmer
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(null)}
                      className="rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-50 cursor-pointer"
                    >
                      Annuler
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteId(m.id)}
                    title="Supprimer ce membre"
                    className="inline-flex items-center gap-1 rounded-lg border border-red-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-red-600 hover:bg-red-50 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Supprimer</span>
                  </button>
                )}
              </div>
            </div>

            {/* Name & Role */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  Nom complet *
                </label>
                <input
                  type="text"
                  value={m.fullName}
                  onChange={(e) => updateMember(m.id, { fullName: e.target.value })}
                  placeholder="Nom complet"
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  Poste (FR)
                </label>
                <input
                  type="text"
                  value={m.roleFr}
                  onChange={(e) => updateMember(m.id, { roleFr: e.target.value })}
                  placeholder="Poste FR"
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  Poste (AR)
                </label>
                <input
                  type="text"
                  dir="rtl"
                  value={m.roleAr}
                  onChange={(e) => updateMember(m.id, { roleAr: e.target.value })}
                  placeholder="المنصب بالعربية"
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs"
                />
              </div>
            </div>

            {/* Biographies */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  Biographie (FR)
                </label>
                <textarea
                  rows={3}
                  value={m.bioFr}
                  onChange={(e) => updateMember(m.id, { bioFr: e.target.value })}
                  placeholder="Biographie FR"
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  Biographie (AR)
                </label>
                <textarea
                  rows={3}
                  dir="rtl"
                  value={m.bioAr}
                  onChange={(e) => updateMember(m.id, { bioAr: e.target.value })}
                  placeholder="نبذة بالعربية"
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs"
                />
              </div>
            </div>

            {/* Profile Photo Upload + Instagram ONLY URL */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 pt-1">
              <div className="space-y-2">
                <label className="block text-[11px] font-semibold text-slate-600">
                  Photo de profil
                </label>
                <div className="flex flex-wrap items-center gap-2">
                  <label className="inline-flex items-center gap-1.5 rounded-lg bg-[#119C63] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#0D8252] cursor-pointer">
                    {uploadingId === m.id ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Upload className="w-3.5 h-3.5" />
                    )}
                    <span>
                      {uploadingId === m.id
                        ? 'Téléversement...'
                        : m.photoUrl
                          ? 'Remplacer la photo'
                          : 'Téléverser une photo'}
                    </span>
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp,image/avif"
                      disabled={uploadingId === m.id}
                      onChange={(e) => handleDirectPhotoUpload(m, e)}
                      className="hidden"
                    />
                  </label>
                  <button
                    type="button"
                    onClick={() => setPickerMemberId(m.id)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                  >
                    <ImagePlus className="w-3.5 h-3.5 text-[#2D73A5]" />
                    <span>Médiathèque</span>
                  </button>
                  {m.photoUrl && (
                    <button
                      type="button"
                      onClick={() => updateMember(m.id, { photoUrl: '' })}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:text-red-600 hover:border-red-200 cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                      <span>Retirer</span>
                    </button>
                  )}
                </div>
                <input
                  type="text"
                  dir="ltr"
                  value={m.photoUrl}
                  onChange={(e) => updateMember(m.id, { photoUrl: e.target.value })}
                  placeholder="URL photo (/assets/team/... ou /uploads/...)"
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs"
                />
              </div>

              <div className="space-y-2">
                <label className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-600">
                  <Instagram className="w-3.5 h-3.5 text-[#E95999]" />
                  <span>Profil Instagram (Instagram uniquement)</span>
                </label>
                <div className="flex items-center gap-2">
                  <input
                    type="url"
                    dir="ltr"
                    value={m.instagramUrl}
                    onChange={(e) => updateMember(m.id, { instagramUrl: e.target.value })}
                    placeholder="https://www.instagram.com/nom_utilisateur/"
                    className={`flex-1 rounded-lg border bg-white px-3 py-1.5 text-xs ${
                      igInvalid ? 'border-red-300 focus:outline-red-500' : 'border-slate-200'
                    }`}
                  />
                  {m.instagramUrl && (
                    <button
                      type="button"
                      onClick={() => updateMember(m.id, { instagramUrl: '' })}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:text-red-600 hover:border-red-200 cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                      <span>Retirer</span>
                    </button>
                  )}
                </div>
                {igInvalid ? (
                  <p className="text-[11px] text-red-600">
                    Saisissez une URL Instagram valide (ex : https://www.instagram.com/compte/) ou
                    retirez le lien.
                  </p>
                ) : validIg ? (
                  <p className="text-[11px] text-emerald-700">
                    Actif : le clic sur la carte, la photo, le nom ou l’icône ouvrira ce profil
                    Instagram dans un nouvel onglet.
                  </p>
                ) : (
                  <p className="text-[11px] text-slate-400">
                    Aucun lien configuré — l’icône Instagram et le lien de la carte seront masqués.
                  </p>
                )}
              </div>
            </div>
          </div>
        );
      })}

      <div className="flex justify-end">
        <button
          type="button"
          disabled={saving}
          onClick={save}
          className="inline-flex items-center gap-2 rounded-xl bg-[#2D73A5] px-6 py-2.5 text-xs font-semibold text-white hover:bg-[#235D87] disabled:opacity-60 cursor-pointer"
        >
          {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
          <span>Enregistrer l’équipe</span>
        </button>
      </div>

      <MediaPickerModal
        isOpen={Boolean(pickerMemberId)}
        onClose={() => setPickerMemberId(null)}
        media={media}
        defaultFolder="team"
        multiSelect={false}
        onSelect={(items) => {
          if (pickerMemberId && items[0]?.url) {
            updateMember(pickerMemberId, { photoUrl: items[0].url });
          }
        }}
        onMediaRefresh={onRefresh}
      />
    </div>
  );
};

/* ======================== 4. TESTIMONIALS TAB ======================== */
export const AdminTestimonialsTab: React.FC<SaveableProps & { testimonials: Testimonial[] }> = ({
  testimonials,
  onRefresh,
  onNotify,
}) => {
  const { adminFetch } = useAdminAuth();
  const [items, setItems] = useState<Testimonial[]>(testimonials);
  const [saving, setSaving] = useState(false);

  const save = async (nextItems = items) => {
    setSaving(true);
    try {
      const resp = await adminFetch('/api/admin/testimonials', {
        method: 'PUT',
        body: JSON.stringify({ testimonials: nextItems }),
      });
      if (resp.ok) {
        await onRefresh();
        onNotify('Avis clients mis à jour.');
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="bg-white rounded-xl border border-slate-200 divide-y divide-slate-100">
        {items.map((rev, idx) => (
          <div key={rev.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1 flex-1">
              <div className="flex items-center gap-2 text-xs">
                <strong className="text-slate-900">{rev.customerName}</strong>
                <span className="text-slate-400">· {rev.city} · {rev.tripReference} · {rev.rating}/5</span>
                {!rev.isApproved && (
                  <span className="text-amber-700 font-semibold">· En attente d’approbation</span>
                )}
              </div>
              <p className="text-xs text-slate-600 leading-relaxed">{rev.reviewText}</p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => {
                  const next = [...items];
                  const nextPub = !(rev.isApproved && rev.isPublished);
                  next[idx] = { ...rev, isApproved: nextPub, isPublished: nextPub, isVerified: true };
                  setItems(next);
                  save(next);
                }}
                className={`inline-flex items-center gap-1 rounded-lg px-3 py-1.5 text-xs font-semibold cursor-pointer ${
                  rev.isApproved && rev.isPublished
                    ? 'bg-emerald-50 text-[#119C63]'
                    : 'bg-[#2D73A5] text-white'
                }`}
              >
                <Check className="w-3.5 h-3.5" />
                {rev.isApproved && rev.isPublished ? 'Publié' : 'Approuver & Publier'}
              </button>
              <button
                type="button"
                onClick={() => {
                  const next = items.filter((_, i) => i !== idx);
                  setItems(next);
                  save(next);
                }}
                className="p-2 rounded-lg text-red-600 hover:bg-red-50 cursor-pointer"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          </div>
        ))}
      </div>
      {saving && <p className="text-xs text-slate-500">Synchronisation...</p>}
    </div>
  );
};

/* ======================== 5. FAQ & GALLERY TAB ======================== */
export const AdminFaqGalleryTab: React.FC<
  SaveableProps & { faqs: FaqItem[]; gallery: GalleryItem[] }
> = ({ faqs, gallery, onRefresh, onNotify }) => {
  const { adminFetch } = useAdminAuth();
  const [faqList, setFaqList] = useState<FaqItem[]>(faqs);
  const [galList, setGalList] = useState<GalleryItem[]>(gallery);
  const [saving, setSaving] = useState(false);

  const saveAll = async () => {
    setSaving(true);
    try {
      await adminFetch('/api/admin/faqs', { method: 'PUT', body: JSON.stringify({ faqs: faqList }) });
      await adminFetch('/api/admin/gallery', { method: 'PUT', body: JSON.stringify({ gallery: galList }) });
      await onRefresh();
      onNotify('FAQ et galerie Instagram enregistrées.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-bold text-slate-900">Questions Fréquentes (FAQ)</h2>
          <button
            type="button"
            onClick={() =>
              setFaqList([
                ...faqList,
                {
                  id: `faq-${Date.now()}`,
                  questionFr: 'Nouvelle question ?',
                  questionAr: 'سؤال جديد؟',
                  answerFr: '',
                  answerAr: '',
                  isPublished: true,
                  sortOrder: faqList.length + 1,
                },
              ])
            }
            className="text-xs font-semibold text-[#2D73A5] cursor-pointer"
          >
            + Ajouter une question
          </button>
        </div>
        {faqList.map((f, idx) => (
          <div key={f.id} className="rounded-lg border border-slate-200 p-3 space-y-2">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
              <input
                type="text"
                value={f.questionFr}
                onChange={(e) => {
                  const next = [...faqList];
                  next[idx] = { ...f, questionFr: e.target.value };
                  setFaqList(next);
                }}
                placeholder="Question FR"
                className="rounded border border-slate-200 px-2.5 py-1.5 text-xs font-semibold"
              />
              <input
                type="text"
                dir="rtl"
                value={f.questionAr}
                onChange={(e) => {
                  const next = [...faqList];
                  next[idx] = { ...f, questionAr: e.target.value };
                  setFaqList(next);
                }}
                placeholder="السؤال بالعربية"
                className="rounded border border-slate-200 px-2.5 py-1.5 text-xs font-semibold"
              />
              <textarea
                rows={2}
                value={f.answerFr}
                onChange={(e) => {
                  const next = [...faqList];
                  next[idx] = { ...f, answerFr: e.target.value };
                  setFaqList(next);
                }}
                placeholder="Réponse FR"
                className="rounded border border-slate-200 px-2.5 py-1.5 text-xs"
              />
              <textarea
                rows={2}
                dir="rtl"
                value={f.answerAr}
                onChange={(e) => {
                  const next = [...faqList];
                  next[idx] = { ...f, answerAr: e.target.value };
                  setFaqList(next);
                }}
                placeholder="الجواب بالعربية"
                className="rounded border border-slate-200 px-2.5 py-1.5 text-xs"
              />
            </div>
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setFaqList(faqList.filter((_, i) => i !== idx))}
                className="text-xs text-red-600 cursor-pointer"
              >
                Supprimer
              </button>
            </div>
          </div>
        ))}
      </div>

      <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-bold text-slate-900">Galerie Instagram manuelle</h2>
          <button
            type="button"
            onClick={() =>
              setGalList([
                ...galList,
                {
                  id: `gal-${Date.now()}`,
                  imageUrl: '',
                  thumbnailUrl: '',
                  captionFr: '',
                  captionAr: '',
                  instagramLink: 'https://www.instagram.com/smart_orga/',
                  likesCount: null,
                  commentsCount: null,
                  isPublished: true,
                  sortOrder: galList.length + 1,
                },
              ])
            }
            className="text-xs font-semibold text-[#2D73A5] cursor-pointer"
          >
            + Ajouter une photo
          </button>
        </div>
        {galList.map((g, idx) => (
          <div key={g.id} className="grid grid-cols-1 md:grid-cols-4 gap-2 items-center">
            <input
              type="text"
              value={g.imageUrl}
              onChange={(e) => {
                const next = [...galList];
                next[idx] = { ...g, imageUrl: e.target.value, thumbnailUrl: e.target.value };
                setGalList(next);
              }}
              placeholder="URL image"
              className="rounded border border-slate-200 px-2.5 py-1.5 text-xs"
            />
            <input
              type="text"
              value={g.captionFr}
              onChange={(e) => {
                const next = [...galList];
                next[idx] = { ...g, captionFr: e.target.value };
                setGalList(next);
              }}
              placeholder="Légende FR"
              className="rounded border border-slate-200 px-2.5 py-1.5 text-xs"
            />
            <input
              type="text"
              dir="rtl"
              value={g.captionAr}
              onChange={(e) => {
                const next = [...galList];
                next[idx] = { ...g, captionAr: e.target.value };
                setGalList(next);
              }}
              placeholder="الوصف بالعربية"
              className="rounded border border-slate-200 px-2.5 py-1.5 text-xs"
            />
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setGalList(galList.filter((_, i) => i !== idx))}
                className="text-xs text-red-600 cursor-pointer"
              >
                Retirer
              </button>
            </div>
          </div>
        ))}
      </div>

      <div className="flex justify-end">
        <button
          type="button"
          disabled={saving}
          onClick={saveAll}
          className="inline-flex items-center gap-2 rounded-xl bg-[#2D73A5] px-6 py-2.5 text-xs font-semibold text-white cursor-pointer"
        >
          <Save className="w-4 h-4" /> Enregistrer FAQ & Galerie
        </button>
      </div>
    </div>
  );
};

/* ======================= 6. SETTINGS & SEO TAB ======================= */
export const AdminSettingsTab: React.FC<SaveableProps & { settings: SiteSettings }> = ({
  settings,
  onRefresh,
  onNotify,
}) => {
  const { adminFetch } = useAdminAuth();
  const [draft, setDraft] = useState<SiteSettings>(() => ({
    ...settings,
    departureCities:
      settings.departureCities && settings.departureCities.length > 0
        ? settings.departureCities
        : [...DEFAULT_DEPARTURE_CITIES],
  }));
  const [newCityInput, setNewCityInput] = useState('');
  const [saving, setSaving] = useState(false);

  const addGlobalCity = () => {
    const clean = newCityInput.trim();
    if (!clean) return;
    const current = draft.departureCities || [];
    if (!current.includes(clean)) {
      setDraft({ ...draft, departureCities: [...current, clean] });
    }
    setNewCityInput('');
  };

  const removeGlobalCity = (city: string) => {
    const current = draft.departureCities || [];
    if (current.length <= 1) return;
    setDraft({ ...draft, departureCities: current.filter((c) => c !== city) });
  };

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const resp = await adminFetch('/api/admin/settings', {
        method: 'PUT',
        body: JSON.stringify(draft),
      });
      if (resp.ok) {
        await onRefresh();
        onNotify('Paramètres globaux et SEO enregistrés.');
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={save} className="space-y-6">
      <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-4">
        <h2 className="text-sm font-bold text-slate-900">Identité, Contacts & WhatsApp</h2>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
          <div>
            <label className="block font-semibold text-slate-700 mb-1">Nom de l’agence</label>
            <input
              type="text"
              value={draft.companyName}
              onChange={(e) => setDraft({ ...draft, companyName: e.target.value })}
              className="w-full rounded-lg border border-slate-200 px-3 py-2"
            />
          </div>
          <div>
            <label className="block font-semibold text-slate-700 mb-1">URL du Logo personnalisé (optionnel)</label>
            <input
              type="text"
              value={draft.logoUrl}
              onChange={(e) => setDraft({ ...draft, logoUrl: e.target.value })}
              placeholder="/uploads/branding/..."
              className="w-full rounded-lg border border-slate-200 px-3 py-2"
            />
          </div>
          <div>
            <label className="block font-semibold text-slate-700 mb-1">WhatsApp Principal</label>
            <input
              type="text"
              value={draft.primaryWhatsapp}
              onChange={(e) => setDraft({ ...draft, primaryWhatsapp: e.target.value })}
              className="w-full rounded-lg border border-slate-200 px-3 py-2"
            />
          </div>
          <div>
            <label className="block font-semibold text-slate-700 mb-1">WhatsApp Secondaire</label>
            <input
              type="text"
              value={draft.secondaryWhatsapp}
              onChange={(e) => setDraft({ ...draft, secondaryWhatsapp: e.target.value })}
              className="w-full rounded-lg border border-slate-200 px-3 py-2"
            />
          </div>
          <div>
            <label className="block font-semibold text-slate-700 mb-1">E-mail de contact public</label>
            <input
              type="email"
              value={draft.contactEmail}
              onChange={(e) => setDraft({ ...draft, contactEmail: e.target.value })}
              className="w-full rounded-lg border border-slate-200 px-3 py-2"
            />
          </div>
          <div>
            <label className="block font-semibold text-slate-700 mb-1">E-mail notifications Resend (Agence)</label>
            <input
              type="email"
              value={draft.notificationEmail}
              onChange={(e) => setDraft({ ...draft, notificationEmail: e.target.value })}
              className="w-full rounded-lg border border-slate-200 px-3 py-2"
            />
          </div>
          <div>
            <label className="block font-semibold text-slate-700 mb-1">Instagram officiel</label>
            <input
              type="url"
              value={draft.instagramUrl}
              onChange={(e) => setDraft({ ...draft, instagramUrl: e.target.value })}
              className="w-full rounded-lg border border-slate-200 px-3 py-2"
            />
          </div>
          <div className="flex items-center pt-5">
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={draft.sendCustomerConfirmation}
                onChange={(e) => setDraft({ ...draft, sendCustomerConfirmation: e.target.checked })}
              />
              <span className="font-semibold text-slate-700">
                Envoyer aussi un e-mail de confirmation au client (Resend)
              </span>
            </label>
          </div>
        </div>
      </div>

      <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-4">
        <h2 className="text-sm font-bold text-slate-900">Barre supérieure & SEO par défaut</h2>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
          <input
            type="text"
            value={draft.topBarDepartureFr}
            onChange={(e) => setDraft({ ...draft, topBarDepartureFr: e.target.value })}
            placeholder="Top bar départs FR"
            className="rounded-lg border border-slate-200 px-3 py-2"
          />
          <input
            type="text"
            dir="rtl"
            value={draft.topBarDepartureAr}
            onChange={(e) => setDraft({ ...draft, topBarDepartureAr: e.target.value })}
            placeholder="شريط الانطلاقات بالعربية"
            className="rounded-lg border border-slate-200 px-3 py-2"
          />
          <input
            type="text"
            value={draft.seoTitleFr}
            onChange={(e) => setDraft({ ...draft, seoTitleFr: e.target.value })}
            placeholder="Titre SEO FR"
            className="rounded-lg border border-slate-200 px-3 py-2"
          />
          <input
            type="text"
            dir="rtl"
            value={draft.seoTitleAr}
            onChange={(e) => setDraft({ ...draft, seoTitleAr: e.target.value })}
            placeholder="عنوان SEO بالعربية"
            className="rounded-lg border border-slate-200 px-3 py-2"
          />
          <textarea
            rows={2}
            value={draft.seoDescriptionFr}
            onChange={(e) => setDraft({ ...draft, seoDescriptionFr: e.target.value })}
            placeholder="Description SEO FR"
            className="rounded-lg border border-slate-200 px-3 py-2"
          />
          <textarea
            rows={2}
            dir="rtl"
            value={draft.seoDescriptionAr}
            onChange={(e) => setDraft({ ...draft, seoDescriptionAr: e.target.value })}
            placeholder="وصف SEO بالعربية"
            className="rounded-lg border border-slate-200 px-3 py-2"
          />
        </div>
      </div>

      {/* Global Reusable Departure Cities */}
      <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-bold text-slate-900">
              Villes de départ globales (réutilisables dans les séjours)
            </h2>
            <p className="text-[11px] text-slate-500">
              Ces villes apparaissent comme choix rapides lors de la création ou modification d’un voyage.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setDraft({ ...draft, departureCities: [...DEFAULT_DEPARTURE_CITIES] })}
            className="text-[11px] font-semibold text-[#2D73A5] hover:underline cursor-pointer"
          >
            Réinitialiser par défaut
          </button>
        </div>

        <div className="flex flex-wrap gap-2">
          {(draft.departureCities || []).map((city) => (
            <span
              key={city}
              className="inline-flex items-center gap-1.5 rounded-lg bg-slate-100 border border-slate-200 px-3 py-1 text-xs font-semibold text-slate-800"
            >
              <span>{city}</span>
              {(draft.departureCities || []).length > 1 && (
                <button
                  type="button"
                  onClick={() => removeGlobalCity(city)}
                  className="text-slate-400 hover:text-red-600 cursor-pointer"
                  aria-label={`Retirer ${city}`}
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </span>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            type="text"
            value={newCityInput}
            onChange={(e) => setNewCityInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                addGlobalCity();
              }
            }}
            placeholder="Ex : Tanger, Meknès, Oujda..."
            className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs w-64"
          />
          <button
            type="button"
            onClick={addGlobalCity}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-[#2D73A5] hover:bg-slate-50 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Ajouter une ville</span>
          </button>
        </div>
      </div>

      <div className="flex justify-end">
        <button
          type="submit"
          disabled={saving}
          className="inline-flex items-center gap-2 rounded-xl bg-[#2D73A5] px-6 py-2.5 text-xs font-semibold text-white cursor-pointer"
        >
          <Save className="w-4 h-4" /> Enregistrer les paramètres
        </button>
      </div>
    </form>
  );
};

/* ======================== 7. LEGAL PAGES TAB ======================== */
export const AdminLegalTab: React.FC<SaveableProps & { legalPages: LegalPage[] }> = ({
  legalPages,
  onRefresh,
  onNotify,
}) => {
  const { adminFetch } = useAdminAuth();
  const [pages, setPages] = useState<LegalPage[]>(legalPages);
  const [activeSlug, setActiveSlug] = useState<LegalPage['slug']>(legalPages[0]?.slug || 'about');
  const [saving, setSaving] = useState(false);

  const currentIdx = pages.findIndex((p) => p.slug === activeSlug);
  const current = pages[currentIdx];

  const save = async () => {
    setSaving(true);
    try {
      const updated = pages.map((p) =>
        p.slug === activeSlug ? { ...p, updatedAt: new Date().toISOString() } : p,
      );
      const resp = await adminFetch('/api/admin/legal-pages', {
        method: 'PUT',
        body: JSON.stringify({ legalPages: updated }),
      });
      if (resp.ok) {
        await onRefresh();
        onNotify('Page légale mise à jour.');
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2">
        {pages.map((p) => (
          <button
            key={p.slug}
            type="button"
            onClick={() => setActiveSlug(p.slug)}
            className={`px-3.5 py-2 rounded-lg text-xs font-semibold cursor-pointer ${
              activeSlug === p.slug ? 'bg-[#2D73A5] text-white' : 'bg-white border border-slate-200 text-slate-700'
            }`}
          >
            {p.titleFr}
          </button>
        ))}
      </div>

      {current && (
        <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-2">
              <label className="text-xs font-semibold text-slate-700">Français (FR)</label>
              <input
                type="text"
                value={current.titleFr}
                onChange={(e) => {
                  const next = [...pages];
                  next[currentIdx] = { ...current, titleFr: e.target.value };
                  setPages(next);
                }}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs font-bold"
              />
              <textarea
                rows={10}
                value={current.contentFr}
                onChange={(e) => {
                  const next = [...pages];
                  next[currentIdx] = { ...current, contentFr: e.target.value };
                  setPages(next);
                }}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs leading-relaxed"
              />
            </div>
            <div className="space-y-2" dir="rtl">
              <label className="text-xs font-semibold text-slate-700">العربية (AR)</label>
              <input
                type="text"
                value={current.titleAr}
                onChange={(e) => {
                  const next = [...pages];
                  next[currentIdx] = { ...current, titleAr: e.target.value };
                  setPages(next);
                }}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs font-bold"
              />
              <textarea
                rows={10}
                value={current.contentAr}
                onChange={(e) => {
                  const next = [...pages];
                  next[currentIdx] = { ...current, contentAr: e.target.value };
                  setPages(next);
                }}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs leading-relaxed"
              />
            </div>
          </div>
          <div className="flex justify-end">
            <button
              type="button"
              disabled={saving}
              onClick={save}
              className="inline-flex items-center gap-2 rounded-xl bg-[#2D73A5] px-6 py-2.5 text-xs font-semibold text-white cursor-pointer"
            >
              <Save className="w-4 h-4" /> Enregistrer cette page
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

/* ======================= 8. ACTIVITY LOGS TAB ======================= */
export const AdminLogsTab: React.FC<{ logs: ActivityLog[] }> = ({ logs }) => (
  <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
    <div className="overflow-x-auto">
      <table className="w-full text-start text-xs">
        <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
          <tr>
            <th className="px-4 py-3 font-semibold text-start">Horodatage</th>
            <th className="px-4 py-3 font-semibold text-start">Administrateur</th>
            <th className="px-4 py-3 font-semibold text-start">Action</th>
            <th className="px-4 py-3 font-semibold text-start">Détails</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {logs.map((log) => (
            <tr key={log.id}>
              <td className="px-4 py-2.5 font-mono-tabular text-slate-500 whitespace-nowrap">
                {new Date(log.createdAt).toLocaleString('fr-FR')}
              </td>
              <td className="px-4 py-2.5 font-medium text-slate-800">{log.actorEmail}</td>
              <td className="px-4 py-2.5 font-mono-tabular text-[#2D73A5] font-semibold">
                {log.action}
              </td>
              <td className="px-4 py-2.5 text-slate-700">{log.details}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  </div>
);

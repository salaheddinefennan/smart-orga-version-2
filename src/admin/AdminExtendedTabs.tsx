import React, { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  ArrowDown,
  ArrowUp,
  BarChart3,
  CheckCircle2,
  Database,
  ExternalLink,
  Eye,
  EyeOff,
  Globe,
  GripVertical,
  HardDrive,
  Heart,
  ImagePlus,
  Instagram,
  Loader2,
  Mail,
  MessageCircle,
  Plus,
  Save,
  Search,
  Shield,
  Sparkles,
  Trash2,
  Upload,
  UserPlus,
  X,
  XCircle,
} from 'lucide-react';
import { SmartImage } from '../components/SmartImage';
import { useSite } from '../context/SiteContext';
import { optimizeImageForUpload } from '../lib/imageOptimizer';
import { DEFAULT_REGIONS } from '../lib/tripScheduling';
import { getValidInstagramUrl, isSafeHttpOrRelativeUrl } from '../lib/validation';
import { MediaPickerModal } from './MediaPickerModal';
import type {
  ActivityLog,
  AdminRole,
  AdminUserRecord,
  BookingRequest,
  Destination,
  EmailTemplatesConfig,
  FaqItem,
  GalleryItem,
  HeaderNavConfig,
  HomepageTravelSection,
  ImageOptimizationSettings,
  IntegrationStatus,
  MediaAsset,
  PrivateTripRequest,
  SiteAnalytics,
  SiteSettings,
  Trip,
  TripRegion,
} from '../types/smartorga';
import { useAdminAuth } from './AdminAuthContext';

// =============================================================================
// 1. DEDICATED INSTAGRAM GALLERY TAB
// =============================================================================
export const AdminInstagramGalleryTab: React.FC<{
  gallery: GalleryItem[];
  media: MediaAsset[];
  settings?: SiteSettings;
  onRefresh: () => Promise<void>;
  onNotify: (m: string) => void;
}> = ({ gallery, media, settings, onRefresh, onNotify }) => {
  const { lang } = useSite();
  const isAr = lang === 'ar';
  const { adminFetch } = useAdminAuth();

  const sortGallery = (list: GalleryItem[]) =>
    [...list].sort((a, b) => a.sortOrder - b.sortOrder);

  const [items, setItems] = useState<GalleryItem[]>(() => sortGallery(gallery));
  const [profileUrl, setProfileUrl] = useState<string>(settings?.instagramUrl || '');
  const [saving, setSaving] = useState(false);
  const [uploadingId, setUploadingId] = useState<string | null>(null);
  const [pickerItemId, setPickerItemId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [draggedIdx, setDraggedIdx] = useState<number | null>(null);
  const [dragOverIdx, setDragOverIdx] = useState<number | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    setItems(sortGallery(gallery));
  }, [gallery]);

  useEffect(() => {
    if (settings) {
      setProfileUrl(settings.instagramUrl || '');
    }
  }, [settings]);

  const reindex = (list: GalleryItem[]): GalleryItem[] =>
    list.map((item, idx) => ({ ...item, sortOrder: idx + 1 }));

  const updateItem = (id: string, patch: Partial<GalleryItem>) => {
    setItems((prev) => prev.map((item) => (item.id === id ? { ...item, ...patch } : item)));
  };

  const parseOptionalCount = (raw: string): number | null => {
    const trimmed = raw.trim();
    if (!trimmed) return null;
    const parsed = Number(trimmed);
    if (!Number.isFinite(parsed) || parsed < 0) return null;
    return Math.floor(parsed);
  };

  const moveItem = (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= items.length) return;
    const next = [...items];
    [next[idx], next[target]] = [next[target], next[idx]];
    setItems(reindex(next));
  };

  const handleDropReorder = (targetIdx: number) => {
    if (draggedIdx === null || draggedIdx === targetIdx) {
      setDraggedIdx(null);
      setDragOverIdx(null);
      return;
    }
    const next = [...items];
    const [moved] = next.splice(draggedIdx, 1);
    next.splice(targetIdx, 0, moved);
    setItems(reindex(next));
    setDraggedIdx(null);
    setDragOverIdx(null);
  };

  const handleDirectImageUpload = async (
    targetItem: GalleryItem,
    e: React.ChangeEvent<HTMLInputElement>,
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setUploadingId(targetItem.id);
    setErrorMsg(null);
    try {
      const optimized = await optimizeImageForUpload(file, { maxWidth: 1200, quality: 0.86 });
      const resp = await adminFetch('/api/admin/media', {
        method: 'POST',
        body: JSON.stringify({
          fileName: optimized.fileName,
          folder: 'gallery',
          mimeType: optimized.mimeType,
          base64Data: optimized.base64Data,
          thumbBase64Data: optimized.thumbBase64Data,
          altFr: targetItem.captionFr || file.name.replace(/\.[^.]+$/, ''),
          altAr: targetItem.captionAr || '',
          width: optimized.width,
          height: optimized.height,
          sha256Hash: optimized.sha256Hash,
        }),
      });
      const json = await resp.json();
      if (!resp.ok) {
        throw new Error(json.error || 'Échec du téléversement de l’image.');
      }
      updateItem(targetItem.id, {
        imageUrl: json.asset.publicUrl,
        thumbnailUrl: json.asset.thumbnailUrl || json.asset.publicUrl,
      });
      onNotify(
        isAr
          ? 'تم رفع الصورة. اضغط حفظ لتطبيق التغييرات.'
          : 'Image téléversée et prévisualisée. Cliquez sur Enregistrer pour publier.',
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erreur lors du téléversement.');
    } finally {
      setUploadingId(null);
    }
  };

  const hasUnsavedChanges = useMemo(() => {
    const savedProfile = settings?.instagramUrl || '';
    if (profileUrl.trim() !== savedProfile.trim()) return true;
    const baseline = sortGallery(gallery);
    if (baseline.length !== items.length) return true;
    return items.some((item, idx) => {
      const ref = baseline[idx];
      if (!ref) return true;
      return (
        item.id !== ref.id ||
        item.imageUrl !== ref.imageUrl ||
        item.thumbnailUrl !== ref.thumbnailUrl ||
        item.captionFr !== ref.captionFr ||
        item.captionAr !== ref.captionAr ||
        item.instagramLink !== ref.instagramLink ||
        (item.likesCount ?? null) !== (ref.likesCount ?? null) ||
        (item.commentsCount ?? null) !== (ref.commentsCount ?? null) ||
        item.isPublished !== ref.isPublished
      );
    });
  }, [gallery, items, profileUrl, settings]);

  const save = async () => {
    setErrorMsg(null);
    const trimmedProfile = profileUrl.trim();
    if (trimmedProfile && !getValidInstagramUrl(trimmedProfile)) {
      setErrorMsg(
        isAr
          ? 'رابط حساب إنستغرام غير صالح (مثال: https://www.instagram.com/smart_orga/).'
          : 'URL du profil Instagram invalide (ex : https://www.instagram.com/smart_orga/).',
      );
      return;
    }

    const ordered = reindex(items);
    for (let i = 0; i < ordered.length; i += 1) {
      const post = ordered[i];
      if (!post.imageUrl.trim() || !isSafeHttpOrRelativeUrl(post.imageUrl.trim())) {
        setErrorMsg(
          isAr
            ? `الصورة مطلوبة أو غير صالحة في المنشور #${i + 1}.`
            : `Image manquante ou invalide pour la publication #${i + 1}.`,
        );
        return;
      }
      if (!post.instagramLink.trim() || !getValidInstagramUrl(post.instagramLink)) {
        setErrorMsg(
          isAr
            ? `رابط منشور إنستغرام مطلوب وصالح في المنشور #${i + 1}.`
            : `Lien du post Instagram manquant ou invalide pour la publication #${i + 1} (ex : https://www.instagram.com/p/...).`,
        );
        return;
      }
    }

    setSaving(true);
    try {
      const normalizedPosts = ordered.map((post) => ({
        ...post,
        imageUrl: post.imageUrl.trim(),
        thumbnailUrl: (post.thumbnailUrl || post.imageUrl).trim(),
        captionFr: post.captionFr.trim(),
        captionAr: post.captionAr.trim(),
        instagramLink: getValidInstagramUrl(post.instagramLink) || '',
        likesCount:
          typeof post.likesCount === 'number' && Number.isFinite(post.likesCount)
            ? Math.max(0, Math.floor(post.likesCount))
            : null,
        commentsCount:
          typeof post.commentsCount === 'number' && Number.isFinite(post.commentsCount)
            ? Math.max(0, Math.floor(post.commentsCount))
            : null,
      }));

      const resp = await adminFetch('/api/admin/gallery', {
        method: 'PUT',
        body: JSON.stringify({ gallery: normalizedPosts }),
      });
      const json = await resp.json().catch(() => ({}));
      if (!resp.ok) {
        setErrorMsg(json.error || 'Impossible d’enregistrer la galerie Instagram.');
        return;
      }

      if (settings && trimmedProfile !== (settings.instagramUrl || '').trim()) {
        const normalizedProfile = trimmedProfile ? getValidInstagramUrl(trimmedProfile) || '' : '';
        const settingsResp = await adminFetch('/api/admin/settings', {
          method: 'PUT',
          body: JSON.stringify({ instagramUrl: normalizedProfile }),
        });
        if (!settingsResp.ok) {
          const sJson = await settingsResp.json().catch(() => ({}));
          setErrorMsg(sJson.error || 'Galerie enregistrée, mais erreur sur le profil Instagram.');
          await onRefresh();
          return;
        }
      }

      await onRefresh();
      onNotify(
        isAr ? 'تم حفظ معرض إنستغرام والتغييرات بنجاح.' : 'Galerie Instagram enregistrée et publiée.',
      );
    } finally {
      setSaving(false);
    }
  };

  const validProfileUrl = profileUrl.trim() ? getValidInstagramUrl(profileUrl) : null;
  const profileInvalid = Boolean(profileUrl.trim() && !validProfileUrl);
  const publishedCount = items.filter((item) => item.isPublished).length;
  const hiddenCount = items.length - publishedCount;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-bold text-slate-900">
            {isAr ? `معرض إنستغرام (${items.length})` : `Galerie Instagram (${items.length})`}
          </h2>
          <p className="text-xs text-slate-500">
            {isAr
              ? `${publishedCount} منشورة • ${hiddenCount} مخفية — اسحب البطاقات لإعادة الترتيب.`
              : `${publishedCount} publiée(s) • ${hiddenCount} masquée(s) — Glissez-déposez les cartes pour réorganiser l’ordre.`}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {hasUnsavedChanges && (
            <span className="inline-flex items-center rounded-lg bg-amber-50 border border-amber-200 px-2.5 py-1 text-[11px] font-semibold text-amber-800">
              {isAr ? 'تغييرات غير محفوظة' : 'Modifications non enregistrées'}
            </span>
          )}
          <button
            type="button"
            onClick={() =>
              setItems((prev) =>
                reindex([
                  ...prev,
                  {
                    id: `gal-${Date.now()}`,
                    imageUrl: media[0]?.publicUrl || '/assets/gallery/gal-1-karaoke.jpg',
                    thumbnailUrl: media[0]?.thumbnailUrl || '/assets/gallery/gal-1-karaoke.jpg',
                    captionFr: '',
                    captionAr: '',
                    instagramLink: validProfileUrl || 'https://www.instagram.com/smart_orga/',
                    likesCount: null,
                    commentsCount: null,
                    isPublished: true,
                    sortOrder: prev.length + 1,
                  },
                ]),
              )
            }
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>{isAr ? 'إضافة منشور' : 'Ajouter une publication'}</span>
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={save}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#2D73A5] px-4 py-2 text-xs font-semibold text-white hover:bg-[#235D87] disabled:opacity-60 cursor-pointer"
          >
            {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
            <span>{isAr ? 'حفظ الكل' : 'Enregistrer'}</span>
          </button>
        </div>
      </div>

      {/* Global Instagram Profile URL */}
      {settings && (
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Instagram className="w-4 h-4 text-pink-500 shrink-0" />
              <div>
                <p className="text-xs font-bold text-slate-800">
                  {isAr ? 'رابط حساب إنستغرام الرئيسي' : 'URL du profil Instagram principal'}
                </p>
                <p className="text-[11px] text-slate-500">
                  {isAr
                    ? 'يُستخدم في زر المتابعة ورابط عنوان القسم.'
                    : 'Utilisé par le lien d’en-tête et le bouton dégradé « Suivez-nous sur Instagram ».'}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2 flex-1 min-w-[260px] max-w-md">
              <input
                type="url"
                value={profileUrl}
                onChange={(e) => setProfileUrl(e.target.value)}
                placeholder="https://www.instagram.com/smart_orga/"
                className={`w-full rounded-lg border px-3 py-1.5 text-xs font-mono-tabular ${
                  profileInvalid ? 'border-red-300 bg-red-50/40' : 'border-slate-200'
                }`}
              />
              {validProfileUrl && (
                <a
                  href={validProfileUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  title="Ouvrir le profil Instagram"
                  className="p-2 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 shrink-0"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              )}
            </div>
          </div>
          {profileInvalid && (
            <p className="mt-1.5 text-[11px] font-medium text-red-600">
              {isAr
                ? 'رابط غير صالح (أدخل رابط instagram.com كامل).'
                : 'URL invalide (utilisez une URL complète instagram.com/...).'}
            </p>
          )}
        </div>
      )}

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

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {items.map((item, idx) => {
          const hasLikes = typeof item.likesCount === 'number' && Number.isFinite(item.likesCount);
          const hasComments =
            typeof item.commentsCount === 'number' && Number.isFinite(item.commentsCount);
          const hasStats = hasLikes || hasComments;
          const validPostUrl = item.instagramLink.trim()
            ? getValidInstagramUrl(item.instagramLink)
            : null;
          const postUrlInvalid = !item.instagramLink.trim() || !validPostUrl;
          const isDropTarget = dragOverIdx === idx && draggedIdx !== idx;

          return (
            <div
              key={item.id}
              draggable
              onDragStart={(e) => {
                const activeTag = document.activeElement?.tagName;
                if (activeTag === 'INPUT' || activeTag === 'TEXTAREA' || activeTag === 'SELECT') {
                  e.preventDefault();
                  return;
                }
                setDraggedIdx(idx);
                e.dataTransfer.effectAllowed = 'move';
              }}
              onDragOver={(e) => {
                e.preventDefault();
                if (draggedIdx !== null && dragOverIdx !== idx) {
                  setDragOverIdx(idx);
                }
              }}
              onDrop={(e) => {
                e.preventDefault();
                handleDropReorder(idx);
              }}
              onDragEnd={() => {
                setDraggedIdx(null);
                setDragOverIdx(null);
              }}
              className={`rounded-xl border overflow-hidden transition-all ${
                item.isPublished
                  ? 'bg-white border-slate-200'
                  : 'bg-slate-50/90 border-slate-200 opacity-80'
              } ${isDropTarget ? 'ring-2 ring-[#2D73A5] border-[#2D73A5]' : ''} ${
                draggedIdx === idx ? 'opacity-60' : ''
              }`}
            >
              {/* Card top toolbar: Drag handle, order, status, publish toggle, delete with confirm */}
              <div className="flex items-center justify-between gap-2 px-3 py-2 bg-slate-50/80 border-b border-slate-100">
                <div className="flex items-center gap-1.5">
                  <span
                    title="Glisser-déposer pour réorganiser"
                    className="cursor-grab active:cursor-grabbing text-slate-400 hover:text-slate-600 p-0.5"
                  >
                    <GripVertical className="w-4 h-4" />
                  </span>
                  <span className="text-[11px] font-bold text-slate-700">#{idx + 1}</span>
                  <span
                    className={`inline-flex items-center rounded-md px-1.5 py-0.5 text-[10px] font-semibold ${
                      item.isPublished
                        ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                        : 'bg-amber-50 text-amber-700 border border-amber-200'
                    }`}
                  >
                    {item.isPublished
                      ? isAr
                        ? 'منشور'
                        : 'Publiée'
                      : isAr
                        ? 'مخفي'
                        : 'Masquée'}
                  </span>
                </div>

                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    disabled={idx === 0}
                    onClick={() => moveItem(idx, -1)}
                    title="Déplacer avant"
                    className="p-1 rounded-md border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 disabled:opacity-40 cursor-pointer disabled:cursor-default"
                  >
                    <ArrowUp className="w-3 h-3" />
                  </button>
                  <button
                    type="button"
                    disabled={idx === items.length - 1}
                    onClick={() => moveItem(idx, 1)}
                    title="Déplacer après"
                    className="p-1 rounded-md border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 disabled:opacity-40 cursor-pointer disabled:cursor-default"
                  >
                    <ArrowDown className="w-3 h-3" />
                  </button>
                  <button
                    type="button"
                    onClick={() => updateItem(item.id, { isPublished: !item.isPublished })}
                    title={item.isPublished ? 'Masquer sur le site' : 'Publier sur le site'}
                    className={`p-1 rounded-md border text-xs cursor-pointer ${
                      item.isPublished
                        ? 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                        : 'border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                    }`}
                  >
                    {item.isPublished ? (
                      <Eye className="w-3.5 h-3.5" />
                    ) : (
                      <EyeOff className="w-3.5 h-3.5" />
                    )}
                  </button>
                  {confirmDeleteId === item.id ? (
                    <div className="inline-flex items-center gap-1 ms-1">
                      <button
                        type="button"
                        onClick={() => {
                          setItems((prev) => reindex(prev.filter((_, i) => i !== idx)));
                          setConfirmDeleteId(null);
                        }}
                        className="rounded-md bg-red-600 px-2 py-0.5 text-[10px] font-semibold text-white hover:bg-red-700 cursor-pointer"
                      >
                        {isAr ? 'تأكيد' : 'Confirmer'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(null)}
                        className="rounded-md border border-slate-200 bg-white px-1.5 py-0.5 text-[10px] font-semibold text-slate-600 cursor-pointer"
                      >
                        {isAr ? 'إلغاء' : 'Non'}
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(item.id)}
                      title="Supprimer cette publication"
                      className="p-1 rounded-md border border-red-200 bg-white text-red-600 hover:bg-red-50 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>

              {/* Live preview thumbnail (hover shows engagement overlay preview just like site) */}
              <div className="group aspect-square bg-slate-100 relative overflow-hidden">
                <SmartImage
                  src={item.imageUrl}
                  alt={item.captionFr || `Instagram #${idx + 1}`}
                  className="w-full h-full object-cover"
                />
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute top-2 right-2 z-10 w-6 h-6 rounded-full bg-slate-900/60 text-white flex items-center justify-center"
                >
                  <Instagram className="w-3 h-3" />
                </span>
                {(hasStats || item.captionFr.trim()) && (
                  <div className="pointer-events-none absolute inset-x-0 bottom-0 z-[8] bg-gradient-to-t from-slate-950/80 via-slate-950/35 to-transparent px-3 pb-2.5 pt-6 opacity-0 group-hover:opacity-100 transition-opacity duration-200">
                    {item.captionFr.trim() && (
                      <p className="text-[11px] font-medium text-white line-clamp-1 mb-1">
                        {item.captionFr}
                      </p>
                    )}
                    {hasStats && (
                      <div className="flex items-center justify-between gap-2 text-xs font-semibold text-white tabular-nums">
                        {hasLikes && (
                          <span className="inline-flex items-center gap-1">
                            <Heart className="w-3 h-3 text-white fill-white" aria-hidden="true" />
                            <span>{item.likesCount}</span>
                          </span>
                        )}
                        {hasComments && (
                          <span className="inline-flex items-center gap-1 ms-auto">
                            <MessageCircle
                              className="w-3 h-3 text-white fill-white"
                              aria-hidden="true"
                            />
                            <span>{item.commentsCount}</span>
                          </span>
                        )}
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Image upload / replace + post details */}
              <div className="p-3.5 space-y-2.5 text-xs">
                <div className="grid grid-cols-2 gap-1.5">
                  <label className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#2D73A5] px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-[#235D87] cursor-pointer">
                    {uploadingId === item.id ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Upload className="w-3.5 h-3.5" />
                    )}
                    <span>{isAr ? 'رفع صورة' : 'Téléverser'}</span>
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp,image/avif"
                      className="hidden"
                      onChange={(e) => handleDirectImageUpload(item, e)}
                    />
                  </label>
                  <button
                    type="button"
                    onClick={() => setPickerItemId(item.id)}
                    className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                  >
                    <ImagePlus className="w-3.5 h-3.5" />
                    <span>{isAr ? 'المكتبة' : 'Médiathèque'}</span>
                  </button>
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="text-[11px] font-semibold text-slate-600">
                      {isAr ? 'رابط منشور إنستغرام *' : 'URL du post Instagram *'}
                    </label>
                    {validPostUrl && (
                      <a
                        href={validPostUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-[10px] font-semibold text-[#2D73A5] hover:underline"
                      >
                        <span>{isAr ? 'معاينة' : 'Tester'}</span>
                        <ExternalLink className="w-2.5 h-2.5" />
                      </a>
                    )}
                  </div>
                  <input
                    type="url"
                    value={item.instagramLink}
                    placeholder="https://www.instagram.com/p/..."
                    onChange={(e) => updateItem(item.id, { instagramLink: e.target.value })}
                    className={`w-full rounded-lg border px-2.5 py-1.5 font-mono-tabular text-[11px] ${
                      postUrlInvalid ? 'border-red-300 bg-red-50/40' : 'border-slate-200'
                    }`}
                  />
                  {postUrlInvalid && (
                    <p className="mt-1 text-[10px] text-red-600 font-medium">
                      {isAr
                        ? 'يرجى إدخال رابط إنستغرام صالح.'
                        : 'Lien Instagram requis et valide (instagram.com/p/...).'}
                    </p>
                  )}
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <label className="block">
                    <span className="mb-1 inline-flex items-center gap-1 text-[11px] font-semibold text-slate-600">
                      <Heart className="w-3 h-3 text-slate-700 fill-slate-700" aria-hidden="true" />
                      <span>{isAr ? 'الإعجابات' : 'Likes'}</span>
                    </span>
                    <input
                      type="number"
                      min={0}
                      step={1}
                      value={hasLikes ? String(item.likesCount) : ''}
                      placeholder={isAr ? 'فارغ = مخفي' : 'Vide = masqué'}
                      onChange={(e) =>
                        updateItem(item.id, { likesCount: parseOptionalCount(e.target.value) })
                      }
                      className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs tabular-nums"
                    />
                  </label>
                  <label className="block">
                    <span className="mb-1 inline-flex items-center gap-1 text-[11px] font-semibold text-slate-600">
                      <MessageCircle
                        className="w-3 h-3 text-slate-700 fill-slate-700"
                        aria-hidden="true"
                      />
                      <span>{isAr ? 'التعليقات' : 'Commentaires'}</span>
                    </span>
                    <input
                      type="number"
                      min={0}
                      step={1}
                      value={hasComments ? String(item.commentsCount) : ''}
                      placeholder={isAr ? 'فارغ = مخفي' : 'Vide = masqué'}
                      onChange={(e) =>
                        updateItem(item.id, { commentsCount: parseOptionalCount(e.target.value) })
                      }
                      className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs tabular-nums"
                    />
                  </label>
                </div>

                <input
                  type="text"
                  value={item.captionFr}
                  placeholder="Légende FR (au survol)"
                  onChange={(e) => updateItem(item.id, { captionFr: e.target.value })}
                  className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5"
                />
                <input
                  type="text"
                  dir="rtl"
                  value={item.captionAr}
                  placeholder="الوصف بالعربية (عند التمرير)"
                  onChange={(e) => updateItem(item.id, { captionAr: e.target.value })}
                  className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5"
                />
              </div>
            </div>
          );
        })}
      </div>

      <MediaPickerModal
        isOpen={pickerItemId !== null}
        onClose={() => setPickerItemId(null)}
        media={media}
        defaultFolder="gallery"
        multiSelect={false}
        isAr={isAr}
        onMediaRefresh={onRefresh}
        onSelect={(picked) => {
          const chosen = picked[0];
          if (chosen && pickerItemId) {
            updateItem(pickerItemId, {
              imageUrl: chosen.url,
              thumbnailUrl: chosen.thumbnailUrl || chosen.url,
            });
          }
          setPickerItemId(null);
        }}
      />
    </div>
  );
};

// =============================================================================
// 2. DEDICATED FAQS TAB
// =============================================================================
export const AdminFaqsTab: React.FC<{
  faqs: FaqItem[];
  onRefresh: () => Promise<void>;
  onNotify: (m: string) => void;
}> = ({ faqs, onRefresh, onNotify }) => {
  const { lang } = useSite();
  const isAr = lang === 'ar';
  const { adminFetch } = useAdminAuth();
  const [items, setItems] = useState<FaqItem[]>(faqs);
  const [saving, setSaving] = useState(false);

  const save = async () => {
    setSaving(true);
    try {
      const resp = await adminFetch('/api/admin/faqs', {
        method: 'PUT',
        body: JSON.stringify({ faqs: items }),
      });
      if (resp.ok) {
        await onRefresh();
        onNotify(isAr ? 'تم حفظ الأسئلة الشائعة.' : 'FAQ enregistrée.');
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-base font-bold text-slate-900">
          {isAr ? `الأسئلة الشائعة (${items.length})` : `Foire Aux Questions (${items.length})`}
        </h2>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() =>
              setItems([
                ...items,
                {
                  id: `faq-${Date.now()}`,
                  questionFr: 'Nouvelle question ?',
                  questionAr: 'سؤال جديد؟',
                  answerFr: '',
                  answerAr: '',
                  isPublished: true,
                  sortOrder: items.length + 1,
                },
              ])
            }
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>{isAr ? 'إضافة سؤال' : 'Ajouter une question'}</span>
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={save}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#2D73A5] px-4 py-2 text-xs font-semibold text-white cursor-pointer"
          >
            <Save className="w-4 h-4" />
            <span>{isAr ? 'حفظ' : 'Enregistrer'}</span>
          </button>
        </div>
      </div>

      <div className="space-y-3">
        {items.map((faq, idx) => (
          <div key={faq.id} className="bg-white rounded-xl border border-slate-200 p-4 space-y-3">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div className="space-y-2">
                <input
                  type="text"
                  value={faq.questionFr}
                  placeholder="Question (FR)"
                  onChange={(e) => {
                    const next = [...items];
                    next[idx] = { ...faq, questionFr: e.target.value };
                    setItems(next);
                  }}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold"
                />
                <textarea
                  rows={2}
                  value={faq.answerFr}
                  placeholder="Réponse (FR)"
                  onChange={(e) => {
                    const next = [...items];
                    next[idx] = { ...faq, answerFr: e.target.value };
                    setItems(next);
                  }}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs"
                />
              </div>
              <div className="space-y-2" dir="rtl">
                <input
                  type="text"
                  value={faq.questionAr}
                  placeholder="السؤال بالعربية"
                  onChange={(e) => {
                    const next = [...items];
                    next[idx] = { ...faq, questionAr: e.target.value };
                    setItems(next);
                  }}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold"
                />
                <textarea
                  rows={2}
                  value={faq.answerAr}
                  placeholder="الإجابة بالعربية"
                  onChange={(e) => {
                    const next = [...items];
                    next[idx] = { ...faq, answerAr: e.target.value };
                    setItems(next);
                  }}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs"
                />
              </div>
            </div>
            <div className="flex items-center justify-between pt-2 border-t border-slate-100 text-xs">
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={faq.isPublished}
                  onChange={(e) => {
                    const next = [...items];
                    next[idx] = { ...faq, isPublished: e.target.checked };
                    setItems(next);
                  }}
                />
                <span className="font-semibold text-slate-600">{isAr ? 'منشور' : 'Publié'}</span>
              </label>
              <button
                type="button"
                onClick={() => setItems(items.filter((_, i) => i !== idx))}
                className="text-red-600 hover:underline cursor-pointer"
              >
                {isAr ? 'حذف' : 'Supprimer'}
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};

// =============================================================================
// 3. HEADER & NAVIGATION TAB
// =============================================================================
export const AdminHeaderNavTab: React.FC<{
  headerNav: HeaderNavConfig;
  settings: SiteSettings;
  onRefresh: () => Promise<void>;
  onNotify: (m: string) => void;
}> = ({ headerNav, settings, onRefresh, onNotify }) => {
  const { lang } = useSite();
  const isAr = lang === 'ar';
  const { adminFetch } = useAdminAuth();
  const [nav, setNav] = useState<HeaderNavConfig>(headerNav);
  const [topDepFr, setTopDepFr] = useState(settings.topBarDepartureFr);
  const [topDepAr, setTopDepAr] = useState(settings.topBarDepartureAr);
  const [topDestFr, setTopDestFr] = useState(settings.topBarDestinationsFr);
  const [topDestAr, setTopDestAr] = useState(settings.topBarDestinationsAr);
  const [saving, setSaving] = useState(false);

  const save = async () => {
    setSaving(true);
    try {
      const [r1, r2] = await Promise.all([
        adminFetch('/api/admin/header-nav', { method: 'PUT', body: JSON.stringify(nav) }),
        adminFetch('/api/admin/settings', {
          method: 'PUT',
          body: JSON.stringify({
            topBarDepartureFr: topDepFr,
            topBarDepartureAr: topDepAr,
            topBarDestinationsFr: topDestFr,
            topBarDestinationsAr: topDestAr,
          }),
        }),
      ]);
      if (r1.ok && r2.ok) {
        await onRefresh();
        onNotify(isAr ? 'تم تحديث الترويسة وقائمة التنقل.' : 'En-tête et navigation mis à jour.');
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-4">
        <h2 className="text-sm font-bold text-slate-900">
          {isAr ? 'خيارات الشريط العلوي والتنقل' : 'Options de l’en-tête & barre supérieure'}
        </h2>
        <div className="flex flex-wrap gap-6 text-xs">
          <label className="inline-flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={nav.showTopBar}
              onChange={(e) => setNav({ ...nav, showTopBar: e.target.checked })}
            />
            <span className="font-semibold text-slate-700">
              {isAr ? 'إظهار الشريط العلوي (سطح المكتب)' : 'Afficher la barre d’info supérieure (desktop)'}
            </span>
          </label>
          <label className="inline-flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={nav.showLanguageSwitcher}
              onChange={(e) => setNav({ ...nav, showLanguageSwitcher: e.target.checked })}
            />
            <span className="font-semibold text-slate-700">
              {isAr ? 'إظهار محول اللغة (FR / العربية)' : 'Afficher le sélecteur FR / العربية'}
            </span>
          </label>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-2">
          <input
            type="text"
            value={topDepFr}
            onChange={(e) => setTopDepFr(e.target.value)}
            placeholder="Texte départs barre supérieure (FR)"
            className="rounded-lg border border-slate-200 px-3 py-2 text-xs"
          />
          <input
            type="text"
            dir="rtl"
            value={topDepAr}
            onChange={(e) => setTopDepAr(e.target.value)}
            placeholder="نص الانطلاقات في الشريط العلوي (AR)"
            className="rounded-lg border border-slate-200 px-3 py-2 text-xs"
          />
          <input
            type="text"
            value={topDestFr}
            onChange={(e) => setTopDestFr(e.target.value)}
            placeholder="Texte destinations barre supérieure (FR)"
            className="rounded-lg border border-slate-200 px-3 py-2 text-xs"
          />
          <input
            type="text"
            dir="rtl"
            value={topDestAr}
            onChange={(e) => setTopDestAr(e.target.value)}
            placeholder="نص الوجهات في الشريط العلوي (AR)"
            className="rounded-lg border border-slate-200 px-3 py-2 text-xs"
          />
        </div>
      </div>

      <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-bold text-slate-900">
            {isAr ? 'روابط القائمة الرئيسية' : 'Liens de la barre de navigation'}
          </h3>
          <button
            type="button"
            onClick={() =>
              setNav({
                ...nav,
                links: [
                  ...nav.links,
                  {
                    id: `nav-${Date.now()}`,
                    labelFr: 'Nouveau lien',
                    labelAr: 'رابط جديد',
                    href: '/sejours',
                    isVisible: true,
                    sortOrder: nav.links.length + 1,
                  },
                ],
              })
            }
            className="text-xs font-semibold text-[#2D73A5] hover:underline cursor-pointer"
          >
            + {isAr ? 'إضافة رابط' : 'Ajouter un lien'}
          </button>
        </div>

        <div className="space-y-2">
          {nav.links.map((item, idx) => (
            <div
              key={item.id}
              className="grid grid-cols-1 md:grid-cols-12 gap-2 items-center bg-slate-50 rounded-lg p-2.5 text-xs"
            >
              <input
                type="text"
                value={item.labelFr}
                onChange={(e) => {
                  const next = [...nav.links];
                  next[idx] = { ...item, labelFr: e.target.value };
                  setNav({ ...nav, links: next });
                }}
                placeholder="Label FR"
                className="md:col-span-3 rounded border border-slate-200 bg-white px-2.5 py-1.5"
              />
              <input
                type="text"
                dir="rtl"
                value={item.labelAr}
                onChange={(e) => {
                  const next = [...nav.links];
                  next[idx] = { ...item, labelAr: e.target.value };
                  setNav({ ...nav, links: next });
                }}
                placeholder="النص بالعربية"
                className="md:col-span-3 rounded border border-slate-200 bg-white px-2.5 py-1.5"
              />
              <input
                type="text"
                value={item.href}
                onChange={(e) => {
                  const next = [...nav.links];
                  next[idx] = { ...item, href: e.target.value };
                  setNav({ ...nav, links: next });
                }}
                placeholder="/sejours ou #faq"
                className="md:col-span-3 rounded border border-slate-200 bg-white px-2.5 py-1.5 font-mono-tabular"
              />
              <label className="md:col-span-2 inline-flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={item.isVisible}
                  onChange={(e) => {
                    const next = [...nav.links];
                    next[idx] = { ...item, isVisible: e.target.checked };
                    setNav({ ...nav, links: next });
                  }}
                />
                <span>{isAr ? 'ظاهر' : 'Visible'}</span>
              </label>
              <button
                type="button"
                onClick={() =>
                  setNav({ ...nav, links: nav.links.filter((_, i) => i !== idx) })
                }
                className="md:col-span-1 text-red-600 hover:underline justify-self-end cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          ))}
        </div>

        <div className="flex justify-end pt-2">
          <button
            type="button"
            disabled={saving}
            onClick={save}
            className="inline-flex items-center gap-2 rounded-xl bg-[#2D73A5] px-5 py-2.5 text-xs font-semibold text-white cursor-pointer"
          >
            <Save className="w-4 h-4" />
            <span>{isAr ? 'حفظ التغييرات' : 'Enregistrer la navigation'}</span>
          </button>
        </div>
      </div>
    </div>
  );
};

// =============================================================================
// 4. FOOTER & CONTACT INFORMATION TAB
// =============================================================================
export const AdminFooterContactTab: React.FC<{
  settings: SiteSettings;
  onRefresh: () => Promise<void>;
  onNotify: (m: string) => void;
}> = ({ settings, onRefresh, onNotify }) => {
  const { lang } = useSite();
  const isAr = lang === 'ar';
  const { adminFetch } = useAdminAuth();
  const [draft, setDraft] = useState(settings);
  const [saving, setSaving] = useState(false);

  const save = async () => {
    setSaving(true);
    try {
      const resp = await adminFetch('/api/admin/settings', {
        method: 'PUT',
        body: JSON.stringify(draft),
      });
      if (resp.ok) {
        await onRefresh();
        onNotify(isAr ? 'تم حفظ معلومات التواصل والتذييل.' : 'Pied de page et contacts enregistrés.');
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-5">
      <h2 className="text-sm font-bold text-slate-900">
        {isAr ? 'معلومات التواصل، واتساب وتذييل الموقع' : 'Pied de page, WhatsApp & Réseaux sociaux'}
      </h2>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
        <div>
          <label className="block font-semibold text-slate-700 mb-1">WhatsApp Principal</label>
          <input
            type="text"
            value={draft.primaryWhatsapp}
            onChange={(e) => setDraft({ ...draft, primaryWhatsapp: e.target.value })}
            className="w-full rounded-lg border border-slate-200 px-3 py-2 font-mono-tabular"
          />
        </div>
        <div>
          <label className="block font-semibold text-slate-700 mb-1">WhatsApp Secondaire</label>
          <input
            type="text"
            value={draft.secondaryWhatsapp}
            onChange={(e) => setDraft({ ...draft, secondaryWhatsapp: e.target.value })}
            className="w-full rounded-lg border border-slate-200 px-3 py-2 font-mono-tabular"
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
          <label className="block font-semibold text-slate-700 mb-1">Instagram URL</label>
          <input
            type="url"
            value={draft.instagramUrl}
            onChange={(e) => setDraft({ ...draft, instagramUrl: e.target.value })}
            className="w-full rounded-lg border border-slate-200 px-3 py-2"
          />
        </div>
        <div>
          <label className="block font-semibold text-slate-700 mb-1">Adresse (FR)</label>
          <input
            type="text"
            value={draft.addressFr}
            onChange={(e) => setDraft({ ...draft, addressFr: e.target.value })}
            className="w-full rounded-lg border border-slate-200 px-3 py-2"
          />
        </div>
        <div dir="rtl">
          <label className="block font-semibold text-slate-700 mb-1">العنوان (AR)</label>
          <input
            type="text"
            value={draft.addressAr}
            onChange={(e) => setDraft({ ...draft, addressAr: e.target.value })}
            className="w-full rounded-lg border border-slate-200 px-3 py-2"
          />
        </div>
        <div>
          <label className="block font-semibold text-slate-700 mb-1">Description pied de page (FR)</label>
          <textarea
            rows={3}
            value={draft.footerDescriptionFr}
            onChange={(e) => setDraft({ ...draft, footerDescriptionFr: e.target.value })}
            className="w-full rounded-lg border border-slate-200 px-3 py-2"
          />
        </div>
        <div dir="rtl">
          <label className="block font-semibold text-slate-700 mb-1">وصف التذييل (AR)</label>
          <textarea
            rows={3}
            value={draft.footerDescriptionAr}
            onChange={(e) => setDraft({ ...draft, footerDescriptionAr: e.target.value })}
            className="w-full rounded-lg border border-slate-200 px-3 py-2"
          />
        </div>
      </div>

      <div className="flex justify-end">
        <button
          type="button"
          disabled={saving}
          onClick={save}
          className="inline-flex items-center gap-2 rounded-xl bg-[#2D73A5] px-5 py-2.5 text-xs font-semibold text-white cursor-pointer"
        >
          <Save className="w-4 h-4" />
          <span>{isAr ? 'حفظ معلومات التواصل' : 'Enregistrer'}</span>
        </button>
      </div>
    </div>
  );
};

// =============================================================================
// 5. IMAGE OPTIMIZATION TAB
// =============================================================================
export const AdminImageOptimizationTab: React.FC<{
  config: ImageOptimizationSettings;
  media: MediaAsset[];
  onRefresh: () => Promise<void>;
  onNotify: (m: string) => void;
}> = ({ config, media, onRefresh, onNotify }) => {
  const { lang } = useSite();
  const isAr = lang === 'ar';
  const { adminFetch } = useAdminAuth();
  const [draft, setDraft] = useState(config);
  const [saving, setSaving] = useState(false);

  const totalBytes = media.reduce((sum, m) => sum + (m.sizeBytes || 0), 0);
  const modernCount = media.filter((m) => m.mimeType === 'image/webp' || m.mimeType === 'image/avif').length;

  const save = async () => {
    setSaving(true);
    try {
      const resp = await adminFetch('/api/admin/image-optimization', {
        method: 'PUT',
        body: JSON.stringify(draft),
      });
      if (resp.ok) {
        await onRefresh();
        onNotify(isAr ? 'تم حفظ إعدادات ضغط الصور.' : 'Paramètres d’optimisation enregistrés.');
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white rounded-xl border border-slate-200 p-4">
          <p className="text-xs text-slate-500">{isAr ? 'إجمالي الملفات' : 'Médias stockés'}</p>
          <p className="text-2xl font-extrabold text-slate-900 tabular-nums mt-1">{media.length}</p>
        </div>
        <div className="bg-white rounded-xl border border-slate-200 p-4">
          <p className="text-xs text-slate-500">{isAr ? 'الحجم الإجمالي' : 'Poids total'}</p>
          <p className="text-2xl font-extrabold text-[#2D73A5] tabular-nums mt-1">
            {(totalBytes / (1024 * 1024)).toFixed(2)} Mo
          </p>
        </div>
        <div className="bg-white rounded-xl border border-slate-200 p-4">
          <p className="text-xs text-slate-500">{isAr ? 'بصيغ حديثة (WebP/AVIF)' : 'Formats modernes (WebP/AVIF)'}</p>
          <p className="text-2xl font-extrabold text-[#119C63] tabular-nums mt-1">
            {modernCount} / {media.length}
          </p>
        </div>
      </div>

      <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-4 text-xs">
        <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
          <Sparkles className="w-4 h-4 text-[#2D73A5]" />
          <span>
            {isAr ? 'إعدادات التحسين التلقائي قبل الرفع' : 'Pipeline d’optimisation automatique avant téléversement'}
          </span>
        </h2>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div>
            <label className="block font-semibold text-slate-700 mb-1">
              {isAr ? 'الصيغة المفضلة' : 'Format cible'}
            </label>
            <select
              value={draft.preferredFormat}
              onChange={(e) => setDraft({ ...draft, preferredFormat: e.target.value as 'webp' | 'avif' })}
              className="w-full rounded-lg border border-slate-200 px-3 py-2"
            >
              <option value="webp">WebP (recommandé)</option>
              <option value="avif">AVIF (fallback WebP auto)</option>
            </select>
          </div>
          <div>
            <label className="block font-semibold text-slate-700 mb-1">
              {isAr ? `الجودة (${Math.round(draft.quality * 100)}%)` : `Qualité (${Math.round(draft.quality * 100)}%)`}
            </label>
            <input
              type="range"
              min={0.5}
              max={0.95}
              step={0.05}
              value={draft.quality}
              onChange={(e) => setDraft({ ...draft, quality: Number(e.target.value) })}
              className="w-full accent-[#2D73A5] mt-2"
            />
          </div>
          <div>
            <label className="block font-semibold text-slate-700 mb-1">
              {isAr ? 'أقصى عرض (px)' : 'Largeur max (px)'}
            </label>
            <input
              type="number"
              min={600}
              max={3200}
              value={draft.maxWidth}
              onChange={(e) => setDraft({ ...draft, maxWidth: Number(e.target.value) || 1600 })}
              className="w-full rounded-lg border border-slate-200 px-3 py-2 tabular-nums"
            />
          </div>
          <div>
            <label className="block font-semibold text-slate-700 mb-1">
              {isAr ? 'عرض الصورة المصغرة (px)' : 'Largeur miniature (px)'}
            </label>
            <input
              type="number"
              min={200}
              max={900}
              value={draft.thumbnailWidth}
              onChange={(e) => setDraft({ ...draft, thumbnailWidth: Number(e.target.value) || 480 })}
              className="w-full rounded-lg border border-slate-200 px-3 py-2 tabular-nums"
            />
          </div>
        </div>

        <div className="flex flex-wrap gap-6 pt-2">
          <label className="inline-flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={draft.skipAlreadyOptimized}
              onChange={(e) => setDraft({ ...draft, skipAlreadyOptimized: e.target.checked })}
            />
            <span className="font-semibold text-slate-700">
              {isAr
                ? 'عدم إعادة ضغط صور WebP/AVIF المحسّنة مسبقاً'
                : 'Ne jamais re-compresser les WebP/AVIF déjà optimisés'}
            </span>
          </label>
          <label className="inline-flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={draft.autoDeduplicate}
              onChange={(e) => setDraft({ ...draft, autoDeduplicate: e.target.checked })}
            />
            <span className="font-semibold text-slate-700">
              {isAr ? 'منع التكرار تلقائياً عبر SHA-256' : 'Déduplication automatique SHA-256'}
            </span>
          </label>
        </div>

        <div className="flex justify-end pt-2">
          <button
            type="button"
            disabled={saving}
            onClick={save}
            className="inline-flex items-center gap-2 rounded-xl bg-[#2D73A5] px-5 py-2.5 text-xs font-semibold text-white cursor-pointer"
          >
            <Save className="w-4 h-4" />
            <span>{isAr ? 'حفظ الإعدادات' : 'Enregistrer'}</span>
          </button>
        </div>
      </div>
    </div>
  );
};

// =============================================================================
// 6. SEO MANAGEMENT TAB
// =============================================================================
export const AdminSeoTab: React.FC<{
  settings: SiteSettings;
  trips: Trip[];
  onRefresh: () => Promise<void>;
  onNotify: (m: string) => void;
}> = ({ settings, trips, onRefresh, onNotify }) => {
  const { lang } = useSite();
  const isAr = lang === 'ar';
  const { adminFetch } = useAdminAuth();
  const [draft, setDraft] = useState(settings);
  const [saving, setSaving] = useState(false);

  const save = async () => {
    setSaving(true);
    try {
      const resp = await adminFetch('/api/admin/settings', {
        method: 'PUT',
        body: JSON.stringify(draft),
      });
      if (resp.ok) {
        await onRefresh();
        onNotify(isAr ? 'تم حفظ إعدادات السيو.' : 'Paramètres SEO mis à jour.');
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-4 text-xs">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
            <Globe className="w-4 h-4 text-[#2D73A5]" />
            <span>{isAr ? 'إعدادات السيو الافتراضية للموقع' : 'Métadonnées SEO globales (FR / AR)'}</span>
          </h2>
          <a
            href="/sitemap.xml"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 font-semibold text-[#2D73A5] hover:bg-slate-50"
          >
            <span>/sitemap.xml</span>
            <ExternalLink className="w-3.5 h-3.5" />
          </a>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="space-y-2.5">
            <label className="block font-semibold text-slate-700">Titre SEO (FR)</label>
            <input
              type="text"
              value={draft.seoTitleFr}
              onChange={(e) => setDraft({ ...draft, seoTitleFr: e.target.value })}
              className="w-full rounded-lg border border-slate-200 px-3 py-2"
            />
            <label className="block font-semibold text-slate-700">Méta description (FR)</label>
            <textarea
              rows={3}
              value={draft.seoDescriptionFr}
              onChange={(e) => setDraft({ ...draft, seoDescriptionFr: e.target.value })}
              className="w-full rounded-lg border border-slate-200 px-3 py-2"
            />
          </div>
          <div className="space-y-2.5" dir="rtl">
            <label className="block font-semibold text-slate-700">عنوان SEO (AR)</label>
            <input
              type="text"
              value={draft.seoTitleAr}
              onChange={(e) => setDraft({ ...draft, seoTitleAr: e.target.value })}
              className="w-full rounded-lg border border-slate-200 px-3 py-2"
            />
            <label className="block font-semibold text-slate-700">الوصف التعريفي (AR)</label>
            <textarea
              rows={3}
              value={draft.seoDescriptionAr}
              onChange={(e) => setDraft({ ...draft, seoDescriptionAr: e.target.value })}
              className="w-full rounded-lg border border-slate-200 px-3 py-2"
            />
          </div>
        </div>

        <div>
          <label className="block font-semibold text-slate-700 mb-1">Image OpenGraph par défaut (OG Image)</label>
          <input
            type="text"
            value={draft.seoOgImage}
            onChange={(e) => setDraft({ ...draft, seoOgImage: e.target.value })}
            className="w-full rounded-lg border border-slate-200 px-3 py-2 font-mono-tabular"
          />
        </div>

        <div className="flex justify-end">
          <button
            type="button"
            disabled={saving}
            onClick={save}
            className="inline-flex items-center gap-2 rounded-xl bg-[#2D73A5] px-5 py-2.5 text-xs font-semibold text-white cursor-pointer"
          >
            <Save className="w-4 h-4" />
            <span>{isAr ? 'حفظ SEO' : 'Enregistrer SEO'}</span>
          </button>
        </div>
      </div>

      {/* Per-Trip SEO Audit */}
      <div className="bg-white rounded-xl border border-slate-200 p-5">
        <h3 className="text-sm font-bold text-slate-900 mb-3">
          {isAr ? 'فحص جودة السيو للرحلات' : 'Audit SEO par séjour'}
        </h3>
        <div className="overflow-x-auto">
          <table className="w-full text-xs text-start">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
              <tr>
                <th className="px-3 py-2 text-start">{isAr ? 'الرحلة' : 'Séjour'}</th>
                <th className="px-3 py-2 text-start">Slug</th>
                <th className="px-3 py-2 text-center">FR Meta</th>
                <th className="px-3 py-2 text-center">AR Meta</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {trips.map((tr) => (
                <tr key={tr.id}>
                  <td className="px-3 py-2 font-semibold text-slate-900">
                    {isAr ? tr.titleAr : tr.titleFr}
                  </td>
                  <td className="px-3 py-2 font-mono-tabular text-slate-500">/sejours/{tr.slug}</td>
                  <td className="px-3 py-2 text-center">
                    {tr.seoTitleFr && tr.seoDescriptionFr ? (
                      <CheckCircle2 className="w-4 h-4 text-[#119C63] inline" />
                    ) : (
                      <XCircle className="w-4 h-4 text-amber-500 inline" />
                    )}
                  </td>
                  <td className="px-3 py-2 text-center">
                    {tr.seoTitleAr && tr.seoDescriptionAr ? (
                      <CheckCircle2 className="w-4 h-4 text-[#119C63] inline" />
                    ) : (
                      <XCircle className="w-4 h-4 text-amber-500 inline" />
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

// =============================================================================
// 7. ANALYTICS TAB (Privacy-Conscious Insights)
// =============================================================================
export const AdminAnalyticsTab: React.FC<{
  analytics: SiteAnalytics;
  trips: Trip[];
  regions?: TripRegion[];
  destinations?: Destination[];
  travelSections: HomepageTravelSection[];
  bookings: BookingRequest[];
  privateRequests: PrivateTripRequest[];
}> = ({ analytics, trips, regions = [], travelSections, bookings, privateRequests }) => {
  const { lang } = useSite();
  const isAr = lang === 'ar';

  const totalTripViews = trips.reduce((sum, t) => sum + (t.viewCount || 0), 0);
  const totalInquiries = bookings.length + privateRequests.length;
  const conversionRate =
    totalTripViews > 0 ? ((totalInquiries / totalTripViews) * 100).toFixed(2) : '0.00';

  const topTrips = useMemo(
    () => [...trips].sort((a, b) => (b.viewCount || 0) - (a.viewCount || 0)).slice(0, 6),
    [trips],
  );

  const popularRegions = useMemo(() => {
    const activeRegions = regions && regions.length > 0 ? regions : DEFAULT_REGIONS;
    const counts = new Map<string, number>();
    for (const tr of trips) {
      const k = (tr.regionKey || '').trim().toLowerCase();
      if (!k) continue;
      counts.set(k, (counts.get(k) || 0) + (tr.viewCount || 0));
    }
    return activeRegions
      .map((r) => ({
        id: r.id,
        name: isAr ? r.nameAr : r.nameFr,
        views: counts.get(r.key.toLowerCase()) || 0,
      }))
      .sort((a, b) => b.views - a.views);
  }, [trips, regions, isAr]);

  const topSearches = useMemo(
    () => [...(analytics.searchTerms || [])].sort((a, b) => b.count - a.count).slice(0, 10),
    [analytics.searchTerms],
  );

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white rounded-xl border border-slate-200 p-4">
          <p className="text-xs text-slate-500">{isAr ? 'زيارات الموقع' : 'Visites du site'}</p>
          <p className="text-2xl font-extrabold text-slate-900 tabular-nums mt-1">
            {analytics.totalVisits}
          </p>
        </div>
        <div className="bg-white rounded-xl border border-slate-200 p-4">
          <p className="text-xs text-slate-500">{isAr ? 'مشاهدات الرحلات' : 'Vues des séjours'}</p>
          <p className="text-2xl font-extrabold text-[#2D73A5] tabular-nums mt-1">
            {totalTripViews}
          </p>
        </div>
        <div className="bg-white rounded-xl border border-slate-200 p-4">
          <p className="text-xs text-slate-500">{isAr ? 'طلبات الحجز والعروض' : 'Demandes & Devis'}</p>
          <p className="text-2xl font-extrabold text-[#119C63] tabular-nums mt-1">
            {totalInquiries}
          </p>
        </div>
        <div className="bg-white rounded-xl border border-slate-200 p-4">
          <p className="text-xs text-slate-500">{isAr ? 'معدل التحويل' : 'Taux de conversion'}</p>
          <p className="text-2xl font-extrabold text-amber-600 tabular-nums mt-1">
            {conversionRate}%
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Most Visited Trips */}
        <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-3">
          <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
            <BarChart3 className="w-4 h-4 text-[#2D73A5]" />
            <span>{isAr ? 'الرحلات الأكثر مشاهدة' : 'Séjours les plus visités'}</span>
          </h3>
          <div className="space-y-2.5">
            {topTrips.map((tr) => {
              const maxViews = Math.max(1, topTrips[0]?.viewCount || 1);
              const pct = Math.round(((tr.viewCount || 0) / maxViews) * 100);
              return (
                <div key={tr.id} className="space-y-1">
                  <div className="flex items-center justify-between text-xs gap-2">
                    <span className="font-semibold text-slate-800 truncate">
                      {isAr ? tr.titleAr : tr.titleFr}
                    </span>
                    <span className="font-mono-tabular font-bold text-slate-600 shrink-0">
                      {tr.viewCount || 0}
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
                    <div className="h-full bg-[#2D73A5] rounded-full" style={{ width: `${pct}%` }} />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Popular Regions & Homepage Section Views */}
        <div className="space-y-5">
          <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-3">
            <h3 className="text-sm font-bold text-slate-900">
              {isAr ? 'المناطق الأكثر اهتماماً' : 'Régions les plus populaires'}
            </h3>
            <div className="space-y-2">
              {popularRegions.map((d) => (
                <div key={d.id} className="flex items-center justify-between text-xs py-1 border-b border-slate-100 last:border-0">
                  <span className="font-medium text-slate-700">{d.name}</span>
                  <span className="font-mono-tabular font-bold text-slate-900">{d.views} {isAr ? 'مشاهدة' : 'vues'}</span>
                </div>
              ))}
            </div>
          </div>

          <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-3">
            <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <Search className="w-4 h-4 text-[#119C63]" />
              <span>{isAr ? 'الكلمات الأكثر بحثاً' : 'Recherches les plus fréquentes'}</span>
            </h3>
            <div className="flex flex-wrap gap-2">
              {topSearches.map((item) => (
                <span
                  key={item.term}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-700"
                >
                  <span>{item.term}</span>
                  <span className="text-[11px] font-mono-tabular text-[#2D73A5]">{item.count}</span>
                </span>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Homepage Section Views */}
      <div className="bg-white rounded-xl border border-slate-200 p-5">
        <h3 className="text-sm font-bold text-slate-900 mb-3">
          {isAr ? 'مشاهدات أقسام الصفحة الرئيسية' : 'Vues par section de la page d’accueil'}
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          {travelSections.map((sec) => (
            <div key={sec.id} className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
              <p className="text-xs font-bold text-slate-900 truncate">
                {isAr ? sec.titleAr : sec.titleFr}
              </p>
              <p className="text-lg font-extrabold text-[#2D73A5] tabular-nums mt-1">
                {sec.viewCount || 0}{' '}
                <span className="text-[11px] font-medium text-slate-500">
                  {isAr ? 'مشاهدة' : 'vues'}
                </span>
              </p>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};

// =============================================================================
// 8. EMAIL SETTINGS & BILINGUAL TEMPLATES TAB
// =============================================================================
export const AdminEmailSettingsTab: React.FC<{
  settings: SiteSettings;
  templates: EmailTemplatesConfig;
  integrations: IntegrationStatus;
  onRefresh: () => Promise<void>;
  onNotify: (m: string) => void;
}> = ({ settings, templates, integrations, onRefresh, onNotify }) => {
  const { lang } = useSite();
  const isAr = lang === 'ar';
  const { adminFetch } = useAdminAuth();

  const [notificationEmail, setNotificationEmail] = useState(settings.notificationEmail);
  const [sendCustomerConfirmation, setSendCustomerConfirmation] = useState(
    settings.sendCustomerConfirmation,
  );
  const [tpl, setTpl] = useState<EmailTemplatesConfig>(templates);
  const [saving, setSaving] = useState(false);

  const save = async () => {
    setSaving(true);
    try {
      const [r1, r2] = await Promise.all([
        adminFetch('/api/admin/settings', {
          method: 'PUT',
          body: JSON.stringify({ notificationEmail, sendCustomerConfirmation }),
        }),
        adminFetch('/api/admin/email-templates', {
          method: 'PUT',
          body: JSON.stringify({
            agencyBooking: tpl.agencyBooking,
            customerConfirmation: tpl.customerConfirmation,
            privateQuote: tpl.privateQuote,
          }),
        }),
      ]);
      if (r1.ok && r2.ok) {
        await onRefresh();
        onNotify(isAr ? 'تم حفظ إعدادات وقوالب البريد.' : 'Paramètres et modèles d’e-mails enregistrés.');
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-4 text-xs">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
            <Mail className="w-4 h-4 text-[#2D73A5]" />
            <span>{isAr ? 'إعدادات البريد الإلكتروني (Resend)' : 'Configuration Resend & Notifications'}</span>
          </h2>
          <span
            className={`px-2.5 py-1 rounded-md font-bold ${
              integrations.resendEmail
                ? 'bg-emerald-50 text-[#119C63]'
                : 'bg-amber-50 text-amber-800'
            }`}
          >
            {integrations.resendEmail
              ? isAr
                ? 'Resend متصل ونشط'
                : 'Resend connecté'
              : isAr
                ? 'RESEND_API_KEY غير مضاف بالخادم'
                : 'RESEND_API_KEY non configurée (serveur)'}
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-end">
          <div>
            <label className="block font-semibold text-slate-700 mb-1">
              {isAr ? 'بريد استقبال طلبات الحجز' : 'E-mail destinataire de l’agence'}
            </label>
            <input
              type="email"
              value={notificationEmail}
              onChange={(e) => setNotificationEmail(e.target.value)}
              className="w-full rounded-lg border border-slate-200 px-3 py-2"
            />
          </div>
          <label className="inline-flex items-center gap-2 pb-2 cursor-pointer">
            <input
              type="checkbox"
              checked={sendCustomerConfirmation}
              onChange={(e) => setSendCustomerConfirmation(e.target.checked)}
            />
            <span className="font-semibold text-slate-700">
              {isAr
                ? 'إرسال رسالة تأكيد تلقائية للزبون بعد الحجز'
                : 'Envoyer un e-mail de confirmation automatique au client'}
            </span>
          </label>
        </div>

        <p className="text-[11px] text-slate-500 bg-slate-50 rounded-lg p-3 border border-slate-200/70">
          {isAr
            ? 'المتغيرات المتاحة: {{reference}}, {{tripTitle}}, {{fullName}}, {{phone}}, {{preferredDeparture}}, {{departureCity}}, {{travelersCount}}, {{pricingOptionLabel}}, {{pricingOptionPrice}}'
            : 'Variables disponibles : {{reference}}, {{tripTitle}}, {{fullName}}, {{phone}}, {{preferredDeparture}}, {{departureCity}}, {{travelersCount}}, {{pricingOptionLabel}}, {{pricingOptionPrice}}'}
        </p>
      </div>

      {(['agencyBooking', 'customerConfirmation', 'privateQuote'] as const).map((key) => {
        const titles = {
          agencyBooking: isAr ? '1. إشعار حجز جديد للوكالة' : '1. Notification agence — Nouvelle réservation',
          customerConfirmation: isAr ? '2. رسالة تأكيد استلام للزبون' : '2. Confirmation automatique au client',
          privateQuote: isAr ? '3. طلب رحلة خاصة / شركات' : '3. Demande de devis privé / entreprise',
        };
        const item = tpl[key];
        return (
          <div key={key} className="bg-white rounded-xl border border-slate-200 p-5 space-y-3 text-xs">
            <h3 className="text-sm font-bold text-slate-900">{titles[key]}</h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-2">
                <input
                  type="text"
                  value={item.subjectFr}
                  onChange={(e) =>
                    setTpl({ ...tpl, [key]: { ...item, subjectFr: e.target.value } })
                  }
                  placeholder="Objet (FR)"
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 font-semibold"
                />
                <textarea
                  rows={4}
                  value={item.bodyFr}
                  onChange={(e) =>
                    setTpl({ ...tpl, [key]: { ...item, bodyFr: e.target.value } })
                  }
                  placeholder="Contenu (FR)"
                  className="w-full rounded-lg border border-slate-200 px-3 py-2"
                />
              </div>
              <div className="space-y-2" dir="rtl">
                <input
                  type="text"
                  value={item.subjectAr}
                  onChange={(e) =>
                    setTpl({ ...tpl, [key]: { ...item, subjectAr: e.target.value } })
                  }
                  placeholder="موضوع الرسالة (AR)"
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 font-semibold"
                />
                <textarea
                  rows={4}
                  value={item.bodyAr}
                  onChange={(e) =>
                    setTpl({ ...tpl, [key]: { ...item, bodyAr: e.target.value } })
                  }
                  placeholder="نص الرسالة (AR)"
                  className="w-full rounded-lg border border-slate-200 px-3 py-2"
                />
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
          className="inline-flex items-center gap-2 rounded-xl bg-[#2D73A5] px-5 py-2.5 text-xs font-semibold text-white cursor-pointer"
        >
          <Save className="w-4 h-4" />
          <span>{isAr ? 'حفظ قوالب البريد' : 'Enregistrer les modèles d’e-mails'}</span>
        </button>
      </div>
    </div>
  );
};

// =============================================================================
// 9. USERS & PERMISSIONS (RBAC) TAB
// =============================================================================
export const AdminUsersTab: React.FC<{
  users: AdminUserRecord[];
  onRefresh: () => Promise<void>;
  onNotify: (m: string) => void;
}> = ({ users, onRefresh, onNotify }) => {
  const { lang } = useSite();
  const isAr = lang === 'ar';
  const { adminFetch } = useAdminAuth();

  const [email, setEmail] = useState('');
  const [fullName, setFullName] = useState('');
  const [role, setRole] = useState<AdminRole>('editor');
  const [err, setErr] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const addUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr(null);
    setSubmitting(true);
    try {
      const resp = await adminFetch('/api/admin/users', {
        method: 'POST',
        body: JSON.stringify({ email, fullName, role, status: 'active' }),
      });
      const json = await resp.json();
      if (!resp.ok) {
        setErr(json.error || 'Erreur');
        return;
      }
      setEmail('');
      setFullName('');
      await onRefresh();
      onNotify(isAr ? 'تمت إضافة المستخدم بنجاح.' : 'Administrateur ajouté.');
    } finally {
      setSubmitting(false);
    }
  };

  const updateUserRole = async (user: AdminUserRecord, nextRole: AdminRole) => {
    const resp = await adminFetch(`/api/admin/users/${user.id}`, {
      method: 'PUT',
      body: JSON.stringify({
        email: user.email,
        fullName: user.fullName,
        role: nextRole,
        status: user.status,
      }),
    });
    if (resp.ok) {
      await onRefresh();
      onNotify(isAr ? 'تم تحديث الصلاحية.' : 'Rôle mis à jour.');
    }
  };

  const deleteUser = async (user: AdminUserRecord) => {
    const resp = await adminFetch(`/api/admin/users/${user.id}`, { method: 'DELETE' });
    const json = await resp.json();
    if (!resp.ok) {
      onNotify(json.error || 'Action refusée.');
      return;
    }
    await onRefresh();
    onNotify(isAr ? 'تم حذف المستخدم.' : 'Accès supprimé.');
  };

  return (
    <div className="space-y-5">
      <form onSubmit={addUser} className="bg-white rounded-xl border border-slate-200 p-5 space-y-4">
        <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
          <UserPlus className="w-4 h-4 text-[#2D73A5]" />
          <span>{isAr ? 'إضافة مشرف أو محرر جديد' : 'Ajouter un membre d’administration (RBAC)'}</span>
        </h2>
        {err && <p className="text-xs text-red-700 bg-red-50 rounded-lg p-2.5">{err}</p>}
        <div className="grid grid-cols-1 md:grid-cols-4 gap-3 text-xs">
          <input
            type="text"
            required
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            placeholder={isAr ? 'الاسم الكامل' : 'Nom complet'}
            className="rounded-lg border border-slate-200 px-3 py-2"
          />
          <input
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="email@smartorga.ma"
            className="rounded-lg border border-slate-200 px-3 py-2"
          />
          <select
            value={role}
            onChange={(e) => setRole(e.target.value as AdminRole)}
            className="rounded-lg border border-slate-200 px-3 py-2"
          >
            <option value="super_admin">Super Admin</option>
            <option value="admin">Admin</option>
            <option value="editor">Editor</option>
          </select>
          <button
            type="submit"
            disabled={submitting}
            className="rounded-lg bg-[#2D73A5] text-white font-semibold px-4 py-2 hover:bg-[#235D87] cursor-pointer"
          >
            {isAr ? 'إضافة الصلاحية' : 'Ajouter'}
          </button>
        </div>
      </form>

      <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
        <table className="w-full text-xs text-start">
          <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
            <tr>
              <th className="px-4 py-3 text-start">{isAr ? 'المستخدم' : 'Utilisateur'}</th>
              <th className="px-4 py-3 text-start">{isAr ? 'الدور' : 'Rôle'}</th>
              <th className="px-4 py-3 text-start">{isAr ? 'الحالة' : 'Statut'}</th>
              <th className="px-4 py-3 text-end">{isAr ? 'إجراء' : 'Action'}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {users.map((u) => (
              <tr key={u.id}>
                <td className="px-4 py-3">
                  <p className="font-bold text-slate-900">{u.fullName}</p>
                  <p className="text-[11px] text-slate-500">{u.email}</p>
                </td>
                <td className="px-4 py-3">
                  <select
                    value={u.role}
                    onChange={(e) => updateUserRole(u, e.target.value as AdminRole)}
                    className="rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-semibold"
                  >
                    <option value="super_admin">Super Admin</option>
                    <option value="admin">Admin</option>
                    <option value="editor">Editor</option>
                  </select>
                </td>
                <td className="px-4 py-3">
                  <span className="px-2 py-0.5 rounded bg-emerald-50 text-[#119C63] font-semibold">
                    {u.status}
                  </span>
                </td>
                <td className="px-4 py-3 text-end">
                  <button
                    type="button"
                    onClick={() => deleteUser(u)}
                    className="text-red-600 hover:underline cursor-pointer"
                  >
                    {isAr ? 'حذف' : 'Retirer'}
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Role Matrix */}
      <div className="bg-white rounded-xl border border-slate-200 p-5 text-xs space-y-2">
        <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
          <Shield className="w-4 h-4 text-[#119C63]" />
          <span>{isAr ? 'مصفوفة الصلاحيات' : 'Matrice des permissions'}</span>
        </h3>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 pt-1">
          <div className="rounded-lg bg-slate-50 p-3 border border-slate-200/70">
            <p className="font-bold text-slate-900">Super Admin</p>
            <p className="text-slate-600 mt-1">
              {isAr
                ? 'تحكم كامل في الرحلات، الأقسام، الحجوزات، الإعدادات، البريد، والمستخدمين.'
                : 'Accès complet : séjours, sections, réservations, paramètres, e-mails et gestion des rôles.'}
            </p>
          </div>
          <div className="rounded-lg bg-slate-50 p-3 border border-slate-200/70">
            <p className="font-bold text-slate-900">Admin</p>
            <p className="text-slate-600 mt-1">
              {isAr
                ? 'إدارة الرحلات، الحجوزات، الأقسام، المحتوى، الوسائط والمشرفين.'
                : 'Gestion opérationnelle complète des séjours, sections, réservations, médias et contenu.'}
            </p>
          </div>
          <div className="rounded-lg bg-slate-50 p-3 border border-slate-200/70">
            <p className="font-bold text-slate-900">Editor</p>
            <p className="text-slate-600 mt-1">
              {isAr
                ? 'تعديل الرحلات، أقسام الصفحة الرئيسية، المعرض والأسئلة الشائعة دون إدارة المستخدمين.'
                : 'Édition du catalogue, sections d’accueil, médias et FAQ sans modification des rôles.'}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};

// =============================================================================
// 10. SYSTEM HEALTH & ACTIVITY LOGS TAB
// =============================================================================
export const AdminSystemHealthTab: React.FC<{
  integrations: IntegrationStatus;
  logs: ActivityLog[];
  tripsCount: number;
  sectionsCount: number;
  bookingsCount: number;
}> = ({ integrations, logs, tripsCount, sectionsCount, bookingsCount }) => {
  const { lang } = useSite();
  const isAr = lang === 'ar';

  const checks = [
    {
      label: 'Supabase Database (PostgreSQL)',
      ok: integrations.supabaseDatabase,
      icon: Database,
      detail: integrations.supabaseDatabase ? 'Connected' : 'Local preview fallback (.data)',
    },
    {
      label: 'Supabase Auth (RBAC)',
      ok: integrations.supabaseAuth,
      icon: Shield,
      detail: integrations.supabaseAuth ? 'JWT + admin_roles' : 'Local HMAC preview auth',
    },
    {
      label: 'Supabase Storage',
      ok: integrations.supabaseStorage,
      icon: HardDrive,
      detail: integrations.supabaseStorage ? 'Cloud bucket active' : 'Local public/uploads',
    },
    {
      label: 'Resend Transactional Email',
      ok: integrations.resendEmail,
      icon: Mail,
      detail: integrations.resendEmail ? 'API key configured' : 'RESEND_API_KEY pending',
    },
  ];

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {checks.map((c) => {
          const Icon = c.icon;
          return (
            <div key={c.label} className="bg-white rounded-xl border border-slate-200 p-4 space-y-2">
              <div className="flex items-center justify-between">
                <Icon className="w-4 h-4 text-[#2D73A5]" />
                <span
                  className={`text-[10px] font-bold px-2 py-0.5 rounded ${
                    c.ok ? 'bg-emerald-50 text-[#119C63]' : 'bg-amber-50 text-amber-800'
                  }`}
                >
                  {c.ok ? 'OK' : 'LOCAL / PENDING'}
                </span>
              </div>
              <p className="text-xs font-bold text-slate-900">{c.label}</p>
              <p className="text-[11px] text-slate-500">{c.detail}</p>
            </div>
          );
        })}
      </div>

      <div className="bg-white rounded-xl border border-slate-200 p-4 flex flex-wrap gap-6 text-xs text-slate-600">
        <span>
          {isAr ? 'الرحلات:' : 'Séjours :'} <strong className="text-slate-900">{tripsCount}</strong>
        </span>
        <span>
          {isAr ? 'أقسام الرئيسية:' : 'Sections d’accueil :'}{' '}
          <strong className="text-slate-900">{sectionsCount}</strong>
        </span>
        <span>
          {isAr ? 'طلبات الحجز:' : 'Réservations :'}{' '}
          <strong className="text-slate-900">{bookingsCount}</strong>
        </span>
        <span>
          {isAr ? 'سجل النشاط:' : 'Événements journalisés :'}{' '}
          <strong className="text-slate-900">{logs.length}</strong>
        </span>
      </div>

      <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-100 flex items-center gap-2 text-sm font-bold text-slate-900">
          <Activity className="w-4 h-4 text-[#2D73A5]" />
          <span>{isAr ? 'سجل النشاط الأخير' : 'Journal d’activité administrateur'}</span>
        </div>
        <div className="divide-y divide-slate-100 max-h-[460px] overflow-y-auto">
          {logs.map((log) => (
            <div key={log.id} className="px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs">
              <div>
                <span className="font-mono-tabular text-[10px] font-bold bg-slate-100 text-slate-700 px-2 py-0.5 rounded me-2">
                  {log.action}
                </span>
                <span className="text-slate-800 font-medium">{log.details}</span>
              </div>
              <div className="text-[11px] text-slate-400 tabular-nums">
                {log.actorEmail} · {new Date(log.createdAt).toLocaleString()}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};

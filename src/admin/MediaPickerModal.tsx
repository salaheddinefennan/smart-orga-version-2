import React, { useMemo, useState } from 'react';
import { Check, ImagePlus, Link2, Loader2, Search, Upload, X } from 'lucide-react';
import { SmartImage } from '../components/SmartImage';
import { optimizeImageForUpload } from '../lib/imageOptimizer';
import { isSafeHttpOrRelativeUrl } from '../lib/validation';
import type { MediaAsset, MediaFolder } from '../types/smartorga';
import { useAdminAuth } from './AdminAuthContext';

interface MediaPickerModalProps {
  isOpen: boolean;
  onClose: () => void;
  media: MediaAsset[];
  defaultFolder?: MediaFolder;
  multiSelect?: boolean;
  onSelect: (items: Array<{ url: string; thumbnailUrl?: string; altFr: string; altAr: string }>) => void;
  onMediaRefresh: () => Promise<void>;
  isAr?: boolean;
}

export const MediaPickerModal: React.FC<MediaPickerModalProps> = ({
  isOpen,
  onClose,
  media,
  defaultFolder = 'trips',
  multiSelect = false,
  onSelect,
  onMediaRefresh,
  isAr = false,
}) => {
  const { adminFetch } = useAdminAuth();
  const [search, setSearch] = useState('');
  const [folder, setFolder] = useState<string>('all');
  const [selectedUrls, setSelectedUrls] = useState<string[]>([]);
  const [uploading, setUploading] = useState(false);
  const [uploadErr, setUploadErr] = useState<string | null>(null);
  const [customUrl, setCustomUrl] = useState('');
  const [customAlt, setCustomAlt] = useState('');

  const filtered = useMemo(() => {
    return media.filter((m) => {
      if (folder !== 'all' && m.folder !== folder) return false;
      if (!search.trim()) return true;
      const q = search.trim().toLowerCase();
      return (
        m.fileName.toLowerCase().includes(q) ||
        m.altFr.toLowerCase().includes(q) ||
        m.altAr.toLowerCase().includes(q)
      );
    });
  }, [media, folder, search]);

  if (!isOpen) return null;

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    if (files.length === 0) return;
    setUploading(true);
    setUploadErr(null);
    try {
      const uploadedItems: Array<{ url: string; thumbnailUrl?: string; altFr: string; altAr: string }> = [];
      for (const file of files) {
        const optimized = await optimizeImageForUpload(file, { maxWidth: 1600, quality: 0.82 });
        const resp = await adminFetch('/api/admin/media', {
          method: 'POST',
          body: JSON.stringify({
            fileName: optimized.fileName,
            folder: defaultFolder,
            mimeType: optimized.mimeType,
            base64Data: optimized.base64Data,
            thumbBase64Data: optimized.thumbBase64Data,
            altFr: file.name.replace(/\.[^.]+$/, ''),
            altAr: '',
            width: optimized.width,
            height: optimized.height,
            sha256Hash: optimized.sha256Hash,
          }),
        });
        const json = await resp.json();
        if (!resp.ok) {
          throw new Error(json.error || 'Échec du téléversement.');
        }
        const asset: MediaAsset = json.asset;
        uploadedItems.push({
          url: asset.publicUrl,
          thumbnailUrl: asset.thumbnailUrl || asset.publicUrl,
          altFr: asset.altFr || asset.fileName,
          altAr: asset.altAr || '',
        });
      }
      await onMediaRefresh();
      if (uploadedItems.length > 0) {
        onSelect(uploadedItems);
        onClose();
      }
    } catch (err) {
      setUploadErr(err instanceof Error ? err.message : 'Erreur lors du téléversement.');
    } finally {
      setUploading(false);
    }
  };

  const toggleSelectAsset = (asset: MediaAsset) => {
    if (!multiSelect) {
      onSelect([
        {
          url: asset.publicUrl,
          thumbnailUrl: asset.thumbnailUrl || asset.publicUrl,
          altFr: asset.altFr || asset.fileName,
          altAr: asset.altAr || '',
        },
      ]);
      onClose();
      return;
    }
    setSelectedUrls((prev) =>
      prev.includes(asset.publicUrl)
        ? prev.filter((u) => u !== asset.publicUrl)
        : [...prev, asset.publicUrl],
    );
  };

  const confirmMultiSelect = () => {
    const items = selectedUrls
      .map((url) => media.find((m) => m.publicUrl === url))
      .filter((m): m is MediaAsset => Boolean(m))
      .map((m) => ({
        url: m.publicUrl,
        thumbnailUrl: m.thumbnailUrl || m.publicUrl,
        altFr: m.altFr || m.fileName,
        altAr: m.altAr || '',
      }));
    if (items.length > 0) {
      onSelect(items);
    }
    setSelectedUrls([]);
    onClose();
  };

  const handleInsertCustomUrl = () => {
    const trimmed = customUrl.trim();
    if (!isSafeHttpOrRelativeUrl(trimmed)) {
      setUploadErr(isAr ? 'رابط الصورة غير صالح.' : 'URL d’image invalide.');
      return;
    }
    onSelect([{ url: trimmed, thumbnailUrl: trimmed, altFr: customAlt.trim(), altAr: '' }]);
    setCustomUrl('');
    setCustomAlt('');
    onClose();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4"
    >
      <div className="w-full max-w-4xl max-h-[88vh] rounded-2xl bg-white shadow-2xl border border-slate-200 flex flex-col overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200">
          <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
            <ImagePlus className="w-4 h-4 text-[#2D73A5]" />
            <span>
              {isAr ? 'اختيار أو رفع صورة من مكتبة الوسائط' : 'Médiathèque — Choisir ou téléverser une image'}
            </span>
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Upload + URL bar */}
        <div className="p-4 bg-slate-50 border-b border-slate-200 space-y-3">
          <div className="flex flex-wrap items-center gap-3">
            <label className="inline-flex items-center gap-2 rounded-xl bg-[#119C63] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0D8252] cursor-pointer">
              {uploading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Upload className="w-3.5 h-3.5" />}
              <span>
                {uploading
                  ? isAr
                    ? 'جاري الرفع والتحسين...'
                    : 'Optimisation & téléversement...'
                  : multiSelect
                    ? isAr
                      ? 'رفع صور جديدة'
                      : 'Téléverser des images'
                    : isAr
                      ? 'رفع صورة جديدة'
                      : 'Téléverser une image'}
              </span>
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp,image/avif"
                multiple={multiSelect}
                disabled={uploading}
                onChange={handleFileUpload}
                className="hidden"
              />
            </label>

            <div className="flex-1 flex flex-wrap items-center gap-2 min-w-[240px]">
              <div className="relative flex-1 min-w-[180px]">
                <Link2 className="w-3.5 h-3.5 text-slate-400 absolute start-2.5 top-1/2 -translate-y-1/2" />
                <input
                  type="url"
                  dir="ltr"
                  placeholder={isAr ? 'أو الصق رابط صورة (https://...)' : 'Ou coller une URL (https://... ou /uploads/...)'}
                  value={customUrl}
                  onChange={(e) => setCustomUrl(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 bg-white ps-8 pe-2.5 py-1.5 text-xs"
                />
              </div>
              <input
                type="text"
                placeholder={isAr ? 'وصف الصورة' : 'Texte alt (opt.)'}
                value={customAlt}
                onChange={(e) => setCustomAlt(e.target.value)}
                className="w-32 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs"
              />
              <button
                type="button"
                onClick={handleInsertCustomUrl}
                className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer"
              >
                {isAr ? 'إدراج' : 'Utiliser URL'}
              </button>
            </div>
          </div>

          {uploadErr && (
            <p className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
              {uploadErr}
            </p>
          )}

          {/* Filter */}
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative flex-1 min-w-[180px]">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute start-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder={isAr ? 'بحث في المكتبة...' : 'Rechercher dans la médiathèque...'}
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="w-full rounded-lg border border-slate-200 bg-white ps-8 pe-3 py-1.5 text-xs"
              />
            </div>
            <select
              value={folder}
              onChange={(e) => setFolder(e.target.value)}
              className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs"
            >
              <option value="all">{isAr ? 'كل المجلدات' : 'Tous les dossiers'}</option>
              <option value="trips">trips</option>
              <option value="destinations">destinations</option>
              <option value="gallery">gallery</option>
              <option value="homepage">homepage</option>
            </select>
          </div>
        </div>

        {/* Grid */}
        <div className="p-4 overflow-y-auto flex-1">
          {filtered.length === 0 ? (
            <p className="text-center text-xs text-slate-500 py-10">
              {isAr ? 'لا توجد صور مطابقة للبحث.' : 'Aucune image trouvée.'}
            </p>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-5 gap-3">
              {filtered.map((asset) => {
                const isSelected = selectedUrls.includes(asset.publicUrl);
                return (
                  <button
                    key={asset.id}
                    type="button"
                    onClick={() => toggleSelectAsset(asset)}
                    className={`group relative rounded-xl overflow-hidden border-2 text-start transition-all cursor-pointer bg-slate-100 ${
                      isSelected ? 'border-[#2D73A5] ring-2 ring-[#2D73A5]/30' : 'border-slate-200 hover:border-[#2D73A5]/60'
                    }`}
                  >
                    <div className="aspect-[4/3] w-full">
                      <SmartImage
                        src={asset.thumbnailUrl || asset.publicUrl}
                        alt={asset.altFr || asset.fileName}
                        className="w-full h-full object-cover"
                      />
                    </div>
                    {isSelected && (
                      <span className="absolute top-2 end-2 w-6 h-6 rounded-full bg-[#2D73A5] text-white flex items-center justify-center shadow">
                        <Check className="w-3.5 h-3.5" />
                      </span>
                    )}
                    <div className="px-2 py-1.5 bg-white border-t border-slate-100">
                      <p className="text-[11px] font-medium text-slate-700 truncate">
                        {asset.fileName}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Footer for multiSelect */}
        {multiSelect && (
          <div className="flex items-center justify-between px-5 py-3 border-t border-slate-200 bg-slate-50">
            <span className="text-xs text-slate-600">
              {selectedUrls.length} {isAr ? 'صور محددة' : 'image(s) sélectionnée(s)'}
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="rounded-lg border border-slate-200 bg-white px-4 py-1.5 text-xs font-semibold text-slate-700 cursor-pointer"
              >
                {isAr ? 'إلغاء' : 'Annuler'}
              </button>
              <button
                type="button"
                disabled={selectedUrls.length === 0}
                onClick={confirmMultiSelect}
                className="rounded-lg bg-[#2D73A5] px-4 py-1.5 text-xs font-semibold text-white disabled:opacity-50 cursor-pointer"
              >
                {isAr ? 'إضافة المحدد' : 'Ajouter la sélection'}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

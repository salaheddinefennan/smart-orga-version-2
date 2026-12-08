import React, { useMemo, useState } from 'react';
import { Check, Copy, ImagePlus, Loader2, Trash2, Upload } from 'lucide-react';
import { SmartImage } from '../components/SmartImage';
import { optimizeImageForUpload, type OptimizedImageResult } from '../lib/imageOptimizer';
import type { MediaAsset, MediaFolder } from '../types/smartorga';
import { useAdminAuth } from './AdminAuthContext';

interface AdminMediaTabProps {
  media: MediaAsset[];
  onRefresh: () => Promise<void>;
  onNotify: (msg: string) => void;
  onSelectAsset?: (asset: MediaAsset) => void;
}

const FOLDERS: MediaFolder[] = [
  'trips',
  'destinations',
  'team',
  'testimonials',
  'homepage',
  'gallery',
  'branding',
];

function formatKb(bytes: number): string {
  if (bytes < 1024) return `${bytes} o`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} Ko`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} Mo`;
}

export const AdminMediaTab: React.FC<AdminMediaTabProps> = ({
  media,
  onRefresh,
  onNotify,
  onSelectAsset,
}) => {
  const { adminFetch } = useAdminAuth();

  const [folderFilter, setFolderFilter] = useState<string>('all');
  const [uploadFolder, setUploadFolder] = useState<MediaFolder>('trips');
  const [quality, setQuality] = useState(0.82);
  const [altFr, setAltFr] = useState('');
  const [altAr, setAltAr] = useState('');

  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<OptimizedImageResult | null>(null);
  const [optimizing, setOptimizing] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [pendingDelete, setPendingDelete] = useState<MediaAsset | null>(null);
  const [deleting, setDeleting] = useState(false);

  const filteredMedia = useMemo(
    () => (folderFilter === 'all' ? media : media.filter((m) => m.folder === folderFilter)),
    [media, folderFilter],
  );

  const runOptimize = async (file: File, q: number) => {
    setUploadError(null);
    setOptimizing(true);
    try {
      const res = await optimizeImageForUpload(file, { maxWidth: 1600, quality: q });
      setPreview(res);
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Erreur d’optimisation.');
      setPreview(null);
    } finally {
      setOptimizing(false);
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setSelectedFile(file);
    await runOptimize(file, quality);
  };

  const handleUpload = async () => {
    if (!preview) return;
    setUploading(true);
    setUploadError(null);
    try {
      const resp = await adminFetch('/api/admin/media', {
        method: 'POST',
        body: JSON.stringify({
          fileName: preview.fileName,
          folder: uploadFolder,
          mimeType: preview.mimeType,
          base64Data: preview.base64Data,
          thumbBase64Data: preview.thumbBase64Data,
          altFr,
          altAr,
          width: preview.width,
          height: preview.height,
          sha256Hash: preview.sha256Hash,
        }),
      });
      const json = await resp.json();
      if (!resp.ok) {
        setUploadError(json.error || 'Échec du téléversement.');
        return;
      }
      setSelectedFile(null);
      setPreview(null);
      setAltFr('');
      setAltAr('');
      await onRefresh();
      onNotify(
        json.deduplicated
          ? 'Image déjà existante réutilisée sans doublon.'
          : 'Image optimisée et ajoutée à la médiathèque.',
      );
    } finally {
      setUploading(false);
    }
  };

  const confirmDelete = async () => {
    if (!pendingDelete) return;
    setDeleting(true);
    try {
      const resp = await adminFetch(`/api/admin/media/${pendingDelete.id}`, { method: 'DELETE' });
      const json = await resp.json();
      if (!resp.ok) {
        onNotify(json.error || 'Impossible de supprimer ce média.');
        return;
      }
      await onRefresh();
      onNotify('Média supprimé.');
    } finally {
      setDeleting(false);
      setPendingDelete(null);
    }
  };

  const handleAltUpdate = async (asset: MediaAsset, nextAltFr: string) => {
    await adminFetch(`/api/admin/media/${asset.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ altFr: nextAltFr }),
    });
    await onRefresh();
    onNotify('Texte alternatif mis à jour.');
  };

  return (
    <div className="space-y-6">
      {/* Upload & Optimization Pipeline Card */}
      <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <ImagePlus className="w-4 h-4 text-[#2D73A5]" />
              Téléverser et optimiser une image (WebP + miniature)
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Redimensionnement automatique (max 1600px), compression WebP, génération de miniature et déduplication SHA-256.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-4 gap-3 items-end">
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Fichier image</label>
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp,image/avif"
              onChange={handleFileChange}
              className="w-full text-xs file:me-3 file:rounded-lg file:border-0 file:bg-slate-100 file:px-3 file:py-2 file:text-xs file:font-semibold file:text-slate-700 hover:file:bg-slate-200"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Dossier</label>
            <select
              value={uploadFolder}
              onChange={(e) => setUploadFolder(e.target.value as MediaFolder)}
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs"
            >
              {FOLDERS.map((f) => (
                <option key={f} value={f}>
                  {f}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">
              Qualité WebP ({Math.round(quality * 100)}%)
            </label>
            <input
              type="range"
              min={0.5}
              max={0.95}
              step={0.05}
              value={quality}
              onChange={async (e) => {
                const q = Number(e.target.value);
                setQuality(q);
                if (selectedFile) await runOptimize(selectedFile, q);
              }}
              className="w-full accent-[#2D73A5]"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Texte alternatif (FR)</label>
            <input
              type="text"
              value={altFr}
              onChange={(e) => setAltFr(e.target.value)}
              placeholder="Ex : Dunes de Merzouga"
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs"
            />
          </div>
        </div>

        {uploadError && (
          <p className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg p-3">
            {uploadError}
          </p>
        )}

        {optimizing && (
          <p className="text-xs text-slate-500 flex items-center gap-2">
            <Loader2 className="w-4 h-4 animate-spin" /> Compression et génération de la miniature...
          </p>
        )}

        {preview && (
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 flex flex-col sm:flex-row items-start sm:items-center gap-4">
            <img
              src={preview.previewDataUrl}
              alt="Aperçu"
              className="w-32 h-24 rounded-lg object-cover border border-slate-200 bg-white shrink-0"
            />
            <div className="flex-1 text-xs space-y-1 tabular-nums">
              <p className="font-bold text-slate-900">{preview.fileName}</p>
              <p className="text-slate-600">
                Dimensions : {preview.width} × {preview.height}px · Format : {preview.mimeType}
              </p>
              <p className="text-[#119C63] font-semibold">
                {formatKb(preview.originalBytes)} → {formatKb(preview.optimizedBytes)} (
                {Math.max(
                  0,
                  Math.round((1 - preview.optimizedBytes / Math.max(1, preview.originalBytes)) * 100),
                )}
                % économisés)
              </p>
              <input
                type="text"
                value={altAr}
                onChange={(e) => setAltAr(e.target.value)}
                placeholder="النص البديل بالعربية (اختياري)"
                dir="rtl"
                className="mt-1 w-full max-w-sm rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs"
              />
            </div>
            <button
              type="button"
              disabled={uploading}
              onClick={handleUpload}
              className="inline-flex items-center gap-2 rounded-xl bg-[#119C63] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#0D8252] disabled:opacity-60 cursor-pointer shrink-0"
            >
              {uploading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Upload className="w-4 h-4" />}
              <span>Publier dans la médiathèque</span>
            </button>
          </div>
        )}
      </div>

      {/* Folder Filter */}
      <div className="flex flex-wrap items-center gap-1.5">
        <button
          type="button"
          onClick={() => setFolderFilter('all')}
          className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
            folderFilter === 'all' ? 'bg-[#2D73A5] text-white' : 'bg-white border border-slate-200 text-slate-600'
          }`}
        >
          Tous ({media.length})
        </button>
        {FOLDERS.map((f) => (
          <button
            key={f}
            type="button"
            onClick={() => setFolderFilter(f)}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold capitalize cursor-pointer ${
              folderFilter === f ? 'bg-[#2D73A5] text-white' : 'bg-white border border-slate-200 text-slate-600'
            }`}
          >
            {f}
          </button>
        ))}
      </div>

      {/* Assets Grid */}
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
        {filteredMedia.map((asset) => (
          <div
            key={asset.id}
            className="bg-white rounded-xl border border-slate-200 overflow-hidden flex flex-col"
          >
            <div className="aspect-[4/3] bg-slate-100 relative">
              <SmartImage
                src={asset.thumbnailUrl || asset.publicUrl}
                alt={asset.altFr || asset.fileName}
                className="w-full h-full object-cover"
              />
              <span className="absolute top-2 start-2 bg-slate-950/70 text-white text-[10px] font-medium px-2 py-0.5 rounded">
                {asset.folder}
              </span>
            </div>
            <div className="p-3 space-y-2 flex-1 flex flex-col justify-between">
              <div>
                <p className="text-xs font-bold text-slate-900 truncate" title={asset.fileName}>
                  {asset.fileName}
                </p>
                <p className="text-[11px] text-slate-500 tabular-nums">
                  {formatKb(asset.sizeBytes)} · {asset.width}×{asset.height}
                </p>
                <input
                  type="text"
                  defaultValue={asset.altFr}
                  placeholder="Texte alt FR"
                  onBlur={(e) => {
                    if (e.target.value !== asset.altFr) handleAltUpdate(asset, e.target.value);
                  }}
                  className="mt-1.5 w-full rounded border border-slate-200 px-2 py-1 text-[11px]"
                />
              </div>
              <div className="flex items-center justify-between gap-1.5 pt-2 border-t border-slate-100">
                {onSelectAsset ? (
                  <button
                    type="button"
                    onClick={() => onSelectAsset(asset)}
                    className="flex-1 rounded-md bg-[#2D73A5] py-1.5 text-[11px] font-semibold text-white cursor-pointer"
                  >
                    Sélectionner
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard?.writeText(asset.publicUrl);
                      setCopiedId(asset.id);
                      setTimeout(() => setCopiedId(null), 1500);
                    }}
                    className="inline-flex items-center gap-1 rounded-md border border-slate-200 px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                  >
                    {copiedId === asset.id ? <Check className="w-3 h-3 text-[#119C63]" /> : <Copy className="w-3 h-3" />}
                    <span>{copiedId === asset.id ? 'Copié' : 'URL'}</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setPendingDelete(asset)}
                  aria-label="Supprimer média"
                  className="p-1.5 rounded-md text-slate-400 hover:text-red-600 hover:bg-red-50 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </div>
        ))}
      </div>

      {pendingDelete && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-media-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4"
        >
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl border border-slate-200 space-y-4">
            <h3 id="delete-media-title" className="text-base font-bold text-slate-900">
              Supprimer ce média
            </h3>
            <p className="text-sm text-slate-600">
              Confirmez-vous la suppression définitive de « {pendingDelete.fileName} » ? Les images encore utilisées dans un séjour ou la galerie resteront protégées.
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
                {deleting ? 'Suppression...' : 'Supprimer'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export interface OptimizedImageResult {
  fileName: string;
  mimeType: string;
  originalBytes: number;
  optimizedBytes: number;
  width: number;
  height: number;
  base64Data: string;
  thumbBase64Data: string;
  previewDataUrl: string;
  sha256Hash: string;
}

const ALLOWED_INPUT_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/avif'];
const MAX_INPUT_BYTES = 12 * 1024 * 1024; // 12 MB raw upload before compression

async function computeSha256Hex(buffer: ArrayBuffer): Promise<string> {
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    const hashBuf = await crypto.subtle.digest('SHA-256', buffer);
    return Array.from(new Uint8Array(hashBuf))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }
  return `len-${buffer.byteLength}-${Date.now()}`;
}

function loadImageElement(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('Impossible de lire le fichier image sélectionné.'));
    };
    img.src = url;
  });
}

function renderToDataUrl(
  img: HTMLImageElement,
  maxDimension: number,
  quality: number,
  targetMime: string,
): { dataUrl: string; width: number; height: number } {
  let { naturalWidth: w, naturalHeight: h } = img;
  if (w > maxDimension || h > maxDimension) {
    const ratio = Math.min(maxDimension / w, maxDimension / h);
    w = Math.max(1, Math.round(w * ratio));
    h = Math.max(1, Math.round(h * ratio));
  }
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D indisponible.');
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, 0, 0, w, h);
  const dataUrl = canvas.toDataURL(targetMime, quality);
  return { dataUrl, width: w, height: h };
}

function dataUrlToBase64(dataUrl: string): { mime: string; base64: string; bytes: number } {
  const [header, base64] = dataUrl.split(',');
  const mimeMatch = header.match(/data:([^;]+);base64/);
  const mime = mimeMatch ? mimeMatch[1] : 'image/webp';
  const bytes = Math.floor((base64.length * 3) / 4);
  return { mime, base64, bytes };
}

export async function optimizeImageForUpload(
  file: File,
  options: { maxWidth?: number; quality?: number; format?: 'image/webp' | 'image/jpeg' } = {},
): Promise<OptimizedImageResult> {
  if (!ALLOWED_INPUT_TYPES.includes(file.type)) {
    throw new Error('Format non supporté. Utilisez JPEG, PNG, WebP ou AVIF.');
  }
  if (file.size > MAX_INPUT_BYTES) {
    throw new Error('Le fichier dépasse 12 Mo. Veuillez choisir une image plus légère.');
  }

  const rawBuffer = await file.arrayBuffer();
  const sha256Hash = await computeSha256Hex(rawBuffer);

  const maxWidth = options.maxWidth ?? 1600;
  const quality = options.quality ?? 0.82;
  const targetFormat = options.format ?? 'image/webp';

  const img = await loadImageElement(file);

  // Avoid re-compressing small already-optimized WebP/AVIF files unnecessarily
  const alreadyOptimized =
    (file.type === 'image/webp' || file.type === 'image/avif') &&
    file.size < 180 * 1024 &&
    img.naturalWidth <= maxWidth;

  let mainDataUrl: string;
  let finalWidth = img.naturalWidth;
  let finalHeight = img.naturalHeight;

  if (alreadyOptimized) {
    const bytes = new Uint8Array(rawBuffer);
    let binary = '';
    for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
    mainDataUrl = `data:${file.type};base64,${btoa(binary)}`;
  } else {
    const rendered = renderToDataUrl(img, maxWidth, quality, targetFormat);
    mainDataUrl = rendered.dataUrl;
    finalWidth = rendered.width;
    finalHeight = rendered.height;
  }

  const thumbRendered = renderToDataUrl(img, 640, Math.min(quality, 0.78), targetFormat);
  const mainParsed = dataUrlToBase64(mainDataUrl);
  const thumbParsed = dataUrlToBase64(thumbRendered.dataUrl);

  const ext = mainParsed.mime === 'image/jpeg' ? 'jpg' : mainParsed.mime === 'image/png' ? 'png' : 'webp';
  const baseName = file.name.replace(/\.[^.]+$/, '');

  return {
    fileName: `${baseName}.${ext}`,
    mimeType: mainParsed.mime,
    originalBytes: file.size,
    optimizedBytes: mainParsed.bytes,
    width: finalWidth,
    height: finalHeight,
    base64Data: mainParsed.base64,
    thumbBase64Data: thumbParsed.base64,
    previewDataUrl: mainDataUrl,
    sha256Hash,
  };
}

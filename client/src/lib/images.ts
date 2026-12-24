/** The longest side of the stored guide photo and its thumbnail (pixels). */
export const GUIDE_FULL_MAX = 2560;
export const GUIDE_THUMB_MAX = 480;
const FULL_QUALITY = 0.85;
const THUMB_QUALITY = 0.8;

export interface PreparedImage {
  full: Blob;
  thumb: Blob;
  /** The full image's size after resizing (the thumb keeps the same aspect ratio). */
  w: number;
  h: number;
}

/** Fits `w`×`h` inside a `max`×`max` square keeping the aspect ratio (never upscales). */
export function fitImage(w: number, h: number, max: number): { w: number; h: number } {
  const scale = Math.min(1, max / Math.max(w, h));
  return { w: Math.max(1, Math.round(w * scale)), h: Math.max(1, Math.round(h * scale)) };
}

function drawJpeg(
  source: CanvasImageSource,
  w: number,
  h: number,
  quality: number,
): Promise<Blob> {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return Promise.reject(new Error('Canvas is not available'));
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(source, 0, 0, w, h);
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error('Could not resize the image'))),
      'image/jpeg',
      quality,
    );
  });
}

/**
 * A picked image resized for a guide photo: EXIF rotation applied, long side ≤ 2560 px as JPEG
 * quality 0.85 plus a 480 px thumbnail at 0.8. Photos are processed in the browser, no upload of
 * the original.
 */
export async function prepareImage(file: Blob): Promise<PreparedImage> {
  const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
  try {
    const { width, height } = bitmap;
    if (!width || !height) throw new Error('The image is empty');
    const full = fitImage(width, height, GUIDE_FULL_MAX);
    const thumb = fitImage(width, height, GUIDE_THUMB_MAX);
    const [fullBlob, thumbBlob] = await Promise.all([
      drawJpeg(bitmap, full.w, full.h, FULL_QUALITY),
      drawJpeg(bitmap, thumb.w, thumb.h, THUMB_QUALITY),
    ]);
    return { full: fullBlob, thumb: thumbBlob, w: full.w, h: full.h };
  } finally {
    bitmap.close();
  }
}

/** A guide photo's URL (the API serves the bytes with an immutable private cache header). */
export function guideImageUrl(imageId: string, size: 'full' | 'thumb' = 'full'): string {
  const id = encodeURIComponent(imageId);
  return `/api/guide-images/${id}${size === 'thumb' ? '?size=thumb' : ''}`;
}

/** A blob as plain base64 (no `data:` prefix): the form the API takes for photo bytes. */
export function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(',')[1] ?? '');
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

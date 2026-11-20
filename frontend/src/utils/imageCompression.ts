const ALLOWED_RASTER_MIME_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
]);

const ALLOWED_DATA_URL_PREFIXES = [
  'data:image/jpeg;base64,',
  'data:image/png;base64,',
  'data:image/webp;base64,',
] as const;

const MAX_PROOF_PHOTO_BYTES = 500 * 1024; // 500 KB decoded byte limit
const INVALID_IMAGE_ERROR =
  'Invalid or corrupted image file. Please upload a valid JPEG, PNG, or WebP photo.';

/**
 * Validates that a data URL uses an allowed raster base64 prefix, matches
 * JPEG/PNG/WebP magic bytes, and returns its exact decoded byte length.
 */
const getValidatedRasterDataUrlBytes = (dataUrl: string): number | null => {
  const matchedPrefix = ALLOWED_DATA_URL_PREFIXES.find((prefix) =>
    dataUrl.startsWith(prefix)
  );
  if (!matchedPrefix) {
    return null;
  }

  const base64 = dataUrl.slice(matchedPrefix.length).trim();
  if (!base64 || base64.length % 4 !== 0) {
    return null;
  }

  const headerChars = Math.min(base64.length, 16);
  const alignedHeaderChars = headerChars - (headerChars % 4);
  if (alignedHeaderChars < 4) {
    return null;
  }

  let headerBinary: string;
  try {
    headerBinary = atob(base64.slice(0, alignedHeaderChars));
  } catch {
    return null;
  }

  const byteAt = (idx: number): number =>
    idx < headerBinary.length ? headerBinary.charCodeAt(idx) : -1;

  let validMagic = false;
  if (matchedPrefix === 'data:image/jpeg;base64,') {
    validMagic = byteAt(0) === 0xff && byteAt(1) === 0xd8 && byteAt(2) === 0xff;
  } else if (matchedPrefix === 'data:image/png;base64,') {
    validMagic =
      byteAt(0) === 0x89 &&
      byteAt(1) === 0x50 &&
      byteAt(2) === 0x4e &&
      byteAt(3) === 0x47 &&
      byteAt(4) === 0x0d &&
      byteAt(5) === 0x0a &&
      byteAt(6) === 0x1a &&
      byteAt(7) === 0x0a;
  } else if (matchedPrefix === 'data:image/webp;base64,') {
    validMagic =
      byteAt(0) === 0x52 &&
      byteAt(1) === 0x49 &&
      byteAt(2) === 0x46 &&
      byteAt(3) === 0x46 &&
      byteAt(8) === 0x57 &&
      byteAt(9) === 0x45 &&
      byteAt(10) === 0x42 &&
      byteAt(11) === 0x50;
  }

  if (!validMagic) {
    return null;
  }

  const padding = base64.endsWith('==') ? 2 : base64.endsWith('=') ? 1 : 0;
  const decodedBytes = (base64.length * 3) / 4 - padding;
  return decodedBytes > 0 ? decodedBytes : null;
};

/**
 * Validates and compresses an uploaded raster image file (JPEG, PNG, WebP)
 * via HTML5 Canvas so smartphone camera photos stay compact (<= 500 KB) while
 * rejecting non-raster, SVG, empty, or corrupted files.
 */
export const compressImageFile = (
  file: File,
  maxDimension = 1024,
  quality = 0.78
): Promise<string> => {
  return new Promise((resolve, reject) => {
    if (!file || file.size <= 0) {
      reject(
        new Error(
          'Empty image file. Please upload a valid JPEG, PNG, or WebP photo.'
        )
      );
      return;
    }

    if (file.type === 'image/svg+xml' || !ALLOWED_RASTER_MIME_TYPES.has(file.type)) {
      reject(
        new Error(
          'Unsupported image format. Only JPEG, PNG, and WebP raster photos are allowed.'
        )
      );
      return;
    }

    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Failed to read image file.'));
    reader.onload = () => {
      const dataUrl = typeof reader.result === 'string' ? reader.result : '';
      const rawBytes = getValidatedRasterDataUrlBytes(dataUrl);
      if (rawBytes === null) {
        reject(new Error(INVALID_IMAGE_ERROR));
        return;
      }

      const img = new Image();
      img.onerror = () => {
        reject(new Error(INVALID_IMAGE_ERROR));
      };
      img.onload = () => {
        const srcWidth = img.naturalWidth || img.width;
        const srcHeight = img.naturalHeight || img.height;
        if (srcWidth <= 0 || srcHeight <= 0) {
          reject(new Error(INVALID_IMAGE_ERROR));
          return;
        }

        let width = srcWidth;
        let height = srcHeight;
        if (width > maxDimension || height > maxDimension) {
          if (width >= height) {
            height = Math.max(1, Math.round((height * maxDimension) / width));
            width = maxDimension;
          } else {
            width = Math.max(1, Math.round((width * maxDimension) / height));
            height = maxDimension;
          }
        }

        const canvas = document.createElement('canvas');
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error(INVALID_IMAGE_ERROR));
          return;
        }

        const renderJpeg = (targetW: number, targetH: number, q: number): string => {
          canvas.width = Math.max(1, Math.round(targetW));
          canvas.height = Math.max(1, Math.round(targetH));
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(0, 0, canvas.width, canvas.height);
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          return canvas.toDataURL('image/jpeg', q);
        };

        const initialCompressed = renderJpeg(width, height, quality);
        const initialCompressedBytes =
          getValidatedRasterDataUrlBytes(initialCompressed);

        let candidate = initialCompressed;
        let candidateBytes = initialCompressedBytes;

        if (
          srcWidth <= maxDimension &&
          srcHeight <= maxDimension &&
          rawBytes <= MAX_PROOF_PHOTO_BYTES &&
          (candidateBytes === null || rawBytes <= candidateBytes)
        ) {
          candidate = dataUrl;
          candidateBytes = rawBytes;
        }

        if (candidateBytes !== null && candidateBytes <= MAX_PROOF_PHOTO_BYTES) {
          resolve(candidate);
          return;
        }

        const scaleSteps = [1, 0.85, 0.7, 0.55, 0.4];
        const qualitySteps = [0.68, 0.56, 0.45, 0.35];

        for (const scale of scaleSteps) {
          const scaledW = Math.max(1, Math.round(width * scale));
          const scaledH = Math.max(1, Math.round(height * scale));
          for (const q of qualitySteps) {
            if (scale === 1 && q >= quality) continue;
            const attempt = renderJpeg(scaledW, scaledH, q);
            const attemptBytes = getValidatedRasterDataUrlBytes(attempt);
            if (attemptBytes !== null && attemptBytes <= MAX_PROOF_PHOTO_BYTES) {
              resolve(attempt);
              return;
            }
          }
        }

        reject(
          new Error(
            'Image exceeds the 500 KB maximum size after compression. Please upload a smaller JPEG, PNG, or WebP photo.'
          )
        );
      };
      img.src = dataUrl;
    };
    reader.readAsDataURL(file);
  });
};

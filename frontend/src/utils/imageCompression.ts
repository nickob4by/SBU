import { compressImageFile as compressLegacy } from './imageCompressionLegacy';

const ALLOWED_RASTER_MIME_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
]);

const MAX_PROOF_PHOTO_BYTES = 500 * 1024;
const TOO_LARGE_ERROR =
  'Image exceeds the 500 KB maximum size after compression. Please upload a smaller JPEG, PNG, or WebP photo.';

type WasmImgModule = typeof import('../wasm-pkg/wasm_img_core/wasm_img_core');

let _wasmPromise: Promise<WasmImgModule | null> | null = null;

async function getWasm(): Promise<WasmImgModule | null> {
  if (!_wasmPromise) {
    _wasmPromise = (async () => {
      try {
        const mod = await import('../wasm-pkg/wasm_img_core/wasm_img_core');
        await mod.default();
        return mod;
      } catch (err) {
        console.warn('[Wasm] Failed to initialize wasm-img-core, falling back to Canvas:', err);
        return null;
      }
    })();
  }
  return _wasmPromise;
}

function detectOutputMime(bytes: Uint8Array): string {
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return 'image/jpeg';
  }
  if (
    bytes.length >= 8 &&
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47
  ) {
    return 'image/png';
  }
  if (
    bytes.length >= 12 &&
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    return 'image/webp';
  }
  return 'image/jpeg';
}

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('Failed to encode compressed image as data URL.'));
      }
    };
    reader.onerror = () => reject(new Error('Failed to read compressed image data.'));
    reader.readAsDataURL(blob);
  });
}

/**
 * Validates and compresses an uploaded raster image file (JPEG, PNG, WebP)
 * via the `wasm-img-core` WebAssembly module (falling back transparently to
 * HTML5 Canvas in `imageCompressionLegacy.ts` if Wasm cannot initialize) so
 * smartphone camera photos stay compact (<= 500 KB).
 */
export const compressImageFile = async (
  file: File,
  maxDimension = 1024,
  quality = 0.78
): Promise<string> => {
  if (!file || file.size <= 0) {
    throw new Error('Empty image file. Please upload a valid JPEG, PNG, or WebP photo.');
  }

  if (file.type === 'image/svg+xml' || !ALLOWED_RASTER_MIME_TYPES.has(file.type)) {
    throw new Error(
      'Unsupported image format. Only JPEG, PNG, and WebP raster photos are allowed.'
    );
  }

  const wasm = await getWasm();
  if (!wasm) {
    return compressLegacy(file, maxDimension, quality);
  }

  try {
    const inputBytes = new Uint8Array(await file.arrayBuffer());
    const qualityU8 = Math.round(Math.min(0.95, Math.max(0.1, quality)) * 100);
    const compressed = wasm.compress_proof_photo(inputBytes, maxDimension, qualityU8);

    if (compressed.byteLength <= 0 || compressed.byteLength > MAX_PROOF_PHOTO_BYTES) {
      throw new Error(TOO_LARGE_ERROR);
    }

    const mime = detectOutputMime(compressed);
    const copy = new Uint8Array(compressed.byteLength);
    copy.set(compressed);
    const blob = new Blob([copy], { type: mime });
    return await blobToDataUrl(blob);
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    if (message.includes('500 KB')) {
      throw new Error(TOO_LARGE_ERROR);
    }
    return compressLegacy(file, maxDimension, quality);
  }
};

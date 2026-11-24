use image::codecs::jpeg::JpegEncoder;
use image::imageops::FilterType;
use image::{DynamicImage, ExtendedColorType, ImageDecoder, ImageFormat, ImageReader, RgbImage};
use std::io::Cursor;
use wasm_bindgen::prelude::*;

pub const MAX_PROOF_PHOTO_BYTES: usize = 500 * 1024;
const MAX_DECODE_DIMENSION: u32 = 16_384;
const MAX_DECODE_PIXELS: u64 = 100_000_000;

const ERR_EMPTY_FILE: &str =
    "Empty image file. Please upload a valid JPEG, PNG, or WebP photo.";
const ERR_UNSUPPORTED_FORMAT: &str =
    "Unsupported image format. Only JPEG, PNG, and WebP raster photos are allowed.";
const ERR_INVALID_IMAGE: &str =
    "Invalid or corrupted image file. Please upload a valid JPEG, PNG, or WebP photo.";
const ERR_TOO_LARGE: &str =
    "Image exceeds the 500 KB maximum size after compression. Please upload a smaller JPEG, PNG, or WebP photo.";

/// Detect whether raw bytes match JPEG, PNG, or WebP magic bytes.
fn detect_allowed_format(bytes: &[u8]) -> Option<ImageFormat> {
    if bytes.len() >= 3 && bytes[0] == 0xFF && bytes[1] == 0xD8 && bytes[2] == 0xFF {
        return Some(ImageFormat::Jpeg);
    }
    if bytes.len() >= 8
        && bytes[0..8] == [0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A]
    {
        return Some(ImageFormat::Png);
    }
    if bytes.len() >= 12 && &bytes[0..4] == b"RIFF" && &bytes[8..12] == b"WEBP" {
        return Some(ImageFormat::WebP);
    }
    None
}

/// Extract EXIF Orientation tag (1..=8) from a JPEG APP1 segment if present,
/// so smartphone camera photos retain proper upright orientation after re-encoding.
fn read_jpeg_exif_orientation(bytes: &[u8]) -> u16 {
    if bytes.len() < 4 || bytes[0] != 0xFF || bytes[1] != 0xD8 {
        return 1;
    }
    let mut pos = 2;
    while pos + 4 <= bytes.len() {
        if bytes[pos] != 0xFF {
            break;
        }
        let marker = bytes[pos + 1];
        pos += 2;
        // Start of Scan or EOI -> stop scanning headers
        if marker == 0xDA || marker == 0xD9 {
            break;
        }
        // Standalone markers without length
        if marker == 0x00 || marker == 0x01 || (0xD0..=0xD8).contains(&marker) {
            continue;
        }
        if pos + 2 > bytes.len() {
            break;
        }
        let seg_len = u16::from_be_bytes([bytes[pos], bytes[pos + 1]]) as usize;
        if seg_len < 2 || pos + seg_len > bytes.len() {
            break;
        }
        if marker == 0xE1 && seg_len >= 16 {
            let seg = &bytes[pos + 2..pos + seg_len];
            if seg.starts_with(b"Exif\0\0") {
                if let Some(orient) = parse_tiff_orientation(&seg[6..]) {
                    return orient;
                }
            }
        }
        pos += seg_len;
    }
    1
}

fn parse_tiff_orientation(tiff: &[u8]) -> Option<u16> {
    if tiff.len() < 8 {
        return None;
    }
    let little_endian = match &tiff[0..2] {
        b"II" => true,
        b"MM" => false,
        _ => return None,
    };
    let read_u16 = |off: usize| -> Option<u16> {
        let slice = tiff.get(off..off + 2)?;
        Some(if little_endian {
            u16::from_le_bytes([slice[0], slice[1]])
        } else {
            u16::from_be_bytes([slice[0], slice[1]])
        })
    };
    let read_u32 = |off: usize| -> Option<u32> {
        let slice = tiff.get(off..off + 4)?;
        Some(if little_endian {
            u32::from_le_bytes([slice[0], slice[1], slice[2], slice[3]])
        } else {
            u32::from_be_bytes([slice[0], slice[1], slice[2], slice[3]])
        })
    };

    if read_u16(2)? != 42 {
        return None;
    }
    let ifd_offset = read_u32(4)? as usize;
    let entry_count = read_u16(ifd_offset)? as usize;
    let entries_start = ifd_offset + 2;

    for i in 0..entry_count.min(128) {
        let off = entries_start + i * 12;
        let tag = read_u16(off)?;
        if tag == 0x0112 {
            // Orientation tag (SHORT, count 1)
            let field_type = read_u16(off + 2)?;
            if field_type == 3 {
                return read_u16(off + 8);
            }
        }
    }
    None
}

fn apply_exif_orientation(img: DynamicImage, orientation: u16) -> DynamicImage {
    match orientation {
        2 => img.fliph(),
        3 => img.rotate180(),
        4 => img.flipv(),
        5 => img.rotate90().fliph(),
        6 => img.rotate90(),
        7 => img.rotate270().fliph(),
        8 => img.rotate270(),
        _ => img,
    }
}

/// Flatten any alpha channel onto solid `#FFFFFF` (matching HTML5 Canvas white fill)
/// so transparent PNG/WebP photos do not render black regions when encoded as JPEG.
fn flatten_to_rgb_white(img: DynamicImage) -> RgbImage {
    if !img.color().has_alpha() {
        return img.to_rgb8();
    }
    let rgba = img.to_rgba8();
    let (w, h) = rgba.dimensions();
    let mut rgb = RgbImage::new(w, h);
    for (src, dst) in rgba.pixels().zip(rgb.pixels_mut()) {
        let [r, g, b, a] = src.0;
        if a == 255 {
            *dst = image::Rgb([r, g, b]);
        } else if a == 0 {
            *dst = image::Rgb([255, 255, 255]);
        } else {
            let alpha = a as u16;
            let inv = 255 - alpha;
            let rr = ((r as u16 * alpha + 255 * inv + 127) / 255) as u8;
            let gg = ((g as u16 * alpha + 255 * inv + 127) / 255) as u8;
            let bb = ((b as u16 * alpha + 255 * inv + 127) / 255) as u8;
            *dst = image::Rgb([rr, gg, bb]);
        }
    }
    rgb
}

fn encode_jpeg_rgb(rgb: &RgbImage, quality: u8) -> Result<Vec<u8>, String> {
    let mut out = Vec::with_capacity(64 * 1024);
    let mut encoder = JpegEncoder::new_with_quality(&mut out, quality.clamp(10, 95));
    encoder
        .encode(
            rgb.as_raw(),
            rgb.width(),
            rgb.height(),
            ExtendedColorType::Rgb8,
        )
        .map_err(|_| ERR_INVALID_IMAGE.to_string())?;
    Ok(out)
}

pub fn compress_proof_photo_core(
    input_bytes: &[u8],
    max_dimension: u32,
    initial_quality: u8,
) -> Result<Vec<u8>, String> {
    if input_bytes.is_empty() {
        return Err(ERR_EMPTY_FILE.to_string());
    }

    let format =
        detect_allowed_format(input_bytes).ok_or_else(|| ERR_UNSUPPORTED_FORMAT.to_string())?;

    let mut reader = ImageReader::new(Cursor::new(input_bytes));
    reader.set_format(format);
    let decoder = reader
        .into_decoder()
        .map_err(|_| ERR_INVALID_IMAGE.to_string())?;

    let (src_w, src_h) = decoder.dimensions();
    if src_w == 0 || src_h == 0 || src_w > MAX_DECODE_DIMENSION || src_h > MAX_DECODE_DIMENSION {
        return Err(ERR_INVALID_IMAGE.to_string());
    }
    if (src_w as u64) * (src_h as u64) > MAX_DECODE_PIXELS {
        return Err(ERR_INVALID_IMAGE.to_string());
    }

    let mut img = DynamicImage::from_decoder(decoder).map_err(|_| ERR_INVALID_IMAGE.to_string())?;
    let orientation = if format == ImageFormat::Jpeg {
        read_jpeg_exif_orientation(input_bytes)
    } else {
        1
    };
    if orientation != 1 {
        img = apply_exif_orientation(img, orientation);
    }

    let max_dim = max_dimension.max(1);
    let q_init = initial_quality.clamp(10, 95);
    let (eff_w, eff_h) = (img.width(), img.height());

    let rgb_full = flatten_to_rgb_white(img);

    // If dimensions are already within bounds and raw input is <= 500 KB,
    // keep the smaller of original bytes (when upright) vs initial JPEG re-encode.
    if eff_w <= max_dim && eff_h <= max_dim {
        let initial_jpeg = encode_jpeg_rgb(&rgb_full, q_init)?;
        if orientation == 1
            && input_bytes.len() <= MAX_PROOF_PHOTO_BYTES
            && input_bytes.len() <= initial_jpeg.len()
        {
            return Ok(input_bytes.to_vec());
        }
        if initial_jpeg.len() <= MAX_PROOF_PHOTO_BYTES {
            return Ok(initial_jpeg);
        }
    }

    // Proportional downscale to fit within max_dim x max_dim
    let base_rgb = if eff_w > max_dim || eff_h > max_dim {
        let (target_w, target_h) = if eff_w >= eff_h {
            let th = ((eff_h as u64 * max_dim as u64 + (eff_w as u64 / 2)) / eff_w as u64).max(1) as u32;
            (max_dim, th)
        } else {
            let tw = ((eff_w as u64 * max_dim as u64 + (eff_h as u64 / 2)) / eff_h as u64).max(1) as u32;
            (tw, max_dim)
        };
        image::imageops::resize(&rgb_full, target_w, target_h, FilterType::Triangle)
    } else {
        rgb_full
    };

    // First try initial quality at target dimensions
    let initial_resized = encode_jpeg_rgb(&base_rgb, q_init)?;
    if initial_resized.len() <= MAX_PROOF_PHOTO_BYTES {
        return Ok(initial_resized);
    }

    // Step down scale & JPEG quality matching legacy bounds until <= 500 KB
    const SCALE_STEPS: [f32; 5] = [1.0, 0.85, 0.7, 0.55, 0.4];
    const QUALITY_STEPS: [u8; 4] = [68, 56, 45, 35];

    for (s_idx, &scale) in SCALE_STEPS.iter().enumerate() {
        let scaled_img;
        let target_ref: &RgbImage = if s_idx == 0 {
            &base_rgb
        } else {
            let sw = ((base_rgb.width() as f32) * scale).round().max(1.0) as u32;
            let sh = ((base_rgb.height() as f32) * scale).round().max(1.0) as u32;
            scaled_img = image::imageops::resize(&base_rgb, sw, sh, FilterType::Triangle);
            &scaled_img
        };

        for &q in &QUALITY_STEPS {
            if s_idx == 0 && q >= q_init {
                continue;
            }
            let attempt = encode_jpeg_rgb(target_ref, q)?;
            if attempt.len() <= MAX_PROOF_PHOTO_BYTES {
                return Ok(attempt);
            }
        }
    }

    Err(ERR_TOO_LARGE.to_string())
}

#[wasm_bindgen]
pub fn compress_proof_photo(
    input_bytes: &[u8],
    max_dimension: u32,
    initial_quality: u8,
) -> Result<Vec<u8>, JsValue> {
    compress_proof_photo_core(input_bytes, max_dimension, initial_quality)
        .map_err(|msg| JsValue::from_str(&msg))
}

#[cfg(test)]
mod tests {
    use super::*;
    use image::{ImageEncoder, Rgba, RgbaImage};

    #[test]
    fn rejects_empty_input() {
        let err = compress_proof_photo_core(&[], 1024, 78).unwrap_err();
        assert_eq!(err, ERR_EMPTY_FILE);
    }

    #[test]
    fn rejects_svg_payload() {
        let svg = b"<svg xmlns=\"http://www.w3.org/2000/svg\"></svg>";
        let err = compress_proof_photo_core(svg, 1024, 78).unwrap_err();
        assert_eq!(err, ERR_UNSUPPORTED_FORMAT);
    }

    #[test]
    fn rejects_corrupted_jpeg_header() {
        let bad = [0xFF, 0xD8, 0xFF, 0xE0, 0x00, 0x01, 0x02];
        let err = compress_proof_photo_core(&bad, 1024, 78).unwrap_err();
        assert_eq!(err, ERR_INVALID_IMAGE);
    }

    #[test]
    fn compresses_large_noisy_png_under_500kb_and_resizes() {
        let w = 2400;
        let h = 1600;
        let mut img = RgbImage::new(w, h);
        for y in 0..h {
            for x in 0..w {
                let r = ((x * 13 + y * 7) % 256) as u8;
                let g = ((x * 5 + y * 19) % 256) as u8;
                let b = ((x * 11 + y * 3) % 256) as u8;
                img.put_pixel(x, y, image::Rgb([r, g, b]));
            }
        }
        let mut png_bytes = Vec::new();
        image::codecs::png::PngEncoder::new(&mut png_bytes)
            .write_image(img.as_raw(), w, h, ExtendedColorType::Rgb8)
            .unwrap();

        let out = compress_proof_photo_core(&png_bytes, 1024, 78).unwrap();
        assert!(out.len() <= MAX_PROOF_PHOTO_BYTES, "output {} > 500KB", out.len());
        assert_eq!(detect_allowed_format(&out), Some(ImageFormat::Jpeg));

        let decoded = image::load_from_memory(&out).unwrap();
        assert!(decoded.width() <= 1024 && decoded.height() <= 1024);
    }

    #[test]
    fn flattens_transparent_png_to_white() {
        let mut rgba = RgbaImage::new(64, 64);
        for pixel in rgba.pixels_mut() {
            *pixel = Rgba([0, 0, 0, 0]);
        }
        let mut png_bytes = Vec::new();
        image::codecs::png::PngEncoder::new(&mut png_bytes)
            .write_image(rgba.as_raw(), 64, 64, ExtendedColorType::Rgba8)
            .unwrap();

        // Force JPEG re-encode by using small max_dimension
        let out = compress_proof_photo_core(&png_bytes, 32, 78).unwrap();
        let decoded = image::load_from_memory(&out).unwrap().to_rgb8();
        let center = decoded.get_pixel(16, 16);
        assert!(
            center.0[0] > 245 && center.0[1] > 245 && center.0[2] > 245,
            "expected white background, got {:?}",
            center.0
        );
    }
}

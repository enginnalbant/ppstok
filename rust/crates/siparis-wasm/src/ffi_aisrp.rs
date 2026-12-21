//! AISRP Rust/WASM vision, image-quality, Otsu threshold, and GTIN checksum kernels.
//! All `unsafe` blocks are strictly confined to documented C-ABI pointer/length boundaries.

use std::slice;

fn rgba_to_luma(rgba: &[u8], count: usize) -> Vec<u8> {
    let mut gray = vec![0u8; count];
    for (i, g) in gray.iter_mut().enumerate() {
        let p = i * 4;
        if p + 2 >= rgba.len() {
            break;
        }
        let y = (77 * u32::from(rgba[p])
            + 150 * u32::from(rgba[p + 1])
            + 29 * u32::from(rgba[p + 2])
            + 128)
            >> 8;
        *g = y.min(255) as u8;
    }
    gray
}

fn laplacian_variance(gray: &[u8], w: usize, h: usize) -> f64 {
    if w < 3 || h < 3 || gray.len() < w * h {
        return 0.0;
    }
    let (mut sum, mut sum_sq, mut n) = (0.0f64, 0.0f64, 0usize);
    for y in 1..(h - 1) {
        let row = y * w;
        for x in 1..(w - 1) {
            let i = row + x;
            let lap = 4.0 * f64::from(gray[i])
                - f64::from(gray[i - 1])
                - f64::from(gray[i + 1])
                - f64::from(gray[i - w])
                - f64::from(gray[i + w]);
            sum += lap;
            sum_sq += lap * lap;
            n += 1;
        }
    }
    if n == 0 {
        0.0
    } else {
        (sum_sq / n as f64 - (sum / n as f64).powi(2)).max(0.0)
    }
}

/// Computes `[sharpness_variance, mean_brightness, contrast_std, glare_ratio]` into `out_ptr`.
///
/// # Safety
/// `rgba_ptr` must have `width * height * 4` readable bytes; `out_ptr` 4 writable `f64`s.
#[no_mangle]
pub unsafe extern "C" fn wasm_analyze_image_quality(
    rgba_ptr: *const u8,
    width: usize,
    height: usize,
    out_ptr: *mut f64,
) -> u32 {
    if rgba_ptr.is_null() || out_ptr.is_null() || width == 0 || height == 0 {
        return 0;
    }
    let count = width.saturating_mul(height);
    let rgba = slice::from_raw_parts(rgba_ptr, count.saturating_mul(4));
    let out = slice::from_raw_parts_mut(out_ptr, 4);
    let gray = rgba_to_luma(rgba, count);
    let (mut sum, mut sum_sq, mut clipped) = (0.0f64, 0.0f64, 0usize);
    for &g in &gray {
        let gf = f64::from(g);
        sum += gf;
        sum_sq += gf * gf;
        if g >= 248 {
            clipped += 1;
        }
    }
    let nf = count as f64;
    let mean = sum / nf;
    let contrast = (sum_sq / nf - mean * mean).max(0.0).sqrt();
    let sharpness = laplacian_variance(&gray, width, height);
    out[0] = (sharpness * 100.0).round() / 100.0;
    out[1] = (mean * 100.0).round() / 100.0;
    out[2] = (contrast * 100.0).round() / 100.0;
    out[3] = ((clipped as f64 / nf) * 1000.0).round() / 1000.0;
    1
}

/// In-place RGBA enhancement: `mode = 0` contrast stretch, `mode = 1` adaptive integral threshold.
///
/// # Safety
/// `rgba_ptr` must point to `width * height * 4` writable bytes.
#[no_mangle]
pub unsafe extern "C" fn wasm_enhance_rgba_frame(
    rgba_ptr: *mut u8,
    width: usize,
    height: usize,
    mode: u32,
) -> u32 {
    if rgba_ptr.is_null() || width == 0 || height == 0 {
        return 0;
    }
    let count = width.saturating_mul(height);
    let rgba = slice::from_raw_parts_mut(rgba_ptr, count.saturating_mul(4));
    let gray = rgba_to_luma(rgba, count);
    if mode == 0 {
        let min_v = gray.iter().copied().min().unwrap_or(0);
        let max_v = gray.iter().copied().max().unwrap_or(255);
        let span = f64::from(max_v.saturating_sub(min_v).max(1));
        for (i, &g) in gray.iter().enumerate() {
            let v = (((f64::from(g.saturating_sub(min_v)) / span) * 255.0).round())
                .clamp(0.0, 255.0) as u8;
            let p = i * 4;
            rgba[p..p + 4].copy_from_slice(&[v, v, v, 255]);
        }
        return 1;
    }
    let stride = width + 1;
    let mut integral = vec![0u32; stride * (height + 1)];
    for y in 0..height {
        let mut row_sum = 0u32;
        for x in 0..width {
            row_sum += u32::from(gray[y * width + x]);
            integral[(y + 1) * stride + (x + 1)] = integral[y * stride + (x + 1)] + row_sum;
        }
    }
    let r = (width.min(height) / 16).clamp(3, 12);
    for y in 0..height {
        let (y1, y2) = (y.saturating_sub(r), (y + r).min(height - 1));
        for x in 0..width {
            let (x1, x2) = (x.saturating_sub(r), (x + r).min(width - 1));
            let area = ((x2 - x1 + 1) * (y2 - y1 + 1)) as u32;
            let sum = integral[(y2 + 1) * stride + (x2 + 1)]
                - integral[y1 * stride + (x2 + 1)]
                - integral[(y2 + 1) * stride + x1]
                + integral[y1 * stride + x1];
            let idx = y * width + x;
            let v = if u32::from(gray[idx]) * area * 100 < sum * 92 {
                0u8
            } else {
                255u8
            };
            let p = idx * 4;
            rgba[p..p + 4].copy_from_slice(&[v, v, v, 255]);
        }
    }
    1
}

/// Computes Otsu optimal binarization threshold `[0..=255]` from an RGBA buffer.
///
/// # Safety
/// `rgba_ptr` must point to `pixel_count * 4` readable bytes.
#[no_mangle]
pub unsafe extern "C" fn wasm_compute_otsu_threshold(
    rgba_ptr: *const u8,
    pixel_count: usize,
) -> u32 {
    if rgba_ptr.is_null() || pixel_count == 0 {
        return 128;
    }
    let rgba = slice::from_raw_parts(rgba_ptr, pixel_count.saturating_mul(4));
    let gray = rgba_to_luma(rgba, pixel_count);
    let mut hist = [0u32; 256];
    let mut sum_all = 0.0f64;
    for &g in &gray {
        hist[usize::from(g)] += 1;
        sum_all += f64::from(g);
    }
    let (total, mut w_b, mut sum_b, mut max_var, mut best_t) =
        (pixel_count as f64, 0.0, 0.0, -1.0, 128u32);
    for (t, &h) in hist.iter().enumerate() {
        w_b += f64::from(h);
        if w_b == 0.0 {
            continue;
        }
        let w_f = total - w_b;
        if w_f == 0.0 {
            break;
        }
        sum_b += (t as f64) * f64::from(h);
        let diff = (sum_b / w_b) - ((sum_all - sum_b) / w_f);
        let between = w_b * w_f * diff * diff;
        if between > max_var {
            max_var = between;
            best_t = t as u32;
        }
    }
    best_t
}

/// Validates GS1/GTIN check digit (EAN-8, UPC-A 12, EAN-13, ITF-14). Returns 1 if valid, 0 if invalid.
///
/// # Safety
/// `digits_ptr` must point to `len` readable ASCII bytes.
#[no_mangle]
pub unsafe extern "C" fn wasm_validate_gtin_checksum(digits_ptr: *const u8, len: usize) -> u32 {
    if digits_ptr.is_null() || !matches!(len, 8 | 12 | 13 | 14) {
        return 0;
    }
    let bytes = slice::from_raw_parts(digits_ptr, len);
    if !bytes.iter().all(|b| b.is_ascii_digit()) {
        return 0;
    }
    let sum: u32 = bytes[..len - 1]
        .iter()
        .rev()
        .enumerate()
        .map(|(idx, &b)| u32::from(b - b'0') * if idx % 2 == 0 { 3 } else { 1 })
        .sum();
    u32::from((10 - (sum % 10)) % 10 == u32::from(bytes[len - 1] - b'0'))
}

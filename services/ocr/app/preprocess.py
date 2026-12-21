from typing import Tuple

import numpy as np
from PIL import Image, ImageEnhance, ImageFilter, ImageOps


# Hitung ambang batas binerisasi Otsu murni pakai NumPy
def _otsu_threshold(gray: np.ndarray) -> float:
    """Computes Otsu's global binarization threshold in pure NumPy."""
    hist, _ = np.histogram(gray.ravel(), bins=256, range=(0, 256))
    hist = hist.astype(np.float64)
    total = hist.sum()
    if total <= 0:
        return 128.0

    prob = hist / total
    bins = np.arange(256, dtype=np.float64)
    omega = np.cumsum(prob)
    mu = np.cumsum(prob * bins)
    mu_total = mu[-1]

    denom = omega * (1.0 - omega)
    valid = denom > 1e-12
    sigma_b = np.zeros(256, dtype=np.float64)
    sigma_b[valid] = ((mu_total * omega[valid] - mu[valid]) ** 2) / denom[valid]
    return float(np.argmax(sigma_b))


# Ambil median warna pinggiran gambar buat fill warna latar saat rotasi
def _estimate_border_color(rgb: np.ndarray) -> Tuple[int, int, int]:
    """Median RGB of the outer image border for natural rotation fill."""
    h, w, _ = rgb.shape
    band_h = max(1, h // 20)
    band_w = max(1, w // 20)
    samples = np.concatenate(
        [
            rgb[:band_h, :, :].reshape(-1, 3),
            rgb[-band_h:, :, :].reshape(-1, 3),
            rgb[:, :band_w, :].reshape(-1, 3),
            rgb[:, -band_w:, :].reshape(-1, 3),
        ],
        axis=0,
    )
    med = np.median(samples, axis=0)
    return int(med[0]), int(med[1]), int(med[2])


# Deteksi area kertas struk terang di atas meja/latar lebih gelap
def _detect_paper_mask(gray: np.ndarray) -> Tuple[np.ndarray, bool]:
    """
    Detects a bright receipt sheet resting on a darker background (desk/table).
    Returns (boolean_mask, is_distinct_paper).
    """
    h, w = gray.shape
    band_h = max(1, h // 16)
    band_w = max(1, w // 16)
    border_vals = np.concatenate(
        [
            gray[:band_h, :].ravel(),
            gray[-band_h:, :].ravel(),
            gray[:, :band_w].ravel(),
            gray[:, -band_w:].ravel(),
        ]
    )
    border_median = float(np.median(border_vals))
    thresh = _otsu_threshold(gray)

    # Require threshold meaningfully above border so white/scanned receipts aren't mis-masked.
    mask = gray >= max(thresh, border_median + 22.0)
    coverage = float(mask.mean())
    if coverage < 0.08 or coverage > 0.88:
        return mask, False

    paper_mean = float(gray[mask].mean())
    if paper_mean - border_median < 25.0:
        return mask, False

    return mask, True


# Hitung sudut kemiringan kertas struk pakai PCA pada siluet kertas
def _estimate_paper_pca_angle(mask: np.ndarray) -> Tuple[float, bool]:
    """
    Uses PCA on the bright receipt pixel coordinates to estimate the tilt angle
    (degrees CCW from upright vertical, in [-90, 90]).
    Only fires when the receipt silhouette is clearly elongated.
    """
    ys, xs = np.nonzero(mask)
    if xs.size < 200:
        return 0.0, False

    coords = np.column_stack((xs.astype(np.float64), ys.astype(np.float64)))
    coords -= coords.mean(axis=0, keepdims=True)
    cov = np.cov(coords, rowvar=False)
    eigvals, eigvecs = np.linalg.eigh(cov)
    # eigh returns eigenvalues in ascending order; index 1 is major axis.
    minor_val = max(float(eigvals[0]), 1e-6)
    major_val = float(eigvals[1])
    if major_val / minor_val < 1.35:
        return 0.0, False

    vx, vy = float(eigvecs[0, 1]), float(eigvecs[1, 1])
    # Canonicalize direction to point downward (vy >= 0) so angle lies in [-90, +90].
    if vy < 0:
        vx, vy = -vx, -vy
    angle_deg = float(np.degrees(np.arctan2(vx, vy)))
    return angle_deg, True


# Ekstrak piksel tinta teks gelap tahan bayangan & pencahayaan tak rata
def _extract_ink_mask(gray_img: Image.Image) -> Image.Image:
    """
    Extracts dark text ink pixels using illumination-invariant local background subtraction
    (resilient to shadows and uneven lighting across a photographed receipt).
    """
    blurred = gray_img.filter(ImageFilter.BoxBlur(radius=9))
    g_arr = np.asarray(gray_img, dtype=np.float32)
    b_arr = np.asarray(blurred, dtype=np.float32)
    diff = b_arr - g_arr
    # Keep dark strokes at least 14 intensity levels darker than their local paper neighborhood.
    ink = (diff > 14.0).astype(np.uint8) * 255
    return Image.fromarray(ink, mode="L")


# Hitung varians proyeksi horizontal baris teks buat ukur kelurusan sudut
def _projection_score(ink_img: Image.Image, angle_deg: float) -> float:
    """
    Computes horizontal projection variance of text ink after rotating by `angle_deg` CCW.
    Sharp text lines align horizontally -> maximum row-sum variance.
    """
    rotated = (
        ink_img
        if abs(angle_deg) < 1e-6
        else ink_img.rotate(
            angle_deg,
            resample=Image.Resampling.BILINEAR,
            expand=True,
            fillcolor=0,
        )
    )
    arr = np.asarray(rotated, dtype=np.float32) / 255.0
    row_sums = arr.sum(axis=1)
    # Focus on rows that actually contain ink so empty rotation padding doesn't skew variance.
    active = row_sums[row_sums > 1.0]
    if active.size < 10:
        return 0.0
    return float(np.var(active))


# Cari sudut deskew teks terbaik 2 tahap (kasar 2° lalu halus 0.5°)
def _find_best_text_deskew_angle(
    rgb_img: Image.Image,
    max_angle: float = 30.0,
) -> float:
    """
    Two-stage coarse-to-fine search for the CCW rotation angle that makes
    receipt text lines perfectly horizontal.
    """
    work = rgb_img.convert("L")
    work.thumbnail((420, 420), Image.Resampling.BILINEAR)
    ink = _extract_ink_mask(work)

    # Ignore nearly-blank masks to avoid random rotation.
    if float(np.asarray(ink).mean()) < 1.0:
        return 0.0

    base_score = _projection_score(ink, 0.0)
    if base_score <= 0.0:
        return 0.0

    # Stage 1: coarse 2-degree grid
    coarse_angles = np.arange(-max_angle, max_angle + 0.1, 2.0)
    best_angle = 0.0
    best_score = base_score
    for ang in coarse_angles:
        sc = _projection_score(ink, float(ang))
        if sc > best_score:
            best_score = sc
            best_angle = float(ang)

    # Stage 2: fine 0.5-degree refinement around coarse winner
    fine_angles = np.arange(best_angle - 2.0, best_angle + 2.01, 0.5)
    for ang in fine_angles:
        sc = _projection_score(ink, float(ang))
        if sc > best_score:
            best_score = sc
            best_angle = float(ang)

    # Only rotate when angle is meaningful and variance clearly improves over 0 deg.
    if abs(best_angle) < 1.0 or best_score < base_score * 1.06:
        return 0.0
    return best_angle


# Potong latar meja gelap di sekitar struk dengan padding aman 4%
def _crop_to_receipt_paper(rgb_img: Image.Image) -> Image.Image:
    """
    Trims excess dark table/desk background around a bright receipt paper sheet
    while keeping generous 4% padding so no text edge is ever clipped.
    """
    work = rgb_img.convert("L")
    orig_w, orig_h = rgb_img.size
    work.thumbnail((480, 480), Image.Resampling.BILINEAR)
    gray = np.asarray(work, dtype=np.float32)

    mask, distinct = _detect_paper_mask(gray)
    if not distinct:
        return rgb_img

    # Require rows/cols with at least 8% bright coverage to suppress isolated desk reflections.
    row_has_paper = mask.mean(axis=1) > 0.08
    col_has_paper = mask.mean(axis=0) > 0.08
    ys = np.nonzero(row_has_paper)[0]
    xs = np.nonzero(col_has_paper)[0]
    if ys.size < 10 or xs.size < 10:
        return rgb_img

    w_work, h_work = work.size
    scale_x = orig_w / float(w_work)
    scale_y = orig_h / float(h_work)

    x0 = int(xs[0] * scale_x)
    x1 = int((xs[-1] + 1) * scale_x)
    y0 = int(ys[0] * scale_y)
    y1 = int((ys[-1] + 1) * scale_y)

    crop_w = x1 - x0
    crop_h = y1 - y0
    # Sanity guard: never crop down to a tiny sliver.
    if crop_w < orig_w * 0.2 or crop_h < orig_h * 0.2:
        return rgb_img

    pad_x = int(crop_w * 0.04)
    pad_y = int(crop_h * 0.04)
    left = max(0, x0 - pad_x)
    top = max(0, y0 - pad_y)
    right = min(orig_w, x1 + pad_x)
    bottom = min(orig_h, y1 + pad_y)

    # Skip crop if it barely trims anything (< 8% area reduction).
    if (right - left) * (bottom - top) > orig_w * orig_h * 0.92:
        return rgb_img

    return rgb_img.crop((left, top, right, bottom))


# Pipeline lengkap praproses foto struk (EXIF, deskew, crop, kontras, resize)
def preprocess_receipt_image(
    image: Image.Image,
    max_dim: int = 1280,
) -> Tuple[Image.Image, float]:
    """
    Prepares a photographed receipt for Donut CORD-v2:
      1. Applies smartphone EXIF orientation metadata cleanly.
      2. Estimates & corrects tilt (PCA paper alignment for tilted/angled desk photos
         + illumination-invariant text-line projection deskew).
      3. Crops excess dark table margins around the straightened receipt.
      4. Gently enhances contrast & sharpness and resizes within `max_dim`.

    Returns (processed_rgb_image, total_ccw_rotation_applied_degrees).
    """
    # 1. Respect camera EXIF orientation (fixes sideways smartphone photos).
    img = ImageOps.exif_transpose(image).convert("RGB")
    total_rotation = 0.0

    # Keep working memory bounded before rotation on huge 12MP phone photos.
    if max(img.size) > 2000:
        img.thumbnail((2000, 2000), Image.Resampling.LANCZOS)

    # 2a. Coarse paper-silhouette alignment when receipt sits angled on a darker table.
    small_gray_img = img.convert("L")
    small_gray_img.thumbnail((480, 480), Image.Resampling.BILINEAR)
    small_gray = np.asarray(small_gray_img, dtype=np.float32)
    paper_mask, distinct_paper = _detect_paper_mask(small_gray)

    if distinct_paper:
        pca_angle, valid_pca = _estimate_paper_pca_angle(paper_mask)
        # Apply coarse alignment when paper is visibly tilted (>= 2 deg).
        if valid_pca and abs(pca_angle) >= 2.0:
            # PIL rotates CCW; an upright receipt tilted CCW by +pca_angle needs -pca_angle to straighten.
            fill = _estimate_border_color(np.asarray(img))
            img = img.rotate(
                -pca_angle,
                resample=Image.Resampling.BICUBIC,
                expand=True,
                fillcolor=fill,
            )
            total_rotation += -pca_angle

    # 2b. Crop away dark table background before fine text deskew for cleaner text lines.
    img = _crop_to_receipt_paper(img)

    # 2c. Fine text-line projection deskew (narrow window if PCA aligned, wide if full-frame photo).
    fine_window = 12.0 if abs(total_rotation) >= 2.0 else 35.0
    fine_angle = _find_best_text_deskew_angle(img, max_angle=fine_window)
    if abs(fine_angle) >= 1.0:
        fill = _estimate_border_color(np.asarray(img))
        img = img.rotate(
            fine_angle,
            resample=Image.Resampling.BICUBIC,
            expand=True,
            fillcolor=fill,
        )
        total_rotation += fine_angle
        # Trim any newly straightened outer dark margin after fine rotation.
        img = _crop_to_receipt_paper(img)

    # 3. Gentle contrast & sharpness boost for faded thermal receipt paper.
    img = ImageOps.autocontrast(img, cutoff=1)
    img = ImageEnhance.Sharpness(img).enhance(1.15)

    # 4. Fit within Donut's bounded CPU/RAM dimension limit.
    img.thumbnail((max_dim, max_dim), Image.Resampling.LANCZOS)
    return img, round(total_rotation, 2)

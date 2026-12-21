// Batas maksimal ukuran dan tipe foto struk yang didukung
const MAX_RECEIPT_BYTES = 2 * 1024 * 1024;
const TARGET_COMPRESSED_BYTES = Math.floor(1.85 * 1024 * 1024);
const SUPPORTED_IMAGE_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
]);

// Muat URL gambar ke elemen Image HTML
function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('Gagal memproses foto nota.'));
    el.src = src;
  });
}

// Konversi gambar di canvas menjadi Blob siap upload
function canvasToBlob(
  canvas: HTMLCanvasElement,
  type: string,
  quality: number,
): Promise<Blob | null> {
  return new Promise((resolve) => canvas.toBlob(resolve, type, quality));
}

// Kompresi foto struk di browser sebelum diupload
/**
 * Prepares a receipt photo from mobile camera or gallery so it is always a
 * backend-compatible image (JPEG/PNG/WEBP) within the 2MB upload limit.
 * High-res smartphone camera captures (often 4-12MB) are cleanly downscaled
 * to at most 1600px on the longest edge and compressed as JPEG.
 */
export async function prepareReceiptImageFile(file: File): Promise<File> {
  if (
    SUPPORTED_IMAGE_TYPES.has(file.type.toLowerCase()) &&
    file.size <= MAX_RECEIPT_BYTES
  ) {
    return file;
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await loadImageElement(objectUrl);
    const baseName = file.name.replace(/\.[^.]+$/, '') || 'nota';

    const maxDims = [1600, 1280, 1024];
    const qualities = [0.88, 0.78, 0.66];

    for (const maxDim of maxDims) {
      const scale = Math.min(
        1,
        maxDim / Math.max(img.naturalWidth || 1, img.naturalHeight || 1),
      );
      const outW = Math.max(1, Math.round(img.naturalWidth * scale));
      const outH = Math.max(1, Math.round(img.naturalHeight * scale));

      const canvas = document.createElement('canvas');
      canvas.width = outW;
      canvas.height = outH;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        break;
      }
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, outW, outH);
      ctx.drawImage(img, 0, 0, outW, outH);

      for (const quality of qualities) {
        const blob = await canvasToBlob(canvas, 'image/jpeg', quality);
        if (blob && blob.size <= TARGET_COMPRESSED_BYTES) {
          return new File([blob], `${baseName}.jpg`, { type: 'image/jpeg' });
        }
      }
    }

    throw new Error('Ukuran foto terlalu besar. Coba ambil ulang foto nota lebih dekat.');
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

// Putar dan luruskan foto struk lewat canvas sebelum dikirim OCR
/**
 * Renders a rotated copy of the receipt photo onto an offscreen canvas so the
 * straightened JPEG (<2MB) is uploaded directly to OCR.
 */
export async function renderRotatedReceiptFile(
  file: File,
  degreesCW: number,
): Promise<File> {
  const normalized = ((degreesCW % 360) + 360) % 360;
  if (normalized === 0) {
    return file;
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await loadImageElement(objectUrl);

    const maxInputDim = 1600;
    const scale = Math.min(
      1,
      maxInputDim / Math.max(img.naturalWidth || 1, img.naturalHeight || 1),
    );
    const srcW = Math.max(1, Math.round(img.naturalWidth * scale));
    const srcH = Math.max(1, Math.round(img.naturalHeight * scale));

    const rad = (degreesCW * Math.PI) / 180;
    const absCos = Math.abs(Math.cos(rad));
    const absSin = Math.abs(Math.sin(rad));
    const outW = Math.max(1, Math.round(srcW * absCos + srcH * absSin));
    const outH = Math.max(1, Math.round(srcW * absSin + srcH * absCos));

    const canvas = document.createElement('canvas');
    canvas.width = outW;
    canvas.height = outH;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      return file;
    }

    ctx.fillStyle = '#FAF9F6';
    ctx.fillRect(0, 0, outW, outH);
    ctx.translate(outW / 2, outH / 2);
    ctx.rotate(rad);
    ctx.drawImage(img, -srcW / 2, -srcH / 2, srcW, srcH);

    const blob = await canvasToBlob(canvas, 'image/jpeg', 0.9);
    if (!blob) {
      return file;
    }

    const baseName = file.name.replace(/\.[^.]+$/, '') || 'receipt';
    return new File([blob], `${baseName}-straight.jpg`, {
      type: 'image/jpeg',
    });
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

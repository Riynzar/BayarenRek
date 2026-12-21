'use client';

import { useMutation } from '@tanstack/react-query';
import { motion, useReducedMotion } from 'framer-motion';
import {
  RotateCcw,
  RotateCw,
  ScanLine,
  Sparkles,
  Upload,
  X,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { OyenMascot } from '@/components/mascot/oyen-mascot';
import { ApiError, apiFetch } from '@/lib/api';

export interface ScannedReceiptOutput {
  items: Array<{ name: string; quantity: number; price: number }>;
  totalAmount: number;
}

/**
 * Renders a rotated copy of the receipt photo onto an offscreen canvas so the
 * straightened JPEG (<2MB) is uploaded directly to OCR.
 */
async function renderRotatedReceiptFile(
  file: File,
  degreesCW: number,
): Promise<File> {
  const normalized = ((degreesCW % 360) + 360) % 360;
  if (normalized === 0) {
    return file;
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Gagal memproses rotasi gambar.'));
      el.src = objectUrl;
    });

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

    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, 'image/jpeg', 0.92),
    );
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

export function ReceiptScannerPanel({
  onScanned,
  onClose,
}: {
  onScanned: (result: ScannedReceiptOutput) => void;
  onClose: () => void;
}) {
  const reducedMotion = useReducedMotion();
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [quarterTurns, setQuarterTurns] = useState(0); // multiples of 90 deg CW
  const [fineTilt, setFineTilt] = useState(0); // -35..+35 deg CW
  const fileInputRef = useRef<HTMLInputElement>(null);

  const totalRotationDeg = quarterTurns * 90 + fineTilt;

  useEffect(() => {
    if (!selectedFile) {
      setPreviewUrl(null);
      return;
    }
    const url = URL.createObjectURL(selectedFile);
    setPreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [selectedFile]);

  const scanMutation = useMutation({
    mutationFn: async (file: File) => {
      const prepared = await renderRotatedReceiptFile(file, totalRotationDeg);
      const formData = new FormData();
      formData.append('receipt', prepared);
      return apiFetch<ScannedReceiptOutput>('/expenses/scan-receipt', {
        method: 'POST',
        body: formData,
      });
    },
    onSuccess: (res) => {
      if (res.items.length === 0) {
        toast.warning(
          'Item belum terbaca jelas. Coba luruskan posisi struk dengan tombol Putar/Luruskan lalu scan lagi, atau isi manual ya!',
        );
      } else {
        toast.success(
          `Struk kebaca, rek! Ditemukan ${res.items.length} item — silakan cek & sesuaikan dulu sebelum simpan.`,
        );
      }
      onScanned(res);
    },
    onError: (err) => {
      toast.error(
        err instanceof ApiError
          ? err.message
          : 'Gagal membaca struk. Coba foto ulang atau isi manual ya.',
      );
    },
  });

  const resetOrientation = () => {
    setQuarterTurns(0);
    setFineTilt(0);
  };

  return (
    <section className="brutal-card p-5 bg-white space-y-4">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-3">
          <OyenMascot
            mood={scanMutation.isPending ? 'scanner' : 'curious'}
            size={60}
            interactive={false}
          />
          <div>
            <h3 className="font-extrabold text-base text-ink">
              Scan Struk Otomatis (OCR)
            </h3>
            <p className="text-xs text-slate-600">
              Nota miring otomatis diluruskan, atau atur putarannya dulu biar makin akurat.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Tutup scanner struk"
          className="p-1.5 rounded-lg border-2 border-ink bg-white hover:bg-slate-100"
        >
          <X className="w-4 h-4" aria-hidden="true" />
        </button>
      </div>

      <div className="space-y-3">
        <label
          htmlFor="ocr-receipt-input"
          className="flex flex-col items-center justify-center gap-2 p-6 rounded-2xl border-2 border-dashed border-ink bg-canvas hover:bg-butter/20 cursor-pointer transition-colors"
        >
          <Upload className="w-6 h-6 text-ink" aria-hidden="true" />
          <span className="text-sm font-extrabold text-ink text-center break-all">
            {selectedFile ? selectedFile.name : 'Pilih Foto Struk (JPG, PNG, WEBP)'}
          </span>
          <span className="text-xs text-slate-500">
            Maksimal 2MB · Foto tegak &amp; jelas menghasilkan pembacaan terbaik
          </span>
        </label>
        <input
          ref={fileInputRef}
          id="ocr-receipt-input"
          type="file"
          accept="image/jpeg,image/png,image/webp"
          className="sr-only"
          onChange={(e) => {
            const file = e.target.files?.[0] ?? null;
            if (file && file.size > 2 * 1024 * 1024) {
              toast.error('Ukuran foto struk maksimal 2MB.');
              e.target.value = '';
              return;
            }
            setSelectedFile(file);
            resetOrientation();
          }}
        />

        {previewUrl ? (
          <div className="space-y-3">
            <div className="relative overflow-hidden rounded-2xl border-2 border-ink bg-slate-900/5 h-72 flex items-center justify-center p-3">
              <img
                src={previewUrl}
                alt="Pratinjau foto struk"
                style={{
                  transform: `rotate(${totalRotationDeg}deg) scale(${
                    Math.abs(totalRotationDeg % 180) === 90 ? 0.72 : fineTilt !== 0 ? 0.88 : 1
                  })`,
                }}
                className="max-h-64 max-w-full object-contain transition-transform duration-150"
              />

              {/* Scanning-line animation (automatically disabled when prefers-reduced-motion is active) */}
              {scanMutation.isPending ? (
                <div
                  className="absolute inset-0 bg-ink/20 flex items-center justify-center"
                  role="status"
                  aria-label="Sedang memindai struk"
                >
                  {!reducedMotion ? (
                    <motion.div
                      initial={{ y: '-100%' }}
                      animate={{ y: '100%' }}
                      transition={{
                        repeat: Infinity,
                        repeatType: 'reverse',
                        duration: 1.4,
                        ease: 'easeInOut',
                      }}
                      className="absolute inset-x-0 h-1.5 bg-lime shadow-[0_0_16px_4px_#A3E635] border-y border-ink"
                    />
                  ) : null}
                  <span className="brutal-badge bg-butter text-ink px-3 py-1 text-xs">
                    <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                    Oyen lagi meluruskan &amp; baca struk...
                  </span>
                </div>
              ) : null}
            </div>

            {/* Rotate & Straighten Controls */}
            <div className="p-3.5 rounded-xl border-2 border-ink bg-canvas space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-extrabold text-ink">
                  Atur Posisi Struk ({totalRotationDeg > 0 ? `+${totalRotationDeg}°` : `${totalRotationDeg}°`})
                </span>
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    disabled={scanMutation.isPending}
                    onClick={() => setQuarterTurns((q) => q - 1)}
                    aria-label="Putar kiri 90 derajat"
                    className="brutal-btn bg-white px-2.5 py-1 text-xs text-ink"
                  >
                    <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                    -90°
                  </button>
                  <button
                    type="button"
                    disabled={scanMutation.isPending}
                    onClick={() => setQuarterTurns((q) => q + 1)}
                    aria-label="Putar kanan 90 derajat"
                    className="brutal-btn bg-white px-2.5 py-1 text-xs text-ink"
                  >
                    <RotateCw className="w-3.5 h-3.5" aria-hidden="true" />
                    +90°
                  </button>
                  {totalRotationDeg !== 0 ? (
                    <button
                      type="button"
                      disabled={scanMutation.isPending}
                      onClick={resetOrientation}
                      className="brutal-btn bg-butter px-2.5 py-1 text-xs text-ink"
                    >
                      Reset
                    </button>
                  ) : null}
                </div>
              </div>

              <div className="flex items-center gap-3">
                <label
                  htmlFor="ocr-fine-tilt"
                  className="text-[11px] font-bold text-slate-600 shrink-0"
                >
                  Luruskan:
                </label>
                <input
                  id="ocr-fine-tilt"
                  type="range"
                  min={-35}
                  max={35}
                  step={1}
                  disabled={scanMutation.isPending}
                  value={fineTilt}
                  onChange={(e) => setFineTilt(Number(e.target.value))}
                  className="flex-1 accent-ink cursor-pointer"
                />
                <span className="text-[11px] font-extrabold text-ink w-10 text-right tabular-nums">
                  {fineTilt > 0 ? `+${fineTilt}°` : `${fineTilt}°`}
                </span>
              </div>
            </div>
          </div>
        ) : null}

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            disabled={!selectedFile || scanMutation.isPending}
            onClick={() => selectedFile && scanMutation.mutate(selectedFile)}
            className="brutal-btn bg-lime px-5 py-2.5 text-sm text-ink"
          >
            <ScanLine className="w-4 h-4" aria-hidden="true" />
            {scanMutation.isPending ? 'Memindai Struk...' : 'Mulai Scan Struk'}
          </button>
          {selectedFile ? (
            <button
              type="button"
              disabled={scanMutation.isPending}
              onClick={() => {
                setSelectedFile(null);
                resetOrientation();
                if (fileInputRef.current) {
                  fileInputRef.current.value = '';
                }
              }}
              className="brutal-btn bg-white hover:bg-rose-50 px-4 py-2.5 text-sm text-ink"
            >
              Hapus Foto
            </button>
          ) : null}
          <button
            type="button"
            onClick={onClose}
            className="brutal-btn bg-white px-4 py-2.5 text-sm text-ink"
          >
            Batal
          </button>
        </div>
      </div>
    </section>
  );
}

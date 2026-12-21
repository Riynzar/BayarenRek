'use client';

import { useMutation } from '@tanstack/react-query';
import { motion, useReducedMotion } from 'framer-motion';
import {
  Camera,
  RotateCcw,
  RotateCw,
  ScanLine,
  Sparkles,
  Upload,
  X,
} from '@/components/icons/pixel-icons';
import { useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { OyenMascot } from '@/components/mascot/oyen-mascot';
import { ApiError, apiFetch } from '@/lib/api';
import {
  prepareReceiptImageFile,
  renderRotatedReceiptFile,
} from '@/lib/receipt-image';

export interface ScannedReceiptOutput {
  items: Array<{ name: string; quantity: number; price: number }>;
  totalAmount: number;
}

// Panel upload, atur rotasi, dan scan struk otomatis (OCR)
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
  const [isPreparingPhoto, setIsPreparingPhoto] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const cameraInputRef = useRef<HTMLInputElement>(null);

  const totalRotationDeg = quarterTurns * 90 + fineTilt;

  // Buat dan bersihkan URL pratinjau foto struk terpilih
  useEffect(() => {
    if (!selectedFile) {
      setPreviewUrl(null);
      return;
    }
    const url = URL.createObjectURL(selectedFile);
    setPreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [selectedFile]);

  // Render rotasi foto lalu kirim ke endpoint OCR backend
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
          `Struk kebaca, rek! Ditemukan ${res.items.length} item, silakan cek & sesuaikan dulu sebelum simpan.`,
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

  // Kembalikan sudut putar dan kemiringan struk ke 0 derajat
  const resetOrientation = () => {
    setQuarterTurns(0);
    setFineTilt(0);
  };

  // Kompresi foto baru dari kamera/galeri lalu reset posisi
  const handleIncomingFile = async (
    rawFile: File | null,
    inputEl: HTMLInputElement,
  ) => {
    if (!rawFile) {
      setSelectedFile(null);
      resetOrientation();
      return;
    }
    setIsPreparingPhoto(true);
    try {
      const prepared = await prepareReceiptImageFile(rawFile);
      setSelectedFile(prepared);
      resetOrientation();
    } catch (err) {
      toast.error(
        err instanceof Error
          ? err.message
          : 'Foto nota gagal diproses. Coba ambil ulang ya.',
      );
      inputEl.value = '';
    } finally {
      setIsPreparingPhoto(false);
    }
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
        {/* Mobile-only direct rear camera & gallery picker */}
        <div className="md:hidden grid grid-cols-2 gap-2.5">
          <label
            htmlFor="ocr-receipt-camera-input"
            className="brutal-btn bg-butter text-ink py-3 px-3 text-xs cursor-pointer text-center"
          >
            <Camera className="w-5 h-5 shrink-0" aria-hidden="true" />
            <span>{isPreparingPhoto ? 'Memproses...' : 'Buka Kamera'}</span>
          </label>
          <label
            htmlFor="ocr-receipt-input"
            className="brutal-btn bg-white text-ink py-3 px-3 text-xs cursor-pointer text-center"
          >
            <Upload className="w-5 h-5 shrink-0" aria-hidden="true" />
            <span>Pilih Galeri</span>
          </label>
        </div>

        {/* Desktop upload dropzone */}
        <label
          htmlFor="ocr-receipt-input"
          className="hidden md:flex flex-col items-center justify-center gap-2 p-6 rounded-2xl border-2 border-dashed border-ink bg-canvas hover:bg-butter/20 cursor-pointer transition-colors"
        >
          <Upload className="w-9 h-9 text-ink" aria-hidden="true" />
          <span className="text-sm font-extrabold text-ink text-center break-all">
            {isPreparingPhoto
              ? 'Menyiapkan foto struk...'
              : selectedFile
                ? selectedFile.name
                : 'Pilih Foto Struk (JPG, PNG, WEBP)'}
          </span>
          <span className="text-xs text-slate-500">
            Foto otomatis dikompres jika lebih dari 2MB · Foto tegak &amp; jelas menghasilkan pembacaan terbaik
          </span>
        </label>

        {selectedFile ? (
          <p className="md:hidden text-xs font-bold text-slate-700 truncate">
            File siap scan: <span className="text-ink">{selectedFile.name}</span>
          </p>
        ) : (
          <p className="md:hidden text-[11px] text-slate-500">
            Foto dari kamera HP otomatis dikompres agar pas di bawah 2MB.
          </p>
        )}

        <input
          ref={cameraInputRef}
          id="ocr-receipt-camera-input"
          type="file"
          accept="image/*"
          capture="environment"
          className="sr-only"
          onChange={(e) =>
            void handleIncomingFile(e.target.files?.[0] ?? null, e.target)
          }
        />
        <input
          ref={fileInputRef}
          id="ocr-receipt-input"
          type="file"
          accept="image/jpeg,image/png,image/webp"
          className="sr-only"
          onChange={(e) =>
            void handleIncomingFile(e.target.files?.[0] ?? null, e.target)
          }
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
            disabled={!selectedFile || isPreparingPhoto || scanMutation.isPending}
            onClick={() => selectedFile && scanMutation.mutate(selectedFile)}
            className="brutal-btn bg-lime px-5 py-2.5 text-sm text-ink"
          >
            <ScanLine className="w-5 h-5" aria-hidden="true" />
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
                if (cameraInputRef.current) {
                  cameraInputRef.current.value = '';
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

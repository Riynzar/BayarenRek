'use client';

import { useMutation } from '@tanstack/react-query';
import { motion, useReducedMotion } from 'framer-motion';
import { ScanLine, Sparkles, Upload, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { ApiError, apiFetch } from '@/lib/api';

export interface ScannedReceiptOutput {
  items: Array<{ name: string; quantity: number; price: number }>;
  totalAmount: number;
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
    mutationFn: (file: File) => {
      const formData = new FormData();
      formData.append('receipt', file);
      return apiFetch<ScannedReceiptOutput>('/expenses/scan-receipt', {
        method: 'POST',
        body: formData,
      });
    },
    onSuccess: (res) => {
      toast.success(
        `Struk kebaca, rek! Ditemukan ${res.items.length} item — silakan cek & sesuaikan dulu sebelum simpan.`,
      );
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

  return (
    <section className="brutal-card p-5 bg-white space-y-4">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <div className="w-9 h-9 rounded-xl bg-butter border-2 border-ink flex items-center justify-center shadow-brutal-sm">
            <ScanLine className="w-5 h-5 text-ink" aria-hidden="true" />
          </div>
          <div>
            <h3 className="font-extrabold text-base text-ink">
              Scan Struk Otomatis (OCR)
            </h3>
            <p className="text-xs text-slate-600">
              Hasil scan langsung mengisi form item biar bisa kamu koreksi dulu.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Tutup scanner struk"
          className="p-1.5 rounded-lg border-2 border-ink bg-white"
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
          <span className="text-sm font-extrabold text-ink">
            {selectedFile ? selectedFile.name : 'Pilih Foto Struk (JPG, PNG, WEBP)'}
          </span>
          <span className="text-xs text-slate-500">Maksimal ukuran 2MB</span>
        </label>
        <input
          id="ocr-receipt-input"
          type="file"
          accept="image/jpeg,image/png,image/webp"
          className="sr-only"
          onChange={(e) => setSelectedFile(e.target.files?.[0] ?? null)}
        />

        {previewUrl ? (
          <div className="relative overflow-hidden rounded-2xl border-2 border-ink bg-slate-900/5 max-h-72 flex items-center justify-center">
            <img
              src={previewUrl}
              alt="Pratinjau foto struk"
              className="max-h-72 object-contain"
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
                  Lagi baca struk sek...
                </span>
              </div>
            ) : null}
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

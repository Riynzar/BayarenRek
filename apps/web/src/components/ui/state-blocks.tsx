'use client';

import { ChevronLeft, ChevronRight, RefreshCw } from '@/components/icons/pixel-icons';
import { ReactNode } from 'react';
import { OyenMascot, OyenMood } from '@/components/mascot/oyen-mascot';
import { PaginationMeta } from '@/lib/api';

// Kartu kerangka animasi (skeleton) saat data masih dimuat
export function LoadingCards({ count = 3 }: { count?: number }) {
  return (
    <div className="space-y-3" role="status" aria-label="Memuat data">
      {Array.from({ length: count }).map((_, idx) => (
        <div
          key={idx}
          className="brutal-card p-5 animate-pulse flex items-center justify-between gap-4"
        >
          <div className="space-y-2.5 flex-1">
            <div className="h-4 bg-slate-200 rounded-lg w-1/3" />
            <div className="h-3 bg-slate-200 rounded-lg w-2/3" />
          </div>
          <div className="h-8 w-24 bg-slate-200 rounded-xl" />
        </div>
      ))}
    </div>
  );
}

// Tampilan blok kosong beserta maskot Oyen saat belum ada data
export function EmptyState({
  title,
  description,
  action,
  icon,
  mascotMood = 'sleepy',
}: {
  title: string;
  description: string;
  action?: ReactNode;
  icon?: ReactNode;
  mascotMood?: OyenMood;
}) {
  return (
    <div className="brutal-card p-8 text-center flex flex-col items-center gap-3 bg-white">
      {icon ? (
        <div className="w-14 h-14 rounded-2xl bg-butter border-2 border-ink shadow-brutal-sm flex items-center justify-center [&>svg]:w-9 [&>svg]:h-9">
          {icon}
        </div>
      ) : (
        <OyenMascot mood={mascotMood} size={84} />
      )}
      <div className="space-y-1 max-w-md">
        <h3 className="font-extrabold text-lg text-ink">{title}</h3>
        <p className="text-sm text-slate-600">{description}</p>
      </div>
      {action ? <div className="pt-2">{action}</div> : null}
    </div>
  );
}

// Tampilan pesan galat beserta tombol coba lagi
export function ErrorState({
  message = 'Gagal memuat data. Coba lagi sebentar ya.',
  onRetry,
}: {
  message?: string;
  onRetry?: () => void;
}) {
  return (
    <div
      role="alert"
      className="brutal-card p-6 bg-rose-50 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4"
    >
      <div className="flex items-center gap-3">
        <OyenMascot mood="shocked" size={64} />
        <div>
          <h3 className="font-extrabold text-base text-ink">Ada kendala memuat data</h3>
          <p className="text-sm text-slate-700">{message}</p>
        </div>
      </div>
      {onRetry ? (
        <button
          type="button"
          onClick={onRetry}
          className="brutal-btn bg-white px-4 py-2 text-sm text-ink shrink-0"
        >
          <RefreshCw className="w-4 h-4" aria-hidden="true" />
          Coba Lagi
        </button>
      ) : null}
    </div>
  );
}

// Navigasi pindah halaman sebelumnya/berikutnya untuk daftar panjang
export function PaginationBar({
  meta,
  onPageChange,
}: {
  meta?: PaginationMeta;
  onPageChange: (page: number) => void;
}) {
  if (!meta || meta.totalPages <= 1) {
    return null;
  }

  return (
    <nav
      aria-label="Navigasi halaman"
      className="flex items-center justify-between gap-3 pt-2"
    >
      <p className="text-xs sm:text-sm font-medium text-slate-600">
        Halaman <span className="font-extrabold text-ink">{meta.page}</span> dari{' '}
        <span className="font-extrabold text-ink">{meta.totalPages}</span> ({meta.total}{' '}
        item)
      </p>
      <div className="flex items-center gap-2">
        <button
          type="button"
          disabled={!meta.hasPrevPage}
          onClick={() => onPageChange(meta.page - 1)}
          className="brutal-btn bg-white px-3 py-1.5 text-sm text-ink"
          aria-label="Halaman sebelumnya"
        >
          <ChevronLeft className="w-4 h-4" aria-hidden="true" />
          <span className="hidden sm:inline">Sebelumnya</span>
        </button>
        <button
          type="button"
          disabled={!meta.hasNextPage}
          onClick={() => onPageChange(meta.page + 1)}
          className="brutal-btn bg-white px-3 py-1.5 text-sm text-ink"
          aria-label="Halaman berikutnya"
        >
          <span className="hidden sm:inline">Berikutnya</span>
          <ChevronRight className="w-4 h-4" aria-hidden="true" />
        </button>
      </div>
    </nav>
  );
}

export type SemanticStatus =
  | 'LUNAS'
  | 'SETTLED'
  | 'CONFIRMED'
  | 'BELUM BAYAR'
  | 'OPEN'
  | 'REJECTED'
  | 'MENUNGGU KONFIRMASI'
  | 'PENDING_CONFIRMATION';

// Lencana warna status pembayaran (Lunas, Menunggu, Belum Bayar)
export function StatusBadge({ status }: { status: SemanticStatus }) {
  if (status === 'LUNAS' || status === 'SETTLED' || status === 'CONFIRMED') {
    const label = status === 'SETTLED' ? 'LUNAS' : status === 'CONFIRMED' ? 'LUNAS' : status;
    return <span className="brutal-badge bg-mint text-ink">{label}</span>;
  }

  if (status === 'MENUNGGU KONFIRMASI' || status === 'PENDING_CONFIRMATION') {
    return <span className="brutal-badge bg-amber text-ink">MENUNGGU KONFIRMASI</span>;
  }

  const label =
    status === 'OPEN' ? 'BELUM LUNAS' : status === 'REJECTED' ? 'DITOLAK' : 'BELUM BAYAR';
  return <span className="brutal-badge bg-coral text-ink">{label}</span>;
}

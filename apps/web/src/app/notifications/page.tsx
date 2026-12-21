'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Bell, Check, CheckCheck } from '@/components/icons/pixel-icons';
import Link from 'next/link';
import { useState } from 'react';
import { toast } from 'sonner';
import { AppShell } from '@/components/layout/app-shell';
import { NotificationsListResponse } from '@/components/layout/notification-bell';
import { OyenMascot } from '@/components/mascot/oyen-mascot';
import {
  EmptyState,
  ErrorState,
  LoadingCards,
  PaginationBar,
} from '@/components/ui/state-blocks';
import { useAuth } from '@/hooks/use-auth';
import { ApiError, apiFetch } from '@/lib/api';
import { formatDateTimeId } from '@/lib/format';

// Pemetaan label tipe notifikasi untuk filter dan badge
const TYPE_LABELS = {
  ALL: 'Semua Jenis',
  FRIEND: 'Pertemanan',
  GROUP: 'Grup',
  EXPENSE: 'Pengeluaran',
  SETTLEMENT: 'Pelunasan',
  REMINDER: 'Pengingat',
} as const;

// Halaman pusat notifikasi dengan filter jenis, status baca, dan paginasi
export default function NotificationsPage() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [type, setType] = useState<keyof typeof TYPE_LABELS>('ALL');
  const [readFilter, setReadFilter] = useState<'ALL' | 'false' | 'true'>('ALL');
  const [page, setPage] = useState(1);

  // Query daftar notifikasi user sesuai filter jenis, status baca & halaman
  const query = useQuery({
    queryKey: ['notifications', 'list', type, readFilter, page],
    enabled: Boolean(user),
    queryFn: () => {
      const sp = new URLSearchParams({ page: String(page), limit: '10' });
      if (type !== 'ALL') sp.set('type', type);
      if (readFilter !== 'ALL') sp.set('isRead', readFilter);
      return apiFetch<NotificationsListResponse>(
        `/notifications?${sp.toString()}`,
      );
    },
  });

  // Tandai satu notifikasi terpilih sebagai sudah dibaca
  const markReadMutation = useMutation({
    mutationFn: (id: string) =>
      apiFetch(`/notifications/${id}/read`, { method: 'PATCH' }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['notifications'] });
    },
    onError: (err) => {
      toast.error(
        err instanceof ApiError ? err.message : 'Gagal menandai notifikasi.',
      );
    },
  });

  // Tandai seluruh notifikasi belum dibaca sekaligus
  const markAllMutation = useMutation({
    mutationFn: () =>
      apiFetch('/notifications/read-all', { method: 'PATCH' }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['notifications'] });
      toast.success('Semua notifikasi sudah ditandai dibaca, rek!');
    },
    onError: (err) => {
      toast.error(
        err instanceof ApiError ? err.message : 'Gagal menandai semua dibaca.',
      );
    },
  });

  return (
    <AppShell>
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <OyenMascot
              mood={(query.data?.unreadCount ?? 0) > 0 ? 'alert' : 'sleepy'}
              size={84}
              speech={
                (query.data?.unreadCount ?? 0) > 0
                  ? `Ada ${query.data?.unreadCount} notif anyar, rek!`
                  : 'Sepi nih... Oyen merem bentar zZz'
              }
              bubblePosition="top"
            />
            <div className="space-y-1">
              <h1 className="text-2xl sm:text-3xl font-extrabold text-ink">
                Notifikasi
              </h1>
              <p className="text-sm text-slate-600">
                Pantau aktivitas pertemanan, pengeluaran baru, pelunasan, dan pengingat.
              </p>
            </div>
          </div>
          {(query.data?.unreadCount ?? 0) > 0 ? (
            <button
              type="button"
              disabled={markAllMutation.isPending}
              onClick={() => markAllMutation.mutate()}
              className="brutal-btn bg-butter px-4 py-2 text-sm text-ink self-start sm:self-auto"
            >
              <CheckCheck className="w-4 h-4" aria-hidden="true" />
              Tandai Semua Dibaca ({query.data?.unreadCount})
            </button>
          ) : null}
        </div>

        {/* Filters */}
        <div className="brutal-card p-4 bg-white flex flex-wrap items-center gap-3">
          <select
            aria-label="Filter tipe notifikasi"
            value={type}
            onChange={(e) => {
              setType(e.target.value as keyof typeof TYPE_LABELS);
              setPage(1);
            }}
            className="brutal-input py-2 text-xs font-bold w-auto min-w-[160px]"
          >
            {Object.entries(TYPE_LABELS).map(([k, label]) => (
              <option key={k} value={k}>
                {label}
              </option>
            ))}
          </select>

          <div className="flex flex-wrap gap-2">
            {(
              [
                { value: 'ALL', label: 'Semua' },
                { value: 'false', label: 'Belum Dibaca' },
                { value: 'true', label: 'Sudah Dibaca' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.value}
                type="button"
                aria-pressed={readFilter === opt.value}
                onClick={() => {
                  setReadFilter(opt.value);
                  setPage(1);
                }}
                className={`brutal-btn px-3.5 py-1.5 text-xs ${
                  readFilter === opt.value
                    ? 'bg-butter text-ink'
                    : 'bg-white text-slate-700'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {query.isLoading ? (
          <LoadingCards count={4} />
        ) : query.isError ? (
          <ErrorState
            message="Gagal memuat daftar notifikasi."
            onRetry={() => query.refetch()}
          />
        ) : (query.data?.data.length ?? 0) === 0 ? (
          <EmptyState
            icon={<Bell className="w-6 h-6 text-ink" aria-hidden="true" />}
            title="Sepi nih, belum ada notifikasi!"
            description="Kalau ada pengeluaran baru, permintaan teman, atau konfirmasi bayar bakal muncul di sini."
          />
        ) : (
          <div className="space-y-3">
            {query.data!.data.map((notif) => (
              <article
                key={notif.id}
                className={`brutal-card p-4 sm:p-5 flex flex-wrap items-start justify-between gap-3 ${
                  notif.isRead ? 'bg-white' : 'bg-butter/30'
                }`}
              >
                <div className="space-y-1 flex-1 min-w-[220px]">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="brutal-badge bg-sky text-ink">
                      {TYPE_LABELS[notif.type]}
                    </span>
                    {!notif.isRead ? (
                      <span className="brutal-badge bg-coral text-ink">BARU</span>
                    ) : null}
                    <span className="text-xs font-semibold text-slate-500">
                      {formatDateTimeId(notif.createdAt)}
                    </span>
                  </div>
                  <h2 className="font-extrabold text-base text-ink">
                    {notif.title}
                  </h2>
                  <p className="text-sm text-slate-700">{notif.message}</p>
                </div>

                <div className="flex items-center gap-2">
                  <Link
                    href={notif.linkUrl || '/dashboard'}
                    onClick={() => {
                      if (!notif.isRead) {
                        markReadMutation.mutate(notif.id);
                      }
                    }}
                    className="brutal-btn bg-white px-3 py-1.5 text-xs text-ink"
                  >
                    Buka
                  </Link>
                  {!notif.isRead ? (
                    <button
                      type="button"
                      disabled={markReadMutation.isPending}
                      onClick={() => markReadMutation.mutate(notif.id)}
                      className="brutal-btn bg-mint px-3 py-1.5 text-xs text-ink"
                      aria-label="Tandai sudah dibaca"
                    >
                      <Check className="w-3.5 h-3.5" aria-hidden="true" />
                      Dibaca
                    </button>
                  ) : null}
                </div>
              </article>
            ))}

            <PaginationBar meta={query.data?.meta} onPageChange={setPage} />
          </div>
        )}
      </div>
    </AppShell>
  );
}

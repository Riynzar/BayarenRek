'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Bell, CheckCheck } from '@/components/icons/pixel-icons';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { apiFetch, PaginatedResponse } from '@/lib/api';
import { formatDateTimeId } from '@/lib/format';

export interface NotificationRecord {
  id: string;
  type: 'FRIEND' | 'GROUP' | 'EXPENSE' | 'SETTLEMENT' | 'REMINDER';
  title: string;
  message: string;
  linkUrl: string;
  isRead: boolean;
  createdAt: string;
}

export interface NotificationsListResponse
  extends PaginatedResponse<NotificationRecord> {
  unreadCount: number;
}

// Hook polling 5 notifikasi terbaru & jumlah belum dibaca tiap 30 detik
export function useUnreadNotificationsPreview(enabled = true) {
  return useQuery({
    queryKey: ['notifications', 'preview'],
    enabled,
    queryFn: () =>
      apiFetch<NotificationsListResponse>('/notifications?page=1&limit=5'),
    refetchInterval: 30_000,
  });
}

// Tombol lonceng + popover daftar notifikasi di navbar desktop
export function NotificationBell() {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const queryClient = useQueryClient();
  const router = useRouter();

  const previewQuery = useUnreadNotificationsPreview(true);
  const unreadCount = previewQuery.data?.unreadCount ?? 0;

  // Tutup popover notifikasi saat klik di luar atau tekan Escape
  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setOpen(false);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleEsc);
    };
  }, []);

  // Tandai satu notifikasi sebagai sudah dibaca
  const markReadMutation = useMutation({
    mutationFn: (id: string) =>
      apiFetch(`/notifications/${id}/read`, { method: 'PATCH' }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['notifications'] });
    },
  });

  // Tandai seluruh notifikasi sekaligus sebagai sudah dibaca
  const markAllMutation = useMutation({
    mutationFn: () =>
      apiFetch('/notifications/read-all', { method: 'PATCH' }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['notifications'] });
    },
  });

  return (
    <div className="relative" ref={containerRef}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-label={`Notifikasi${unreadCount > 0 ? ` (${unreadCount} belum dibaca)` : ''}`}
        aria-expanded={open}
        aria-haspopup="menu"
        className="relative w-10 h-10 rounded-full border-2 border-ink bg-white hover:bg-butter flex items-center justify-center shadow-brutal-sm transition-colors"
      >
        <Bell className="w-6 h-6 text-ink" aria-hidden="true" />
        {unreadCount > 0 ? (
          <span className="absolute -top-1 -right-1 min-w-[20px] h-5 px-1 rounded-full bg-coral border-[1.5px] border-ink text-[11px] font-extrabold text-ink flex items-center justify-center">
            {unreadCount > 99 ? '99+' : unreadCount}
          </span>
        ) : null}
      </button>

      {open ? (
        <div
          role="menu"
          className="absolute right-0 mt-3 w-80 sm:w-96 brutal-card bg-white p-4 space-y-3 z-50"
        >
          <div className="flex items-center justify-between gap-2 pb-2 border-b-2 border-dashed border-slate-200">
            <h2 className="font-extrabold text-sm text-ink">Notifikasi</h2>
            {unreadCount > 0 ? (
              <button
                type="button"
                disabled={markAllMutation.isPending}
                onClick={() => markAllMutation.mutate()}
                className="inline-flex items-center gap-1 text-xs font-bold text-ink hover:underline"
              >
                <CheckCheck className="w-3.5 h-3.5" aria-hidden="true" />
                Tandai Semua Dibaca
              </button>
            ) : null}
          </div>

          {previewQuery.isLoading ? (
            <p className="text-xs text-slate-600 py-3 text-center">
              Memuat notifikasi...
            </p>
          ) : (previewQuery.data?.data.length ?? 0) === 0 ? (
            <p className="text-xs text-slate-600 py-4 text-center">
              Belum ada notifikasi baru, rek!
            </p>
          ) : (
            <div className="space-y-2 max-h-80 overflow-y-auto">
              {previewQuery.data!.data.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    if (!item.isRead) {
                      markReadMutation.mutate(item.id);
                    }
                    setOpen(false);
                    router.push(item.linkUrl || '/notifications');
                  }}
                  className={`w-full text-left p-2.5 rounded-xl border-[1.5px] border-ink transition-colors ${
                    item.isRead ? 'bg-canvas' : 'bg-butter/35'
                  } hover:bg-butter/60`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-extrabold text-ink truncate">
                      {item.title}
                    </span>
                    {!item.isRead ? (
                      <span className="w-2 h-2 rounded-full bg-coral border border-ink shrink-0" />
                    ) : null}
                  </div>
                  <p className="text-xs text-slate-700 line-clamp-2 mt-0.5">
                    {item.message}
                  </p>
                  <p className="text-[10px] font-semibold text-slate-500 mt-1">
                    {formatDateTimeId(item.createdAt)}
                  </p>
                </button>
              ))}
            </div>
          )}

          <div className="pt-2 border-t-2 border-dashed border-slate-200 text-center">
            <Link
              href="/notifications"
              onClick={() => setOpen(false)}
              className="text-xs font-extrabold text-ink underline decoration-2 decoration-butter underline-offset-4"
            >
              Lihat Semua Notifikasi
            </Link>
          </div>
        </div>
      ) : null}
    </div>
  );
}

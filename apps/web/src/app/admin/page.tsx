'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Activity,
  ArrowLeft,
  BellRing,
  Calendar,
  CheckCircle2,
  KeyRound,
  RefreshCw,
  Search,
  Shield,
  ShieldAlert,
  ShieldOff,
  UserCheck,
  Users,
  UserX,
  Wallet,
} from '@/components/icons/pixel-icons';
import Link from 'next/link';
import { useState } from 'react';
import { toast } from 'sonner';
import { AppShell } from '@/components/layout/app-shell';
import { OyenMascot } from '@/components/mascot/oyen-mascot';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import {
  EmptyState,
  ErrorState,
  LoadingCards,
  PaginationBar,
} from '@/components/ui/state-blocks';
import { useAuth } from '@/hooks/use-auth';
import { ApiError, apiFetch, PaginatedResponse } from '@/lib/api';
import { formatDateId, formatRupiah, getInitials } from '@/lib/format';

interface AdminOverviewResponse {
  counts: {
    users: number;
    admins: number;
    suspendedUsers: number;
    groups: number;
    events: number;
    openEvents: number;
    settledEvents: number;
    expenses: number;
    totalExpenseVolume: number;
    pendingSettlements: number;
    confirmedSettlements: number;
    totalConfirmedVolume: number;
  };
  health: {
    database: boolean;
    ocr: {
      ok: boolean;
      mock: boolean;
      modelLoaded: boolean;
    };
    smtpConfigured: boolean;
    webPushConfigured: boolean;
    timestamp: string;
  };
}

interface AdminUserRow {
  id: string;
  name: string;
  username: string;
  email: string;
  systemRole: 'USER' | 'ADMIN';
  isSuspended: boolean;
  avatarPath: string | null;
  hasPushSubscription: boolean;
  createdAt: string;
  groupCount: number;
  paidExpenseCount: number;
}

interface AdminGroupRow {
  id: string;
  name: string;
  description: string | null;
  createdAt: string;
  createdBy: { id: string; name: string; username: string };
  memberCount: number;
  eventCount: number;
  openEventCount: number;
  totalExpenseAmount: number;
}

type AdminTab = 'users' | 'groups';

// Halaman panel Admin Website: statistik, health check, user, dan grup
export default function AdminDashboardPage() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const isSystemAdmin = user?.systemRole === 'ADMIN';

  const [tab, setTab] = useState<AdminTab>('users');
  const [userQ, setUserQ] = useState('');
  const [roleFilter, setRoleFilter] = useState<'ALL' | 'ADMIN' | 'USER'>('ALL');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'ACTIVE' | 'SUSPENDED'>('ALL');
  const [userPage, setUserPage] = useState(1);

  const [groupQ, setGroupQ] = useState('');
  const [groupPage, setGroupPage] = useState(1);

  const [confirmAction, setConfirmAction] = useState<
    | null
    | { type: 'role'; user: AdminUserRow; nextRole: 'USER' | 'ADMIN' }
    | { type: 'suspend'; user: AdminUserRow; nextSuspended: boolean }
    | { type: 'revoke'; user: AdminUserRow }
  >(null);

  // Query statistik ringkas platform dan status kesehatan layanan
  const overviewQuery = useQuery({
    queryKey: ['admin', 'overview'],
    enabled: Boolean(user && isSystemAdmin),
    queryFn: () => apiFetch<AdminOverviewResponse>('/admin/overview'),
  });

  // Query daftar semua pengguna dengan pencarian, filter role, status & paginasi
  const usersQuery = useQuery({
    queryKey: ['admin', 'users', userQ, roleFilter, statusFilter, userPage],
    enabled: Boolean(user && isSystemAdmin && tab === 'users'),
    queryFn: () => {
      const sp = new URLSearchParams({
        page: String(userPage),
        limit: '10',
        role: roleFilter,
        status: statusFilter,
      });
      if (userQ.trim()) sp.set('q', userQ.trim());
      return apiFetch<PaginatedResponse<AdminUserRow>>(
        `/admin/users?${sp.toString()}`,
      );
    },
  });

  // Query pantauan seluruh grup di sistem dengan pencarian & paginasi
  const groupsQuery = useQuery({
    queryKey: ['admin', 'groups', groupQ, groupPage],
    enabled: Boolean(user && isSystemAdmin && tab === 'groups'),
    queryFn: () => {
      const sp = new URLSearchParams({
        page: String(groupPage),
        limit: '10',
      });
      if (groupQ.trim()) sp.set('q', groupQ.trim());
      return apiFetch<PaginatedResponse<AdminGroupRow>>(
        `/admin/groups?${sp.toString()}`,
      );
    },
  });

  // Refresh seluruh cache query pada panel admin
  const invalidateAdmin = () => {
    queryClient.invalidateQueries({ queryKey: ['admin'] });
  };

  // Ubah role sistem pengguna (jadikan atau cabut Admin Website)
  const roleMutation = useMutation({
    mutationFn: ({
      userId,
      systemRole,
    }: {
      userId: string;
      systemRole: 'USER' | 'ADMIN';
    }) =>
      apiFetch(`/admin/users/${userId}/role`, {
        method: 'PATCH',
        body: JSON.stringify({ systemRole }),
      }),
    onSuccess: (_data, vars) => {
      setConfirmAction(null);
      invalidateAdmin();
      toast.success(
        vars.systemRole === 'ADMIN'
          ? 'Pengguna berhasil dijadikan Admin Website!'
          : 'Hak Admin Website pengguna berhasil dicabut.',
      );
    },
    onError: (err) => {
      setConfirmAction(null);
      toast.error(err instanceof ApiError ? err.message : 'Gagal mengubah role.');
    },
  });

  // Nonaktifkan (suspend) atau aktifkan kembali akun pengguna
  const suspendMutation = useMutation({
    mutationFn: ({
      userId,
      isSuspended,
    }: {
      userId: string;
      isSuspended: boolean;
    }) =>
      apiFetch(`/admin/users/${userId}/suspend`, {
        method: 'PATCH',
        body: JSON.stringify({ isSuspended }),
      }),
    onSuccess: (_data, vars) => {
      setConfirmAction(null);
      invalidateAdmin();
      toast.success(
        vars.isSuspended
          ? 'Akun pengguna dinonaktifkan & semua sesinya dicabut.'
          : 'Akun pengguna berhasil diaktifkan kembali!',
      );
    },
    onError: (err) => {
      setConfirmAction(null);
      toast.error(
        err instanceof ApiError ? err.message : 'Gagal mengubah status akun.',
      );
    },
  });

  // Paksa logout dengan mencabut seluruh sesi aktif pengguna
  const revokeMutation = useMutation({
    mutationFn: (userId: string) =>
      apiFetch<{ message: string }>(`/admin/users/${userId}/revoke-sessions`, {
        method: 'POST',
      }),
    onSuccess: (res) => {
      setConfirmAction(null);
      toast.success(res.message);
    },
    onError: (err) => {
      setConfirmAction(null);
      toast.error(
        err instanceof ApiError ? err.message : 'Gagal mencabut sesi pengguna.',
      );
    },
  });

  // Picu pengiriman pengingat utang otomatis secara manual
  const reminderMutation = useMutation({
    mutationFn: () =>
      apiFetch<{ sentCount: number; message: string }>('/admin/reminders/trigger', {
        method: 'POST',
      }),
    onSuccess: (res) => {
      toast.success(res.message);
    },
    onError: (err) => {
      toast.error(
        err instanceof ApiError ? err.message : 'Gagal menjalankan pengingat utang.',
      );
    },
  });

  if (user && !isSystemAdmin) {
    return (
      <AppShell>
        <div className="max-w-lg mx-auto py-8">
          <div className="brutal-card p-6 sm:p-8 bg-white text-center space-y-4">
            <div className="flex justify-center">
              <OyenMascot
                mood="alert"
                size={96}
                speech="Eits, ruangan khusus Admin Website nih, rek!"
                bubblePosition="top"
              />
            </div>
            <h1 className="text-2xl font-extrabold text-ink">
              Akses Khusus Admin Website
            </h1>
            <p className="text-sm text-slate-600">
              Akun <span className="font-bold text-ink">@{user.username}</span> tidak
              memiliki hak Admin Website. Hubungi pengelola jika kamu membutuhkan akses.
            </p>
            <div className="pt-2">
              <Link
                href="/dashboard"
                className="brutal-btn bg-butter px-5 py-2.5 text-sm text-ink"
              >
                <ArrowLeft className="w-4 h-4" aria-hidden="true" />
                Kembali ke Dashboard
              </Link>
            </div>
          </div>
        </div>
      </AppShell>
    );
  }

  const overview = overviewQuery.data;

  return (
    <AppShell>
      <div className="space-y-6">
        {/* Header */}
        <section className="brutal-card p-6 bg-white flex flex-col md:flex-row md:items-center justify-between gap-5">
          <div className="flex flex-col sm:flex-row sm:items-center gap-4">
            <OyenMascot
              mood={overview?.health.ocr.ok ? 'celebrate' : 'scanner'}
              size={88}
              speech="Siap Bos Admin! Semua sistem dipantau Oyen!"
              bubblePosition="top"
            />
            <div className="space-y-1">
              <div className="inline-flex items-center gap-1.5 brutal-badge bg-lime text-ink">
                <Shield className="w-5 h-5" aria-hidden="true" />
                Admin Website
              </div>
              <h1 className="text-2xl sm:text-3xl font-extrabold text-ink">
                Panel Kontrol BayarenRek!
              </h1>
              <p className="text-sm text-slate-600">
                Pantau kesehatan sistem, kelola pengguna, monitor grup, dan uji pengingat utang.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap gap-2 shrink-0">
            <button
              type="button"
              disabled={overviewQuery.isFetching}
              onClick={() => invalidateAdmin()}
              className="brutal-btn bg-white px-3.5 py-2 text-xs text-ink"
            >
              <RefreshCw
                className={`w-4 h-4 ${overviewQuery.isFetching ? 'animate-spin' : ''}`}
                aria-hidden="true"
              />
              Refresh
            </button>
            <button
              type="button"
              disabled={reminderMutation.isPending}
              onClick={() => reminderMutation.mutate()}
              className="brutal-btn bg-butter px-3.5 py-2 text-xs text-ink"
            >
              <BellRing className="w-5 h-5" aria-hidden="true" />
              {reminderMutation.isPending
                ? 'Menjalankan...'
                : 'Jalankan Pengingat Utang'}
            </button>
          </div>
        </section>

        {/* Overview KPIs + Health */}
        {overviewQuery.isLoading ? (
          <LoadingCards count={4} />
        ) : overviewQuery.isError || !overview ? (
          <ErrorState
            message="Gagal memuat ringkasan admin website."
            onRetry={() => overviewQuery.refetch()}
          />
        ) : (
          <>
            <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="brutal-card p-5 bg-sky/15 flex items-start justify-between gap-3">
                <div className="space-y-1 min-w-0">
                  <p className="text-xs font-extrabold uppercase text-slate-700">
                    Total Pengguna
                  </p>
                  <p className="text-2xl font-extrabold text-ink">
                    {overview.counts.users}
                  </p>
                  <p className="text-xs font-semibold text-slate-600">
                    {overview.counts.admins} admin · {overview.counts.suspendedUsers}{' '}
                    nonaktif
                  </p>
                </div>
                <div className="w-11 h-11 rounded-xl bg-sky border-2 border-ink flex items-center justify-center shadow-brutal-sm shrink-0">
                  <Users className="w-7 h-7" aria-hidden="true" />
                </div>
              </div>

              <div className="brutal-card p-5 bg-butter/30 flex items-start justify-between gap-3">
                <div className="space-y-1 min-w-0">
                  <p className="text-xs font-extrabold uppercase text-slate-700">
                    Grup &amp; Event
                  </p>
                  <p className="text-2xl font-extrabold text-ink">
                    {overview.counts.groups} Grup · {overview.counts.events} Event
                  </p>
                  <p className="text-xs font-semibold text-slate-600">
                    {overview.counts.openEvents} aktif · {overview.counts.settledEvents}{' '}
                    lunas
                  </p>
                </div>
                <div className="w-11 h-11 rounded-xl bg-butter border-2 border-ink flex items-center justify-center shadow-brutal-sm shrink-0">
                  <Calendar className="w-7 h-7" aria-hidden="true" />
                </div>
              </div>

              <div className="brutal-card p-5 bg-white flex items-start justify-between gap-3">
                <div className="space-y-1 min-w-0">
                  <p className="text-xs font-extrabold uppercase text-slate-700">
                    Volume Pengeluaran
                  </p>
                  <p className="text-2xl font-extrabold text-ink rupiah">
                    {formatRupiah(overview.counts.totalExpenseVolume)}
                  </p>
                  <p className="text-xs font-semibold text-slate-600">
                    Dari {overview.counts.expenses} catatan patungan
                  </p>
                </div>
                <div className="w-11 h-11 rounded-xl bg-coral border-2 border-ink flex items-center justify-center shadow-brutal-sm shrink-0">
                  <Wallet className="w-7 h-7" aria-hidden="true" />
                </div>
              </div>

              <div className="brutal-card p-5 bg-emerald-50 flex items-start justify-between gap-3">
                <div className="space-y-1 min-w-0">
                  <p className="text-xs font-extrabold uppercase text-slate-700">
                    Pelunasan Terkonfirmasi
                  </p>
                  <p className="text-2xl font-extrabold text-ink rupiah">
                    {formatRupiah(overview.counts.totalConfirmedVolume)}
                  </p>
                  <p className="text-xs font-semibold text-slate-600">
                    {overview.counts.confirmedSettlements} lunas ·{' '}
                    {overview.counts.pendingSettlements} pending
                  </p>
                </div>
                <div className="w-11 h-11 rounded-xl bg-mint border-2 border-ink flex items-center justify-center shadow-brutal-sm shrink-0">
                  <CheckCircle2 className="w-7 h-7" aria-hidden="true" />
                </div>
              </div>
            </section>

            {/* System Health Strip */}
            <section className="brutal-card p-4 bg-white flex flex-wrap items-center justify-between gap-3">
              <div className="inline-flex items-center gap-2 text-sm font-extrabold text-ink">
                <Activity className="w-6 h-6" aria-hidden="true" />
                Kesehatan Layanan
              </div>
              <div className="flex flex-wrap gap-2">
                <span className="brutal-badge bg-mint text-ink">
                  <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                  PostgreSQL OK
                </span>
                <span
                  className={`brutal-badge text-ink ${
                    overview.health.ocr.ok ? 'bg-mint' : 'bg-coral'
                  }`}
                >
                  OCR:{' '}
                  {!overview.health.ocr.ok
                    ? 'Offline'
                    : overview.health.ocr.mock
                      ? 'Mock'
                      : overview.health.ocr.modelLoaded
                        ? 'Donut AI Aktif'
                        : 'Loading...'}
                </span>
                <span
                  className={`brutal-badge text-ink ${
                    overview.health.smtpConfigured ? 'bg-mint' : 'bg-amber'
                  }`}
                >
                  SMTP: {overview.health.smtpConfigured ? 'Aktif' : 'Belum'}
                </span>
                <span
                  className={`brutal-badge text-ink ${
                    overview.health.webPushConfigured ? 'bg-mint' : 'bg-amber'
                  }`}
                >
                  Web Push: {overview.health.webPushConfigured ? 'Aktif' : 'Belum'}
                </span>
              </div>
            </section>
          </>
        )}

        {/* Tabs */}
        <div
          className="flex flex-wrap gap-2"
          role="tablist"
          aria-label="Menu panel admin"
        >
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'users'}
            onClick={() => setTab('users')}
            className={`brutal-btn px-4 py-2 text-sm ${
              tab === 'users' ? 'bg-butter text-ink' : 'bg-white text-slate-700'
            }`}
          >
            <Users className="w-4 h-4" aria-hidden="true" />
            Kelola Pengguna
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'groups'}
            onClick={() => setTab('groups')}
            className={`brutal-btn px-4 py-2 text-sm ${
              tab === 'groups' ? 'bg-butter text-ink' : 'bg-white text-slate-700'
            }`}
          >
            <Wallet className="w-4 h-4" aria-hidden="true" />
            Pantau Grup
          </button>
        </div>

        {/* Users Tab */}
        {tab === 'users' ? (
          <section className="space-y-4">
            <div className="brutal-card p-4 bg-white grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="relative">
                <Search
                  className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2"
                  aria-hidden="true"
                />
                <input
                  type="search"
                  aria-label="Cari pengguna"
                  value={userQ}
                  onChange={(e) => {
                    setUserQ(e.target.value);
                    setUserPage(1);
                  }}
                  placeholder="Cari nama, @username, atau email..."
                  className="brutal-input pl-9 py-2 text-xs"
                />
              </div>

              <select
                aria-label="Filter role sistem"
                value={roleFilter}
                onChange={(e) => {
                  setRoleFilter(e.target.value as 'ALL' | 'ADMIN' | 'USER');
                  setUserPage(1);
                }}
                className="brutal-input py-2 text-xs font-bold"
              >
                <option value="ALL">Semua Role</option>
                <option value="ADMIN">Admin Website</option>
                <option value="USER">User Biasa</option>
              </select>

              <select
                aria-label="Filter status akun"
                value={statusFilter}
                onChange={(e) => {
                  setStatusFilter(
                    e.target.value as 'ALL' | 'ACTIVE' | 'SUSPENDED',
                  );
                  setUserPage(1);
                }}
                className="brutal-input py-2 text-xs font-bold"
              >
                <option value="ALL">Semua Status</option>
                <option value="ACTIVE">Aktif</option>
                <option value="SUSPENDED">Nonaktif (Suspended)</option>
              </select>
            </div>

            {usersQuery.isLoading ? (
              <LoadingCards count={3} />
            ) : usersQuery.isError ? (
              <ErrorState
                message="Gagal memuat daftar pengguna."
                onRetry={() => usersQuery.refetch()}
              />
            ) : (usersQuery.data?.data.length ?? 0) === 0 ? (
              <EmptyState
                icon={<Users className="w-6 h-6 text-ink" aria-hidden="true" />}
                title="Pengguna tidak ditemukan"
                description="Coba ubah kata kunci atau filter pencarian."
              />
            ) : (
              <div className="space-y-3">
                {usersQuery.data!.data.map((row) => {
                  const isSelf = row.id === user?.id;
                  return (
                    <article
                      key={row.id}
                      className={`brutal-card p-4 bg-white flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
                        row.isSuspended ? 'bg-rose-50/70' : ''
                      }`}
                    >
                      <div className="flex items-start gap-3 min-w-0">
                        <div className="w-10 h-10 rounded-full bg-butter border-2 border-ink flex items-center justify-center font-extrabold text-xs shrink-0">
                          {getInitials(row.name)}
                        </div>
                        <div className="min-w-0 space-y-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <h2 className="font-extrabold text-sm text-ink truncate">
                              {row.name}
                            </h2>
                            {row.systemRole === 'ADMIN' ? (
                              <span className="brutal-badge bg-lime text-ink">
                                ADMIN WEB
                              </span>
                            ) : null}
                            {row.isSuspended ? (
                              <span className="brutal-badge bg-coral text-ink">
                                NONAKTIF
                              </span>
                            ) : null}
                            {isSelf ? (
                              <span className="brutal-badge bg-sky text-ink">
                                KAMU
                              </span>
                            ) : null}
                          </div>
                          <p className="text-xs text-slate-600 break-all">
                            @{row.username} · {row.email}
                          </p>
                          <p className="text-[11px] font-semibold text-slate-500">
                            Gabung {formatDateId(row.createdAt)} · {row.groupCount}{' '}
                            grup · {row.paidExpenseCount} kali nalangi
                          </p>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        {!isSelf ? (
                          <>
                            <button
                              type="button"
                              disabled={roleMutation.isPending}
                              onClick={() =>
                                setConfirmAction({
                                  type: 'role',
                                  user: row,
                                  nextRole:
                                    row.systemRole === 'ADMIN' ? 'USER' : 'ADMIN',
                                })
                              }
                              className="brutal-btn bg-white hover:bg-butter px-3 py-1.5 text-xs text-ink"
                            >
                              {row.systemRole === 'ADMIN' ? (
                                <>
                                  <ShieldOff className="w-3.5 h-3.5" aria-hidden="true" />
                                  Cabut Admin
                                </>
                              ) : (
                                <>
                                  <ShieldAlert className="w-3.5 h-3.5" aria-hidden="true" />
                                  Jadikan Admin
                                </>
                              )}
                            </button>

                            <button
                              type="button"
                              disabled={suspendMutation.isPending}
                              onClick={() =>
                                setConfirmAction({
                                  type: 'suspend',
                                  user: row,
                                  nextSuspended: !row.isSuspended,
                                })
                              }
                              className={`brutal-btn px-3 py-1.5 text-xs ${
                                row.isSuspended
                                  ? 'bg-mint text-ink'
                                  : 'bg-red-600 hover:bg-red-700 text-white'
                              }`}
                            >
                              {row.isSuspended ? (
                                <>
                                  <UserCheck className="w-3.5 h-3.5" aria-hidden="true" />
                                  Aktifkan
                                </>
                              ) : (
                                <>
                                  <UserX className="w-3.5 h-3.5" aria-hidden="true" />
                                  Nonaktifkan
                                </>
                              )}
                            </button>
                          </>
                        ) : null}

                        <button
                          type="button"
                          disabled={revokeMutation.isPending}
                          onClick={() =>
                            setConfirmAction({ type: 'revoke', user: row })
                          }
                          className="brutal-btn bg-white px-3 py-1.5 text-xs text-ink"
                        >
                          <KeyRound className="w-3.5 h-3.5" aria-hidden="true" />
                          Paksa Logout
                        </button>
                      </div>
                    </article>
                  );
                })}

                <PaginationBar
                  meta={usersQuery.data?.meta}
                  onPageChange={setUserPage}
                />
              </div>
            )}
          </section>
        ) : (
          /* Groups Monitor Tab */
          <section className="space-y-4">
            <div className="brutal-card p-4 bg-white">
              <div className="relative max-w-md">
                <Search
                  className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2"
                  aria-hidden="true"
                />
                <input
                  type="search"
                  aria-label="Cari grup di seluruh sistem"
                  value={groupQ}
                  onChange={(e) => {
                    setGroupQ(e.target.value);
                    setGroupPage(1);
                  }}
                  placeholder="Cari nama atau deskripsi grup..."
                  className="brutal-input pl-9 py-2 text-xs"
                />
              </div>
            </div>

            {groupsQuery.isLoading ? (
              <LoadingCards count={3} />
            ) : groupsQuery.isError ? (
              <ErrorState
                message="Gagal memuat daftar grup sistem."
                onRetry={() => groupsQuery.refetch()}
              />
            ) : (groupsQuery.data?.data.length ?? 0) === 0 ? (
              <EmptyState
                icon={<Wallet className="w-6 h-6 text-ink" aria-hidden="true" />}
                title="Belum ada grup ditemukan"
                description="Belum ada grup yang cocok dengan pencarian."
              />
            ) : (
              <div className="space-y-3">
                {groupsQuery.data!.data.map((g) => (
                  <article
                    key={g.id}
                    className="brutal-card p-4 sm:p-5 bg-white flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="space-y-1 min-w-0">
                      <h2 className="font-extrabold text-base text-ink truncate">
                        {g.name}
                      </h2>
                      {g.description ? (
                        <p className="text-xs text-slate-600 line-clamp-1">
                          {g.description}
                        </p>
                      ) : null}
                      <p className="text-xs text-slate-500 font-semibold">
                        Dibuat oleh{' '}
                        <span className="text-ink font-bold">
                          {g.createdBy.name} (@{g.createdBy.username})
                        </span>{' '}
                        · {formatDateId(g.createdAt)}
                      </p>
                      <div className="flex flex-wrap items-center gap-3 pt-1 text-xs font-bold text-slate-700">
                        <span className="inline-flex items-center gap-1">
                          <Users className="w-3.5 h-3.5" aria-hidden="true" />
                          {g.memberCount} anggota
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <Calendar className="w-3.5 h-3.5" aria-hidden="true" />
                          {g.eventCount} event ({g.openEventCount} aktif)
                        </span>
                      </div>
                    </div>

                    <div className="text-left sm:text-right shrink-0">
                      <span className="text-[11px] font-bold uppercase text-slate-500 block">
                        Total Transaksi
                      </span>
                      <span className="text-lg font-extrabold text-ink rupiah">
                        {formatRupiah(g.totalExpenseAmount)}
                      </span>
                    </div>
                  </article>
                ))}

                <PaginationBar
                  meta={groupsQuery.data?.meta}
                  onPageChange={setGroupPage}
                />
              </div>
            )}
          </section>
        )}
      </div>

      <ConfirmDialog
        open={Boolean(confirmAction)}
        variant={
          confirmAction?.type === 'role' && confirmAction.nextRole === 'ADMIN'
            ? 'primary'
            : confirmAction?.type === 'suspend' && !confirmAction.nextSuspended
              ? 'primary'
              : 'danger'
        }
        title={
          confirmAction?.type === 'role'
            ? confirmAction.nextRole === 'ADMIN'
              ? `Jadikan ${confirmAction.user.name} sebagai Admin Website?`
              : `Cabut hak Admin Website dari ${confirmAction.user.name}?`
            : confirmAction?.type === 'suspend'
              ? confirmAction.nextSuspended
                ? `Nonaktifkan akun ${confirmAction.user.name}?`
                : `Aktifkan kembali akun ${confirmAction.user.name}?`
              : `Paksa logout semua sesi @${confirmAction?.user.username ?? ''}?`
        }
        description={
          confirmAction?.type === 'role'
            ? confirmAction.nextRole === 'ADMIN'
              ? 'Pengguna ini akan bisa mengakses /admin, memantau seluruh grup, dan mengelola pengguna lain.'
              : 'Pengguna ini tidak akan bisa mengakses panel Admin Website lagi.'
            : confirmAction?.type === 'suspend'
              ? confirmAction.nextSuspended
                ? 'Pengguna ini langsung dikeluarkan dari semua perangkat dan tidak bisa login sampai diaktifkan kembali.'
                : 'Pengguna ini akan bisa login dan memakai BayarenRek! kembali.'
              : 'Semua token sesi pengguna ini akan dicabut sehingga harus login ulang di semua perangkat.'
        }
        confirmLabel={
          confirmAction?.type === 'role'
            ? confirmAction.nextRole === 'ADMIN'
              ? 'Jadikan Admin'
              : 'Cabut Admin'
            : confirmAction?.type === 'suspend'
              ? confirmAction.nextSuspended
                ? 'Nonaktifkan Akun'
                : 'Aktifkan Akun'
              : 'Paksa Logout'
        }
        isPending={
          roleMutation.isPending ||
          suspendMutation.isPending ||
          revokeMutation.isPending
        }
        onCancel={() => setConfirmAction(null)}
        onConfirm={() => {
          if (!confirmAction) return;
          if (confirmAction.type === 'role') {
            roleMutation.mutate({
              userId: confirmAction.user.id,
              systemRole: confirmAction.nextRole,
            });
          } else if (confirmAction.type === 'suspend') {
            suspendMutation.mutate({
              userId: confirmAction.user.id,
              isSuspended: confirmAction.nextSuspended,
            });
          } else {
            revokeMutation.mutate(confirmAction.user.id);
          }
        }}
      />
    </AppShell>
  );
}

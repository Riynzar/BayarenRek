'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Check,
  Search,
  Trash2,
  UserCheck,
  UserPlus,
  Users,
  X,
} from '@/components/icons/pixel-icons';
import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useEffect, useState } from 'react';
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
import {
  ApiError,
  apiFetch,
  getProtectedFileUrl,
  PaginatedResponse,
} from '@/lib/api';
import { getInitials } from '@/lib/format';

interface FriendUser {
  id: string;
  name: string;
  username: string;
  avatarPath: string | null;
  email?: string;
}

interface FriendshipItem {
  id: string;
  status: 'PENDING' | 'ACCEPTED' | 'REJECTED';
  direction: 'INCOMING' | 'OUTGOING';
  createdAt: string;
  user: FriendUser;
}

type FriendTab = 'ACCEPTED' | 'PENDING_INCOMING' | 'PENDING_OUTGOING';

// Helper validasi parameter tab URL agar selalu bernilai valid
function parseFriendTab(raw: string | null): FriendTab {
  if (raw === 'PENDING_INCOMING' || raw === 'PENDING_OUTGOING' || raw === 'ACCEPTED') {
    return raw;
  }
  return 'ACCEPTED';
}

// Konten halaman manajemen teman, pencarian user, dan permintaan pertemanan
function FriendsPageContent() {
  const { user } = useAuth();
  const router = useRouter();
  const searchParams = useSearchParams();
  const queryClient = useQueryClient();
  const [tab, setTab] = useState<FriendTab>(() =>
    parseFriendTab(searchParams.get('tab')),
  );
  const [filterQ, setFilterQ] = useState('');
  const [page, setPage] = useState(1);

  // Sinkronkan tab aktif saat query parameter ?tab berubah
  useEffect(() => {
    const paramTab = searchParams.get('tab');
    if (paramTab) {
      setTab(parseFriendTab(paramTab));
      setPage(1);
    }
  }, [searchParams]);

  const [searchQ, setSearchQ] = useState('');
  const [searchPage, setSearchPage] = useState(1);
  const [removeTarget, setRemoveTarget] = useState<{
    id: string;
    name: string;
    isFriend: boolean;
  } | null>(null);

  // Query daftar teman atau permintaan pertemanan + filter & paginasi
  const friendsQuery = useQuery({
    queryKey: ['friends', tab, filterQ, page],
    enabled: Boolean(user),
    queryFn: () => {
      const params = new URLSearchParams({
        status: tab,
        page: String(page),
        limit: '10',
      });
      if (filterQ.trim()) {
        params.set('q', filterQ.trim());
      }
      return apiFetch<PaginatedResponse<FriendshipItem>>(
        `/friends?${params.toString()}`,
      );
    },
  });

  // Cari pengguna lain berdasarkan nama, username, atau email
  const searchUsersQuery = useQuery({
    queryKey: ['users', 'search', searchQ, searchPage],
    enabled: Boolean(user) && searchQ.trim().length >= 2,
    queryFn: () => {
      const params = new URLSearchParams({
        q: searchQ.trim(),
        page: String(searchPage),
        limit: '5',
      });
      return apiFetch<PaginatedResponse<FriendUser>>(
        `/users/search?${params.toString()}`,
      );
    },
  });

  // Refresh cache daftar teman dan hasil pencarian pengguna
  const invalidateFriends = () => {
    queryClient.invalidateQueries({ queryKey: ['friends'] });
    queryClient.invalidateQueries({ queryKey: ['users', 'search'] });
  };

  // Kirim permintaan pertemanan ke pengguna terpilih
  const sendRequestMutation = useMutation({
    mutationFn: (addresseeId: string) =>
      apiFetch<{ autoAccepted: boolean }>('/friends/requests', {
        method: 'POST',
        body: JSON.stringify({ addresseeId }),
      }),
    onSuccess: (res) => {
      invalidateFriends();
      toast.success(
        res.autoAccepted
          ? 'Asyik, kalian langsung resmi berteman rek!'
          : 'Permintaan pertemanan sudah dikirim!',
      );
    },
    onError: (err) => {
      toast.error(
        err instanceof ApiError ? err.message : 'Gagal mengirim permintaan.',
      );
    },
  });

  // Terima permintaan pertemanan yang masuk
  const acceptMutation = useMutation({
    mutationFn: (id: string) =>
      apiFetch(`/friends/requests/${id}/accept`, { method: 'PATCH' }),
    onSuccess: () => {
      invalidateFriends();
      toast.success('Pertemanan diterima, rek!');
    },
    onError: (err) => {
      toast.error(
        err instanceof ApiError ? err.message : 'Gagal menerima permintaan.',
      );
    },
  });

  // Tolak permintaan pertemanan yang masuk
  const rejectMutation = useMutation({
    mutationFn: (id: string) =>
      apiFetch(`/friends/requests/${id}/reject`, { method: 'PATCH' }),
    onSuccess: () => {
      invalidateFriends();
      toast.success('Permintaan pertemanan ditolak.');
    },
    onError: (err) => {
      toast.error(
        err instanceof ApiError ? err.message : 'Gagal menolak permintaan.',
      );
    },
  });

  // Hapus teman atau batalkan permintaan pertemanan terkirim
  const removeMutation = useMutation({
    mutationFn: (id: string) =>
      apiFetch(`/friends/${id}`, { method: 'DELETE' }),
    onSuccess: () => {
      setRemoveTarget(null);
      invalidateFriends();
      toast.success('Berhasil dihapus dari daftar.');
    },
    onError: (err) => {
      setRemoveTarget(null);
      toast.error(err instanceof ApiError ? err.message : 'Gagal menghapus.');
    },
  });

  return (
    <AppShell>
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <h1 className="text-2xl sm:text-3xl font-extrabold text-ink">
              Teman Patungan
            </h1>
            <p className="text-sm text-slate-600">
              Cari teman pakai username atau email biar gampang diajak masuk grup.
            </p>
          </div>
          <OyenMascot
            mood={tab === 'PENDING_INCOMING' ? 'alert' : 'waving'}
            size={84}
            speech={
              tab === 'PENDING_INCOMING'
                ? 'Cek siapa yang ngajak temenan, rek!'
                : 'Ajak koncomu patungan bareng!'
            }
            bubblePosition="right"
          />
        </div>

        {/* Search Users Section */}
        <section className="brutal-card p-5 bg-white space-y-4">
          <div className="space-y-1.5">
            <label
              htmlFor="search-users"
              className="block text-sm font-extrabold text-ink"
            >
              Cari Pengguna Baru
            </label>
            <div className="relative">
              <Search
                className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2"
                aria-hidden="true"
              />
              <input
                id="search-users"
                type="search"
                value={searchQ}
                onChange={(e) => {
                  setSearchQ(e.target.value);
                  setSearchPage(1);
                }}
                placeholder="Ketik minimal 2 huruf nama, username, atau email (misal: abdul)"
                className="brutal-input pl-10"
              />
            </div>
          </div>

          {searchQ.trim().length >= 2 ? (
            <div className="space-y-3">
              {searchUsersQuery.isLoading ? (
                <LoadingCards count={2} />
              ) : searchUsersQuery.isError ? (
                <ErrorState
                  message="Gagal mencari pengguna."
                  onRetry={() => searchUsersQuery.refetch()}
                />
              ) : (searchUsersQuery.data?.data.length ?? 0) === 0 ? (
                <p className="text-sm text-slate-600 py-2">
                  Pengguna dengan kata kunci &ldquo;{searchQ}&rdquo; belum ditemukan.
                </p>
              ) : (
                <div className="space-y-2">
                  {searchUsersQuery.data!.data.map((person) => (
                    <div
                      key={person.id}
                      className="flex flex-wrap items-center justify-between gap-3 p-3 rounded-xl border-2 border-ink bg-canvas"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        {person.avatarPath ? (
                          <img
                            src={getProtectedFileUrl(
                              'avatars',
                              person.id,
                              person.avatarPath,
                            )}
                            alt={person.name}
                            className="w-10 h-10 rounded-full object-cover border-2 border-ink"
                          />
                        ) : (
                          <div className="w-10 h-10 rounded-full bg-sky border-2 border-ink flex items-center justify-center font-extrabold text-xs">
                            {getInitials(person.name)}
                          </div>
                        )}
                        <div className="min-w-0">
                          <p className="font-extrabold text-sm text-ink truncate">
                            {person.name}
                          </p>
                          <p className="text-xs text-slate-600 truncate">
                            @{person.username}
                            {person.email ? ` · ${person.email}` : ''}
                          </p>
                        </div>
                      </div>
                      {person.email ? (
                        <span className="brutal-badge bg-mint text-ink">
                          <UserCheck className="w-3 h-3" aria-hidden="true" />
                          Teman
                        </span>
                      ) : (
                        <button
                          type="button"
                          disabled={sendRequestMutation.isPending}
                          onClick={() => sendRequestMutation.mutate(person.id)}
                          className="brutal-btn bg-butter px-3.5 py-1.5 text-xs text-ink"
                        >
                          <UserPlus className="w-3.5 h-3.5" aria-hidden="true" />
                          Tambah Teman
                        </button>
                      )}
                    </div>
                  ))}
                  <PaginationBar
                    meta={searchUsersQuery.data?.meta}
                    onPageChange={setSearchPage}
                  />
                </div>
              )}
            </div>
          ) : null}
        </section>

        {/* Friends Tabs & List */}
        <section className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex flex-wrap gap-2" role="tablist" aria-label="Filter daftar teman">
              {(
                [
                  { id: 'ACCEPTED', label: 'Teman Saya' },
                  { id: 'PENDING_INCOMING', label: 'Permintaan Masuk' },
                  { id: 'PENDING_OUTGOING', label: 'Terkirim' },
                ] as const
              ).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  role="tab"
                  aria-selected={tab === item.id}
                  onClick={() => {
                    setTab(item.id);
                    setPage(1);
                    router.replace(
                      item.id === 'ACCEPTED'
                        ? '/friends'
                        : `/friends?tab=${item.id}`,
                      { scroll: false },
                    );
                  }}
                  className={`brutal-btn px-4 py-2 text-xs sm:text-sm ${
                    tab === item.id ? 'bg-butter text-ink' : 'bg-white text-slate-700'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>

            <div className="relative w-full sm:w-64">
              <Search
                className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2"
                aria-hidden="true"
              />
              <input
                type="search"
                aria-label="Filter teman"
                value={filterQ}
                onChange={(e) => {
                  setFilterQ(e.target.value);
                  setPage(1);
                }}
                placeholder="Saring daftar..."
                className="brutal-input pl-9 py-2 text-sm"
              />
            </div>
          </div>

          {friendsQuery.isLoading ? (
            <LoadingCards count={3} />
          ) : friendsQuery.isError ? (
            <ErrorState
              message="Gagal memuat daftar teman."
              onRetry={() => friendsQuery.refetch()}
            />
          ) : (friendsQuery.data?.data.length ?? 0) === 0 ? (
            <EmptyState
              icon={<Users className="w-6 h-6 text-ink" aria-hidden="true" />}
              title={
                tab === 'ACCEPTED'
                  ? 'Belum ada teman di sini, rek!'
                  : tab === 'PENDING_INCOMING'
                    ? 'Tidak ada permintaan masuk'
                    : 'Belum ada permintaan terkirim'
              }
              description={
                tab === 'ACCEPTED'
                  ? 'Cari username temanmu di kotak pencarian atas buat mulai patungan bareng.'
                  : 'Semua permintaan pertemanan sudah beres.'
              }
            />
          ) : (
            <div className="space-y-3">
              {friendsQuery.data!.data.map((item) => (
                <div
                  key={item.id}
                  className="brutal-card p-4 bg-white flex flex-wrap items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    {item.user.avatarPath ? (
                      <img
                        src={getProtectedFileUrl(
                          'avatars',
                          item.user.id,
                          item.user.avatarPath,
                        )}
                        alt={item.user.name}
                        className="w-11 h-11 rounded-full object-cover border-2 border-ink"
                      />
                    ) : (
                      <div className="w-11 h-11 rounded-full bg-lime border-2 border-ink flex items-center justify-center font-extrabold text-sm">
                        {getInitials(item.user.name)}
                      </div>
                    )}
                    <div className="min-w-0">
                      <p className="font-extrabold text-base text-ink truncate">
                        {item.user.name}
                      </p>
                      <p className="text-xs text-slate-600 truncate">
                        @{item.user.username}
                        {item.user.email ? ` · ${item.user.email}` : ''}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    {tab === 'PENDING_INCOMING' ? (
                      <>
                        <button
                          type="button"
                          disabled={acceptMutation.isPending}
                          onClick={() => acceptMutation.mutate(item.id)}
                          className="brutal-btn bg-mint px-3 py-1.5 text-xs text-ink"
                        >
                          <Check className="w-4 h-4" aria-hidden="true" />
                          Terima
                        </button>
                        <button
                          type="button"
                          disabled={rejectMutation.isPending}
                          onClick={() => rejectMutation.mutate(item.id)}
                          className="brutal-btn bg-coral px-3 py-1.5 text-xs text-ink"
                        >
                          <X className="w-4 h-4" aria-hidden="true" />
                          Tolak
                        </button>
                      </>
                    ) : (
                      <button
                        type="button"
                        disabled={removeMutation.isPending}
                        onClick={() => {
                          if (tab === 'ACCEPTED') {
                            setRemoveTarget({
                              id: item.id,
                              name: item.user.name,
                              isFriend: true,
                            });
                          } else {
                            removeMutation.mutate(item.id);
                          }
                        }}
                        className="brutal-btn bg-white hover:bg-coral px-3 py-1.5 text-xs text-ink"
                      >
                        <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                        {tab === 'ACCEPTED' ? 'Hapus Teman' : 'Batalkan'}
                      </button>
                    )}
                  </div>
                </div>
              ))}

              <PaginationBar
                meta={friendsQuery.data?.meta}
                onPageChange={setPage}
              />
            </div>
          )}
        </section>
      </div>

      <ConfirmDialog
        open={Boolean(removeTarget)}
        title={`Hapus ${removeTarget?.name ?? ''} dari daftar teman?`}
        description="Riwayat grup & transaksi yang sudah ada tetap aman, tapi kamu perlu mengirim ulang permintaan pertemanan jika ingin berteman lagi."
        confirmLabel="Hapus Teman"
        isPending={removeMutation.isPending}
        onCancel={() => setRemoveTarget(null)}
        onConfirm={() => {
          if (removeTarget) {
            removeMutation.mutate(removeTarget.id);
          }
        }}
      />
    </AppShell>
  );
}

// Halaman teman patungan dibungkus Suspense untuk baca query ?tab
export default function FriendsPage() {
  return (
    <Suspense
      fallback={
        <AppShell>
          <LoadingCards count={3} />
        </AppShell>
      }
    >
      <FriendsPageContent />
    </Suspense>
  );
}

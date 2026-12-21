'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowRight,
  Calendar,
  Check,
  MailOpen,
  Plus,
  Search,
  Users,
  X,
} from '@/components/icons/pixel-icons';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { useForm } from 'react-hook-form';
import { toast } from 'sonner';
import { z } from 'zod';
import { AppShell, FAB_ACTION_EVENT } from '@/components/layout/app-shell';
import { OyenMascot } from '@/components/mascot/oyen-mascot';
import {
  EmptyState,
  ErrorState,
  LoadingCards,
  PaginationBar,
} from '@/components/ui/state-blocks';
import { useAuth } from '@/hooks/use-auth';
import { ApiError, apiFetch, PaginatedResponse } from '@/lib/api';
import { scrollToFormAndFocus } from '@/lib/scroll';

interface GroupListItem {
  id: string;
  name: string;
  description: string | null;
  myRole: 'ADMIN' | 'MEMBER';
  memberCount: number;
  eventCount: number;
  createdAt: string;
}

interface IncomingGroupInvitation {
  id: string;
  groupId: string;
  status: 'PENDING';
  createdAt: string;
  inviter: {
    id: string;
    name: string;
    username: string;
    avatarPath: string | null;
  };
  group: {
    id: string;
    name: string;
    description: string | null;
    memberCount: number;
    eventCount: number;
  };
}

// Validasi form buat grup baru dengan Zod
const createGroupSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, 'Nama grup minimal 2 karakter.')
    .max(80, 'Nama grup maksimal 80 karakter.'),
  description: z
    .string()
    .trim()
    .max(300, 'Deskripsi maksimal 300 karakter.')
    .optional(),
});

type CreateGroupForm = z.infer<typeof createGroupSchema>;

// Konten halaman daftar grup, undangan masuk, dan form buat grup
function GroupsContent() {
  const { user } = useAuth();
  const router = useRouter();
  const searchParams = useSearchParams();
  const queryClient = useQueryClient();
  const [q, setQ] = useState('');
  const [page, setPage] = useState(1);
  const [showCreate, setShowCreate] = useState(false);
  const [highlightCreateForm, setHighlightCreateForm] = useState(false);
  const [highlightInvites, setHighlightInvites] = useState(false);

  const createGroupAnchorRef = useRef<HTMLElement>(null);
  const invitesAnchorRef = useRef<HTMLElement>(null);
  const highlightTimerRef = useRef<number | null>(null);

  const {
    register,
    handleSubmit,
    reset,
    clearErrors,
    formState: { errors },
  } = useForm<CreateGroupForm>({
    resolver: zodResolver(createGroupSchema),
    defaultValues: { name: '', description: '' },
  });

  useEffect(() => {
    return () => {
      if (highlightTimerRef.current !== null) {
        window.clearTimeout(highlightTimerRef.current);
      }
    };
  }, []);

  // Buka form buat grup lalu scroll & sorot input nama grup
  const openAndScrollToCreateGroup = useCallback(() => {
    setShowCreate(true);
    setHighlightCreateForm(true);
    if (highlightTimerRef.current !== null) {
      window.clearTimeout(highlightTimerRef.current);
    }
    highlightTimerRef.current = window.setTimeout(() => {
      setHighlightCreateForm(false);
    }, 950);
    scrollToFormAndFocus(() => createGroupAnchorRef.current, 'group-name', 92);
  }, []);

  // Tutup form buat grup dan bersihkan error validasi
  const closeCreateGroup = useCallback(() => {
    setShowCreate(false);
    clearErrors();
    if (searchParams.get('create')) {
      router.replace('/groups', { scroll: false });
    }
  }, [clearErrors, router, searchParams]);

  // Tangani parameter URL ?create=1 dan ?tab=invitations otomatis
  useEffect(() => {
    if (searchParams.get('create') === '1') {
      openAndScrollToCreateGroup();
      // Immediately clear ?create=1 via replace so cancelling and tapping + again always works.
      router.replace('/groups', { scroll: false });
    } else if (searchParams.get('tab') === 'invitations') {
      setHighlightInvites(true);
      const timer = window.setTimeout(() => setHighlightInvites(false), 1200);
      scrollToFormAndFocus(() => invitesAnchorRef.current, undefined, 92);
      return () => window.clearTimeout(timer);
    }
  }, [searchParams, openAndScrollToCreateGroup, router]);

  // Dengarkan klik tombol FAB (+) untuk membuka form buat grup
  useEffect(() => {
    const onFabAction = () => {
      openAndScrollToCreateGroup();
    };
    window.addEventListener(FAB_ACTION_EVENT, onFabAction);
    return () => window.removeEventListener(FAB_ACTION_EVENT, onFabAction);
  }, [openAndScrollToCreateGroup]);

  // Tutup form buat grup saat pengguna menekan tombol Escape
  useEffect(() => {
    if (!showCreate) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        closeCreateGroup();
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [showCreate, closeCreateGroup]);

  // Query daftar grup milik user beserta pencarian & paginasi
  const groupsQuery = useQuery({
    queryKey: ['groups', q, page],
    enabled: Boolean(user),
    queryFn: () => {
      const params = new URLSearchParams({
        page: String(page),
        limit: '10',
      });
      if (q.trim()) {
        params.set('q', q.trim());
      }
      return apiFetch<PaginatedResponse<GroupListItem>>(
        `/groups?${params.toString()}`,
      );
    },
  });

  // Query daftar undangan masuk grup yang menunggu persetujuan
  const invitationsQuery = useQuery({
    queryKey: ['group-invitations'],
    enabled: Boolean(user),
    queryFn: () =>
      apiFetch<{ data: IncomingGroupInvitation[] }>('/groups/invitations'),
  });

  // Terima undangan masuk grup dan langsung gabung ke grup
  const acceptInviteMutation = useMutation({
    mutationFn: (invitationId: string) =>
      apiFetch<{ message: string; group: { id: string; name: string } }>(
        `/groups/invitations/${invitationId}/accept`,
        { method: 'PATCH' },
      ),
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ['group-invitations'] });
      queryClient.invalidateQueries({ queryKey: ['groups'] });
      queryClient.invalidateQueries({ queryKey: ['notifications'] });
      toast.success(res.message || 'Kamu berhasil bergabung ke grup!');
    },
    onError: (err) => {
      toast.error(
        err instanceof ApiError ? err.message : 'Gagal menerima undangan grup.',
      );
    },
  });

  // Tolak undangan masuk grup dari pengguna lain
  const rejectInviteMutation = useMutation({
    mutationFn: (invitationId: string) =>
      apiFetch<{ message: string }>(
        `/groups/invitations/${invitationId}/reject`,
        { method: 'PATCH' },
      ),
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ['group-invitations'] });
      queryClient.invalidateQueries({ queryKey: ['notifications'] });
      toast.success(res.message || 'Undangan grup ditolak.');
    },
    onError: (err) => {
      toast.error(
        err instanceof ApiError ? err.message : 'Gagal menolak undangan grup.',
      );
    },
  });

  const pendingInvitations = invitationsQuery.data?.data ?? [];
  const showInvitesBanner =
    pendingInvitations.length > 0 || searchParams.get('tab') === 'invitations';

  // Kirim data grup baru ke API lalu refresh daftar grup
  const createMutation = useMutation({
    mutationFn: (values: CreateGroupForm) =>
      apiFetch('/groups', {
        method: 'POST',
        body: JSON.stringify(values),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['groups'] });
      toast.success('Grup baru jadi, rek! Yuk undang teman-temanmu.');
      reset();
      setShowCreate(false);
    },
    onError: (err) => {
      toast.error(err instanceof ApiError ? err.message : 'Gagal membuat grup.');
    },
  });

  return (
    <AppShell>
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <OyenMascot
              mood={showCreate ? 'celebrate' : 'waving'}
              size={84}
              speech={
                showCreate
                  ? 'Asyik bikin grup baru, rek!'
                  : 'Pilih grupmu atau bikin baru~'
              }
              bubblePosition="top"
            />
            <div className="space-y-1">
              <h1 className="text-2xl sm:text-3xl font-extrabold text-ink">
                Grup Patungan
              </h1>
              <p className="text-sm text-slate-600">
                Kelompokkan event nongkrong, anak kos, atau liburan biar rapi.
              </p>
            </div>
          </div>
          <button
            type="button"
            aria-expanded={showCreate}
            onClick={() => {
              if (showCreate) {
                closeCreateGroup();
              } else {
                openAndScrollToCreateGroup();
              }
            }}
            className={`brutal-btn px-4 py-2.5 text-sm self-start sm:self-auto transition-colors ${
              showCreate
                ? 'bg-red-600 text-white hover:bg-red-700'
                : 'bg-butter text-ink'
            }`}
          >
            {showCreate ? (
              <>
                <X className="w-4 h-4" aria-hidden="true" />
                Batalkan
              </>
            ) : (
              <>
                <Plus className="w-4 h-4" aria-hidden="true" />
                Buat Grup Baru
              </>
            )}
          </button>
        </div>

        {showCreate ? (
          <section
            ref={createGroupAnchorRef}
            className={`brutal-card p-5 sm:p-6 bg-white space-y-4 scroll-mt-24 transition-all duration-300 ${
              highlightCreateForm ? 'ring-4 ring-butter' : ''
            }`}
          >
            <h2 className="font-extrabold text-lg text-ink">Buat Grup Baru</h2>
            <form
              onSubmit={handleSubmit((values) => createMutation.mutate(values))}
              className="space-y-4"
              noValidate
            >
              <div className="space-y-1.5">
                <label
                  htmlFor="group-name"
                  className="block text-sm font-bold text-ink"
                >
                  Nama Grup
                </label>
                <input
                  id="group-name"
                  type="text"
                  placeholder="Misal: Anak Kos, Liburan Malang"
                  aria-invalid={Boolean(errors.name)}
                  aria-describedby={errors.name ? 'group-name-error' : undefined}
                  className="brutal-input"
                  {...register('name')}
                />
                {errors.name ? (
                  <p
                    id="group-name-error"
                    className="text-xs font-semibold text-rose-600"
                    role="alert"
                  >
                    {errors.name.message}
                  </p>
                ) : null}
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="group-desc"
                  className="block text-sm font-bold text-ink"
                >
                  Deskripsi (Opsional)
                </label>
                <textarea
                  id="group-desc"
                  rows={2}
                  placeholder="Catatan singkat tentang grup ini"
                  className="brutal-input"
                  {...register('description')}
                />
                {errors.description ? (
                  <p className="text-xs font-semibold text-rose-600" role="alert">
                    {errors.description.message}
                  </p>
                ) : null}
              </div>

              <div className="flex flex-wrap gap-2">
                <button
                  type="submit"
                  disabled={createMutation.isPending}
                  className="brutal-btn bg-lime px-5 py-2.5 text-sm text-ink"
                >
                  {createMutation.isPending ? 'Menyimpan...' : 'Simpan Grup'}
                </button>
                <button
                  type="button"
                  onClick={closeCreateGroup}
                  className="brutal-btn bg-white px-4 py-2.5 text-sm text-ink"
                >
                  Batal
                </button>
              </div>
            </form>
          </section>
        ) : null}

        {showInvitesBanner ? (
          <section
            ref={invitesAnchorRef}
            className={`brutal-card p-5 bg-butter/40 space-y-3 scroll-mt-24 transition-all duration-300 ${
              highlightInvites ? 'ring-4 ring-ink' : ''
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <MailOpen className="w-7 h-7 text-ink" aria-hidden="true" />
                <h2 className="font-extrabold text-base sm:text-lg text-ink">
                  Undangan Masuk Grup ({pendingInvitations.length})
                </h2>
              </div>
              {pendingInvitations.length === 0 ? (
                <button
                  type="button"
                  onClick={() => router.replace('/groups', { scroll: false })}
                  className="text-xs font-bold underline text-slate-700 hover:text-ink"
                >
                  Tutup
                </button>
              ) : null}
            </div>

            {pendingInvitations.length === 0 ? (
              <p className="text-xs sm:text-sm font-semibold text-slate-700">
                Tidak ada undangan masuk grup yang menunggu konfirmasimu saat ini.
              </p>
            ) : (
              <div className="space-y-2.5">
                {pendingInvitations.map((inv) => {
                  const busy =
                    acceptInviteMutation.isPending ||
                    rejectInviteMutation.isPending;
                  return (
                    <div
                      key={inv.id}
                      className="p-4 rounded-xl border-2 border-ink bg-white flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-brutal-sm"
                    >
                      <div className="space-y-1 min-w-0">
                        <p className="font-extrabold text-base text-ink truncate">
                          {inv.group.name}
                        </p>
                        {inv.group.description ? (
                          <p className="text-xs text-slate-600 line-clamp-2">
                            {inv.group.description}
                          </p>
                        ) : null}
                        <p className="text-xs font-semibold text-slate-700">
                          Diundang oleh{' '}
                          <span className="font-extrabold text-ink">
                            {inv.inviter.name}
                          </span>{' '}
                          (@{inv.inviter.username}) · {inv.group.memberCount}{' '}
                          anggota · {inv.group.eventCount} event
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => acceptInviteMutation.mutate(inv.id)}
                          className="brutal-btn bg-lime px-3.5 py-2 text-xs text-ink"
                        >
                          <Check className="w-3.5 h-3.5" aria-hidden="true" />
                          Terima &amp; Masuk
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => rejectInviteMutation.mutate(inv.id)}
                          className="brutal-btn bg-coral px-3.5 py-2 text-xs text-ink"
                        >
                          <X className="w-3.5 h-3.5" aria-hidden="true" />
                          Tolak
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        ) : null}

        <div className="relative max-w-md">
          <Search
            className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2"
            aria-hidden="true"
          />
          <input
            type="search"
            aria-label="Cari grup"
            value={q}
            onChange={(e) => {
              setQ(e.target.value);
              setPage(1);
            }}
            placeholder="Cari nama grup..."
            className="brutal-input pl-10"
          />
        </div>

        {groupsQuery.isLoading ? (
          <LoadingCards count={3} />
        ) : groupsQuery.isError ? (
          <ErrorState
            message="Gagal memuat daftar grup."
            onRetry={() => groupsQuery.refetch()}
          />
        ) : (groupsQuery.data?.data.length ?? 0) === 0 ? (
          <EmptyState
            icon={<Users className="w-6 h-6 text-ink" aria-hidden="true" />}
            title="Belum ada grup nih, rek!"
            description="Bikin grup patungan pertamamu buat catat makan bareng atau jalan-jalan."
            action={
              <button
                type="button"
                onClick={openAndScrollToCreateGroup}
                className="brutal-btn bg-butter px-5 py-2.5 text-sm text-ink"
              >
                <Plus className="w-4 h-4" aria-hidden="true" />
                Bikin Grup Sek!
              </button>
            }
          />
        ) : (
          <div className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {groupsQuery.data!.data.map((group) => (
                <Link
                  key={group.id}
                  href={`/groups/${group.id}`}
                  className="brutal-card p-5 bg-white hover:-translate-y-0.5 transition-transform flex flex-col justify-between gap-4"
                >
                  <div className="space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <h2 className="font-extrabold text-lg text-ink">
                        {group.name}
                      </h2>
                      <span
                        className={`brutal-badge ${
                          group.myRole === 'ADMIN' ? 'bg-butter' : 'bg-sky'
                        } text-ink`}
                      >
                        {group.myRole}
                      </span>
                    </div>
                    {group.description ? (
                      <p className="text-sm text-slate-600 line-clamp-2">
                        {group.description}
                      </p>
                    ) : null}
                  </div>

                  <div className="flex items-center justify-between pt-3 border-t-2 border-dashed border-slate-200 text-xs font-bold text-slate-700">
                    <div className="flex items-center gap-4">
                      <span className="inline-flex items-center gap-1">
                        <Users className="w-3.5 h-3.5" aria-hidden="true" />
                        {group.memberCount} anggota
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Calendar className="w-3.5 h-3.5" aria-hidden="true" />
                        {group.eventCount} event
                      </span>
                    </div>
                    <span className="inline-flex items-center gap-1 text-ink">
                      Buka
                      <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                    </span>
                  </div>
                </Link>
              ))}
            </div>

            <PaginationBar
              meta={groupsQuery.data?.meta}
              onPageChange={setPage}
            />
          </div>
        )}
      </div>
    </AppShell>
  );
}

// Halaman daftar grup dibungkus Suspense untuk baca parameter URL
export default function GroupsPage() {
  return (
    <Suspense
      fallback={
        <AppShell>
          <LoadingCards count={3} />
        </AppShell>
      }
    >
      <GroupsContent />
    </Suspense>
  );
}

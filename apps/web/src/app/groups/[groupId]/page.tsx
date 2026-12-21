'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowLeft,
  Calendar,
  Clock,
  Crown,
  Edit3,
  Plus,
  Receipt,
  Search,
  Trash2,
  UserMinus,
  UserPlus,
  X,
} from 'lucide-react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useForm } from 'react-hook-form';
import { toast } from 'sonner';
import { z } from 'zod';
import { AppShell, FAB_ACTION_EVENT } from '@/components/layout/app-shell';
import { OyenMascot } from '@/components/mascot/oyen-mascot';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import {
  EmptyState,
  ErrorState,
  LoadingCards,
  PaginationBar,
  StatusBadge,
} from '@/components/ui/state-blocks';
import { useAuth } from '@/hooks/use-auth';
import {
  ApiError,
  apiFetch,
  getProtectedFileUrl,
  PaginatedResponse,
} from '@/lib/api';
import { formatDateId, formatRupiah, getInitials } from '@/lib/format';
import { scrollToFormAndFocus } from '@/lib/scroll';

interface GroupMemberItem {
  id: string;
  userId: string;
  role: 'ADMIN' | 'MEMBER';
  joinedAt: string;
  user: {
    id: string;
    name: string;
    username: string;
    avatarPath: string | null;
  };
}

interface PendingInvitationItem {
  id: string;
  groupId: string;
  status: 'PENDING';
  createdAt: string;
  invitee: {
    id: string;
    name: string;
    username: string;
    avatarPath: string | null;
  };
  inviter: {
    id: string;
    name: string;
    username: string;
  };
}

interface GroupDetail {
  id: string;
  name: string;
  description: string | null;
  myRole: 'ADMIN' | 'MEMBER';
  members: GroupMemberItem[];
  pendingInvitations?: PendingInvitationItem[];
}

interface EventListItem {
  id: string;
  title: string;
  description: string | null;
  eventDate: string;
  status: 'OPEN' | 'SETTLED';
  expenseCount: number;
  totalExpenseAmount: number;
}

interface FriendRecord {
  id: string;
  user: {
    id: string;
    name: string;
    username: string;
  };
}

const createEventSchema = z.object({
  title: z
    .string()
    .trim()
    .min(2, 'Judul event minimal 2 karakter.')
    .max(120, 'Judul event maksimal 120 karakter.'),
  description: z.string().trim().max(400).optional(),
  eventDate: z.string().min(1, 'Tanggal event wajib diisi.'),
});

type CreateEventForm = z.infer<typeof createEventSchema>;

export default function GroupDetailPage() {
  const params = useParams<{ groupId: string }>();
  const groupId = params.groupId;
  const router = useRouter();
  const queryClient = useQueryClient();
  const { user } = useAuth();

  // Event filters
  const [q, setQ] = useState('');
  const [status, setStatus] = useState<'ALL' | 'OPEN' | 'SETTLED'>('ALL');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [page, setPage] = useState(1);

  // Toggles & inline forms
  const [showCreateEvent, setShowCreateEvent] = useState(false);
  const [highlightCreateForm, setHighlightCreateForm] = useState(false);
  const [showEditGroup, setShowEditGroup] = useState(false);
  const [editName, setEditName] = useState('');
  const [editDesc, setEditDesc] = useState('');
  const [memberIdentifier, setMemberIdentifier] = useState('');
  const [selectedFriendId, setSelectedFriendId] = useState('');
  const [confirmState, setConfirmState] = useState<
    | null
    | { type: 'delete-group' }
    | { type: 'remove-member'; userId: string; name: string; isSelf: boolean }
    | { type: 'promote-member'; userId: string; name: string }
    | { type: 'cancel-invite'; invitationId: string; name: string }
  >(null);

  const createEventAnchorRef = useRef<HTMLDivElement>(null);
  const editGroupFormRef = useRef<HTMLDivElement>(null);
  const highlightTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (highlightTimerRef.current !== null) {
        window.clearTimeout(highlightTimerRef.current);
      }
    };
  }, []);

  const openAndScrollToCreateEvent = useCallback(() => {
    setShowCreateEvent(true);
    setHighlightCreateForm(true);
    if (highlightTimerRef.current !== null) {
      window.clearTimeout(highlightTimerRef.current);
    }
    highlightTimerRef.current = window.setTimeout(() => {
      setHighlightCreateForm(false);
    }, 950);

    scrollToFormAndFocus(() => createEventAnchorRef.current, 'event-title', 92);
  }, []);

  useEffect(() => {
    const onFabAction = () => {
      openAndScrollToCreateEvent();
    };
    window.addEventListener(FAB_ACTION_EVENT, onFabAction);
    return () => window.removeEventListener(FAB_ACTION_EVENT, onFabAction);
  }, [openAndScrollToCreateEvent]);

  useEffect(() => {
    if (confirmState || (!showCreateEvent && !showEditGroup)) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setShowCreateEvent(false);
        setShowEditGroup(false);
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [confirmState, showCreateEvent, showEditGroup]);

  const groupQuery = useQuery({
    queryKey: ['group', groupId],
    enabled: Boolean(user),
    queryFn: async () => {
      const res = await apiFetch<{ group: GroupDetail }>(`/groups/${groupId}`);
      return res.group;
    },
  });

  const eventsQuery = useQuery({
    queryKey: ['group-events', groupId, q, status, from, to, page],
    enabled: Boolean(user),
    queryFn: () => {
      const sp = new URLSearchParams({ page: String(page), limit: '10' });
      if (q.trim()) sp.set('q', q.trim());
      if (status !== 'ALL') sp.set('status', status);
      if (from) sp.set('from', from);
      if (to) sp.set('to', to);
      return apiFetch<PaginatedResponse<EventListItem>>(
        `/groups/${groupId}/events?${sp.toString()}`,
      );
    },
  });

  const friendsQuery = useQuery({
    queryKey: ['friends', 'ACCEPTED', 'for-group-add'],
    enabled: Boolean(user) && groupQuery.data?.myRole === 'ADMIN',
    queryFn: () =>
      apiFetch<PaginatedResponse<FriendRecord>>('/friends?status=ACCEPTED&limit=50'),
  });

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<CreateEventForm>({
    resolver: zodResolver(createEventSchema),
    defaultValues: {
      title: '',
      description: '',
      eventDate: new Date().toISOString().slice(0, 10),
    },
  });

  const createEventMutation = useMutation({
    mutationFn: (values: CreateEventForm) =>
      apiFetch(`/groups/${groupId}/events`, {
        method: 'POST',
        body: JSON.stringify({
          title: values.title,
          description: values.description || undefined,
          eventDate: new Date(`${values.eventDate}T12:00:00.000Z`).toISOString(),
        }),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['group-events', groupId] });
      toast.success('Event baru beres dibuat, rek! Langsung catat pengeluarannya.');
      reset({
        title: '',
        description: '',
        eventDate: new Date().toISOString().slice(0, 10),
      });
      setShowCreateEvent(false);
    },
    onError: (err) => {
      toast.error(err instanceof ApiError ? err.message : 'Gagal membuat event.');
    },
  });

  const updateGroupMutation = useMutation({
    mutationFn: () =>
      apiFetch(`/groups/${groupId}`, {
        method: 'PATCH',
        body: JSON.stringify({ name: editName, description: editDesc }),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['group', groupId] });
      queryClient.invalidateQueries({ queryKey: ['groups'] });
      toast.success('Info grup diperbarui.');
      setShowEditGroup(false);
    },
    onError: (err) => {
      toast.error(err instanceof ApiError ? err.message : 'Gagal mengubah grup.');
    },
  });

  const deleteGroupMutation = useMutation({
    mutationFn: () => apiFetch(`/groups/${groupId}`, { method: 'DELETE' }),
    onSuccess: () => {
      setConfirmState(null);
      queryClient.invalidateQueries({ queryKey: ['groups'] });
      toast.success('Grup dihapus.');
      router.replace('/groups');
    },
    onError: (err) => {
      setConfirmState(null);
      toast.error(err instanceof ApiError ? err.message : 'Gagal menghapus grup.');
    },
  });

  const addMemberMutation = useMutation({
    mutationFn: (payload: { userId?: string; identifier?: string }) =>
      apiFetch<{
        addedDirectly?: boolean;
        invitationPending?: boolean;
        message?: string;
      }>(`/groups/${groupId}/members`, {
        method: 'POST',
        body: JSON.stringify(payload),
      }),
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ['group', groupId] });
      setMemberIdentifier('');
      setSelectedFriendId('');
      if (res.invitationPending) {
        toast.info(
          res.message ||
            'Undangan terkirim! Pengguna perlu menyetujui dulu sebelum masuk grup.',
        );
      } else {
        toast.success(res.message || 'Anggota baru masuk grup, rek!');
      }
    },
    onError: (err) => {
      toast.error(
        err instanceof ApiError ? err.message : 'Gagal menambahkan anggota.',
      );
    },
  });

  const cancelInviteMutation = useMutation({
    mutationFn: (invitationId: string) =>
      apiFetch(`/groups/${groupId}/invitations/${invitationId}`, {
        method: 'DELETE',
      }),
    onSuccess: () => {
      setConfirmState(null);
      queryClient.invalidateQueries({ queryKey: ['group', groupId] });
      toast.success('Undangan masuk grup dibatalkan.');
    },
    onError: (err) => {
      setConfirmState(null);
      toast.error(
        err instanceof ApiError ? err.message : 'Gagal membatalkan undangan.',
      );
    },
  });

  const promoteMemberMutation = useMutation({
    mutationFn: (targetUserId: string) =>
      apiFetch(`/groups/${groupId}/members/${targetUserId}/promote`, {
        method: 'PATCH',
      }),
    onSuccess: () => {
      setConfirmState(null);
      queryClient.invalidateQueries({ queryKey: ['group', groupId] });
      toast.success('Hak Admin berhasil diberikan ke anggota tersebut!');
    },
    onError: (err) => {
      setConfirmState(null);
      toast.error(
        err instanceof ApiError ? err.message : 'Gagal menjadikan anggota sebagai Admin.',
      );
    },
  });

  const removeMemberMutation = useMutation({
    mutationFn: (targetUserId: string) =>
      apiFetch(`/groups/${groupId}/members/${targetUserId}`, {
        method: 'DELETE',
      }),
    onSuccess: (_data, targetUserId) => {
      setConfirmState(null);
      queryClient.invalidateQueries({ queryKey: ['group', groupId] });
      queryClient.invalidateQueries({ queryKey: ['groups'] });
      if (targetUserId === user?.id) {
        toast.success('Kamu sudah keluar dari grup.');
        router.replace('/groups');
      } else {
        toast.success('Anggota dikeluarkan dari grup.');
      }
    },
    onError: (err) => {
      setConfirmState(null);
      toast.error(
        err instanceof ApiError ? err.message : 'Gagal menghapus anggota.',
      );
    },
  });

  const group = groupQuery.data;
  const isAdmin = group?.myRole === 'ADMIN';
  const existingMemberIds = new Set(group?.members.map((m) => m.userId) ?? []);
  const availableFriends = (friendsQuery.data?.data ?? []).filter(
    (f) => !existingMemberIds.has(f.user.id),
  );

  return (
    <AppShell>
      <div className="space-y-6">
        <Link
          href="/groups"
          className="inline-flex items-center gap-1.5 text-sm font-bold text-slate-700 hover:text-ink"
        >
          <ArrowLeft className="w-4 h-4" aria-hidden="true" />
          Kembali ke Daftar Grup
        </Link>

        {groupQuery.isLoading ? (
          <LoadingCards count={2} />
        ) : groupQuery.isError || !group ? (
          <ErrorState
            message={
              groupQuery.error instanceof ApiError
                ? groupQuery.error.message
                : 'Gagal memuat detail grup.'
            }
            onRetry={() => groupQuery.refetch()}
          />
        ) : (
          <>
            {/* Group Header */}
            <section className="brutal-card p-6 bg-white space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                <div className="flex items-start gap-4">
                  <OyenMascot
                    mood={showCreateEvent ? 'celebrate' : 'curious'}
                    size={80}
                    speech={
                      showCreateEvent
                        ? 'Wih ada acara baru apa nih?'
                        : `${group.members.length} anggota siap patungan!`
                    }
                    bubblePosition="top"
                  />
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <h1 className="text-2xl sm:text-3xl font-extrabold text-ink">
                        {group.name}
                      </h1>
                      <span
                        className={`brutal-badge ${
                          isAdmin ? 'bg-butter' : 'bg-sky'
                        } text-ink`}
                      >
                        {group.myRole}
                      </span>
                    </div>
                    {group.description ? (
                      <p className="text-sm text-slate-600">{group.description}</p>
                    ) : null}
                  </div>
                </div>

                {isAdmin ? (
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      aria-expanded={showEditGroup}
                      onClick={() => {
                        if (showEditGroup) {
                          setShowEditGroup(false);
                        } else {
                          setEditName(group.name);
                          setEditDesc(group.description ?? '');
                          setShowEditGroup(true);
                          scrollToFormAndFocus(
                            () => editGroupFormRef.current,
                            'edit-group-name',
                            110,
                          );
                        }
                      }}
                      className={`brutal-btn px-3.5 py-2 text-xs transition-colors ${
                        showEditGroup
                          ? 'bg-red-600 text-white hover:bg-red-700'
                          : 'bg-white text-ink'
                      }`}
                    >
                      {showEditGroup ? (
                        <>
                          <X className="w-3.5 h-3.5" aria-hidden="true" />
                          Batalkan
                        </>
                      ) : (
                        <>
                          <Edit3 className="w-3.5 h-3.5" aria-hidden="true" />
                          Edit Grup
                        </>
                      )}
                    </button>
                    <button
                      type="button"
                      disabled={deleteGroupMutation.isPending}
                      title={
                        group.members.length > 1
                          ? 'Grup hanya bisa dihapus jika semua peserta lain sudah lunas dan keluar (tinggal admin sendiri)'
                          : 'Hapus grup ini (hanya jika semua event sudah lunas)'
                      }
                      onClick={() => {
                        if (group.members.length > 1) {
                          toast.info(
                            'Grup belum bisa dihapus karena masih ada anggota lain. Semua peserta harus lunas & keluar dulu, atau jadikan anggota lain Admin sebelum kamu keluar.',
                          );
                          return;
                        }
                        setConfirmState({ type: 'delete-group' });
                      }}
                      className={`brutal-btn px-3.5 py-2 text-xs text-ink ${
                        group.members.length > 1
                          ? 'bg-slate-100 opacity-75'
                          : 'bg-coral'
                      }`}
                    >
                      <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                      Hapus
                    </button>
                  </div>
                ) : null}
              </div>

              {showEditGroup && isAdmin ? (
                <div
                  ref={editGroupFormRef}
                  className="pt-4 border-t-2 border-dashed border-slate-200 space-y-3"
                >
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <label htmlFor="edit-group-name" className="text-xs font-bold">
                        Nama Grup
                      </label>
                      <input
                        id="edit-group-name"
                        value={editName}
                        onChange={(e) => setEditName(e.target.value)}
                        className="brutal-input py-2 text-sm"
                      />
                    </div>
                    <div className="space-y-1">
                      <label htmlFor="edit-group-desc" className="text-xs font-bold">
                        Deskripsi
                      </label>
                      <input
                        id="edit-group-desc"
                        value={editDesc}
                        onChange={(e) => setEditDesc(e.target.value)}
                        className="brutal-input py-2 text-sm"
                      />
                    </div>
                  </div>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      disabled={updateGroupMutation.isPending}
                      onClick={() => updateGroupMutation.mutate()}
                      className="brutal-btn bg-lime px-4 py-2 text-xs text-ink"
                    >
                      Simpan Perubahan
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowEditGroup(false)}
                      className="brutal-btn bg-white px-4 py-2 text-xs text-ink"
                    >
                      Batal
                    </button>
                  </div>
                </div>
              ) : null}
            </section>

            {/* Grid: Events (left/main) + Members (right) */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              {/* Events Column */}
              <section className="lg:col-span-2 space-y-4">
                <div
                  ref={createEventAnchorRef}
                  className="flex flex-wrap items-center justify-between gap-3 scroll-mt-24"
                >
                  <h2 className="text-xl font-extrabold text-ink">
                    Daftar Event
                  </h2>
                  <button
                    type="button"
                    aria-expanded={showCreateEvent}
                    onClick={() => {
                      if (showCreateEvent) {
                        setShowCreateEvent(false);
                      } else {
                        openAndScrollToCreateEvent();
                      }
                    }}
                    className={`brutal-btn px-4 py-2 text-sm transition-colors ${
                      showCreateEvent
                        ? 'bg-red-600 text-white hover:bg-red-700'
                        : 'bg-butter text-ink'
                    }`}
                  >
                    {showCreateEvent ? (
                      <>
                        <X className="w-4 h-4" aria-hidden="true" />
                        Batalkan
                      </>
                    ) : (
                      <>
                        <Plus className="w-4 h-4" aria-hidden="true" />
                        Tambah Event
                      </>
                    )}
                  </button>
                </div>

                {showCreateEvent ? (
                  <form
                    onSubmit={handleSubmit((values) =>
                      createEventMutation.mutate(values),
                    )}
                    className={`brutal-card p-5 bg-white space-y-4 transition-all duration-300 ${
                      highlightCreateForm ? 'ring-4 ring-butter' : ''
                    }`}
                    noValidate
                  >
                    <h3 className="font-extrabold text-base text-ink">
                      Buat Event Baru
                    </h3>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div className="space-y-1">
                        <label
                          htmlFor="event-title"
                          className="text-xs font-bold text-ink"
                        >
                          Judul Event
                        </label>
                        <input
                          id="event-title"
                          placeholder="Misal: Makan Sate Klopo"
                          className="brutal-input py-2 text-sm"
                          {...register('title')}
                        />
                        {errors.title ? (
                          <p className="text-xs font-semibold text-rose-600" role="alert">
                            {errors.title.message}
                          </p>
                        ) : null}
                      </div>
                      <div className="space-y-1">
                        <label
                          htmlFor="event-date"
                          className="text-xs font-bold text-ink"
                        >
                          Tanggal Event
                        </label>
                        <input
                          id="event-date"
                          type="date"
                          className="brutal-input py-2 text-sm"
                          {...register('eventDate')}
                        />
                        {errors.eventDate ? (
                          <p className="text-xs font-semibold text-rose-600" role="alert">
                            {errors.eventDate.message}
                          </p>
                        ) : null}
                      </div>
                    </div>
                    <div className="space-y-1">
                      <label
                        htmlFor="event-desc"
                        className="text-xs font-bold text-ink"
                      >
                        Catatan (Opsional)
                      </label>
                      <input
                        id="event-desc"
                        placeholder="Deskripsi singkat event"
                        className="brutal-input py-2 text-sm"
                        {...register('description')}
                      />
                    </div>
                    <div className="flex gap-2">
                      <button
                        type="submit"
                        disabled={createEventMutation.isPending}
                        className="brutal-btn bg-lime px-4 py-2 text-xs text-ink"
                      >
                        {createEventMutation.isPending
                          ? 'Menyimpan...'
                          : 'Buat Event'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setShowCreateEvent(false)}
                        className="brutal-btn bg-white px-4 py-2 text-xs text-ink"
                      >
                        Batal
                      </button>
                    </div>
                  </form>
                ) : null}

                {/* Event Filters */}
                <div className="brutal-card p-4 bg-white grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3 items-end">
                  <div className="space-y-1">
                    <label
                      htmlFor="filter-event-q"
                      className="block text-[11px] font-bold text-slate-600"
                    >
                      Cari Event
                    </label>
                    <div className="relative">
                      <Search
                        className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2"
                        aria-hidden="true"
                      />
                      <input
                        id="filter-event-q"
                        type="search"
                        aria-label="Cari event"
                        value={q}
                        onChange={(e) => {
                          setQ(e.target.value);
                          setPage(1);
                        }}
                        placeholder="Cari judul..."
                        className="brutal-input pl-9 py-2 text-xs"
                      />
                    </div>
                  </div>

                  <div className="space-y-1">
                    <label
                      htmlFor="filter-event-status"
                      className="block text-[11px] font-bold text-slate-600"
                    >
                      Status
                    </label>
                    <select
                      id="filter-event-status"
                      aria-label="Filter status event"
                      value={status}
                      onChange={(e) => {
                        setStatus(e.target.value as 'ALL' | 'OPEN' | 'SETTLED');
                        setPage(1);
                      }}
                      className="brutal-input py-2 text-xs font-bold"
                    >
                      <option value="ALL">Semua Status</option>
                      <option value="OPEN">Belum Lunas (OPEN)</option>
                      <option value="SETTLED">Lunas (SETTLED)</option>
                    </select>
                  </div>

                  <div className="space-y-1">
                    <label
                      htmlFor="filter-event-from"
                      className="block text-[11px] font-bold text-slate-600"
                    >
                      Dari Tanggal
                    </label>
                    <input
                      id="filter-event-from"
                      type="date"
                      aria-label="Dari tanggal"
                      value={from}
                      onChange={(e) => {
                        setFrom(e.target.value);
                        setPage(1);
                      }}
                      className="brutal-input py-2 text-xs"
                    />
                  </div>

                  <div className="space-y-1">
                    <label
                      htmlFor="filter-event-to"
                      className="block text-[11px] font-bold text-slate-600"
                    >
                      Sampai Tanggal
                    </label>
                    <input
                      id="filter-event-to"
                      type="date"
                      aria-label="Sampai tanggal"
                      value={to}
                      onChange={(e) => {
                        setTo(e.target.value);
                        setPage(1);
                      }}
                      className="brutal-input py-2 text-xs"
                    />
                  </div>
                </div>

                {eventsQuery.isLoading ? (
                  <LoadingCards count={3} />
                ) : eventsQuery.isError ? (
                  <ErrorState
                    message="Gagal memuat daftar event."
                    onRetry={() => eventsQuery.refetch()}
                  />
                ) : (eventsQuery.data?.data.length ?? 0) === 0 ? (
                  <EmptyState
                    icon={<Calendar className="w-6 h-6 text-ink" aria-hidden="true" />}
                    title="Belum ada event di grup ini, rek!"
                    description="Buat event baru buat mulai mencatat pengeluaran patungan."
                    action={
                      <button
                        type="button"
                        onClick={openAndScrollToCreateEvent}
                        className="brutal-btn bg-butter px-4 py-2 text-sm text-ink"
                      >
                        <Plus className="w-4 h-4" aria-hidden="true" />
                        Buat Event Pertama
                      </button>
                    }
                  />
                ) : (
                  <div className="space-y-3">
                    {eventsQuery.data!.data.map((ev) => (
                      <Link
                        key={ev.id}
                        href={`/events/${ev.id}`}
                        className="brutal-card p-5 bg-white hover:-translate-y-0.5 transition-transform flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                      >
                        <div className="space-y-1 min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <h3 className="font-extrabold text-base text-ink truncate">
                              {ev.title}
                            </h3>
                            <StatusBadge status={ev.status} />
                          </div>
                          {ev.description ? (
                            <p className="text-xs text-slate-600 truncate">
                              {ev.description}
                            </p>
                          ) : null}
                          <div className="flex items-center gap-3 text-xs font-semibold text-slate-500 pt-1">
                            <span className="inline-flex items-center gap-1">
                              <Calendar className="w-3.5 h-3.5" aria-hidden="true" />
                              {formatDateId(ev.eventDate)}
                            </span>
                            <span className="inline-flex items-center gap-1">
                              <Receipt className="w-3.5 h-3.5" aria-hidden="true" />
                              {ev.expenseCount} pengeluaran
                            </span>
                          </div>
                        </div>
                        <div className="text-left sm:text-right shrink-0">
                          <p className="text-[11px] font-bold uppercase text-slate-500">
                            Total Pengeluaran
                          </p>
                          <p className="text-lg font-extrabold text-ink rupiah">
                            {formatRupiah(ev.totalExpenseAmount)}
                          </p>
                        </div>
                      </Link>
                    ))}

                    <PaginationBar
                      meta={eventsQuery.data?.meta}
                      onPageChange={setPage}
                    />
                  </div>
                )}
              </section>

              {/* Members Column */}
              <aside className="space-y-4">
                <div className="brutal-card p-5 bg-white space-y-4">
                  <h2 className="text-lg font-extrabold text-ink">
                    Anggota ({group.members.length})
                  </h2>

                  <div className="space-y-2.5">
                    {group.members.map((m) => {
                      const canRemove =
                        (isAdmin && m.userId !== user?.id) ||
                        m.userId === user?.id;
                      return (
                        <div
                          key={m.id}
                          className="flex items-center justify-between gap-2 p-2.5 rounded-xl border-[1.5px] border-ink bg-canvas"
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            {m.user.avatarPath ? (
                              <img
                                src={getProtectedFileUrl(
                                  'avatars',
                                  m.user.id,
                                  m.user.avatarPath,
                                )}
                                alt={m.user.name}
                                className="w-8 h-8 rounded-full object-cover border border-ink"
                              />
                            ) : (
                              <div className="w-8 h-8 rounded-full bg-butter border border-ink flex items-center justify-center text-xs font-extrabold">
                                {getInitials(m.user.name)}
                              </div>
                            )}
                            <div className="min-w-0">
                              <p className="text-xs font-extrabold text-ink truncate">
                                {m.user.name}{' '}
                                {m.role === 'ADMIN' ? (
                                  <span className="text-[10px] px-1.5 py-0.5 rounded bg-butter border border-ink ml-1">
                                    ADMIN
                                  </span>
                                ) : null}
                              </p>
                              <p className="text-[11px] text-slate-600 truncate">
                                @{m.user.username}
                              </p>
                            </div>
                          </div>

                          <div className="flex items-center gap-1.5 shrink-0">
                            {isAdmin && m.role !== 'ADMIN' ? (
                              <button
                                type="button"
                                disabled={promoteMemberMutation.isPending}
                                onClick={() =>
                                  setConfirmState({
                                    type: 'promote-member',
                                    userId: m.userId,
                                    name: m.user.name,
                                  })
                                }
                                aria-label={`Jadikan ${m.user.name} sebagai Admin`}
                                title="Jadikan Admin"
                                className="p-1.5 rounded-lg border-[1.5px] border-ink bg-white hover:bg-butter transition-colors"
                              >
                                <Crown className="w-3.5 h-3.5" aria-hidden="true" />
                              </button>
                            ) : null}

                            {canRemove ? (
                              <button
                                type="button"
                                disabled={removeMemberMutation.isPending}
                                onClick={() =>
                                  setConfirmState({
                                    type: 'remove-member',
                                    userId: m.userId,
                                    name: m.user.name,
                                    isSelf: m.userId === user?.id,
                                  })
                                }
                                aria-label={
                                  m.userId === user?.id
                                    ? 'Keluar dari grup'
                                    : `Keluarkan ${m.user.name}`
                                }
                                title={
                                  m.userId === user?.id ? 'Keluar grup' : 'Keluarkan'
                                }
                                className="p-1.5 rounded-lg border-[1.5px] border-ink bg-white hover:bg-coral transition-colors"
                              >
                                <UserMinus className="w-3.5 h-3.5" aria-hidden="true" />
                              </button>
                            ) : null}
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {isAdmin ? (
                    <div className="pt-4 border-t-2 border-dashed border-slate-200 space-y-3">
                      <h3 className="text-xs font-extrabold uppercase tracking-wide text-slate-600">
                        Tambah Anggota
                      </h3>

                      {availableFriends.length > 0 ? (
                        <div className="flex gap-2">
                          <select
                            aria-label="Pilih dari daftar teman"
                            value={selectedFriendId}
                            onChange={(e) => setSelectedFriendId(e.target.value)}
                            className="brutal-input py-2 text-xs flex-1"
                          >
                            <option value="">Pilih dari teman...</option>
                            {availableFriends.map((f) => (
                              <option key={f.user.id} value={f.user.id}>
                                {f.user.name} (@{f.user.username})
                              </option>
                            ))}
                          </select>
                          <button
                            type="button"
                            disabled={!selectedFriendId || addMemberMutation.isPending}
                            onClick={() =>
                              addMemberMutation.mutate({ userId: selectedFriendId })
                            }
                            className="brutal-btn bg-lime px-3 py-2 text-xs text-ink"
                            aria-label="Tambahkan teman ke grup"
                          >
                            <UserPlus className="w-4 h-4" aria-hidden="true" />
                          </button>
                        </div>
                      ) : null}

                      <form
                        onSubmit={(e) => {
                          e.preventDefault();
                          if (memberIdentifier.trim()) {
                            addMemberMutation.mutate({
                              identifier: memberIdentifier.trim(),
                            });
                          }
                        }}
                        className="flex gap-2"
                      >
                        <input
                          type="text"
                          aria-label="Tambah lewat username atau email persis"
                          value={memberIdentifier}
                          onChange={(e) => setMemberIdentifier(e.target.value)}
                          placeholder="Username / email persis"
                          className="brutal-input py-2 text-xs flex-1"
                        />
                        <button
                          type="submit"
                          disabled={
                            !memberIdentifier.trim() || addMemberMutation.isPending
                          }
                          className="brutal-btn bg-butter px-3 py-2 text-xs text-ink"
                        >
                          Undang
                        </button>
                      </form>
                      <p className="text-[11px] text-slate-600 leading-relaxed">
                        Teman yang sudah terhubung langsung masuk grup. Pengguna
                        yang belum berteman akan menerima{' '}
                        <span className="font-bold text-ink">
                          undangan verifikasi
                        </span>{' '}
                        terlebih dulu.
                      </p>

                      {(group.pendingInvitations?.length ?? 0) > 0 ? (
                        <div className="pt-3 border-t border-dashed border-slate-300 space-y-2">
                          <h4 className="text-[11px] font-extrabold uppercase tracking-wide text-slate-600 flex items-center gap-1.5">
                            <Clock className="w-3.5 h-3.5" aria-hidden="true" />
                            Menunggu Persetujuan ({group.pendingInvitations!.length})
                          </h4>
                          <div className="space-y-1.5">
                            {group.pendingInvitations!.map((inv) => (
                              <div
                                key={inv.id}
                                className="flex items-center justify-between gap-2 p-2 rounded-xl border border-dashed border-ink bg-butter/30"
                              >
                                <div className="min-w-0">
                                  <p className="text-xs font-extrabold text-ink truncate">
                                    {inv.invitee.name}
                                  </p>
                                  <p className="text-[11px] text-slate-600 truncate">
                                    @{inv.invitee.username} · Menunggu
                                  </p>
                                </div>
                                <button
                                  type="button"
                                  disabled={cancelInviteMutation.isPending}
                                  onClick={() =>
                                    setConfirmState({
                                      type: 'cancel-invite',
                                      invitationId: inv.id,
                                      name: inv.invitee.name,
                                    })
                                  }
                                  aria-label={`Batalkan undangan ${inv.invitee.name}`}
                                  title="Batalkan undangan"
                                  className="p-1.5 rounded-lg border-[1.5px] border-ink bg-white hover:bg-coral transition-colors shrink-0"
                                >
                                  <X className="w-3.5 h-3.5" aria-hidden="true" />
                                </button>
                              </div>
                            ))}
                          </div>
                        </div>
                      ) : null}
                    </div>
                  ) : null}
                </div>
              </aside>
            </div>
          </>
        )}
      </div>

      <ConfirmDialog
        open={Boolean(confirmState)}
        variant={
          confirmState?.type === 'promote-member' ? 'primary' : 'danger'
        }
        title={
          confirmState?.type === 'delete-group'
            ? `Hapus grup "${group?.name ?? ''}"?`
            : confirmState?.type === 'promote-member'
              ? `Jadikan ${confirmState.name} sebagai Admin?`
              : confirmState?.type === 'cancel-invite'
                ? `Batalkan undangan untuk ${confirmState.name}?`
                : confirmState?.type === 'remove-member' && confirmState.isSelf
                  ? `Keluar dari grup "${group?.name ?? ''}"?`
                  : `Keluarkan ${confirmState?.type === 'remove-member' ? confirmState.name : ''}?`
        }
        description={
          confirmState?.type === 'delete-group'
            ? 'Semua event dan riwayat lunas di grup ini akan dihapus permanen. Pastikan kamu tidak membutuhkan catatan ini lagi.'
            : confirmState?.type === 'promote-member'
              ? `${confirmState.name} akan memiliki hak Admin (mengubah grup, mengundang anggota, dan meneruskan pengelolaan grup jika kamu keluar setelah semua saldo lunas).`
              : confirmState?.type === 'cancel-invite'
                ? `Undangan masuk grup untuk ${confirmState.name} akan dicabut sehingga ia tidak lagi melihat permintaan ini.`
                : confirmState?.type === 'remove-member' && confirmState.isSelf
                  ? 'Kamu hanya bisa keluar jika seluruh saldo & konfirmasi pelunasanmu di grup ini sudah Rp0 (lunas). Jika kamu satu-satunya admin dan masih ada anggota lain, jadikan anggota lain Admin terlebih dahulu.'
                  : 'Anggota hanya bisa dikeluarkan jika seluruh saldo & konfirmasi pelunasannya di grup ini sudah Rp0 (lunas).'
        }
        confirmLabel={
          confirmState?.type === 'delete-group'
            ? 'Hapus Grup'
            : confirmState?.type === 'promote-member'
              ? 'Jadikan Admin'
              : confirmState?.type === 'cancel-invite'
                ? 'Batalkan Undangan'
                : confirmState?.type === 'remove-member' && confirmState.isSelf
                  ? 'Keluar dari Grup'
                  : 'Keluarkan Anggota'
        }
        isPending={
          deleteGroupMutation.isPending ||
          removeMemberMutation.isPending ||
          promoteMemberMutation.isPending ||
          cancelInviteMutation.isPending
        }
        onCancel={() => setConfirmState(null)}
        onConfirm={() => {
          if (!confirmState) return;
          if (confirmState.type === 'delete-group') {
            deleteGroupMutation.mutate();
          } else if (confirmState.type === 'promote-member') {
            promoteMemberMutation.mutate(confirmState.userId);
          } else if (confirmState.type === 'cancel-invite') {
            cancelInviteMutation.mutate(confirmState.invitationId);
          } else {
            removeMemberMutation.mutate(confirmState.userId);
          }
        }}
      />
    </AppShell>
  );
}

'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowLeft,
  ArrowRight,
  Calendar,
  Check,
  Edit3,
  Image as ImageIcon,
  Plus,
  Receipt,
  ScanLine,
  Search,
  Trash2,
  Wallet,
  X,
} from '@/components/icons/pixel-icons';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { useCallback, useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import {
  EditableExpenseData,
  EventMemberOption,
  ExpenseForm,
} from '@/components/expenses/expense-form';
import {
  ReceiptScannerPanel,
  ScannedReceiptOutput,
} from '@/components/expenses/receipt-scanner-panel';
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
import { triggerLunasConfetti } from '@/lib/confetti';
import { formatDateId, formatRupiah } from '@/lib/format';
import { scrollToFormAndFocus } from '@/lib/scroll';

interface EventDetail {
  id: string;
  groupId: string;
  groupName: string;
  title: string;
  description: string | null;
  eventDate: string;
  status: 'OPEN' | 'SETTLED';
  createdById: string;
  myRole: 'ADMIN' | 'MEMBER';
  totalExpenseAmount: number;
  members: EventMemberOption[];
}

interface ExpenseRecord {
  id: string;
  title: string;
  category: 'FOOD' | 'TRANSPORT' | 'LODGING' | 'SHOPPING' | 'OTHER';
  paidById: string;
  createdById: string;
  splitType: 'EQUAL' | 'ITEMIZED';
  subtotalAmount: number;
  taxAndServiceAmount: number;
  discountAmount: number;
  totalAmount: number;
  receiptPath: string | null;
  createdAt: string;
  paidBy: { id: string; name: string; username: string };
  items: Array<{
    id: string;
    name: string;
    quantity: number;
    price: number;
    assignedUserIds: string[];
  }>;
  shares: Array<{
    userId: string;
    amountOwed: number;
    user: { id: string; name: string; username: string };
  }>;
}

interface EventBalancesResponse {
  eventId: string;
  status: 'OPEN' | 'SETTLED';
  isSettled: boolean;
  totalExpenseAmount: number;
  balances: Array<{
    user: { id: string; name: string; username: string; avatarPath: string | null };
    totalPaid: number;
    totalOwed: number;
    settledOut: number;
    settledIn: number;
    net: number;
  }>;
  transfers: Array<{
    fromUserId: string;
    toUserId: string;
    amount: number;
    fromUser: { id: string; name: string; username: string } | null;
    toUser: { id: string; name: string; username: string } | null;
  }>;
  settlements: Array<{
    id: string;
    fromUserId: string;
    toUserId: string;
    createdById: string;
    amount: number;
    method: 'TRANSFER' | 'OFFSET';
    status: 'PENDING_CONFIRMATION' | 'CONFIRMED' | 'REJECTED';
    proofPath: string | null;
    note: string | null;
    createdAt: string;
    fromUser: { id: string; name: string; username: string };
    toUser: { id: string; name: string; username: string };
  }>;
}

// Pemetaan label kategori pengeluaran ke Bahasa Indonesia
const CATEGORY_LABELS: Record<ExpenseRecord['category'], string> = {
  FOOD: 'Makanan',
  TRANSPORT: 'Transport',
  LODGING: 'Penginapan',
  SHOPPING: 'Belanja',
  OTHER: 'Lainnya',
};

// Halaman detail event: pengeluaran, scan struk OCR, saldo, dan pelunasan
export default function EventDetailPage() {
  const params = useParams<{ eventId: string }>();
  const eventId = params.eventId;
  const router = useRouter();
  const queryClient = useQueryClient();
  const { user } = useAuth();

  // Filters
  const [q, setQ] = useState('');
  const [category, setCategory] = useState<string>('ALL');
  const [paidById, setPaidById] = useState<string>('ALL');
  const [page, setPage] = useState(1);

  // Forms & modals
  const [showAddForm, setShowAddForm] = useState(false);
  const [showScanner, setShowScanner] = useState(false);
  const [scannedData, setScannedData] = useState<ScannedReceiptOutput | null>(
    null,
  );
  const [editingExpense, setEditingExpense] =
    useState<EditableExpenseData | null>(null);
  const [previewReceiptId, setPreviewReceiptId] = useState<string | null>(null);
  const [previewProofId, setPreviewProofId] = useState<string | null>(null);
  const [showEditEvent, setShowEditEvent] = useState(false);
  const [editTitle, setEditTitle] = useState('');
  const [editDesc, setEditDesc] = useState('');
  const [editDate, setEditDate] = useState('');
  const [highlightPanel, setHighlightPanel] = useState<
    'none' | 'expense' | 'scanner'
  >('none');
  const [confirmState, setConfirmState] = useState<
    | null
    | { type: 'delete-event' }
    | { type: 'delete-expense'; id: string; title: string }
  >(null);

  const scannerAnchorRef = useRef<HTMLDivElement>(null);
  const expenseFormAnchorRef = useRef<HTMLDivElement>(null);
  const editEventFormRef = useRef<HTMLFormElement>(null);
  const highlightTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (highlightTimerRef.current !== null) {
        window.clearTimeout(highlightTimerRef.current);
      }
    };
  }, []);

  // Helper sorot singkat panel form pengeluaran atau scanner struk
  const flashPanel = useCallback((panel: 'expense' | 'scanner') => {
    setHighlightPanel(panel);
    if (highlightTimerRef.current !== null) {
      window.clearTimeout(highlightTimerRef.current);
    }
    highlightTimerRef.current = window.setTimeout(() => {
      setHighlightPanel('none');
    }, 950);
  }, []);

  // Buka form catat pengeluaran dan scroll ke input judul
  const openAndScrollToExpenseForm = useCallback(() => {
    setShowScanner(false);
    setShowAddForm(true);
    flashPanel('expense');
    scrollToFormAndFocus(() => expenseFormAnchorRef.current, 'exp-title', 92);
  }, [flashPanel]);

  // Buka panel scan struk OCR dan scroll ke area scanner
  const openAndScrollToScanner = useCallback(() => {
    setEditingExpense(null);
    setShowAddForm(false);
    setShowScanner(true);
    flashPanel('scanner');
    scrollToFormAndFocus(() => scannerAnchorRef.current, undefined, 92);
  }, [flashPanel]);

  // Dengarkan tombol FAB (+) untuk buka form pengeluaran baru
  useEffect(() => {
    const onFabAction = () => {
      setEditingExpense(null);
      setScannedData(null);
      openAndScrollToExpenseForm();
    };
    window.addEventListener(FAB_ACTION_EVENT, onFabAction);
    return () => window.removeEventListener(FAB_ACTION_EVENT, onFabAction);
  }, [openAndScrollToExpenseForm]);

  // Tutup form atau panel scanner yang terbuka saat menekan Escape
  useEffect(() => {
    if (
      confirmState ||
      (!showAddForm && !editingExpense && !showScanner && !showEditEvent)
    ) {
      return;
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setShowAddForm(false);
        setEditingExpense(null);
        setScannedData(null);
        setShowScanner(false);
        setShowEditEvent(false);
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [confirmState, showAddForm, editingExpense, showScanner, showEditEvent]);

  // Query informasi detail event dan daftar anggotanya
  const eventQuery = useQuery({
    queryKey: ['event', eventId],
    enabled: Boolean(user),
    queryFn: async () => {
      const res = await apiFetch<{ event: EventDetail }>(`/events/${eventId}`);
      return res.event;
    },
  });

  // Query ringkasan saldo, rekomendasi transfer, dan riwayat pelunasan
  const balancesQuery = useQuery({
    queryKey: ['event-balances', eventId],
    enabled: Boolean(user),
    queryFn: () =>
      apiFetch<EventBalancesResponse>(`/events/${eventId}/balances`),
  });

  // Query daftar pengeluaran event + filter cari, kategori, pembayar & paginasi
  const expensesQuery = useQuery({
    queryKey: ['event-expenses', eventId, q, category, paidById, page],
    enabled: Boolean(user),
    queryFn: () => {
      const sp = new URLSearchParams({ page: String(page), limit: '10' });
      if (q.trim()) sp.set('q', q.trim());
      if (category !== 'ALL') sp.set('category', category);
      if (paidById !== 'ALL') sp.set('paidById', paidById);
      return apiFetch<PaginatedResponse<ExpenseRecord>>(
        `/events/${eventId}/expenses?${sp.toString()}`,
      );
    },
  });

  // Refresh semua cache data event, saldo, pengeluaran, dan utang
  const invalidateEventData = () => {
    queryClient.invalidateQueries({ queryKey: ['event', eventId] });
    queryClient.invalidateQueries({ queryKey: ['event-balances', eventId] });
    queryClient.invalidateQueries({ queryKey: ['event-expenses', eventId] });
    queryClient.invalidateQueries({ queryKey: ['debts'] });
  };

  // Hapus pengeluaran tertentu lalu hitung ulang saldo anggota
  const deleteExpenseMutation = useMutation({
    mutationFn: (expenseId: string) =>
      apiFetch(`/expenses/${expenseId}`, { method: 'DELETE' }),
    onSuccess: () => {
      setConfirmState(null);
      invalidateEventData();
      toast.success('Pengeluaran dihapus dan saldo diperbarui.');
    },
    onError: (err) => {
      setConfirmState(null);
      toast.error(
        err instanceof ApiError ? err.message : 'Gagal menghapus pengeluaran.',
      );
    },
  });

  // Simpan perubahan judul, catatan, dan tanggal event
  const updateEventMutation = useMutation({
    mutationFn: () =>
      apiFetch(`/events/${eventId}`, {
        method: 'PATCH',
        body: JSON.stringify({
          title: editTitle.trim(),
          description: editDesc.trim(),
          eventDate: new Date(`${editDate}T12:00:00.000Z`).toISOString(),
        }),
      }),
    onSuccess: () => {
      invalidateEventData();
      if (event) {
        queryClient.invalidateQueries({ queryKey: ['group-events', event.groupId] });
      }
      toast.success('Detail event berhasil diperbarui.');
      setShowEditEvent(false);
    },
    onError: (err) => {
      toast.error(
        err instanceof ApiError ? err.message : 'Gagal mengubah event.',
      );
    },
  });

  // Hapus event beserta seluruh catatannya secara permanen
  const deleteEventMutation = useMutation({
    mutationFn: () => apiFetch(`/events/${eventId}`, { method: 'DELETE' }),
    onSuccess: () => {
      setConfirmState(null);
      if (event) {
        queryClient.invalidateQueries({ queryKey: ['group-events', event.groupId] });
      }
      queryClient.invalidateQueries({ queryKey: ['debts'] });
      toast.success('Event berhasil dihapus.');
      router.replace(event ? `/groups/${event.groupId}` : '/groups');
    },
    onError: (err) => {
      setConfirmState(null);
      toast.error(
        err instanceof ApiError ? err.message : 'Gagal menghapus event.',
      );
    },
  });

  // Konfirmasi pelunasan sebagai LUNAS dan tampilkan efek konfeti
  const confirmSettlementMutation = useMutation({
    mutationFn: (id: string) =>
      apiFetch(`/settlements/${id}/confirm`, { method: 'PATCH' }),
    onSuccess: () => {
      invalidateEventData();
      triggerLunasConfetti();
      toast.success('Sip! Pelunasan dikonfirmasi LUNAS, rek!');
    },
    onError: (err) => {
      toast.error(
        err instanceof ApiError ? err.message : 'Gagal mengonfirmasi pelunasan.',
      );
    },
  });

  // Tolak pengajuan pelunasan yang masuk di event ini
  const rejectSettlementMutation = useMutation({
    mutationFn: (id: string) =>
      apiFetch(`/settlements/${id}/reject`, { method: 'PATCH' }),
    onSuccess: () => {
      invalidateEventData();
      toast.success('Pelunasan ditolak.');
    },
    onError: (err) => {
      toast.error(
        err instanceof ApiError ? err.message : 'Gagal menolak pelunasan.',
      );
    },
  });

  // Batalkan pengajuan pelunasan yang dibuat sendiri
  const cancelSettlementMutation = useMutation({
    mutationFn: (id: string) =>
      apiFetch(`/settlements/${id}/cancel`, { method: 'PATCH' }),
    onSuccess: () => {
      invalidateEventData();
      toast.success('Pengajuan pelunasan dibatalkan.');
    },
    onError: (err) => {
      toast.error(
        err instanceof ApiError ? err.message : 'Gagal membatalkan pelunasan.',
      );
    },
  });

  const event = eventQuery.data;
  const balances = balancesQuery.data;
  const isLockedForEdits = Boolean(
    balances?.settlements.some(
      (s) => s.status === 'CONFIRMED' || s.status === 'PENDING_CONFIRMATION',
    ),
  );

  return (
    <AppShell>
      <div className="space-y-6">
        {event ? (
          <Link
            href={`/groups/${event.groupId}`}
            className="inline-flex items-center gap-1.5 text-sm font-bold text-slate-700 hover:text-ink"
          >
            <ArrowLeft className="w-4 h-4" aria-hidden="true" />
            Kembali ke Grup {event.groupName}
          </Link>
        ) : (
          <Link
            href="/groups"
            className="inline-flex items-center gap-1.5 text-sm font-bold text-slate-700 hover:text-ink"
          >
            <ArrowLeft className="w-4 h-4" aria-hidden="true" />
            Kembali ke Daftar Grup
          </Link>
        )}

        {eventQuery.isLoading ? (
          <LoadingCards count={2} />
        ) : eventQuery.isError || !event ? (
          <ErrorState
            message={
              eventQuery.error instanceof ApiError
                ? eventQuery.error.message
                : 'Gagal memuat detail event.'
            }
            onRetry={() => eventQuery.refetch()}
          />
        ) : (
          <>
            {/* Event Header */}
            <section className="brutal-card p-6 bg-white space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="flex items-start gap-4">
                  <OyenMascot
                    mood={
                      event.status === 'SETTLED'
                        ? 'celebrate'
                        : showScanner
                          ? 'scanner'
                          : 'curious'
                    }
                    size={84}
                    speech={
                      event.status === 'SETTLED'
                        ? 'LUNAS KABEH, REK!!'
                        : showScanner
                          ? 'Oyen siap baca strukmu!'
                          : 'Catet pengeluaran ben pas per rupiah!'
                    }
                    bubblePosition="top"
                  />
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <h1 className="text-2xl sm:text-3xl font-extrabold text-ink">
                        {event.title}
                      </h1>
                      <StatusBadge status={event.status} />
                    </div>
                    {event.description ? (
                      <p className="text-sm text-slate-600">{event.description}</p>
                    ) : null}
                    <p className="text-xs font-bold text-slate-500 inline-flex items-center gap-1.5">
                      <Calendar className="w-3.5 h-3.5" aria-hidden="true" />
                      {formatDateId(event.eventDate)} · Grup {event.groupName}
                    </p>
                    {event.createdById === user?.id || event.myRole === 'ADMIN' ? (
                      <div className="flex flex-wrap gap-2 pt-2">
                        <button
                          type="button"
                          aria-expanded={showEditEvent}
                          onClick={() => {
                            if (showEditEvent) {
                              setShowEditEvent(false);
                            } else {
                              setEditTitle(event.title);
                              setEditDesc(event.description ?? '');
                              setEditDate(event.eventDate.slice(0, 10));
                              setShowEditEvent(true);
                              scrollToFormAndFocus(
                                () => editEventFormRef.current,
                                'edit-event-title',
                                110,
                              );
                            }
                          }}
                          className={`brutal-btn px-3 py-1.5 text-xs transition-colors ${
                            showEditEvent
                              ? 'bg-red-600 text-white hover:bg-red-700'
                              : 'bg-white text-ink'
                          }`}
                        >
                          {showEditEvent ? (
                            <>
                              <X className="w-3.5 h-3.5" aria-hidden="true" />
                              Batalkan
                            </>
                          ) : (
                            <>
                              <Edit3 className="w-3.5 h-3.5" aria-hidden="true" />
                              Edit Event
                            </>
                          )}
                        </button>
                        <button
                          type="button"
                          disabled={deleteEventMutation.isPending}
                          onClick={() => setConfirmState({ type: 'delete-event' })}
                          className="brutal-btn bg-coral px-3 py-1.5 text-xs text-ink"
                        >
                          <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                          Hapus Event
                        </button>
                      </div>
                    ) : null}
                  </div>
                </div>

                <div className="flex flex-col sm:items-end gap-3">
                  <div className="text-left sm:text-right">
                    <span className="text-[11px] font-bold uppercase text-slate-500 block">
                      Total Event
                    </span>
                    <span className="text-2xl font-extrabold text-ink rupiah">
                      {formatRupiah(
                        balances?.totalExpenseAmount ?? event.totalExpenseAmount,
                      )}
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      aria-expanded={showScanner}
                      onClick={() => {
                        if (showScanner) {
                          setShowScanner(false);
                        } else {
                          openAndScrollToScanner();
                        }
                      }}
                      className={`brutal-btn px-3.5 py-2 text-xs sm:text-sm whitespace-nowrap transition-colors ${
                        showScanner
                          ? 'bg-red-600 text-white hover:bg-red-700'
                          : 'bg-lime text-ink'
                      }`}
                    >
                      {showScanner ? (
                        <>
                          <X className="w-4 h-4 shrink-0" aria-hidden="true" />
                          Batalkan
                        </>
                      ) : (
                        <>
                          <ScanLine className="w-5 h-5 shrink-0" aria-hidden="true" />
                          Scan Struk
                        </>
                      )}
                    </button>
                    <button
                      type="button"
                      aria-expanded={showAddForm || Boolean(editingExpense)}
                      onClick={() => {
                        if (showAddForm || editingExpense) {
                          setShowAddForm(false);
                          setEditingExpense(null);
                          setScannedData(null);
                        } else {
                          setEditingExpense(null);
                          setScannedData(null);
                          openAndScrollToExpenseForm();
                        }
                      }}
                      className={`brutal-btn px-3.5 py-2 text-xs sm:text-sm whitespace-nowrap transition-colors ${
                        showAddForm || editingExpense
                          ? 'bg-red-600 text-white hover:bg-red-700'
                          : 'bg-butter text-ink'
                      }`}
                    >
                      {showAddForm || editingExpense ? (
                        <>
                          <X className="w-4 h-4 shrink-0" aria-hidden="true" />
                          Batalkan
                        </>
                      ) : (
                        <>
                          <Plus className="w-4 h-4 shrink-0" aria-hidden="true" />
                          Catat Pengeluaran
                        </>
                      )}
                    </button>
                  </div>
                </div>
              </div>

              {showEditEvent ? (
                <form
                  ref={editEventFormRef}
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (editTitle.trim().length < 2) {
                      toast.error('Judul event minimal 2 karakter.');
                      return;
                    }
                    updateEventMutation.mutate();
                  }}
                  className="pt-4 border-t-2 border-dashed border-slate-200 space-y-3"
                >
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <label
                        htmlFor="edit-event-title"
                        className="text-xs font-bold text-ink"
                      >
                        Judul Event
                      </label>
                      <input
                        id="edit-event-title"
                        value={editTitle}
                        onChange={(e) => setEditTitle(e.target.value)}
                        className="brutal-input py-2 text-sm"
                        required
                      />
                    </div>
                    <div className="space-y-1">
                      <label
                        htmlFor="edit-event-date"
                        className="text-xs font-bold text-ink"
                      >
                        Tanggal Event
                      </label>
                      <input
                        id="edit-event-date"
                        type="date"
                        value={editDate}
                        onChange={(e) => setEditDate(e.target.value)}
                        className="brutal-input py-2 text-sm"
                        required
                      />
                    </div>
                  </div>
                  <div className="space-y-1">
                    <label
                      htmlFor="edit-event-desc"
                      className="text-xs font-bold text-ink"
                    >
                      Catatan
                    </label>
                    <input
                      id="edit-event-desc"
                      value={editDesc}
                      onChange={(e) => setEditDesc(e.target.value)}
                      className="brutal-input py-2 text-sm"
                    />
                  </div>
                  <div className="flex gap-2">
                    <button
                      type="submit"
                      disabled={updateEventMutation.isPending}
                      className="brutal-btn bg-lime px-4 py-2 text-xs text-ink"
                    >
                      {updateEventMutation.isPending
                        ? 'Menyimpan...'
                        : 'Simpan Perubahan'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowEditEvent(false)}
                      className="brutal-btn bg-white px-4 py-2 text-xs text-ink"
                    >
                      Batal
                    </button>
                  </div>
                </form>
              ) : null}
            </section>

            {/* OCR Receipt Scanner Panel */}
            {showScanner ? (
              <div
                ref={scannerAnchorRef}
                className={`rounded-2xl scroll-mt-24 transition-all duration-300 ${
                  highlightPanel === 'scanner' ? 'ring-4 ring-lime' : ''
                }`}
              >
                <ReceiptScannerPanel
                  onScanned={(result) => {
                    setScannedData(result);
                    setShowScanner(false);
                    setEditingExpense(null);
                    setShowAddForm(true);
                    flashPanel('expense');
                    scrollToFormAndFocus(
                      () => expenseFormAnchorRef.current,
                      'exp-title',
                      92,
                    );
                  }}
                  onClose={() => setShowScanner(false)}
                />
              </div>
            ) : null}

            {/* Add / Edit Expense Form */}
            {showAddForm || editingExpense ? (
              <div
                ref={expenseFormAnchorRef}
                className={`rounded-2xl scroll-mt-24 transition-all duration-300 ${
                  highlightPanel === 'expense' ? 'ring-4 ring-butter' : ''
                }`}
              >
                <ExpenseForm
                  key={editingExpense?.id ?? (scannedData ? 'scanned' : 'new')}
                  eventId={eventId}
                  members={event.members}
                  defaultPaidById={user?.id ?? event.members[0]?.userId ?? ''}
                  editingExpense={editingExpense}
                  initialScanData={scannedData}
                  onSuccess={() => {
                    setShowAddForm(false);
                    setEditingExpense(null);
                    setScannedData(null);
                    invalidateEventData();
                  }}
                  onCancel={() => {
                    setShowAddForm(false);
                    setEditingExpense(null);
                    setScannedData(null);
                  }}
                />
              </div>
            ) : null}

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              {/* Expenses Column */}
              <section className="lg:col-span-2 space-y-4">
                <h2 className="text-xl font-extrabold text-ink">
                  Daftar Pengeluaran
                </h2>

                {/* Filters */}
                <div className="brutal-card p-4 bg-white grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="relative">
                    <Search
                      className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2"
                      aria-hidden="true"
                    />
                    <input
                      type="search"
                      aria-label="Cari pengeluaran"
                      value={q}
                      onChange={(e) => {
                        setQ(e.target.value);
                        setPage(1);
                      }}
                      placeholder="Cari judul..."
                      className="brutal-input pl-9 py-2 text-xs"
                    />
                  </div>

                  <select
                    aria-label="Filter kategori"
                    value={category}
                    onChange={(e) => {
                      setCategory(e.target.value);
                      setPage(1);
                    }}
                    className="brutal-input py-2 text-xs font-bold"
                  >
                    <option value="ALL">Semua Kategori</option>
                    {Object.entries(CATEGORY_LABELS).map(([k, label]) => (
                      <option key={k} value={k}>
                        {label}
                      </option>
                    ))}
                  </select>

                  <select
                    aria-label="Filter pembayar"
                    value={paidById}
                    onChange={(e) => {
                      setPaidById(e.target.value);
                      setPage(1);
                    }}
                    className="brutal-input py-2 text-xs font-bold"
                  >
                    <option value="ALL">Semua Pembayar</option>
                    {event.members.map((m) => (
                      <option key={m.userId} value={m.userId}>
                        Dibayar {m.user.name}
                      </option>
                    ))}
                  </select>
                </div>

                {expensesQuery.isLoading ? (
                  <LoadingCards count={3} />
                ) : expensesQuery.isError ? (
                  <ErrorState
                    message="Gagal memuat daftar pengeluaran."
                    onRetry={() => expensesQuery.refetch()}
                  />
                ) : (expensesQuery.data?.data.length ?? 0) === 0 ? (
                  <EmptyState
                    icon={<Receipt className="w-6 h-6 text-ink" aria-hidden="true" />}
                    title="Belum ada pengeluaran di event ini, rek!"
                    description="Catat siapa yang nalangi dulu, nanti langsung otomatis ke-split."
                    action={
                      <button
                        type="button"
                        onClick={openAndScrollToExpenseForm}
                        className="brutal-btn bg-butter px-4 py-2 text-sm text-ink"
                      >
                        <Plus className="w-4 h-4" aria-hidden="true" />
                        Catat Pengeluaran Pertama
                      </button>
                    }
                  />
                ) : (
                  <div className="space-y-3">
                    {expensesQuery.data!.data.map((exp) => {
                      const canManage =
                        exp.createdById === user?.id ||
                        event.myRole === 'ADMIN';
                      return (
                        <article
                          key={exp.id}
                          className="brutal-card p-5 bg-white space-y-3"
                        >
                          <div className="flex flex-wrap items-start justify-between gap-3">
                            <div className="space-y-1 min-w-0">
                              <div className="flex flex-wrap items-center gap-2">
                                <h3 className="font-extrabold text-base text-ink">
                                  {exp.title}
                                </h3>
                                <span className="brutal-badge bg-slate-100 text-ink">
                                  {CATEGORY_LABELS[exp.category]}
                                </span>
                                <span className="brutal-badge bg-sky text-ink">
                                  {exp.splitType}
                                </span>
                              </div>
                              <p className="text-xs text-slate-600">
                                Ditalangi{' '}
                                <span className="font-bold text-ink">
                                  {exp.paidBy.name}
                                </span>{' '}
                                · {formatDateId(exp.createdAt)}
                              </p>
                            </div>

                            <div className="text-right">
                              <p className="text-lg font-extrabold text-ink rupiah">
                                {formatRupiah(exp.totalAmount)}
                              </p>
                              {(exp.taxAndServiceAmount > 0 ||
                                exp.discountAmount > 0) && (
                                <p className="text-[11px] text-slate-500 rupiah">
                                  Sub {formatRupiah(exp.subtotalAmount)}
                                  {exp.taxAndServiceAmount > 0
                                    ? ` + Pajak ${formatRupiah(exp.taxAndServiceAmount)}`
                                    : ''}
                                  {exp.discountAmount > 0
                                    ? ` - Diskon ${formatRupiah(exp.discountAmount)}`
                                    : ''}
                                </p>
                              )}
                            </div>
                          </div>

                          {/* Itemized lines */}
                          {exp.items.length > 0 ? (
                            <div className="p-3 rounded-xl bg-canvas border-[1.5px] border-ink space-y-1.5 text-xs">
                              {exp.items.map((item) => (
                                <div
                                  key={item.id}
                                  className="flex items-center justify-between gap-2"
                                >
                                  <span className="font-semibold text-ink">
                                    {item.quantity}x {item.name}
                                  </span>
                                  <span className="font-bold rupiah">
                                    {formatRupiah(item.quantity * item.price)}
                                  </span>
                                </div>
                              ))}
                            </div>
                          ) : null}

                          {/* Shares breakdown */}
                          <div className="flex flex-wrap gap-1.5">
                            {exp.shares.map((s) => (
                              <span
                                key={s.userId}
                                className="px-2.5 py-1 rounded-lg border-[1.5px] border-ink bg-canvas text-xs font-bold rupiah"
                              >
                                {s.user.name}: {formatRupiah(s.amountOwed)}
                              </span>
                            ))}
                          </div>

                          {/* Actions */}
                          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t-2 border-dashed border-slate-200">
                            <div>
                              {exp.receiptPath ? (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setPreviewReceiptId(
                                      previewReceiptId === exp.id ? null : exp.id,
                                    )
                                  }
                                  className="brutal-btn bg-white px-3 py-1.5 text-xs text-ink"
                                >
                                  <ImageIcon className="w-3.5 h-3.5" aria-hidden="true" />
                                  {previewReceiptId === exp.id
                                    ? 'Tutup Struk'
                                    : 'Lihat Struk'}
                                </button>
                              ) : null}
                            </div>

                            {canManage ? (
                              <div className="flex items-center gap-2">
                                <button
                                  type="button"
                                  disabled={isLockedForEdits}
                                  title={
                                    isLockedForEdits
                                      ? 'Terkunci karena sudah ada pelunasan'
                                      : 'Edit pengeluaran'
                                  }
                                  onClick={() => {
                                    if (editingExpense?.id === exp.id) {
                                      setEditingExpense(null);
                                      return;
                                    }
                                    setShowScanner(false);
                                    setShowAddForm(false);
                                    setEditingExpense({
                                      id: exp.id,
                                      title: exp.title,
                                      category: exp.category,
                                      paidById: exp.paidById,
                                      splitType: exp.splitType,
                                      subtotalAmount: exp.subtotalAmount,
                                      taxAndServiceAmount: exp.taxAndServiceAmount,
                                      discountAmount: exp.discountAmount,
                                      shares: exp.shares.map((s) => ({
                                        userId: s.userId,
                                      })),
                                      items: exp.items.map((it) => ({
                                        name: it.name,
                                        quantity: it.quantity,
                                        price: it.price,
                                        assignedUserIds: it.assignedUserIds,
                                      })),
                                    });
                                    flashPanel('expense');
                                    scrollToFormAndFocus(
                                      () => expenseFormAnchorRef.current,
                                      'exp-title',
                                      92,
                                    );
                                  }}
                                  className={`brutal-btn px-3 py-1.5 text-xs transition-colors ${
                                    editingExpense?.id === exp.id
                                      ? 'bg-red-600 text-white hover:bg-red-700'
                                      : 'bg-white text-ink'
                                  }`}
                                >
                                  {editingExpense?.id === exp.id ? (
                                    <>
                                      <X className="w-3.5 h-3.5" aria-hidden="true" />
                                      Batalkan
                                    </>
                                  ) : (
                                    <>
                                      <Edit3 className="w-3.5 h-3.5" aria-hidden="true" />
                                      Edit
                                    </>
                                  )}
                                </button>
                                <button
                                  type="button"
                                  disabled={
                                    isLockedForEdits ||
                                    deleteExpenseMutation.isPending
                                  }
                                  title={
                                    isLockedForEdits
                                      ? 'Terkunci karena sudah ada pelunasan'
                                      : 'Hapus pengeluaran'
                                  }
                                  onClick={() =>
                                    setConfirmState({
                                      type: 'delete-expense',
                                      id: exp.id,
                                      title: exp.title,
                                    })
                                  }
                                  className="brutal-btn bg-coral px-3 py-1.5 text-xs text-ink"
                                >
                                  <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                                  Hapus
                                </button>
                              </div>
                            ) : null}
                          </div>

                          {previewReceiptId === exp.id && exp.receiptPath ? (
                            <div className="pt-2">
                              <img
                                src={getProtectedFileUrl(
                                  'receipts',
                                  exp.id,
                                  exp.receiptPath,
                                )}
                                alt={`Struk ${exp.title}`}
                                className="max-h-72 rounded-xl border-2 border-ink object-contain bg-canvas"
                              />
                            </div>
                          ) : null}
                        </article>
                      );
                    })}

                    <PaginationBar
                      meta={expensesQuery.data?.meta}
                      onPageChange={setPage}
                    />
                  </div>
                )}
              </section>

              {/* Balances & Transfer Recommendations Column */}
              <aside className="space-y-4">
                <section className="brutal-card p-5 bg-white space-y-4">
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="text-lg font-extrabold text-ink">
                      Ringkasan Saldo
                    </h2>
                    <Wallet className="w-5 h-5 text-ink" aria-hidden="true" />
                  </div>

                  {balancesQuery.isLoading ? (
                    <LoadingCards count={2} />
                  ) : balancesQuery.isError || !balances ? (
                    <ErrorState
                      message="Gagal memuat saldo."
                      onRetry={() => balancesQuery.refetch()}
                    />
                  ) : (
                    <div className="space-y-2.5">
                      {balances.balances.map((b) => (
                        <div
                          key={b.user.id}
                          className="p-3 rounded-xl border-[1.5px] border-ink bg-canvas flex items-center justify-between gap-2"
                        >
                          <div className="min-w-0">
                            <p className="text-sm font-extrabold text-ink truncate">
                              {b.user.name}
                            </p>
                            <p className="text-[11px] text-slate-600 rupiah">
                              Bayar {formatRupiah(b.totalPaid)} · Jatah{' '}
                              {formatRupiah(b.totalOwed)}
                            </p>
                          </div>
                          <span
                            className={`brutal-badge rupiah shrink-0 ${
                              b.net > 0
                                ? 'bg-mint text-ink'
                                : b.net < 0
                                  ? 'bg-coral text-ink'
                                  : 'bg-white text-ink'
                            }`}
                          >
                            {b.net > 0 ? `+${formatRupiah(b.net)}` : formatRupiah(b.net)}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </section>

                <section className="brutal-card p-5 bg-white space-y-3">
                  <h2 className="text-lg font-extrabold text-ink">
                    Rekomendasi Transfer
                  </h2>
                  {balances && balances.transfers.length === 0 ? (
                    <p className="text-xs font-semibold text-slate-600">
                      {balances.isSettled
                        ? 'Semua sudah LUNAS, rek! Tidak ada sisa utang.'
                        : 'Belum ada tagihan untuk diselesaikan.'}
                    </p>
                  ) : (
                    <div className="space-y-2.5">
                      {(balances?.transfers ?? []).map((t, i) => (
                        <div
                          key={`${t.fromUserId}-${t.toUserId}-${i}`}
                          className="p-3 rounded-xl border-2 border-ink bg-butter/30 space-y-1.5"
                        >
                          <div className="flex items-center justify-between gap-2 text-xs font-bold">
                            <span className="truncate">
                              {t.fromUser?.name ?? 'Anggota'}
                            </span>
                            <ArrowRight
                              className="w-3.5 h-3.5 shrink-0"
                              aria-hidden="true"
                            />
                            <span className="truncate">
                              {t.toUser?.name ?? 'Anggota'}
                            </span>
                          </div>
                          <p className="text-base font-extrabold text-ink rupiah">
                            {formatRupiah(t.amount)}
                          </p>
                        </div>
                      ))}
                      <Link
                        href="/debts"
                        className="brutal-btn w-full bg-butter py-2 text-xs text-ink"
                      >
                        Bayar / Offset di Utang Saya
                      </Link>
                    </div>
                  )}
                </section>

                {/* Settlement History */}
                <section className="brutal-card p-5 bg-white space-y-3">
                  <h2 className="text-lg font-extrabold text-ink">
                    Riwayat Pelunasan
                  </h2>
                  {!balances || balances.settlements.length === 0 ? (
                    <p className="text-xs text-slate-600">
                      Belum ada pelunasan tercatat di event ini.
                    </p>
                  ) : (
                    <div className="space-y-2.5">
                      {balances.settlements.map((s) => {
                        const canConfirm =
                          s.status === 'PENDING_CONFIRMATION' &&
                          (s.method === 'TRANSFER'
                            ? s.toUserId === user?.id
                            : s.createdById !== user?.id &&
                              (s.fromUserId === user?.id ||
                                s.toUserId === user?.id));
                        const canCancel =
                          s.status === 'PENDING_CONFIRMATION' &&
                          s.createdById === user?.id;

                        return (
                          <div
                            key={s.id}
                            className="p-3 rounded-xl border-[1.5px] border-ink bg-canvas space-y-2"
                          >
                            <div className="flex flex-wrap items-center justify-between gap-1.5">
                              <StatusBadge status={s.status} />
                              <span className="brutal-badge bg-white text-ink">
                                {s.method}
                              </span>
                            </div>
                            <p className="text-xs font-bold text-ink">
                              {s.fromUser.name} → {s.toUser.name}
                            </p>
                            <p className="text-sm font-extrabold text-ink rupiah">
                              {formatRupiah(s.amount)}
                            </p>
                            {s.note ? (
                              <p className="text-[11px] italic text-slate-600">
                                &ldquo;{s.note}&rdquo;
                              </p>
                            ) : null}

                            <div className="flex flex-wrap gap-1.5 pt-1">
                              {s.proofPath ? (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setPreviewProofId(
                                      previewProofId === s.id ? null : s.id,
                                    )
                                  }
                                  className="brutal-btn bg-white px-2.5 py-1 text-[11px] text-ink"
                                >
                                  <ImageIcon
                                    className="w-3 h-3"
                                    aria-hidden="true"
                                  />
                                  Bukti
                                </button>
                              ) : null}
                              {canConfirm ? (
                                <>
                                  <button
                                    type="button"
                                    disabled={confirmSettlementMutation.isPending}
                                    onClick={() =>
                                      confirmSettlementMutation.mutate(s.id)
                                    }
                                    className="brutal-btn bg-mint px-2.5 py-1 text-[11px] text-ink"
                                  >
                                    <Check
                                      className="w-3 h-3"
                                      aria-hidden="true"
                                    />
                                    Konfirmasi
                                  </button>
                                  <button
                                    type="button"
                                    disabled={rejectSettlementMutation.isPending}
                                    onClick={() =>
                                      rejectSettlementMutation.mutate(s.id)
                                    }
                                    className="brutal-btn bg-coral px-2.5 py-1 text-[11px] text-ink"
                                  >
                                    <X className="w-3 h-3" aria-hidden="true" />
                                    Tolak
                                  </button>
                                </>
                              ) : null}
                              {canCancel ? (
                                <button
                                  type="button"
                                  disabled={cancelSettlementMutation.isPending}
                                  onClick={() =>
                                    cancelSettlementMutation.mutate(s.id)
                                  }
                                  className="brutal-btn bg-white hover:bg-coral px-2.5 py-1 text-[11px] text-ink"
                                >
                                  Batalkan
                                </button>
                              ) : null}
                            </div>

                            {previewProofId === s.id && s.proofPath ? (
                              <img
                                src={getProtectedFileUrl(
                                  'proofs',
                                  s.id,
                                  s.proofPath,
                                )}
                                alt="Bukti transfer"
                                className="max-h-48 rounded-lg border-[1.5px] border-ink object-contain bg-white"
                              />
                            ) : null}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </section>
              </aside>
            </div>
          </>
        )}
      </div>

      <ConfirmDialog
        open={Boolean(confirmState)}
        title={
          confirmState?.type === 'delete-event'
            ? `Hapus event "${event?.title ?? ''}"?`
            : `Hapus pengeluaran "${confirmState?.type === 'delete-expense' ? confirmState.title : ''}"?`
        }
        description={
          confirmState?.type === 'delete-event'
            ? 'Semua catatan pengeluaran dan pembagian di event ini akan ikut terhapus permanen.'
            : 'Pengeluaran ini akan dihapus permanen dan saldo seluruh anggota event langsung dihitung ulang.'
        }
        confirmLabel={
          confirmState?.type === 'delete-event'
            ? 'Hapus Event'
            : 'Hapus Pengeluaran'
        }
        isPending={
          deleteEventMutation.isPending || deleteExpenseMutation.isPending
        }
        onCancel={() => setConfirmState(null)}
        onConfirm={() => {
          if (!confirmState) return;
          if (confirmState.type === 'delete-event') {
            deleteEventMutation.mutate();
          } else {
            deleteExpenseMutation.mutate(confirmState.id);
          }
        }}
      />
    </AppShell>
  );
}

'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowLeftRight,
  ArrowRight,
  Check,
  Image as ImageIcon,
  ImagePlus,
  Send,
  Wallet,
  X,
} from '@/components/icons/pixel-icons';
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { AppShell } from '@/components/layout/app-shell';
import { OyenMascot } from '@/components/mascot/oyen-mascot';
import {
  EmptyState,
  ErrorState,
  LoadingCards,
  StatusBadge,
} from '@/components/ui/state-blocks';
import { useAuth } from '@/hooks/use-auth';
import { ApiError, apiFetch, getProtectedFileUrl } from '@/lib/api';
import { triggerLunasConfetti } from '@/lib/confetti';
import { formatDateId, formatRupiah, getInitials } from '@/lib/format';
import { scrollToFormAndFocus } from '@/lib/scroll';

interface DebtOriginItem {
  direction: 'I_OWE' | 'OWED_TO_ME';
  groupId: string;
  groupName: string;
  eventId: string;
  eventTitle: string;
  eventDate: string;
  amount: number;
  remainingAmount: number;
}

interface PersonDebt {
  user: {
    id: string;
    name: string;
    username: string;
    avatarPath: string | null;
  };
  totalIOwe: number;
  totalOwedToMe: number;
  netWithPerson: number;
  canOffset: boolean;
  maxOffsetAmount: number;
  items: DebtOriginItem[];
}

interface PendingSettlementItem {
  id: string;
  eventId: string;
  eventTitle: string;
  groupId: string;
  groupName: string;
  offsetRefEvent: { id: string; title: string } | null;
  fromUser: { id: string; name: string; username: string };
  toUser: { id: string; name: string; username: string };
  amount: number;
  method: 'TRANSFER' | 'OFFSET';
  status: 'PENDING_CONFIRMATION';
  proofPath: string | null;
  note: string | null;
  createdAt: string;
}

interface DebtsResponse {
  summary: {
    totalIOwe: number;
    totalOwedToMe: number;
    netOverall: number;
  };
  people: PersonDebt[];
  pendingIncoming: PendingSettlementItem[];
  pendingOutgoing: PendingSettlementItem[];
}

// Halaman utang saya: ringkasan lintas grup, bayar transfer, dan offset
export default function DebtsPage() {
  const { user } = useAuth();
  const queryClient = useQueryClient();

  // Transfer modal state
  const [transferTarget, setTransferTarget] = useState<{
    eventId: string;
    eventTitle: string;
    toUserId: string;
    toUserName: string;
    maxAmount: number;
  } | null>(null);
  const [transferAmount, setTransferAmount] = useState('');
  const [transferNote, setTransferNote] = useState('');
  const [transferProof, setTransferProof] = useState<File | null>(null);

  // Offset modal state
  const [offsetPerson, setOffsetPerson] = useState<PersonDebt | null>(null);
  const [sourceEventId, setSourceEventId] = useState('');
  const [targetEventId, setTargetEventId] = useState('');
  const [offsetAmount, setOffsetAmount] = useState('');
  const [offsetNote, setOffsetNote] = useState('');

  // Proof preview toggle
  const [previewProofId, setPreviewProofId] = useState<string | null>(null);
  const [highlightPanel, setHighlightPanel] = useState<'none' | 'transfer' | 'offset'>('none');

  const transferFormRef = useRef<HTMLElement>(null);
  const offsetFormRef = useRef<HTMLElement>(null);
  const proofInputRef = useRef<HTMLInputElement>(null);
  const highlightTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (highlightTimerRef.current !== null) {
        window.clearTimeout(highlightTimerRef.current);
      }
    };
  }, []);

  // Tutup panel bayar transfer atau offset saat menekan Escape
  useEffect(() => {
    if (!transferTarget && !offsetPerson) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setTransferTarget(null);
        setOffsetPerson(null);
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [transferTarget, offsetPerson]);

  // Helper sorot singkat panel form transfer atau offset saat dibuka
  const flashPanel = (panel: 'transfer' | 'offset') => {
    setHighlightPanel(panel);
    if (highlightTimerRef.current !== null) {
      window.clearTimeout(highlightTimerRef.current);
    }
    highlightTimerRef.current = window.setTimeout(() => {
      setHighlightPanel('none');
    }, 950);
  };

  // Query rekap utang-piutang lintas grup beserta konfirmasi tertunda
  const debtsQuery = useQuery({
    queryKey: ['debts'],
    enabled: Boolean(user),
    queryFn: () => apiFetch<DebtsResponse>('/debts'),
  });

  // Refresh cache utang, saldo event, dan daftar event setelah transaksi
  const invalidateAll = () => {
    queryClient.invalidateQueries({ queryKey: ['debts'] });
    queryClient.invalidateQueries({ queryKey: ['event-balances'] });
    queryClient.invalidateQueries({ queryKey: ['event'] });
    queryClient.invalidateQueries({ queryKey: ['group-events'] });
  };

  // Kirim pengajuan bayar transfer beserta unggah foto bukti opsional
  const transferMutation = useMutation({
    mutationFn: () => {
      if (!transferTarget) throw new Error('Target tidak dipilih');
      const formData = new FormData();
      formData.append('toUserId', transferTarget.toUserId);
      formData.append('amount', String(Math.round(Number(transferAmount) || 0)));
      if (transferNote.trim()) {
        formData.append('note', transferNote.trim());
      }
      if (transferProof) {
        formData.append('proof', transferProof);
      }
      return apiFetch(`/events/${transferTarget.eventId}/settlements`, {
        method: 'POST',
        body: formData,
      });
    },
    onSuccess: () => {
      invalidateAll();
      toast.success(
        'Pelunasan terkirim, rek! Tinggal tunggu konfirmasi dari penerima.',
      );
      setTransferTarget(null);
      setTransferAmount('');
      setTransferNote('');
      setTransferProof(null);
    },
    onError: (err) => {
      toast.error(
        err instanceof ApiError ? err.message : 'Gagal mengirim pelunasan.',
      );
    },
  });

  // Ajukan potong utang silang (OFFSET) antar dua event berbeda
  const offsetMutation = useMutation({
    mutationFn: () => {
      if (!offsetPerson) throw new Error('Lawan transaksi belum dipilih');
      return apiFetch('/settlements/offset', {
        method: 'POST',
        body: JSON.stringify({
          sourceEventId,
          targetEventId,
          counterpartyUserId: offsetPerson.user.id,
          amount: Math.round(Number(offsetAmount) || 0),
          note: offsetNote.trim() || undefined,
        }),
      });
    },
    onSuccess: () => {
      invalidateAll();
      toast.success(
        'Pengajuan potong sisa utang (Offset) terkirim! Tunggu konfirmasi lawan transaksi.',
      );
      setOffsetPerson(null);
      setOffsetNote('');
    },
    onError: (err) => {
      toast.error(
        err instanceof ApiError ? err.message : 'Gagal mengajukan offset.',
      );
    },
  });

  // Konfirmasi pembayaran atau offset masuk sebagai LUNAS
  const confirmMutation = useMutation({
    mutationFn: (id: string) =>
      apiFetch(`/settlements/${id}/confirm`, { method: 'PATCH' }),
    onSuccess: () => {
      invalidateAll();
      triggerLunasConfetti();
      toast.success('Mantap! Pelunasan dikonfirmasi LUNAS, rek!');
    },
    onError: (err) => {
      toast.error(err instanceof ApiError ? err.message : 'Gagal mengonfirmasi.');
    },
  });

  // Tolak pengajuan pelunasan atau offset dari teman
  const rejectMutation = useMutation({
    mutationFn: (id: string) =>
      apiFetch(`/settlements/${id}/reject`, { method: 'PATCH' }),
    onSuccess: () => {
      invalidateAll();
      toast.success('Pengajuan pelunasan ditolak.');
    },
    onError: (err) => {
      toast.error(err instanceof ApiError ? err.message : 'Gagal menolak.');
    },
  });

  // Batalkan pengajuan pelunasan yang masih menunggu konfirmasi
  const cancelMutation = useMutation({
    mutationFn: (id: string) =>
      apiFetch(`/settlements/${id}/cancel`, { method: 'PATCH' }),
    onSuccess: () => {
      invalidateAll();
      toast.success('Pengajuan pelunasan dibatalkan.');
    },
    onError: (err) => {
      toast.error(err instanceof ApiError ? err.message : 'Gagal membatalkan.');
    },
  });

  // Siapkan pasangan event & nominal maksimal lalu buka form offset
  const openOffsetModal = (person: PersonDebt) => {
    if (offsetPerson?.user.id === person.user.id) {
      setOffsetPerson(null);
      return;
    }
    const iOwe = person.items.filter(
      (i) => i.direction === 'I_OWE' && i.remainingAmount > 0,
    );
    const owedToMe = person.items.filter(
      (i) => i.direction === 'OWED_TO_ME' && i.remainingAmount > 0,
    );
    const bestSrc = iOwe[0];
    const bestTgt =
      owedToMe.find((t) => t.eventId !== bestSrc?.eventId) ?? owedToMe[0];
    if (bestSrc && bestTgt) {
      const cap = Math.min(bestSrc.remainingAmount, bestTgt.remainingAmount);
      setSourceEventId(bestSrc.eventId);
      setTargetEventId(bestTgt.eventId);
      setOffsetAmount(String(cap));
    }
    setTransferTarget(null);
    setOffsetNote('');
    setOffsetPerson(person);
    flashPanel('offset');
    scrollToFormAndFocus(() => offsetFormRef.current, 'offset-amount', 92);
  };

  const selectedSourceItem = offsetPerson?.items.find(
    (i) => i.direction === 'I_OWE' && i.eventId === sourceEventId,
  );
  const selectedTargetItem = offsetPerson?.items.find(
    (i) => i.direction === 'OWED_TO_ME' && i.eventId === targetEventId,
  );
  const currentOffsetCap =
    selectedSourceItem && selectedTargetItem
      ? Math.min(
          selectedSourceItem.remainingAmount,
          selectedTargetItem.remainingAmount,
        )
      : 0;

  const data = debtsQuery.data;
  const hasOffsetChance = Boolean(data?.people.some((p) => p.canOffset));
  const debtsMood = !data
    ? 'curious'
    : data.summary.totalIOwe === 0 && data.summary.totalOwedToMe === 0
      ? 'celebrate'
      : hasOffsetChance
        ? 'derp'
        : data.summary.totalIOwe > 0
          ? 'begging'
          : 'celebrate';
  const debtsSpeech = !data
    ? 'Oyen lagi hitung utangmu sek...'
    : data.summary.totalIOwe === 0 && data.summary.totalOwedToMe === 0
      ? 'Lunas kabeh, rek! Dompet ayem~'
      : hasOffsetChance
        ? 'Wih bisa Offset silang nih, klik aja rek!'
        : data.summary.totalIOwe > 0
          ? `Utangmu ${formatRupiah(data.summary.totalIOwe)}, bayaren yuk rek!`
          : 'Asyik, tinggal nunggu konco bayar nih!';

  return (
    <AppShell>
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <h1 className="text-2xl sm:text-3xl font-extrabold text-ink">
              Utang Saya
            </h1>
            <p className="text-sm text-slate-600">
              Ringkasan semua utang &amp; piutang lintas grup, pelunasan transfer, dan
              potong utang silang (Offset).
            </p>
          </div>
          <OyenMascot
            mood={debtsMood}
            size={88}
            speech={debtsSpeech}
            bubblePosition="right"
          />
        </div>

        {debtsQuery.isLoading ? (
          <LoadingCards count={3} />
        ) : debtsQuery.isError || !data ? (
          <ErrorState
            message="Gagal memuat data utang."
            onRetry={() => debtsQuery.refetch()}
          />
        ) : (
          <>
            {/* Summary KPI Cards */}
            <section className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="brutal-card p-5 bg-rose-50 space-y-1">
                <p className="text-xs font-extrabold uppercase text-slate-700">
                  Total Utang Kamu
                </p>
                <p className="text-2xl sm:text-3xl font-extrabold text-ink rupiah">
                  {formatRupiah(data.summary.totalIOwe)}
                </p>
                <span className="brutal-badge bg-coral text-ink">BELUM BAYAR</span>
              </div>

              <div className="brutal-card p-5 bg-emerald-50 space-y-1">
                <p className="text-xs font-extrabold uppercase text-slate-700">
                  Total Ditalangi (Piutang)
                </p>
                <p className="text-2xl sm:text-3xl font-extrabold text-ink rupiah">
                  {formatRupiah(data.summary.totalOwedToMe)}
                </p>
                <span className="brutal-badge bg-mint text-ink">PIUTANG</span>
              </div>

              <div className="brutal-card p-5 bg-butter/40 space-y-1">
                <p className="text-xs font-extrabold uppercase text-slate-700">
                  Posisi Bersih
                </p>
                <p className="text-2xl sm:text-3xl font-extrabold text-ink rupiah">
                  {data.summary.netOverall > 0
                    ? `+${formatRupiah(data.summary.netOverall)}`
                    : formatRupiah(data.summary.netOverall)}
                </p>
                <span className="text-xs font-semibold text-slate-700">
                  {data.summary.netOverall === 0
                    ? 'Semua beres, aman rek!'
                    : data.summary.netOverall > 0
                      ? 'Lebih banyak yang nalangi'
                      : 'Yuk cicil pelunasan sek'}
                </span>
              </div>
            </section>

            {/* Pending Incoming Confirmations */}
            {data.pendingIncoming.length > 0 ? (
              <section className="space-y-3">
                <h2 className="text-lg font-extrabold text-ink">
                  Menunggu Konfirmasi Kamu ({data.pendingIncoming.length})
                </h2>
                <div className="space-y-3">
                  {data.pendingIncoming.map((item) => (
                    <div
                      key={item.id}
                      className="brutal-card p-5 bg-sky/15 space-y-3"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <StatusBadge status="MENUNGGU KONFIRMASI" />
                            <span className="brutal-badge bg-white text-ink">
                              {item.method === 'OFFSET'
                                ? 'OFFSET SILANG'
                                : 'TRANSFER'}
                            </span>
                          </div>
                          <p className="font-extrabold text-base text-ink">
                            {item.method === 'OFFSET' ? (
                              <>
                                Pengajuan Offset{' '}
                                <span className="rupiah">
                                  {formatRupiah(item.amount)}
                                </span>{' '}
                                dengan {item.fromUser.name}
                              </>
                            ) : (
                              <>
                                {item.fromUser.name} membayar{' '}
                                <span className="rupiah">
                                  {formatRupiah(item.amount)}
                                </span>
                              </>
                            )}
                          </p>
                          <p className="text-xs text-slate-700">
                            {item.groupName} → {item.eventTitle}
                            {item.offsetRefEvent
                              ? ` ⇄ ${item.offsetRefEvent.title}`
                              : ''}
                          </p>
                          {item.note ? (
                            <p className="text-xs italic text-slate-600">
                              &ldquo;{item.note}&rdquo;
                            </p>
                          ) : null}
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          {item.proofPath ? (
                            <button
                              type="button"
                              onClick={() =>
                                setPreviewProofId(
                                  previewProofId === item.id ? null : item.id,
                                )
                              }
                              className="brutal-btn bg-white px-3 py-1.5 text-xs text-ink"
                            >
                              <ImageIcon className="w-3.5 h-3.5" aria-hidden="true" />
                              Bukti
                            </button>
                          ) : null}
                          <button
                            type="button"
                            disabled={confirmMutation.isPending}
                            onClick={() => confirmMutation.mutate(item.id)}
                            className="brutal-btn bg-mint px-3.5 py-1.5 text-xs text-ink"
                          >
                            <Check className="w-4 h-4" aria-hidden="true" />
                            Konfirmasi LUNAS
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
                        </div>
                      </div>

                      {previewProofId === item.id && item.proofPath ? (
                        <img
                          src={getProtectedFileUrl('proofs', item.id, item.proofPath)}
                          alt="Bukti transfer"
                          className="max-h-64 rounded-xl border-2 border-ink object-contain bg-white"
                        />
                      ) : null}
                    </div>
                  ))}
                </div>
              </section>
            ) : null}

            {/* Pending Outgoing */}
            {data.pendingOutgoing.length > 0 ? (
              <section className="space-y-3">
                <h2 className="text-lg font-extrabold text-ink">
                  Menunggu Konfirmasi Teman ({data.pendingOutgoing.length})
                </h2>
                <div className="space-y-3">
                  {data.pendingOutgoing.map((item) => (
                    <div
                      key={item.id}
                      className="brutal-card p-4 bg-amber/15 flex flex-wrap items-center justify-between gap-3"
                    >
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <StatusBadge status="MENUNGGU KONFIRMASI" />
                          <span className="brutal-badge bg-white text-ink">
                            {item.method}
                          </span>
                        </div>
                        <p className="font-bold text-sm text-ink rupiah">
                          {formatRupiah(item.amount)} ke {item.toUser.name} (
                          {item.groupName} → {item.eventTitle}
                          {item.offsetRefEvent
                            ? ` ⇄ ${item.offsetRefEvent.title}`
                            : ''}
                          )
                        </p>
                      </div>

                      <button
                        type="button"
                        disabled={cancelMutation.isPending}
                        onClick={() => cancelMutation.mutate(item.id)}
                        className="brutal-btn bg-white hover:bg-coral px-3 py-1.5 text-xs text-ink"
                      >
                        Batalkan
                      </button>
                    </div>
                  ))}
                </div>
              </section>
            ) : null}

            {/* Transfer Form Modal/Card */}
            {transferTarget ? (
              <section
                ref={transferFormRef}
                className={`brutal-card p-5 sm:p-6 bg-white space-y-4 scroll-mt-24 transition-all duration-300 ${
                  highlightPanel === 'transfer' ? 'ring-4 ring-butter' : ''
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-lg font-extrabold text-ink">
                    Bayar Transfer ke {transferTarget.toUserName}
                  </h2>
                  <button
                    type="button"
                    onClick={() => setTransferTarget(null)}
                    aria-label="Tutup form transfer"
                    className="p-1.5 rounded-lg border-2 border-ink bg-white"
                  >
                    <X className="w-4 h-4" aria-hidden="true" />
                  </button>
                </div>
                <p className="text-xs text-slate-600 rupiah">
                  Event: <span className="font-bold text-ink">{transferTarget.eventTitle}</span>{' '}
                  · Sisa maksimal: <span className="font-bold text-ink">{formatRupiah(transferTarget.maxAmount)}</span>
                </p>

                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    transferMutation.mutate();
                  }}
                  className="space-y-3"
                >
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <label htmlFor="tf-amount" className="text-xs font-bold">
                        Nominal Bayar (Rp)
                      </label>
                      <input
                        id="tf-amount"
                        type="number"
                        min={1}
                        max={transferTarget.maxAmount}
                        step={1}
                        required
                        value={transferAmount}
                        onChange={(e) => setTransferAmount(e.target.value)}
                        className="brutal-input py-2 text-sm rupiah"
                      />
                    </div>
                    <div className="space-y-1">
                      <label htmlFor="tf-proof" className="text-xs font-bold">
                        Bukti Transfer (Opsional, maks 2MB)
                      </label>
                      <div className="flex items-center gap-1.5">
                        <label
                          htmlFor="tf-proof"
                          className="brutal-input py-2 text-xs flex items-center gap-2 cursor-pointer truncate flex-1"
                        >
                          <ImagePlus className="w-4 h-4 shrink-0" aria-hidden="true" />
                          <span className="truncate">
                            {transferProof ? transferProof.name : 'Pilih JPG / PNG / WEBP'}
                          </span>
                        </label>
                        {transferProof ? (
                          <button
                            type="button"
                            onClick={() => {
                              setTransferProof(null);
                              if (proofInputRef.current) {
                                proofInputRef.current.value = '';
                              }
                            }}
                            aria-label="Hapus bukti transfer terpilih"
                            title="Hapus file"
                            className="p-2 rounded-xl border-2 border-ink bg-white hover:bg-red-600 hover:text-white transition-colors shrink-0"
                          >
                            <X className="w-4 h-4" aria-hidden="true" />
                          </button>
                        ) : null}
                      </div>
                      <input
                        ref={proofInputRef}
                        id="tf-proof"
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        className="sr-only"
                        onChange={(e) => {
                          const file = e.target.files?.[0] ?? null;
                          if (file && file.size > 2 * 1024 * 1024) {
                            toast.error('Ukuran file bukti maksimal 2MB.');
                            e.target.value = '';
                            return;
                          }
                          setTransferProof(file);
                        }}
                      />
                    </div>
                  </div>
                  <div className="space-y-1">
                    <label htmlFor="tf-note" className="text-xs font-bold">
                      Catatan (Opsional)
                    </label>
                    <input
                      id="tf-note"
                      value={transferNote}
                      onChange={(e) => setTransferNote(e.target.value)}
                      placeholder="Misal: Sudah TF BCA ya rek"
                      className="brutal-input py-2 text-sm"
                    />
                  </div>
                  <div className="flex gap-2">
                    <button
                      type="submit"
                      disabled={transferMutation.isPending}
                      className="brutal-btn bg-butter px-5 py-2 text-sm text-ink"
                    >
                      <Send className="w-4 h-4" aria-hidden="true" />
                      {transferMutation.isPending ? 'Mengirim...' : 'Kirim Bukti Bayar'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setTransferTarget(null)}
                      className="brutal-btn bg-white px-4 py-2 text-sm text-ink"
                    >
                      Batal
                    </button>
                  </div>
                </form>
              </section>
            ) : null}

            {/* Offset Form Modal/Card */}
            {offsetPerson ? (
              <section
                ref={offsetFormRef}
                className={`brutal-card p-5 sm:p-6 bg-lime/20 space-y-4 scroll-mt-24 transition-all duration-300 ${
                  highlightPanel === 'offset' ? 'ring-4 ring-lime' : ''
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <ArrowLeftRight className="w-5 h-5 text-ink" aria-hidden="true" />
                    <h2 className="text-lg font-extrabold text-ink">
                      Bayar dengan Sisa Utang (Offset) dengan {offsetPerson.user.name}
                    </h2>
                  </div>
                  <button
                    type="button"
                    onClick={() => setOffsetPerson(null)}
                    aria-label="Tutup form offset"
                    className="p-1.5 rounded-lg border-2 border-ink bg-white"
                  >
                    <X className="w-4 h-4" aria-hidden="true" />
                  </button>
                </div>

                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    offsetMutation.mutate();
                  }}
                  className="space-y-3"
                >
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <label htmlFor="offset-src" className="text-xs font-bold">
                        Event Asal (Kamu Berutang)
                      </label>
                      <select
                        id="offset-src"
                        value={sourceEventId}
                        onChange={(e) => {
                          setSourceEventId(e.target.value);
                          const src = offsetPerson.items.find(
                            (i) =>
                              i.direction === 'I_OWE' &&
                              i.eventId === e.target.value,
                          );
                          if (src && selectedTargetItem) {
                            setOffsetAmount(
                              String(
                                Math.min(
                                  src.remainingAmount,
                                  selectedTargetItem.remainingAmount,
                                ),
                              ),
                            );
                          }
                        }}
                        className="brutal-input py-2 text-xs font-bold"
                      >
                        {offsetPerson.items
                          .filter(
                            (i) =>
                              i.direction === 'I_OWE' && i.remainingAmount > 0,
                          )
                          .map((i) => (
                            <option key={i.eventId} value={i.eventId}>
                              {`${i.groupName} → ${i.eventTitle} (Sisa ${formatRupiah(i.remainingAmount)})`}
                            </option>
                          ))}
                      </select>
                    </div>

                    <div className="space-y-1">
                      <label htmlFor="offset-tgt" className="text-xs font-bold">
                        {`Event Tujuan (${offsetPerson.user.name} Berutang ke Kamu)`}
                      </label>
                      <select
                        id="offset-tgt"
                        value={targetEventId}
                        onChange={(e) => {
                          setTargetEventId(e.target.value);
                          const tgt = offsetPerson.items.find(
                            (i) =>
                              i.direction === 'OWED_TO_ME' &&
                              i.eventId === e.target.value,
                          );
                          if (tgt && selectedSourceItem) {
                            setOffsetAmount(
                              String(
                                Math.min(
                                  selectedSourceItem.remainingAmount,
                                  tgt.remainingAmount,
                                ),
                              ),
                            );
                          }
                        }}
                        className="brutal-input py-2 text-xs font-bold"
                      >
                        {offsetPerson.items
                          .filter(
                            (i) =>
                              i.direction === 'OWED_TO_ME' &&
                              i.remainingAmount > 0,
                          )
                          .map((i) => (
                            <option key={i.eventId} value={i.eventId}>
                              {`${i.groupName} → ${i.eventTitle} (Sisa ${formatRupiah(i.remainingAmount)})`}
                            </option>
                          ))}
                      </select>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <label htmlFor="offset-amount" className="text-xs font-bold">
                        Nominal Offset (Maks{' '}
                        <span className="rupiah">{formatRupiah(currentOffsetCap)}</span>)
                      </label>
                      <input
                        id="offset-amount"
                        type="number"
                        min={1}
                        max={currentOffsetCap}
                        step={1}
                        required
                        value={offsetAmount}
                        onChange={(e) => setOffsetAmount(e.target.value)}
                        className="brutal-input py-2 text-sm rupiah"
                      />
                    </div>
                    <div className="space-y-1">
                      <label htmlFor="offset-note" className="text-xs font-bold">
                        Catatan (Opsional)
                      </label>
                      <input
                        id="offset-note"
                        value={offsetNote}
                        onChange={(e) => setOffsetNote(e.target.value)}
                        placeholder="Potong utang event kemarin ya rek!"
                        className="brutal-input py-2 text-sm"
                      />
                    </div>
                  </div>

                  <div className="flex gap-2">
                    <button
                      type="submit"
                      disabled={offsetMutation.isPending || currentOffsetCap <= 0}
                      className="brutal-btn bg-lime px-5 py-2 text-sm text-ink"
                    >
                      <ArrowLeftRight className="w-4 h-4" aria-hidden="true" />
                      {offsetMutation.isPending
                        ? 'Mengajukan...'
                        : 'Ajukan Offset Sekarang'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setOffsetPerson(null)}
                      className="brutal-btn bg-white px-4 py-2 text-sm text-ink"
                    >
                      Batal
                    </button>
                  </div>
                </form>
              </section>
            ) : null}

            {/* Per-Person Breakdown */}
            <section className="space-y-4">
              <h2 className="text-xl font-extrabold text-ink">
                Rincian per Orang
              </h2>

              {data.people.length === 0 ? (
                <EmptyState
                  icon={<Wallet className="w-6 h-6 text-ink" aria-hidden="true" />}
                  title="Lunas kabeh, rek!"
                  description="Kamu tidak punya utang maupun piutang aktif di grup mana pun saat ini."
                  action={
                    <Link
                      href="/groups"
                      className="brutal-btn bg-butter px-4 py-2 text-sm text-ink"
                    >
                      Lihat Grup Patungan
                    </Link>
                  }
                />
              ) : (
                <div className="space-y-4">
                  {data.people.map((person) => (
                    <article
                      key={person.user.id}
                      className="brutal-card p-5 bg-white space-y-4"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div className="flex items-center gap-3">
                          <div className="w-11 h-11 rounded-full bg-butter border-2 border-ink flex items-center justify-center font-extrabold text-sm">
                            {getInitials(person.user.name)}
                          </div>
                          <div>
                            <h3 className="font-extrabold text-lg text-ink">
                              {person.user.name}
                            </h3>
                            <p className="text-xs text-slate-600">
                              @{person.user.username}
                            </p>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          {person.canOffset ? (
                            <button
                              type="button"
                              aria-expanded={offsetPerson?.user.id === person.user.id}
                              onClick={() => openOffsetModal(person)}
                              className={`brutal-btn px-3.5 py-2 text-xs transition-colors ${
                                offsetPerson?.user.id === person.user.id
                                  ? 'bg-red-600 text-white hover:bg-red-700'
                                  : 'bg-lime text-ink'
                              }`}
                            >
                              {offsetPerson?.user.id === person.user.id ? (
                                <>
                                  <X className="w-4 h-4" aria-hidden="true" />
                                  Batalkan Offset
                                </>
                              ) : (
                                <>
                                  <ArrowLeftRight
                                    className="w-4 h-4"
                                    aria-hidden="true"
                                  />
                                  <span>
                                    Bayar dengan Sisa Utang (Maks{' '}
                                    <span className="rupiah">{formatRupiah(person.maxOffsetAmount)}</span>)
                                  </span>
                                </>
                              )}
                            </button>
                          ) : null}
                          <span
                            className={`brutal-badge rupiah ${
                              person.netWithPerson >= 0
                                ? 'bg-mint text-ink'
                                : 'bg-coral text-ink'
                            }`}
                          >
                            Net:{' '}
                            {person.netWithPerson > 0
                              ? `+${formatRupiah(person.netWithPerson)}`
                              : formatRupiah(person.netWithPerson)}
                          </span>
                        </div>
                      </div>

                      <div className="space-y-2">
                        {person.items.map((origin) => (
                          <div
                            key={`${origin.direction}-${origin.eventId}`}
                            className="p-3 rounded-xl border-[1.5px] border-ink bg-canvas flex flex-wrap items-center justify-between gap-3"
                          >
                            <div className="space-y-0.5 min-w-0">
                              <div className="flex flex-wrap items-center gap-2">
                                <span
                                  className={`brutal-badge ${
                                    origin.direction === 'I_OWE'
                                      ? 'bg-coral text-ink'
                                      : 'bg-mint text-ink'
                                  }`}
                                >
                                  {origin.direction === 'I_OWE'
                                    ? 'KAMU BERUTANG'
                                    : 'DIA BERUTANG KE KAMU'}
                                </span>
                                <Link
                                  href={`/events/${origin.eventId}`}
                                  className="text-xs font-extrabold text-ink hover:underline inline-flex items-center gap-1"
                                >
                                  {origin.groupName} → {origin.eventTitle}
                                  <ArrowRight
                                    className="w-3 h-3"
                                    aria-hidden="true"
                                  />
                                </Link>
                              </div>
                              <p className="text-[11px] text-slate-600">
                                {formatDateId(origin.eventDate)}
                                {origin.remainingAmount < origin.amount
                                  ? ` · Tersisa belum diajukan: ${formatRupiah(origin.remainingAmount)}`
                                  : ''}
                              </p>
                            </div>

                            <div className="flex items-center gap-3">
                              <span className="text-base font-extrabold text-ink rupiah">
                                {formatRupiah(origin.amount)}
                              </span>
                              {origin.direction === 'I_OWE' &&
                              origin.remainingAmount > 0 ? (
                                (() => {
                                  const isActiveTransfer =
                                    transferTarget?.eventId === origin.eventId &&
                                    transferTarget?.toUserId === person.user.id;
                                  return (
                                    <button
                                      type="button"
                                      aria-expanded={isActiveTransfer}
                                      onClick={() => {
                                        if (isActiveTransfer) {
                                          setTransferTarget(null);
                                          return;
                                        }
                                        setOffsetPerson(null);
                                        setTransferTarget({
                                          eventId: origin.eventId,
                                          eventTitle: origin.eventTitle,
                                          toUserId: person.user.id,
                                          toUserName: person.user.name,
                                          maxAmount: origin.remainingAmount,
                                        });
                                        setTransferAmount(
                                          String(origin.remainingAmount),
                                        );
                                        setTransferNote('');
                                        setTransferProof(null);
                                        flashPanel('transfer');
                                        scrollToFormAndFocus(
                                          () => transferFormRef.current,
                                          'tf-amount',
                                          92,
                                        );
                                      }}
                                      className={`brutal-btn px-3 py-1.5 text-xs transition-colors ${
                                        isActiveTransfer
                                          ? 'bg-red-600 text-white hover:bg-red-700'
                                          : 'bg-butter text-ink'
                                      }`}
                                    >
                                      {isActiveTransfer ? (
                                        <>
                                          <X className="w-3.5 h-3.5" aria-hidden="true" />
                                          Batalkan
                                        </>
                                      ) : (
                                        'Bayar'
                                      )}
                                    </button>
                                  );
                                })()
                              ) : null}
                            </div>
                          </div>
                        ))}
                      </div>
                    </article>
                  ))}
                </div>
              )}
            </section>
          </>
        )}
      </div>
    </AppShell>
  );
}

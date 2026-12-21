'use client';

import { useQuery } from '@tanstack/react-query';
import { ArrowRight, MailOpen, Plus, UserPlus, Users, Wallet } from '@/components/icons/pixel-icons';
import Link from 'next/link';
import { AppShell } from '@/components/layout/app-shell';
import { OyenMascot } from '@/components/mascot/oyen-mascot';
import {
  EmptyState,
  ErrorState,
  LoadingCards,
} from '@/components/ui/state-blocks';
import { useAuth } from '@/hooks/use-auth';
import { apiFetch, PaginatedResponse } from '@/lib/api';
import { formatRupiah } from '@/lib/format';

interface GroupSummary {
  id: string;
  name: string;
  description: string | null;
  myRole: 'ADMIN' | 'MEMBER';
  memberCount: number;
  eventCount: number;
}

interface DashboardDebtsSummary {
  summary: {
    totalIOwe: number;
    totalOwedToMe: number;
    netOverall: number;
  };
  pendingIncoming: unknown[];
}

// Halaman dashboard ringkasan utang, undangan grup, dan daftar grup aktif
export default function DashboardPage() {
  const { user } = useAuth();

  // Ambil 6 grup terbaru milik user untuk ditampilkan di dashboard
  const groupsQuery = useQuery({
    queryKey: ['groups', 'dashboard'],
    enabled: Boolean(user),
    queryFn: () =>
      apiFetch<PaginatedResponse<GroupSummary>>('/groups?page=1&limit=6'),
  });

  // Ambil ringkasan total utang, piutang, dan konfirmasi tertunda
  const debtsQuery = useQuery({
    queryKey: ['debts'],
    enabled: Boolean(user),
    queryFn: () => apiFetch<DashboardDebtsSummary>('/debts'),
  });

  // Cek jumlah undangan masuk grup yang belum dikonfirmasi
  const groupInvitationsQuery = useQuery({
    queryKey: ['group-invitations'],
    enabled: Boolean(user),
    queryFn: () => apiFetch<{ data: Array<{ id: string }> }>('/groups/invitations'),
  });
  const pendingGroupInviteCount = groupInvitationsQuery.data?.data.length ?? 0;

  // Tentukan mood & ucapan Oyen berdasarkan kondisi utang user
  const totalIOwe = debtsQuery.data?.summary.totalIOwe ?? 0;
  const totalOwedToMe = debtsQuery.data?.summary.totalOwedToMe ?? 0;
  const dashboardMood =
    totalIOwe > 0 ? 'begging' : totalOwedToMe > 0 ? 'celebrate' : 'derp';
  const dashboardSpeech =
    totalIOwe > 0
      ? `Rek, ada utang ${formatRupiah(totalIOwe)} nih. Bayaren yuk!`
      : totalOwedToMe > 0
        ? 'Mantap! Kamu rajin nalangi konco, rek!'
        : 'Aman kabeh! Belum ada utang aktif~';

  return (
    <AppShell>
      <div className="space-y-6">
        <section className="brutal-card p-6 sm:p-8 bg-white flex flex-col md:flex-row md:items-center justify-between gap-5">
          <div className="flex flex-col sm:flex-row sm:items-center gap-4 flex-1">
            <OyenMascot
              mood={dashboardMood}
              size={96}
              speech={dashboardSpeech}
              bubblePosition="top"
            />
            <div className="space-y-1.5">
              <p className="text-xs font-extrabold tracking-wide text-slate-500">
                BayarenRek! · Tak Talangi Sek, Tapi Bayaren Rek!
              </p>
              <h1 className="text-2xl sm:text-3xl font-extrabold text-ink">
                Halo, {user?.name ?? 'Rek'}!
              </h1>
              <p className="text-sm text-slate-600 max-w-xl">
                Pantau patungan aktif, cek siapa yang perlu kamu bayar, atau bikin grup
                baru buat acara berikutnya.
              </p>
            </div>
          </div>
          <div className="flex flex-wrap gap-2 shrink-0">
            <Link
              href="/groups?create=1"
              className="brutal-btn bg-butter px-4 py-2.5 text-sm text-ink"
            >
              <Plus className="w-4 h-4" aria-hidden="true" />
              Buat Grup
            </Link>
            <Link
              href="/debts"
              className="brutal-btn bg-lime px-4 py-2.5 text-sm text-ink"
            >
              <Wallet className="w-5 h-5" aria-hidden="true" />
              Utang Saya
            </Link>
          </div>
        </section>

        {pendingGroupInviteCount > 0 ? (
          <Link
            href="/groups?tab=invitations"
            className="brutal-card p-4 bg-butter/60 hover:-translate-y-0.5 transition-transform flex flex-wrap items-center justify-between gap-3"
          >
            <div className="flex items-center gap-3">
              <div className="w-12 h-12 rounded-xl bg-white border-2 border-ink flex items-center justify-center shadow-brutal-sm shrink-0">
                <MailOpen className="w-8 h-8 text-ink" aria-hidden="true" />
              </div>
              <div>
                <p className="font-extrabold text-sm text-ink">
                  Ada {pendingGroupInviteCount} undangan masuk grup menunggu
                  konfirmasimu!
                </p>
                <p className="text-xs font-semibold text-slate-700">
                  Klik untuk melihat dan memilih Terima atau Tolak undangan.
                </p>
              </div>
            </div>
            <span className="brutal-btn bg-white px-3.5 py-2 text-xs text-ink">
              Lihat Undangan
              <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
            </span>
          </Link>
        ) : null}

        <section className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <Link
            href="/debts"
            className="brutal-card p-5 bg-rose-50 hover:-translate-y-0.5 transition-transform flex items-center justify-between"
          >
            <div>
              <p className="text-xs font-bold uppercase text-slate-700">
                Total Utang Saya
              </p>
              <p className="text-2xl font-extrabold text-ink rupiah">
                {formatRupiah(debtsQuery.data?.summary.totalIOwe ?? 0)}
              </p>
            </div>
            <div className="w-12 h-12 rounded-xl bg-coral border-2 border-ink flex items-center justify-center shadow-brutal-sm shrink-0">
              <Wallet className="w-8 h-8 text-ink" aria-hidden="true" />
            </div>
          </Link>

          <Link
            href="/debts"
            className="brutal-card p-5 bg-emerald-50 hover:-translate-y-0.5 transition-transform flex items-center justify-between"
          >
            <div>
              <p className="text-xs font-bold uppercase text-slate-700">
                Total Ditalangi
              </p>
              <p className="text-2xl font-extrabold text-ink rupiah">
                {formatRupiah(debtsQuery.data?.summary.totalOwedToMe ?? 0)}
              </p>
              {(debtsQuery.data?.pendingIncoming.length ?? 0) > 0 ? (
                <p className="text-[11px] font-bold text-ink mt-0.5">
                  {debtsQuery.data!.pendingIncoming.length} menunggu konfirmasimu
                </p>
              ) : null}
            </div>
            <div className="w-12 h-12 rounded-xl bg-mint border-2 border-ink flex items-center justify-center shadow-brutal-sm shrink-0">
              <Users className="w-8 h-8 text-ink" aria-hidden="true" />
            </div>
          </Link>

          <Link
            href="/friends"
            className="brutal-card p-5 bg-sky/30 hover:-translate-y-0.5 transition-transform flex items-center justify-between"
          >
            <div>
              <p className="text-xs font-bold uppercase text-slate-700">
                Grup Aktif
              </p>
              <p className="text-2xl font-extrabold text-ink rupiah">
                {groupsQuery.data?.meta.total ?? 0}
              </p>
              <p className="text-[11px] font-bold text-slate-700 mt-0.5">
                Kelola teman &amp; grup
              </p>
            </div>
            <div className="w-12 h-12 rounded-xl bg-sky border-2 border-ink flex items-center justify-center shadow-brutal-sm shrink-0">
              <UserPlus className="w-8 h-8 text-ink" aria-hidden="true" />
            </div>
          </Link>
        </section>

        <section className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-xl font-extrabold text-ink">Grup Kamu</h2>
            <Link
              href="/groups"
              className="text-sm font-bold text-ink underline decoration-2 decoration-butter underline-offset-4"
            >
              Lihat semua
            </Link>
          </div>

          {groupsQuery.isLoading ? (
            <LoadingCards count={2} />
          ) : groupsQuery.isError ? (
            <ErrorState
              message="Gagal memuat grup di dashboard."
              onRetry={() => groupsQuery.refetch()}
            />
          ) : (groupsQuery.data?.data.length ?? 0) === 0 ? (
            <EmptyState
              title="Belum gabung grup mana pun, rek!"
              description="Buat grup patungan pertamamu sekarang buat catat pengeluaran bareng."
              action={
                <Link
                  href="/groups?create=1"
                  className="brutal-btn bg-butter px-4 py-2 text-sm text-ink"
                >
                  <Plus className="w-4 h-4" aria-hidden="true" />
                  Buat Grup Baru
                </Link>
              }
            />
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {groupsQuery.data!.data.map((group) => (
                <Link
                  key={group.id}
                  href={`/groups/${group.id}`}
                  className="brutal-card p-5 bg-white hover:-translate-y-0.5 transition-transform flex items-center justify-between gap-3"
                >
                  <div className="min-w-0 space-y-1">
                    <h3 className="font-extrabold text-base text-ink truncate">
                      {group.name}
                    </h3>
                    <p className="text-xs text-slate-600">
                      {group.memberCount} anggota · {group.eventCount} event
                    </p>
                  </div>
                  <ArrowRight className="w-5 h-5 text-ink shrink-0" aria-hidden="true" />
                </Link>
              ))}
            </div>
          )}
        </section>
      </div>
    </AppShell>
  );
}

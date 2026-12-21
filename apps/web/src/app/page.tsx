import Link from 'next/link';
import { Receipt, Sparkles, Users, Wallet } from 'lucide-react';

export default function HomePage() {
  return (
    <main className="min-h-screen flex flex-col items-center justify-center px-4 py-12">
      <div className="max-w-3xl w-full space-y-8">
        <section className="brutal-card p-8 md:p-10 bg-white space-y-6">
          <div className="inline-flex items-center gap-2 brutal-badge bg-butter text-ink">
            <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Split Bill &amp; Group Expense Manager</span>
          </div>

          <div className="space-y-3">
            <h1 className="text-4xl md:text-5xl font-extrabold tracking-tight text-ink">
              BayarenRek!
            </h1>
            <p className="text-lg md:text-xl font-semibold text-slate-700">
              Tak Talangi Sek, Tapi Bayaren Rek!
            </p>
            <p className="text-slate-600 max-w-xl">
              Catat patungan nongkrong, bagi rata atau per item lengkap dengan pajak &amp;
              diskon, scan struk otomatis, dan potong utang silang antar event tanpa drama.
            </p>
          </div>

          <div className="flex flex-wrap gap-3 pt-2">
            <Link
              href="/login"
              className="brutal-btn bg-butter text-ink px-6 py-3 text-base"
            >
              Masuk sek, rek!
            </Link>
            <Link
              href="/register"
              className="brutal-btn bg-white text-ink px-6 py-3 text-base"
            >
              Daftar Akun Baru
            </Link>
          </div>
        </section>

        <section className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="brutal-card p-5 space-y-2 bg-white">
            <div className="w-10 h-10 rounded-xl bg-butter border-2 border-ink flex items-center justify-center shadow-brutal-sm">
              <Receipt className="w-5 h-5" aria-hidden="true" />
            </div>
            <h2 className="font-extrabold text-base">Bagi Rata &amp; Per Item</h2>
            <p className="text-sm text-slate-600">
              Pajak, servis, dan diskon dibagi proporsional sampai pas per rupiah.
            </p>
          </div>

          <div className="brutal-card p-5 space-y-2 bg-white">
            <div className="w-10 h-10 rounded-xl bg-lime border-2 border-ink flex items-center justify-center shadow-brutal-sm">
              <Wallet className="w-5 h-5" aria-hidden="true" />
            </div>
            <h2 className="font-extrabold text-base">Offset Sisa Utang</h2>
            <p className="text-sm text-slate-600">
              Saling utang di dua event berbeda? Langsung potong silang dalam sekali klik.
            </p>
          </div>

          <div className="brutal-card p-5 space-y-2 bg-white">
            <div className="w-10 h-10 rounded-xl bg-sky border-2 border-ink flex items-center justify-center shadow-brutal-sm">
              <Users className="w-5 h-5" aria-hidden="true" />
            </div>
            <h2 className="font-extrabold text-base">Pengingat Santai</h2>
            <p className="text-sm text-slate-600">
              Notifikasi in-app, email, dan web push biar tagihan lancar tanpa canggung.
            </p>
          </div>
        </section>
      </div>
    </main>
  );
}

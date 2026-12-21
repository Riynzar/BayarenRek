'use client';

import { motion, useReducedMotion } from 'framer-motion';
import { Receipt, Sparkles, Users, Wallet } from '@/components/icons/pixel-icons';
import Link from 'next/link';
import { useState } from 'react';
import {
  OyenMascot,
  OyenMiniIcon,
  OyenMood,
} from '@/components/mascot/oyen-mascot';

// Halaman utama (landing page) BayarenRek! beserta fitur & maskot Oyen
export default function HomePage() {
  const reducedMotion = useReducedMotion();
  // State ekspresi dan dialog interaktif maskot Oyen saat hover
  const [heroMood, setHeroMood] = useState<OyenMood>('curious');
  const [heroSpeech, setHeroSpeech] = useState(
    'Halo rek! Aku Oyen, yuk catat patunganmu!',
  );

  return (
    <main className="min-h-screen flex flex-col items-center justify-center px-4 py-12">
      <div className="max-w-3xl w-full space-y-8">
        <section className="brutal-card p-6 sm:p-8 md:p-10 bg-white">
          <div className="flex flex-col-reverse md:flex-row items-center justify-between gap-6">
            <div className="space-y-5 flex-1 text-center md:text-left">
              <div className="inline-flex items-center gap-2 brutal-badge bg-butter text-ink">
                <Sparkles className="w-5 h-5" aria-hidden="true" />
                <span>Split Bill &amp; Group Expense Manager</span>
              </div>

              <div className="space-y-3">
                <h1 className="text-4xl md:text-5xl font-extrabold tracking-tight text-ink inline-flex items-center gap-3 justify-center md:justify-start">
                  <OyenMiniIcon size={40} />
                  BayarenRek!
                </h1>
                <p className="text-lg md:text-xl font-semibold text-slate-700">
                  Tak Talangi Sek, Tapi Bayaren Rek!
                </p>
                <p className="text-slate-600 max-w-xl">
                  Catat patungan nongkrong, bagi rata atau per item lengkap dengan
                  pajak &amp; diskon, scan struk otomatis, dan potong utang silang
                  antar event tanpa drama.
                </p>
              </div>

              <div className="flex flex-wrap gap-3 pt-1 justify-center md:justify-start">
                <Link
                  href="/login"
                  onMouseEnter={() => {
                    setHeroMood('celebrate');
                    setHeroSpeech('Gass masuk rek, cek utangmu!');
                  }}
                  onMouseLeave={() => {
                    setHeroMood('curious');
                    setHeroSpeech('Halo rek! Aku Oyen, yuk catat patunganmu!');
                  }}
                  className="brutal-btn bg-butter text-ink px-6 py-3 text-base"
                >
                  Masuk sek, rek!
                </Link>
                <Link
                  href="/register"
                  onMouseEnter={() => {
                    setHeroMood('waving');
                    setHeroSpeech('Wih teman baru! Daftar gratis kok~');
                  }}
                  onMouseLeave={() => {
                    setHeroMood('curious');
                    setHeroSpeech('Halo rek! Aku Oyen, yuk catat patunganmu!');
                  }}
                  className="brutal-btn bg-white text-ink px-6 py-3 text-base"
                >
                  Daftar Akun Baru
                </Link>
              </div>
            </div>

            <div className="shrink-0 flex flex-col items-center">
              <OyenMascot
                mood={heroMood}
                size={136}
                speech={heroSpeech}
                bubblePosition="top"
              />
            </div>
          </div>
        </section>

        <section className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <motion.div
            whileHover={reducedMotion ? undefined : { y: -4 }}
            onMouseEnter={() => {
              setHeroMood('scanner');
              setHeroSpeech('Scan struk & bagi pajak pas per rupiah!');
            }}
            onMouseLeave={() => {
              setHeroMood('curious');
              setHeroSpeech('Halo rek! Aku Oyen, yuk catat patunganmu!');
            }}
            className="brutal-card p-5 space-y-2 bg-white cursor-default"
          >
            <div className="w-12 h-12 rounded-xl bg-butter border-2 border-ink flex items-center justify-center shadow-brutal-sm">
              <Receipt className="w-8 h-8" aria-hidden="true" />
            </div>
            <h2 className="font-extrabold text-base">Bagi Rata &amp; Per Item</h2>
            <p className="text-sm text-slate-600">
              Pajak, servis, dan diskon dibagi proporsional sampai pas per rupiah.
            </p>
          </motion.div>

          <motion.div
            whileHover={reducedMotion ? undefined : { y: -4 }}
            onMouseEnter={() => {
              setHeroMood('celebrate');
              setHeroSpeech('Saling utang? Potong silang langsung lunas!');
            }}
            onMouseLeave={() => {
              setHeroMood('curious');
              setHeroSpeech('Halo rek! Aku Oyen, yuk catat patunganmu!');
            }}
            className="brutal-card p-5 space-y-2 bg-white cursor-default"
          >
            <div className="w-12 h-12 rounded-xl bg-lime border-2 border-ink flex items-center justify-center shadow-brutal-sm">
              <Wallet className="w-8 h-8" aria-hidden="true" />
            </div>
            <h2 className="font-extrabold text-base">Offset Sisa Utang</h2>
            <p className="text-sm text-slate-600">
              Saling utang di dua event berbeda? Langsung potong silang dalam sekali
              klik.
            </p>
          </motion.div>

          <motion.div
            whileHover={reducedMotion ? undefined : { y: -4 }}
            onMouseEnter={() => {
              setHeroMood('alert');
              setHeroSpeech('Tenang, Oyen ingetin santai tiap 3 hari!');
            }}
            onMouseLeave={() => {
              setHeroMood('curious');
              setHeroSpeech('Halo rek! Aku Oyen, yuk catat patunganmu!');
            }}
            className="brutal-card p-5 space-y-2 bg-white cursor-default"
          >
            <div className="w-12 h-12 rounded-xl bg-sky border-2 border-ink flex items-center justify-center shadow-brutal-sm">
              <Users className="w-8 h-8" aria-hidden="true" />
            </div>
            <h2 className="font-extrabold text-base">Pengingat Santai</h2>
            <p className="text-sm text-slate-600">
              Notifikasi in-app, email, dan web push biar tagihan lancar tanpa
              canggung.
            </p>
          </motion.div>
        </section>
      </div>
    </main>
  );
}

'use client';

import { useMutation } from '@tanstack/react-query';
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Mail,
  RefreshCw,
} from '@/components/icons/pixel-icons';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { FormEvent, Suspense, useEffect, useState } from 'react';
import { toast } from 'sonner';
import {
  OyenMascot,
  OyenMiniIcon,
  OyenMood,
} from '@/components/mascot/oyen-mascot';
import { ApiError, apiFetch } from '@/lib/api';
import { sanitizeNextPath } from '@/lib/redirect';

interface RequestResetResponse {
  message: string;
  expiresInSeconds: number;
  cooldownSeconds: number;
}

// Konten lupa password 2 langkah (cari akun & atur password baru)
function ForgotPasswordContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const nextPath = sanitizeNextPath(searchParams.get('next'));
  const loginHref =
    nextPath !== '/dashboard'
      ? `/login?next=${encodeURIComponent(nextPath)}`
      : '/login';

  const [step, setStep] = useState<'request' | 'reset'>('request');
  const [identifier, setIdentifier] = useState('');
  const [identifierError, setIdentifierError] = useState<string | null>(null);

  const [otpCode, setOtpCode] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [resetError, setResetError] = useState<string | null>(null);
  const [cooldown, setCooldown] = useState(0);
  const [focusedField, setFocusedField] = useState<
    'none' | 'identifier' | 'otp' | 'password'
  >('none');

  // Hitung mundur jeda waktu sebelum kirim ulang kode reset
  useEffect(() => {
    if (cooldown <= 0) {
      return;
    }
    const timer = window.setInterval(() => {
      setCooldown((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [cooldown]);

  // Kirim permintaan kode OTP reset password ke email terdaftar
  const requestOtpMutation = useMutation({
    mutationFn: (ident: string) =>
      apiFetch<RequestResetResponse>('/auth/forgot-password/request-otp', {
        method: 'POST',
        body: JSON.stringify({ identifier: ident }),
      }),
    onSuccess: (data) => {
      setStep('reset');
      setResetError(null);
      setCooldown(data.cooldownSeconds ?? 60);
      toast.success(data.message);
    },
    onError: (err) => {
      const msg =
        err instanceof ApiError
          ? err.message
          : 'Gagal mengirim kode reset password.';
      if (step === 'request') {
        setIdentifierError(msg);
      } else {
        setResetError(msg);
      }
      toast.error(msg);
    },
  });

  // Simpan password baru ke API setelah kode OTP valid
  const resetPasswordMutation = useMutation({
    mutationFn: () =>
      apiFetch<{ message: string }>('/auth/forgot-password/reset', {
        method: 'POST',
        body: JSON.stringify({
          identifier: identifier.trim(),
          otpCode: otpCode.replace(/\D/g, ''),
          newPassword,
        }),
      }),
    onSuccess: (data) => {
      toast.success(data.message);
      router.replace(loginHref);
    },
    onError: (err) => {
      const msg =
        err instanceof ApiError ? err.message : 'Gagal mengatur ulang password.';
      setResetError(msg);
      toast.error(msg);
    },
  });

  // Handler langkah 1: validasi email/username lalu kirim kode reset
  const handleRequestSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const cleaned = identifier.trim();
    if (cleaned.length < 3) {
      setIdentifierError('Masukkan email atau username akunmu (min 3 karakter).');
      return;
    }
    setIdentifierError(null);
    requestOtpMutation.mutate(cleaned);
  };

  // Handler langkah 2: validasi OTP & kecocokan password baru
  const handleResetSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const digits = otpCode.replace(/\D/g, '');
    if (digits.length !== 6) {
      setResetError('Masukkan 6 digit kode reset dari email kamu.');
      return;
    }
    if (newPassword.length < 8 || !/^(?=.*[A-Za-z])(?=.*\d).+$/.test(newPassword)) {
      setResetError(
        'Password baru minimal 8 karakter dan mengandung minimal satu huruf serta satu angka.',
      );
      return;
    }
    if (newPassword !== confirmPassword) {
      setResetError('Konfirmasi password baru belum cocok.');
      return;
    }
    setResetError(null);
    resetPasswordMutation.mutate();
  };

  // Atur ekspresi maskot Oyen mengikuti state input & visibilitas password
  const isPasswordVisible = showNewPassword || showConfirmPassword;
  let oyenMood: OyenMood = 'curious';
  let oyenSpeech = 'Lupa password? Tenang rek, Oyen bantu reset!';

  if (resetPasswordMutation.isPending) {
    oyenMood = 'celebrate';
    oyenSpeech = 'Siap! Oyen lagi simpen password barumu~';
  } else if (requestOtpMutation.isPending) {
    oyenMood = 'curious';
    oyenSpeech = 'Bentar, Oyen kirim kode reset ke emailmu sek~';
  } else if (focusedField === 'password' && !isPasswordVisible) {
    oyenMood = 'cover-eyes';
    oyenSpeech = 'Rahasia! Oyen tutup mata sek~';
  } else if (focusedField === 'password' && isPasswordVisible) {
    oyenMood = 'curious';
    oyenSpeech = 'Psst, pastiin gak ada yang ngintip ya rek!';
  } else if (identifierError || resetError) {
    oyenMood = 'shocked';
    oyenSpeech = 'Waduh cek dulu pesan errornya ya, rek!';
  } else if (step === 'reset') {
    oyenMood = 'alert';
    oyenSpeech = 'Cek inbox/spam emailmu rek! Masukin kode 6 digitnya~';
  }

  return (
    <main className="min-h-screen flex items-center justify-center px-4 py-10 bg-canvas">
      <div className="w-full max-w-md space-y-5">
        <div className="text-center space-y-2">
          <Link
            href="/"
            className="inline-flex items-center gap-2 font-extrabold text-3xl tracking-tight text-ink"
          >
            <OyenMiniIcon size={34} />
            BayarenRek!
          </Link>
          <p className="text-sm font-semibold text-slate-600">
            Tak Talangi Sek, Tapi Bayaren Rek!
          </p>
        </div>

        <div className="flex justify-center -mb-7 relative z-10">
          <OyenMascot
            mood={oyenMood}
            size={108}
            speech={oyenSpeech}
            trackCursor={focusedField !== 'password' || isPasswordVisible}
          />
        </div>

        <section className="brutal-card p-6 sm:p-8 pt-9 bg-white space-y-5">
          <div className="flex items-center gap-2 text-xs font-extrabold">
            <span
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border-2 border-ink ${
                step === 'request' ? 'bg-butter text-ink' : 'bg-lime text-ink'
              }`}
            >
              {step === 'reset' ? (
                <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
              ) : (
                <span>1</span>
              )}
              Cari Akun
            </span>
            <span className="h-0.5 flex-1 bg-ink/20 rounded-full" aria-hidden="true" />
            <span
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border-2 border-ink ${
                step === 'reset'
                  ? 'bg-butter text-ink'
                  : 'bg-slate-100 text-slate-500'
              }`}
            >
              <span>2</span>
              Password Baru
            </span>
          </div>

          {step === 'request' ? (
            <>
              <div className="space-y-1">
                <h1 className="text-2xl font-extrabold text-ink">Lupa Password</h1>
                <p className="text-sm text-slate-600">
                  Masukkan email atau username akunmu, nanti kami kirim kode 6 digit ke email terdaftar.
                </p>
              </div>

              <form onSubmit={handleRequestSubmit} className="space-y-4" noValidate>
                <div className="space-y-1.5">
                  <label
                    htmlFor="forgot-identifier"
                    className="block text-sm font-bold text-ink"
                  >
                    Email atau Username
                  </label>
                  <input
                    id="forgot-identifier"
                    type="text"
                    autoComplete="username"
                    placeholder="andi@demo.com atau andi"
                    value={identifier}
                    aria-invalid={Boolean(identifierError)}
                    aria-describedby={
                      identifierError ? 'forgot-identifier-error' : undefined
                    }
                    className="brutal-input"
                    onFocus={() => setFocusedField('identifier')}
                    onBlur={() => setFocusedField('none')}
                    onChange={(e) => {
                      setIdentifier(e.target.value);
                      if (identifierError) setIdentifierError(null);
                    }}
                  />
                  {identifierError ? (
                    <p
                      id="forgot-identifier-error"
                      className="text-xs font-semibold text-rose-600"
                      role="alert"
                    >
                      {identifierError}
                    </p>
                  ) : null}
                </div>

                <button
                  type="submit"
                  disabled={requestOtpMutation.isPending}
                  className="brutal-btn w-full bg-butter text-ink py-3 px-4 text-base"
                >
                  <Mail className="w-4 h-4" aria-hidden="true" />
                  {requestOtpMutation.isPending
                    ? 'Mengirim kode ke email...'
                    : 'Kirim Kode Reset'}
                  <ArrowRight className="w-4 h-4" aria-hidden="true" />
                </button>
              </form>
            </>
          ) : (
            <>
              <div className="space-y-1">
                <h1 className="text-2xl font-extrabold text-ink">
                  Atur Password Baru
                </h1>
                <p className="text-sm text-slate-600">
                  Masukkan kode 6 digit dari email akun{' '}
                  <span className="font-bold text-ink">{identifier.trim()}</span> lalu buat password baru.
                </p>
              </div>

              <div className="rounded-xl border-2 border-ink bg-butter/35 p-3 text-xs text-slate-700 font-medium">
                Kode berlaku 10 menit. Belum masuk? Cek folder Spam atau Promosi di email terdaftar akunmu.
              </div>

              {resetError ? (
                <p
                  role="alert"
                  className="p-3 rounded-xl border-2 border-ink bg-rose-100 text-xs font-bold text-ink"
                >
                  {resetError}
                </p>
              ) : null}

              <form onSubmit={handleResetSubmit} className="space-y-4" noValidate>
                <div className="space-y-1.5">
                  <label htmlFor="reset-otp" className="block text-sm font-bold text-ink">
                    Kode Reset (6 Digit)
                  </label>
                  <input
                    id="reset-otp"
                    type="text"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    maxLength={6}
                    autoFocus
                    placeholder="000000"
                    value={otpCode}
                    className="brutal-input text-center font-mono text-2xl font-extrabold tracking-[0.45em] py-3"
                    onFocus={() => setFocusedField('otp')}
                    onBlur={() => setFocusedField('none')}
                    onChange={(e) => {
                      setOtpCode(e.target.value.replace(/\D/g, '').slice(0, 6));
                      if (resetError) setResetError(null);
                    }}
                  />
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="reset-new-password"
                    className="block text-sm font-bold text-ink"
                  >
                    Password Baru
                  </label>
                  <div className="relative">
                    <input
                      id="reset-new-password"
                      type={showNewPassword ? 'text' : 'password'}
                      autoComplete="new-password"
                      placeholder="Min 8 karakter, ada huruf & angka"
                      value={newPassword}
                      className="brutal-input pr-11"
                      onFocus={() => setFocusedField('password')}
                      onBlur={() => setFocusedField('none')}
                      onChange={(e) => {
                        setNewPassword(e.target.value);
                        if (resetError) setResetError(null);
                      }}
                    />
                    <button
                      type="button"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => setShowNewPassword((v) => !v)}
                      aria-label={
                        showNewPassword
                          ? 'Sembunyikan password baru'
                          : 'Tampilkan password baru'
                      }
                      aria-pressed={showNewPassword}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 rounded-lg text-slate-600 hover:text-ink hover:bg-slate-100 transition-colors"
                    >
                      {showNewPassword ? (
                        <EyeOff className="w-4 h-4" aria-hidden="true" />
                      ) : (
                        <Eye className="w-4 h-4" aria-hidden="true" />
                      )}
                    </button>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="reset-confirm-password"
                    className="block text-sm font-bold text-ink"
                  >
                    Ulangi Password Baru
                  </label>
                  <div className="relative">
                    <input
                      id="reset-confirm-password"
                      type={showConfirmPassword ? 'text' : 'password'}
                      autoComplete="new-password"
                      placeholder="Ketik ulang password baru"
                      value={confirmPassword}
                      className="brutal-input pr-11"
                      onFocus={() => setFocusedField('password')}
                      onBlur={() => setFocusedField('none')}
                      onChange={(e) => {
                        setConfirmPassword(e.target.value);
                        if (resetError) setResetError(null);
                      }}
                    />
                    <button
                      type="button"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => setShowConfirmPassword((v) => !v)}
                      aria-label={
                        showConfirmPassword
                          ? 'Sembunyikan konfirmasi password'
                          : 'Tampilkan konfirmasi password'
                      }
                      aria-pressed={showConfirmPassword}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 rounded-lg text-slate-600 hover:text-ink hover:bg-slate-100 transition-colors"
                    >
                      {showConfirmPassword ? (
                        <EyeOff className="w-4 h-4" aria-hidden="true" />
                      ) : (
                        <Eye className="w-4 h-4" aria-hidden="true" />
                      )}
                    </button>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={resetPasswordMutation.isPending}
                  className="brutal-btn w-full bg-lime text-ink py-3 px-4 text-base"
                >
                  <KeyRound className="w-4 h-4" aria-hidden="true" />
                  {resetPasswordMutation.isPending
                    ? 'Menyimpan password baru...'
                    : 'Simpan Password Baru'}
                  <ArrowRight className="w-4 h-4" aria-hidden="true" />
                </button>
              </form>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-xs">
                <button
                  type="button"
                  onClick={() => {
                    setStep('request');
                    setResetError(null);
                    setFocusedField('none');
                  }}
                  className="inline-flex items-center gap-1 font-bold text-slate-600 hover:text-ink"
                >
                  <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
                  Ganti Akun
                </button>

                <button
                  type="button"
                  disabled={cooldown > 0 || requestOtpMutation.isPending}
                  onClick={() => requestOtpMutation.mutate(identifier.trim())}
                  className="inline-flex items-center gap-1 font-extrabold text-ink underline decoration-2 decoration-butter underline-offset-4 disabled:opacity-50 disabled:no-underline"
                >
                  <RefreshCw
                    className={`w-3.5 h-3.5 ${requestOtpMutation.isPending ? 'animate-spin' : ''}`}
                    aria-hidden="true"
                  />
                  {cooldown > 0 ? `Kirim ulang (${cooldown}d)` : 'Kirim Ulang Kode'}
                </button>
              </div>
            </>
          )}

          <p className="text-sm text-center text-slate-600">
            Ingat passwordmu?{' '}
            <Link
              href={loginHref}
              className="font-extrabold text-ink underline decoration-2 decoration-butter underline-offset-4 hover:decoration-lime"
            >
              Kembali ke Masuk
            </Link>
          </p>
        </section>
      </div>
    </main>
  );
}

// Halaman lupa password dibungkus Suspense untuk baca parameter ?next
export default function ForgotPasswordPage() {
  return (
    <Suspense
      fallback={
        <main className="min-h-screen flex items-center justify-center px-4 py-10 bg-canvas">
          <div className="brutal-card px-6 py-4 bg-white font-bold text-sm text-ink">
            Memuat halaman lupa password...
          </div>
        </main>
      }
    >
      <ForgotPasswordContent />
    </Suspense>
  );
}

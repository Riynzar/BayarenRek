'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Eye,
  EyeOff,
  Mail,
  RefreshCw,
  ShieldCheck,
} from '@/components/icons/pixel-icons';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { FormEvent, Suspense, useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { toast } from 'sonner';
import { z } from 'zod';
import {
  OyenMascot,
  OyenMiniIcon,
  OyenMood,
} from '@/components/mascot/oyen-mascot';
import { AUTH_ME_QUERY_KEY } from '@/hooks/use-auth';
import { ApiError, apiFetch, SafeUser } from '@/lib/api';
import { sanitizeNextPath } from '@/lib/redirect';

// Validasi data pendaftaran akun baru dengan Zod
const registerSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, 'Nama minimal 2 karakter.')
    .max(100, 'Nama maksimal 100 karakter.'),
  username: z
    .string()
    .trim()
    .toLowerCase()
    .regex(
      /^[a-z0-9_]{3,20}$/,
      'Username harus 3-20 karakter dan hanya boleh huruf kecil, angka, atau underscore.',
    ),
  email: z.string().trim().toLowerCase().email('Masukkan format email yang valid.'),
  password: z
    .string()
    .min(8, 'Password minimal 8 karakter.')
    .regex(
      /^(?=.*[A-Za-z])(?=.*\d).+$/,
      'Password harus mengandung minimal satu huruf dan satu angka.',
    ),
});

type RegisterFormValues = z.infer<typeof registerSchema>;

interface RequestOtpResponse {
  message: string;
  email: string;
  expiresInSeconds: number;
  cooldownSeconds: number;
}

// Konten halaman registrasi 2 langkah (isi data & verifikasi OTP email)
function RegisterPageContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const queryClient = useQueryClient();
  const nextPath = sanitizeNextPath(searchParams.get('next'));
  const hasCustomNext = nextPath !== '/dashboard';
  const [step, setStep] = useState<'details' | 'verify'>('details');
  const [pendingValues, setPendingValues] = useState<RegisterFormValues | null>(null);
  const [otpCode, setOtpCode] = useState('');
  const [otpError, setOtpError] = useState<string | null>(null);
  const [cooldown, setCooldown] = useState(0);
  const [focusedField, setFocusedField] = useState<'none' | 'other' | 'password' | 'otp'>('none');
  const [showPassword, setShowPassword] = useState(false);

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<RegisterFormValues>({
    resolver: zodResolver(registerSchema),
    defaultValues: { name: '', username: '', email: '', password: '' },
  });

  // Hitung mundur timer cooldown sebelum boleh kirim ulang OTP
  useEffect(() => {
    if (cooldown <= 0) {
      return;
    }
    const timer = window.setInterval(() => {
      setCooldown((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [cooldown]);

  // Minta API mengirim kode OTP 6 digit ke email pendaftar
  const requestOtpMutation = useMutation({
    mutationFn: (values: RegisterFormValues) =>
      apiFetch<RequestOtpResponse>('/auth/register/request-otp', {
        method: 'POST',
        body: JSON.stringify({
          name: values.name,
          username: values.username,
          email: values.email,
        }),
      }),
    onSuccess: (data, values) => {
      setPendingValues(values);
      setStep('verify');
      setOtpCode('');
      setOtpError(null);
      setCooldown(data.cooldownSeconds ?? 60);
      toast.success(`Kode 6 digit dikirim ke ${data.email}! Cek inbox atau spam ya.`);
    },
    onError: (err) => {
      toast.error(
        err instanceof ApiError
          ? err.message
          : 'Gagal mengirim kode verifikasi ke email.',
      );
    },
  });

  // Verifikasi OTP ke API sekaligus buat akun baru & langsung login
  const registerMutation = useMutation({
    mutationFn: (payload: RegisterFormValues & { otpCode: string }) =>
      apiFetch<{ user: SafeUser }>('/auth/register', {
        method: 'POST',
        body: JSON.stringify(payload),
      }),
    onSuccess: (data) => {
      queryClient.setQueryData(AUTH_ME_QUERY_KEY, data.user);
      toast.success(`Akun beres! Selamat datang di BayarenRek!, ${data.user.name}.`);
      router.replace(nextPath);
    },
    onError: (err) => {
      const msg = err instanceof ApiError ? err.message : 'Gagal memverifikasi kode.';
      setOtpError(msg);
      toast.error(msg);
    },
  });

  // Handler submit verifikasi 6 digit kode OTP pendaftaran
  const handleVerifySubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!pendingValues) {
      setStep('details');
      return;
    }
    const normalized = otpCode.replace(/\D/g, '');
    if (normalized.length !== 6) {
      setOtpError('Masukkan 6 digit kode verifikasi dari email kamu.');
      return;
    }
    setOtpError(null);
    registerMutation.mutate({ ...pendingValues, otpCode: normalized });
  };

  // Sesuaikan ekspresi & dialog maskot Oyen dengan tahap registrasi
  const hasDetailsError = Boolean(
    errors.name ||
      errors.username ||
      errors.email ||
      errors.password ||
      requestOtpMutation.isError,
  );

  let oyenMood: OyenMood = 'waving';
  let oyenSpeech = 'Wih konco anyar! Daftar dulu yuk, rek!';

  if (step === 'verify') {
    if (registerMutation.isPending) {
      oyenMood = 'celebrate';
      oyenSpeech = 'Mantap! Oyen lagi bikinin akunmu~';
    } else if (requestOtpMutation.isPending) {
      oyenMood = 'curious';
      oyenSpeech = 'Bentar, Oyen kirim ulang kodenya ya~';
    } else if (otpError) {
      oyenMood = 'shocked';
      oyenSpeech = 'Waduh kodenya kurang pas nih, cek email lagi ya!';
    } else if (focusedField === 'otp' || otpCode.length > 0) {
      oyenMood = 'curious';
      oyenSpeech = 'Hampir beres rek, 6 angka aja!';
    } else {
      oyenMood = 'alert';
      oyenSpeech = 'Cek inbox/spam emailmu rek! Masukin kode 6 digit ya~';
    }
  } else if (requestOtpMutation.isPending) {
    oyenMood = 'curious';
    oyenSpeech = 'Bentar, Oyen kirim kode ke emailmu sek~';
  } else if (focusedField === 'password' && !showPassword) {
    oyenMood = 'cover-eyes';
    oyenSpeech = 'Rahasia! Oyen tutup mata sek~';
  } else if (focusedField === 'password' && showPassword) {
    oyenMood = 'curious';
    oyenSpeech = 'Psst, pastiin gak ada yang ngintip ya rek!';
  } else if (hasDetailsError) {
    oyenMood = 'shocked';
    oyenSpeech = 'Cek dulu isian yang merah ya, rek!';
  } else if (focusedField === 'other') {
    oyenMood = 'curious';
    oyenSpeech = 'Isi nama, username & email aktifmu ya!';
  }

  const nameField = register('name');
  const usernameField = register('username');
  const emailField = register('email');
  const passwordField = register('password');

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
            trackCursor={focusedField !== 'password' || showPassword}
          />
        </div>

        <section className="brutal-card p-6 sm:p-8 pt-9 bg-white space-y-5">
          <div className="flex items-center gap-2 text-xs font-extrabold">
            <span
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border-2 border-ink ${
                step === 'details' ? 'bg-butter text-ink' : 'bg-lime text-ink'
              }`}
            >
              {step === 'verify' ? (
                <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
              ) : (
                <span>1</span>
              )}
              Data Akun
            </span>
            <span className="h-0.5 flex-1 bg-ink/20 rounded-full" aria-hidden="true" />
            <span
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border-2 border-ink ${
                step === 'verify'
                  ? 'bg-butter text-ink'
                  : 'bg-slate-100 text-slate-500'
              }`}
            >
              <span>2</span>
              Kode Email
            </span>
          </div>

          {step === 'details' ? (
            <>
              <div className="space-y-1">
                <h1 className="text-2xl font-extrabold text-ink">Daftar Akun Baru</h1>
                <p className="text-sm text-slate-600">
                  Isi data dulu, lalu kami kirim kode verifikasi 6 digit ke email kamu.
                </p>
              </div>

              <form
                onSubmit={handleSubmit((values) => requestOtpMutation.mutate(values))}
                className="space-y-4"
                noValidate
              >
                <div className="space-y-1.5">
                  <label htmlFor="name" className="block text-sm font-bold text-ink">
                    Nama Lengkap
                  </label>
                  <input
                    id="name"
                    type="text"
                    autoComplete="name"
                    placeholder="Andi Pratama"
                    aria-invalid={Boolean(errors.name)}
                    aria-describedby={errors.name ? 'reg-name-error' : undefined}
                    className="brutal-input"
                    {...nameField}
                    onFocus={() => setFocusedField('other')}
                    onBlur={(e) => {
                      nameField.onBlur(e);
                      setFocusedField('none');
                    }}
                  />
                  {errors.name ? (
                    <p
                      id="reg-name-error"
                      className="text-xs font-semibold text-rose-600"
                      role="alert"
                    >
                      {errors.name.message}
                    </p>
                  ) : null}
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="username" className="block text-sm font-bold text-ink">
                    Username
                  </label>
                  <input
                    id="username"
                    type="text"
                    autoComplete="username"
                    placeholder="andi_kos"
                    aria-invalid={Boolean(errors.username)}
                    aria-describedby={
                      errors.username ? 'reg-username-error' : undefined
                    }
                    className="brutal-input"
                    {...usernameField}
                    onFocus={() => setFocusedField('other')}
                    onBlur={(e) => {
                      usernameField.onBlur(e);
                      setFocusedField('none');
                    }}
                  />
                  {errors.username ? (
                    <p
                      id="reg-username-error"
                      className="text-xs font-semibold text-rose-600"
                      role="alert"
                    >
                      {errors.username.message}
                    </p>
                  ) : null}
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="email" className="block text-sm font-bold text-ink">
                    Email Aktif
                  </label>
                  <input
                    id="email"
                    type="email"
                    autoComplete="email"
                    placeholder="andi@example.com"
                    aria-invalid={Boolean(errors.email)}
                    aria-describedby={errors.email ? 'reg-email-error' : undefined}
                    className="brutal-input"
                    {...emailField}
                    onFocus={() => setFocusedField('other')}
                    onBlur={(e) => {
                      emailField.onBlur(e);
                      setFocusedField('none');
                    }}
                  />
                  {errors.email ? (
                    <p
                      id="reg-email-error"
                      className="text-xs font-semibold text-rose-600"
                      role="alert"
                    >
                      {errors.email.message}
                    </p>
                  ) : null}
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="password" className="block text-sm font-bold text-ink">
                    Password
                  </label>
                  <div className="relative">
                    <input
                      id="password"
                      type={showPassword ? 'text' : 'password'}
                      autoComplete="new-password"
                      placeholder="Min 8 karakter, ada huruf & angka"
                      aria-invalid={Boolean(errors.password)}
                      aria-describedby={
                        errors.password ? 'reg-password-error' : undefined
                      }
                      className="brutal-input pr-11"
                      {...passwordField}
                      onFocus={() => setFocusedField('password')}
                      onBlur={(e) => {
                        passwordField.onBlur(e);
                        setFocusedField('none');
                      }}
                    />
                    <button
                      type="button"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => setShowPassword((v) => !v)}
                      aria-label={showPassword ? 'Sembunyikan password' : 'Tampilkan password'}
                      aria-pressed={showPassword}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 rounded-lg text-slate-600 hover:text-ink hover:bg-slate-100 transition-colors"
                    >
                      {showPassword ? (
                        <EyeOff className="w-4 h-4" aria-hidden="true" />
                      ) : (
                        <Eye className="w-4 h-4" aria-hidden="true" />
                      )}
                    </button>
                  </div>
                  {errors.password ? (
                    <p
                      id="reg-password-error"
                      className="text-xs font-semibold text-rose-600"
                      role="alert"
                    >
                      {errors.password.message}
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
                    : 'Kirim Kode Verifikasi'}
                  <ArrowRight className="w-4 h-4" aria-hidden="true" />
                </button>
              </form>
            </>
          ) : (
            <>
              <div className="space-y-1">
                <h1 className="text-2xl font-extrabold text-ink">Verifikasi Email</h1>
                <p className="text-sm text-slate-600">
                  Masukkan 6 digit kode verifikasi yang kami kirim ke email kamu untuk
                  menyelesaikan pendaftaran.
                </p>
              </div>

              <div className="rounded-xl border-2 border-ink bg-butter/35 p-3.5 text-xs text-ink space-y-1">
                <p className="font-extrabold flex items-center gap-1.5 break-all">
                  <Mail className="w-4 h-4 shrink-0" aria-hidden="true" />
                  {pendingValues?.email}
                </p>
                <p className="text-slate-700 font-medium">
                  Kode berlaku 10 menit. Belum masuk? Cek folder Spam atau Promosi ya.
                </p>
              </div>

              <form onSubmit={handleVerifySubmit} className="space-y-4" noValidate>
                <div className="space-y-1.5">
                  <label htmlFor="otpCode" className="block text-sm font-bold text-ink">
                    Kode Verifikasi (6 Digit)
                  </label>
                  <input
                    id="otpCode"
                    type="text"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    maxLength={6}
                    autoFocus
                    placeholder="000000"
                    value={otpCode}
                    aria-invalid={Boolean(otpError)}
                    aria-describedby={otpError ? 'reg-otp-error' : undefined}
                    className="brutal-input text-center font-mono text-2xl font-extrabold tracking-[0.45em] py-3"
                    onFocus={() => setFocusedField('otp')}
                    onBlur={() => setFocusedField('none')}
                    onChange={(e) => {
                      const digitsOnly = e.target.value.replace(/\D/g, '').slice(0, 6);
                      setOtpCode(digitsOnly);
                      if (otpError) {
                        setOtpError(null);
                      }
                    }}
                  />
                  {otpError ? (
                    <p
                      id="reg-otp-error"
                      className="text-xs font-semibold text-rose-600"
                      role="alert"
                    >
                      {otpError}
                    </p>
                  ) : null}
                </div>

                <button
                  type="submit"
                  disabled={registerMutation.isPending}
                  className="brutal-btn w-full bg-lime text-ink py-3 px-4 text-base"
                >
                  <ShieldCheck className="w-4 h-4" aria-hidden="true" />
                  {registerMutation.isPending
                    ? 'Memverifikasi & bikin akun...'
                    : 'Verifikasi & Buat Akun'}
                  <ArrowRight className="w-4 h-4" aria-hidden="true" />
                </button>
              </form>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-xs">
                <button
                  type="button"
                  onClick={() => {
                    setStep('details');
                    setOtpError(null);
                    setFocusedField('none');
                  }}
                  className="inline-flex items-center gap-1 font-bold text-slate-600 hover:text-ink"
                >
                  <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
                  Ubah Data / Email
                </button>

                <button
                  type="button"
                  disabled={cooldown > 0 || requestOtpMutation.isPending || !pendingValues}
                  onClick={() => {
                    if (pendingValues) {
                      requestOtpMutation.mutate(pendingValues);
                    }
                  }}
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
            Sudah punya akun?{' '}
            <Link
              href={
                hasCustomNext
                  ? `/login?next=${encodeURIComponent(nextPath)}`
                  : '/login'
              }
              className="font-extrabold text-ink underline decoration-2 decoration-butter underline-offset-4 hover:decoration-lime"
            >
              Masuk sek!
            </Link>
          </p>
        </section>
      </div>
    </main>
  );
}

// Halaman daftar akun baru dibungkus Suspense untuk parameter ?next
export default function RegisterPage() {
  return (
    <Suspense
      fallback={
        <main className="min-h-screen flex items-center justify-center px-4 py-10 bg-canvas">
          <div className="brutal-card px-6 py-4 bg-white font-bold text-sm text-ink">
            Memuat halaman pendaftaran...
          </div>
        </main>
      }
    >
      <RegisterPageContent />
    </Suspense>
  );
}

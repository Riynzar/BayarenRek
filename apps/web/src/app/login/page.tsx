'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { ArrowRight, Eye, EyeOff, LogIn } from 'lucide-react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useState } from 'react';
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

const loginSchema = z.object({
  identifier: z
    .string()
    .trim()
    .min(3, 'Masukkan email atau username (minimal 3 karakter).')
    .max(120, 'Email atau username terlalu panjang.'),
  password: z.string().min(1, 'Password wajib diisi.'),
});

type LoginFormValues = z.infer<typeof loginSchema>;

function LoginPageContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const queryClient = useQueryClient();
  const [focusedField, setFocusedField] = useState<'none' | 'identifier' | 'password'>('none');
  const [showPassword, setShowPassword] = useState(false);

  const nextPath = sanitizeNextPath(searchParams.get('next'));
  const hasCustomNext = nextPath !== '/dashboard';

  const {
    register,
    handleSubmit,
    setValue,
    formState: { errors },
  } = useForm<LoginFormValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: { identifier: '', password: '' },
  });

  const loginMutation = useMutation({
    mutationFn: (values: LoginFormValues) =>
      apiFetch<{ user: SafeUser }>('/auth/login', {
        method: 'POST',
        body: JSON.stringify({
          identifier: values.identifier,
          password: values.password,
        }),
      }),
    onSuccess: (data) => {
      queryClient.setQueryData(AUTH_ME_QUERY_KEY, data.user);
      toast.success(`Halo lagi, ${data.user.name}! Yuk cek patunganmu.`);
      router.replace(nextPath);
    },
    onError: (err) => {
      toast.error(err instanceof ApiError ? err.message : 'Gagal masuk ke akun.');
    },
  });

  const fillDemo = (identifier: string) => {
    setValue('identifier', identifier, { shouldValidate: true });
    setValue('password', 'Password123!', { shouldValidate: true });
  };

  const hasError = Boolean(errors.identifier || errors.password || loginMutation.isError);
  let oyenMood: OyenMood = 'curious';
  let oyenSpeech = 'Masuk sek rek, Oyen jagain patunganmu!';

  if (loginMutation.isPending) {
    oyenMood = 'celebrate';
    oyenSpeech = 'Gass, bentar lagi masuk~';
  } else if (focusedField === 'password' && !showPassword) {
    oyenMood = 'cover-eyes';
    oyenSpeech = 'Gak ngintip passwordmu kok, rek!';
  } else if (focusedField === 'password' && showPassword) {
    oyenMood = 'curious';
    oyenSpeech = 'Psst, pastiin gak ada yang ngintip ya rek!';
  } else if (hasError) {
    oyenMood = 'shocked';
    oyenSpeech = 'Eh, cek lagi email/username atau passwordmu!';
  } else if (focusedField === 'identifier') {
    oyenMood = 'curious';
    oyenSpeech = 'Bisa pakai email atau username kok, rek~';
  }

  const identifierField = register('identifier');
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

        {/* Interactive Pixel Orange Cat perched above login card */}
        <div className="flex justify-center -mb-7 relative z-10">
          <OyenMascot
            mood={oyenMood}
            size={112}
            speech={oyenSpeech}
            trackCursor={focusedField !== 'password' || showPassword}
          />
        </div>

        <section className="brutal-card p-6 sm:p-8 pt-9 bg-white space-y-5">
          <div className="space-y-1">
            <h1 className="text-2xl font-extrabold text-ink">Masuk Akun</h1>
            <p className="text-sm text-slate-600">
              Masuk pakai email atau username akun BayarenRek! kamu.
            </p>
          </div>

          {hasCustomNext ? (
            <div className="rounded-xl border-2 border-ink bg-butter/40 px-3.5 py-2.5 text-xs font-bold text-ink">
              Masuk sek ya rek — setelah login kamu langsung diarahkan ke halaman tujuan dari notifikasi!
            </div>
          ) : null}

          <form
            onSubmit={handleSubmit((values) => loginMutation.mutate(values))}
            className="space-y-4"
            noValidate
          >
            <div className="space-y-1.5">
              <label htmlFor="identifier" className="block text-sm font-bold text-ink">
                Email atau Username
              </label>
              <input
                id="identifier"
                type="text"
                autoComplete="username"
                placeholder="andi@demo.com atau andi"
                aria-invalid={Boolean(errors.identifier)}
                aria-describedby={errors.identifier ? 'login-identifier-error' : undefined}
                className="brutal-input"
                {...identifierField}
                onFocus={() => setFocusedField('identifier')}
                onBlur={(e) => {
                  identifierField.onBlur(e);
                  setFocusedField('none');
                }}
              />
              {errors.identifier ? (
                <p
                  id="login-identifier-error"
                  className="text-xs font-semibold text-rose-600"
                  role="alert"
                >
                  {errors.identifier.message}
                </p>
              ) : null}
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <label htmlFor="password" className="block text-sm font-bold text-ink">
                  Password
                </label>
                <Link
                  href={
                    hasCustomNext
                      ? `/forgot-password?next=${encodeURIComponent(nextPath)}`
                      : '/forgot-password'
                  }
                  className="text-xs font-extrabold text-slate-600 hover:text-ink underline decoration-2 decoration-butter underline-offset-4"
                >
                  Lupa password?
                </Link>
              </div>
              <div className="relative">
                <input
                  id="password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  placeholder="Minimal 8 karakter"
                  aria-invalid={Boolean(errors.password)}
                  aria-describedby={
                    errors.password ? 'login-password-error' : undefined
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
                  id="login-password-error"
                  className="text-xs font-semibold text-rose-600"
                  role="alert"
                >
                  {errors.password.message}
                </p>
              ) : null}
            </div>

            <button
              type="submit"
              disabled={loginMutation.isPending}
              className="brutal-btn w-full bg-butter text-ink py-3 px-4 text-base"
            >
              <LogIn className="w-4 h-4" aria-hidden="true" />
              {loginMutation.isPending ? 'Lagi masuk sek...' : 'Masuk Sekarang'}
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </button>
          </form>

          <div className="pt-3 border-t-2 border-dashed border-slate-200 space-y-2">
            <p className="text-xs font-bold text-slate-500 uppercase tracking-wide">
              Akun Demo Cepat (Password123!)
            </p>
            <div className="flex flex-wrap gap-2">
              {[
                { label: 'admin (Admin)', value: 'admin' },
                { label: 'andi', value: 'andi@demo.com' },
                { label: 'abdul', value: 'abdul@demo.com' },
                { label: 'budi', value: 'budi@demo.com' },
              ].map((demo) => (
                <button
                  key={demo.value}
                  type="button"
                  onClick={() => fillDemo(demo.value)}
                  className="px-2.5 py-1 text-xs font-bold border-[1.5px] border-ink rounded-lg bg-slate-50 hover:bg-lime transition-colors"
                >
                  {demo.label}
                </button>
              ))}
            </div>
          </div>

          <p className="text-sm text-center text-slate-600">
            Belum punya akun?{' '}
            <Link
              href={
                hasCustomNext
                  ? `/register?next=${encodeURIComponent(nextPath)}`
                  : '/register'
              }
              className="font-extrabold text-ink underline decoration-2 decoration-butter underline-offset-4 hover:decoration-lime"
            >
              Daftar di sini, rek!
            </Link>
          </p>
        </section>
      </div>
    </main>
  );
}

export default function LoginPage() {
  return (
    <Suspense
      fallback={
        <main className="min-h-screen flex items-center justify-center px-4 py-10 bg-canvas">
          <div className="brutal-card px-6 py-4 bg-white font-bold text-sm text-ink">
            Memuat halaman masuk...
          </div>
        </main>
      }
    >
      <LoginPageContent />
    </Suspense>
  );
}

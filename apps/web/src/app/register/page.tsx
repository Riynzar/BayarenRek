'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { ArrowRight, UserPlus } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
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

export default function RegisterPage() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [focusedField, setFocusedField] = useState<'none' | 'other' | 'password'>('none');

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<RegisterFormValues>({
    resolver: zodResolver(registerSchema),
    defaultValues: { name: '', username: '', email: '', password: '' },
  });

  const registerMutation = useMutation({
    mutationFn: (values: RegisterFormValues) =>
      apiFetch<{ user: SafeUser }>('/auth/register', {
        method: 'POST',
        body: JSON.stringify(values),
      }),
    onSuccess: (data) => {
      queryClient.setQueryData(AUTH_ME_QUERY_KEY, data.user);
      toast.success(`Akun beres! Selamat datang di BayarenRek!, ${data.user.name}.`);
      router.replace('/dashboard');
    },
    onError: (err) => {
      toast.error(err instanceof ApiError ? err.message : 'Gagal mendaftarkan akun.');
    },
  });

  const hasError = Boolean(
    errors.name || errors.username || errors.email || errors.password || registerMutation.isError,
  );
  let oyenMood: OyenMood = 'waving';
  let oyenSpeech = 'Wih konco anyar! Daftar dulu yuk, rek!';

  if (registerMutation.isPending) {
    oyenMood = 'celebrate';
    oyenSpeech = 'Bentar, lagi bikinin akunmu~';
  } else if (focusedField === 'password') {
    oyenMood = 'cover-eyes';
    oyenSpeech = 'Rahasia! Oyen tutup mata sek~';
  } else if (hasError) {
    oyenMood = 'shocked';
    oyenSpeech = 'Cek dulu isian yang merah ya, rek!';
  } else if (focusedField === 'other') {
    oyenMood = 'curious';
    oyenSpeech = 'Isi nama & username kerenmu ya!';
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
            trackCursor={focusedField !== 'password'}
          />
        </div>

        <section className="brutal-card p-6 sm:p-8 pt-9 bg-white space-y-5">
          <div className="space-y-1">
            <h1 className="text-2xl font-extrabold text-ink">Daftar Akun Baru</h1>
            <p className="text-sm text-slate-600">
              Buat akun gratis biar patungan sama teman makin transparan.
            </p>
          </div>

          <form
            onSubmit={handleSubmit((values) => registerMutation.mutate(values))}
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
                Email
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
              <input
                id="password"
                type="password"
                autoComplete="new-password"
                placeholder="Min 8 karakter, ada huruf & angka"
                aria-invalid={Boolean(errors.password)}
                aria-describedby={
                  errors.password ? 'reg-password-error' : undefined
                }
                className="brutal-input"
                {...passwordField}
                onFocus={() => setFocusedField('password')}
                onBlur={(e) => {
                  passwordField.onBlur(e);
                  setFocusedField('none');
                }}
              />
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
              disabled={registerMutation.isPending}
              className="brutal-btn w-full bg-lime text-ink py-3 px-4 text-base"
            >
              <UserPlus className="w-4 h-4" aria-hidden="true" />
              {registerMutation.isPending ? 'Lagi bikin akun...' : 'Daftar Sekarang'}
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </button>
          </form>

          <p className="text-sm text-center text-slate-600">
            Sudah punya akun?{' '}
            <Link
              href="/login"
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

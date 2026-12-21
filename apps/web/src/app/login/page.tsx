'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { ArrowRight, LogIn } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useForm } from 'react-hook-form';
import { toast } from 'sonner';
import { z } from 'zod';
import { AUTH_ME_QUERY_KEY } from '@/hooks/use-auth';
import { ApiError, apiFetch, SafeUser } from '@/lib/api';

const loginSchema = z.object({
  email: z.string().email('Masukkan format email yang valid.'),
  password: z.string().min(1, 'Password wajib diisi.'),
});

type LoginFormValues = z.infer<typeof loginSchema>;

export default function LoginPage() {
  const router = useRouter();
  const queryClient = useQueryClient();

  const {
    register,
    handleSubmit,
    setValue,
    formState: { errors },
  } = useForm<LoginFormValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: '', password: '' },
  });

  const loginMutation = useMutation({
    mutationFn: (values: LoginFormValues) =>
      apiFetch<{ user: SafeUser }>('/auth/login', {
        method: 'POST',
        body: JSON.stringify(values),
      }),
    onSuccess: (data) => {
      queryClient.setQueryData(AUTH_ME_QUERY_KEY, data.user);
      toast.success(`Halo lagi, ${data.user.name}! Yuk cek patunganmu.`);
      router.replace('/dashboard');
    },
    onError: (err) => {
      toast.error(err instanceof ApiError ? err.message : 'Gagal masuk ke akun.');
    },
  });

  const fillDemo = (email: string) => {
    setValue('email', email, { shouldValidate: true });
    setValue('password', 'Password123!', { shouldValidate: true });
  };

  return (
    <main className="min-h-screen flex items-center justify-center px-4 py-10 bg-canvas">
      <div className="w-full max-w-md space-y-6">
        <div className="text-center space-y-2">
          <Link
            href="/"
            className="inline-flex items-center gap-2 font-extrabold text-3xl tracking-tight text-ink"
          >
            <span className="inline-block w-4 h-4 rounded-full bg-butter border-2 border-ink" />
            BayarenRek!
          </Link>
          <p className="text-sm font-semibold text-slate-600">
            Tak Talangi Sek, Tapi Bayaren Rek!
          </p>
        </div>

        <section className="brutal-card p-6 sm:p-8 bg-white space-y-5">
          <div className="space-y-1">
            <h1 className="text-2xl font-extrabold text-ink">Masuk Akun</h1>
            <p className="text-sm text-slate-600">
              Masuk pakai email dan password akun BayarenRek! kamu.
            </p>
          </div>

          <form
            onSubmit={handleSubmit((values) => loginMutation.mutate(values))}
            className="space-y-4"
            noValidate
          >
            <div className="space-y-1.5">
              <label htmlFor="email" className="block text-sm font-bold text-ink">
                Email
              </label>
              <input
                id="email"
                type="email"
                autoComplete="email"
                placeholder="andi@demo.com"
                aria-invalid={Boolean(errors.email)}
                aria-describedby={errors.email ? 'login-email-error' : undefined}
                className="brutal-input"
                {...register('email')}
              />
              {errors.email ? (
                <p
                  id="login-email-error"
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
                autoComplete="current-password"
                placeholder="Minimal 8 karakter"
                aria-invalid={Boolean(errors.password)}
                aria-describedby={
                  errors.password ? 'login-password-error' : undefined
                }
                className="brutal-input"
                {...register('password')}
              />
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
              {['andi@demo.com', 'abdul@demo.com', 'budi@demo.com'].map((email) => (
                <button
                  key={email}
                  type="button"
                  onClick={() => fillDemo(email)}
                  className="px-2.5 py-1 text-xs font-bold border-[1.5px] border-ink rounded-lg bg-slate-50 hover:bg-lime transition-colors"
                >
                  {email.split('@')[0]}
                </button>
              ))}
            </div>
          </div>

          <p className="text-sm text-center text-slate-600">
            Belum punya akun?{' '}
            <Link
              href="/register"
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

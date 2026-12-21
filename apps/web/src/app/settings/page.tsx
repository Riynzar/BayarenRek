'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Bell, BellOff, Camera, LogOut, Save } from '@/components/icons/pixel-icons';
import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { toast } from 'sonner';
import { z } from 'zod';
import { AppShell } from '@/components/layout/app-shell';
import { OyenMascot } from '@/components/mascot/oyen-mascot';
import { AUTH_ME_QUERY_KEY, useAuth } from '@/hooks/use-auth';
import {
  ApiError,
  apiFetch,
  getProtectedFileUrl,
  SafeUser,
} from '@/lib/api';
import { getInitials } from '@/lib/format';

// Validasi form edit nama dan username profil dengan Zod
const profileSchema = z.object({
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
});

type ProfileForm = z.infer<typeof profileSchema>;

// Helper konversi VAPID public key Base64 ke Uint8Array untuk Web Push
function urlBase64ToUint8Array(base64String: string): Uint8Array {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = window.atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

// Halaman pengaturan profil, upload avatar, Web Push, dan logout
export default function SettingsPage() {
  const { user, logout, isLoggingOut } = useAuth();
  const queryClient = useQueryClient();
  const [pushBusy, setPushBusy] = useState(false);

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<ProfileForm>({
    resolver: zodResolver(profileSchema),
    defaultValues: { name: '', username: '' },
  });

  // Isi otomatis form profil dengan data user yang sedang login
  useEffect(() => {
    if (user) {
      reset({ name: user.name, username: user.username });
    }
  }, [user, reset]);

  // Simpan perubahan nama dan username profil ke API
  const updateProfileMutation = useMutation({
    mutationFn: (values: ProfileForm) =>
      apiFetch<{ user: SafeUser }>('/users/me', {
        method: 'PATCH',
        body: JSON.stringify(values),
      }),
    onSuccess: (res) => {
      queryClient.setQueryData(AUTH_ME_QUERY_KEY, res.user);
      toast.success('Profil berhasil disimpan, rek!');
    },
    onError: (err) => {
      toast.error(
        err instanceof ApiError ? err.message : 'Gagal memperbarui profil.',
      );
    },
  });

  // Unggah foto avatar baru dalam format multipart FormData
  const avatarMutation = useMutation({
    mutationFn: (file: File) => {
      const formData = new FormData();
      formData.append('avatar', file);
      return apiFetch<{ user: SafeUser }>('/users/me/avatar', {
        method: 'POST',
        body: formData,
      });
    },
    onSuccess: (res) => {
      queryClient.setQueryData(AUTH_ME_QUERY_KEY, res.user);
      toast.success('Foto profil baru beres diunggah!');
    },
    onError: (err) => {
      toast.error(
        err instanceof ApiError ? err.message : 'Gagal mengunggah avatar.',
      );
    },
  });

  // Handler aktivasi Web Push: minta izin browser, daftar SW, simpan ke API
  const handleEnablePush = async () => {
    if (
      typeof window === 'undefined' ||
      !('serviceWorker' in navigator) ||
      !('PushManager' in window)
    ) {
      toast.error('Browser ini belum mendukung Web Push Notification.');
      return;
    }

    const vapidPublicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
    if (!vapidPublicKey || vapidPublicKey.startsWith('replace-with-')) {
      toast.error('VAPID public key belum dikonfigurasi pada environment.');
      return;
    }

    setPushBusy(true);
    try {
      const permission = await Notification.requestPermission();
      if (permission !== 'granted') {
        toast.error('Izin notifikasi browser belum diberikan.');
        return;
      }

      const registration = await navigator.serviceWorker.register('/sw.js');
      await navigator.serviceWorker.ready;

      const subscription = await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(
          vapidPublicKey,
        ) as BufferSource,
      });

      const subJson = subscription.toJSON();
      if (!subJson.endpoint || !subJson.keys?.p256dh || !subJson.keys?.auth) {
        throw new Error('Data langganan push tidak lengkap.');
      }

      await apiFetch('/notifications/push-subscription', {
        method: 'POST',
        body: JSON.stringify({
          endpoint: subJson.endpoint,
          keys: {
            p256dh: subJson.keys.p256dh,
            auth: subJson.keys.auth,
          },
        }),
      });

      await queryClient.invalidateQueries({ queryKey: AUTH_ME_QUERY_KEY });
      toast.success('Web Push aktif! Kamu bakal dapat pengingat langsung di browser.');
    } catch (err) {
      toast.error(
        err instanceof Error
          ? err.message
          : 'Gagal mengaktifkan Web Push notification.',
      );
    } finally {
      setPushBusy(false);
    }
  };

  // Handler nonaktifkan Web Push: unsubscribe browser & hapus dari API
  const handleDisablePush = async () => {
    setPushBusy(true);
    try {
      if ('serviceWorker' in navigator) {
        const reg = await navigator.serviceWorker.getRegistration('/sw.js');
        const sub = await reg?.pushManager.getSubscription();
        await sub?.unsubscribe();
      }
      await apiFetch('/notifications/push-subscription', { method: 'DELETE' });
      await queryClient.invalidateQueries({ queryKey: AUTH_ME_QUERY_KEY });
      toast.success('Web Push dinonaktifkan.');
    } catch (err) {
      toast.error(
        err instanceof ApiError
          ? err.message
          : 'Gagal menonaktifkan Web Push.',
      );
    } finally {
      setPushBusy(false);
    }
  };

  return (
    <AppShell>
      <div className="max-w-2xl space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <h1 className="text-2xl sm:text-3xl font-extrabold text-ink">
              Profil &amp; Pengaturan
            </h1>
            <p className="text-sm text-slate-600">
              Atur profil, foto avatar, notifikasi Web Push, dan sesi akun kamu di sini.
            </p>
          </div>
          <OyenMascot
            mood={user?.hasPushSubscription ? 'celebrate' : 'scanner'}
            size={84}
            speech={
              user?.hasPushSubscription
                ? 'Push aktif! Oyen siap nyolek kamu~'
                : 'Aktifin Push biar gak lupa bayar, rek!'
            }
            bubblePosition="right"
          />
        </div>

        {/* Avatar Section */}
        <section className="brutal-card p-6 bg-white flex flex-wrap items-center gap-5">
          {user?.avatarPath ? (
            <img
              src={getProtectedFileUrl('avatars', user.id, user.avatarPath)}
              alt={user.name}
              className="w-20 h-20 rounded-full object-cover border-2 border-ink shadow-brutal-sm"
            />
          ) : (
            <div className="w-20 h-20 rounded-full bg-butter border-2 border-ink shadow-brutal-sm flex items-center justify-center text-2xl font-extrabold text-ink">
              {getInitials(user?.name ?? 'BR')}
            </div>
          )}

          <div className="space-y-2 flex-1 min-w-[200px]">
            <h2 className="font-extrabold text-base text-ink">Foto Profil</h2>
            <p className="text-xs text-slate-600">
              Format JPG, PNG, atau WEBP maksimal 2MB.
            </p>
            <label
              htmlFor="avatar-upload"
              className="brutal-btn bg-white px-4 py-2 text-xs text-ink inline-flex cursor-pointer"
            >
              <Camera className="w-4 h-4" aria-hidden="true" />
              {avatarMutation.isPending ? 'Mengunggah...' : 'Ganti Foto'}
            </label>
            <input
              id="avatar-upload"
              type="file"
              accept="image/jpeg,image/png,image/webp"
              className="sr-only"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) {
                  avatarMutation.mutate(file);
                }
              }}
            />
          </div>
        </section>

        {/* Profile Form */}
        <section className="brutal-card p-6 bg-white space-y-4">
          <h2 className="font-extrabold text-lg text-ink">Informasi Profil</h2>
          <form
            onSubmit={handleSubmit((values) =>
              updateProfileMutation.mutate(values),
            )}
            className="space-y-4"
            noValidate
          >
            <div className="space-y-1">
              <label htmlFor="set-email" className="text-xs font-bold text-ink">
                Email
              </label>
              <input
                id="set-email"
                value={user?.email ?? ''}
                disabled
                className="brutal-input bg-slate-100 text-slate-600 cursor-not-allowed"
              />
            </div>

            <div className="space-y-1">
              <label htmlFor="set-name" className="text-xs font-bold text-ink">
                Nama Lengkap
              </label>
              <input
                id="set-name"
                aria-invalid={Boolean(errors.name)}
                aria-describedby={errors.name ? 'set-name-error' : undefined}
                className="brutal-input"
                {...register('name')}
              />
              {errors.name ? (
                <p
                  id="set-name-error"
                  className="text-xs font-semibold text-rose-600"
                  role="alert"
                >
                  {errors.name.message}
                </p>
              ) : null}
            </div>

            <div className="space-y-1">
              <label
                htmlFor="set-username"
                className="text-xs font-bold text-ink"
              >
                Username
              </label>
              <input
                id="set-username"
                aria-invalid={Boolean(errors.username)}
                aria-describedby={
                  errors.username ? 'set-username-error' : undefined
                }
                className="brutal-input"
                {...register('username')}
              />
              {errors.username ? (
                <p
                  id="set-username-error"
                  className="text-xs font-semibold text-rose-600"
                  role="alert"
                >
                  {errors.username.message}
                </p>
              ) : null}
            </div>

            <button
              type="submit"
              disabled={updateProfileMutation.isPending}
              className="brutal-btn bg-butter px-5 py-2.5 text-sm text-ink"
            >
              <Save className="w-4 h-4" aria-hidden="true" />
              {updateProfileMutation.isPending
                ? 'Menyimpan...'
                : 'Simpan Profil'}
            </button>
          </form>
        </section>

        {/* Web Push Settings */}
        <section className="brutal-card p-6 bg-white flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1 max-w-md">
            <div className="flex items-center gap-2">
              <h2 className="font-extrabold text-lg text-ink">
                Notifikasi Web Push
              </h2>
              <span
                className={`brutal-badge ${
                  user?.hasPushSubscription ? 'bg-mint' : 'bg-slate-100'
                } text-ink`}
              >
                {user?.hasPushSubscription ? 'AKTIF' : 'NONAKTIF'}
              </span>
            </div>
            <p className="text-xs text-slate-600">
              Terima notifikasi langsung di browser saat ada pengeluaran baru,
              pengajuan pelunasan, atau pengingat santai 3 hari sekali.
            </p>
          </div>

          {user?.hasPushSubscription ? (
            <button
              type="button"
              disabled={pushBusy}
              onClick={handleDisablePush}
              className="brutal-btn bg-coral px-4 py-2.5 text-xs text-ink"
            >
              <BellOff className="w-4 h-4" aria-hidden="true" />
              {pushBusy ? 'Memproses...' : 'Nonaktifkan Push'}
            </button>
          ) : (
            <button
              type="button"
              disabled={pushBusy}
              onClick={handleEnablePush}
              className="brutal-btn bg-lime px-4 py-2.5 text-xs text-ink"
            >
              <Bell className="w-4 h-4" aria-hidden="true" />
              {pushBusy ? 'Memproses...' : 'Aktifkan Push'}
            </button>
          )}
        </section>

        {/* Session & Logout */}
        <section className="brutal-card p-6 bg-rose-50/70 flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1 max-w-md">
            <h2 className="font-extrabold text-lg text-ink">Sesi Akun</h2>
            <p className="text-xs text-slate-700">
              Keluar dari akun <span className="font-bold text-ink">@{user?.username}</span> di perangkat ini. Kamu bisa login lagi kapan saja.
            </p>
          </div>
          <button
            type="button"
            disabled={isLoggingOut}
            onClick={logout}
            className="brutal-btn bg-red-600 hover:bg-red-700 text-white px-5 py-2.5 text-sm"
          >
            <LogOut className="w-4 h-4" aria-hidden="true" />
            {isLoggingOut ? 'Keluar...' : 'Keluar dari Akun'}
          </button>
        </section>
      </div>
    </AppShell>
  );
}

'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { apiFetch, SafeUser } from '@/lib/api';
import { markManualLogout } from '@/lib/redirect';

// Kunci cache React Query untuk data user aktif
export const AUTH_ME_QUERY_KEY = ['auth', 'me'] as const;

// Hook auth untuk cek sesi login dan proses logout
export function useAuth() {
  const queryClient = useQueryClient();
  const router = useRouter();

  // Ambil profil user yang sedang login dari /auth/me
  const query = useQuery({
    queryKey: AUTH_ME_QUERY_KEY,
    queryFn: async () => {
      const res = await apiFetch<{ user: SafeUser }>('/auth/me');
      return res.user;
    },
    retry: false,
    staleTime: 60_000,
  });

  // Mutasi logout, bersihkan cache, lalu arahkan ke halaman login
  const logoutMutation = useMutation({
    mutationFn: () => apiFetch<{ message: string }>('/auth/logout', { method: 'POST' }),
    onSuccess: () => {
      markManualLogout();
      queryClient.clear();
      toast.success('Sampai jumpa lagi, rek!');
      router.replace('/login');
    },
    onError: () => {
      markManualLogout();
      queryClient.clear();
      router.replace('/login');
    },
  });

  return {
    user: query.data ?? null,
    isLoading: query.isLoading,
    isError: query.isError,
    refetch: query.refetch,
    logout: () => logoutMutation.mutate(),
    isLoggingOut: logoutMutation.isPending,
  };
}

// Base URL backend API dari environment variable
export const API_URL = (
  process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000'
).replace(/\/$/, '');

// Class error standar untuk menampung status dan pesan API
export class ApiError extends Error {
  statusCode: number;
  error: string;
  details: string | string[];

  constructor(statusCode: number, message: string | string[], error = 'Error') {
    const joined = Array.isArray(message) ? message.join(', ') : message;
    super(joined);
    this.statusCode = statusCode;
    this.error = error;
    this.details = message;
  }
}

export interface SafeUser {
  id: string;
  name: string;
  username: string;
  email: string;
  systemRole?: 'USER' | 'ADMIN';
  avatarPath: string | null;
  hasPushSubscription: boolean;
  createdAt: string;
}

export interface PaginationMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
  hasNextPage: boolean;
  hasPrevPage: boolean;
}

export interface PaginatedResponse<T> {
  data: T[];
  meta: PaginationMeta;
}

// Penanda proses refresh token agar tidak bentrok saat paralel
/**
 * Single in-flight refresh promise.
 * Why: When multiple React Query requests get 401 simultaneously, firing parallel
 * /auth/refresh calls with the same cookie would trigger backend refresh reuse
 * detection and revoke the user's entire session family.
 */
let activeRefreshPromise: Promise<boolean> | null = null;

// Minta akses token baru lewat cookie refresh sekali jalan
async function tryRefreshSession(): Promise<boolean> {
  if (!activeRefreshPromise) {
    activeRefreshPromise = fetch(`${API_URL}/auth/refresh`, {
      method: 'POST',
      credentials: 'include',
    })
      .then((res) => res.ok)
      .catch(() => false)
      .finally(() => {
        activeRefreshPromise = null;
      });
  }
  return activeRefreshPromise;
}

// Fetch API + auto refresh token sekali jalan saat 401
export async function apiFetch<T>(
  path: string,
  options: RequestInit = {},
  allowRefresh = true,
): Promise<T> {
  const url = path.startsWith('http') ? path : `${API_URL}${path}`;
  const isFormData =
    typeof FormData !== 'undefined' && options.body instanceof FormData;

  const headers = new Headers(options.headers || {});
  if (!isFormData && !headers.has('Content-Type') && options.body !== undefined) {
    headers.set('Content-Type', 'application/json');
  }

  let response: Response;
  try {
    response = await fetch(url, {
      ...options,
      headers,
      credentials: 'include',
    });
  } catch {
    throw new ApiError(
      0,
      'Tidak bisa terhubung ke server API. Coba periksa koneksi atau muat ulang halaman.',
      'Network Error',
    );
  }

  if (
    response.status === 401 &&
    allowRefresh &&
    !path.startsWith('/auth/login') &&
    !path.startsWith('/auth/register') &&
    !path.startsWith('/auth/forgot-password') &&
    !path.startsWith('/auth/refresh')
  ) {
    const refreshed = await tryRefreshSession();
    if (refreshed) {
      return apiFetch<T>(path, options, false);
    }
  }

  const contentType = response.headers.get('content-type') || '';
  const payload = contentType.includes('application/json')
    ? await response.json().catch(() => null)
    : null;

  if (!response.ok) {
    throw new ApiError(
      payload?.statusCode ?? response.status,
      payload?.message ?? 'Terjadi kesalahan saat menghubungi server.',
      payload?.error ?? response.statusText,
    );
  }

  return payload as T;
}

// Buat URL file terproteksi (avatar, nota, bukti bayar)
export function getProtectedFileUrl(
  kind: 'avatars' | 'receipts' | 'proofs',
  id: string,
  cacheBust?: string | null,
): string {
  const base = `${API_URL}/files/${kind}/${id}`;
  return cacheBust ? `${base}?v=${encodeURIComponent(cacheBust)}` : base;
}

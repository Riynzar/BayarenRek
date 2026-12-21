// Validasi path redirect setelah login agar aman dari open redirect
/**
 * Validates post-login redirect targets so only safe internal relative routes
 * are accepted (blocks protocol-relative //evil.com and auth redirect loops).
 */
export function sanitizeNextPath(raw: string | null | undefined): string {
  if (!raw) {
    return '/dashboard';
  }
  const trimmed = raw.trim();
  if (
    !trimmed.startsWith('/') ||
    trimmed.startsWith('//') ||
    trimmed.startsWith('/\\') ||
    trimmed === '/login' ||
    trimmed.startsWith('/login?') ||
    trimmed === '/register' ||
    trimmed.startsWith('/register?') ||
    trimmed === '/forgot-password' ||
    trimmed.startsWith('/forgot-password?')
  ) {
    return '/dashboard';
  }
  return trimmed;
}

// Kunci sessionStorage penanda logout manual
const LOGOUT_FLAG_KEY = 'bayarenrek:manual-logout';

// Tandai bahwa user baru saja klik tombol keluar
export function markManualLogout(): void {
  if (typeof window !== 'undefined') {
    window.sessionStorage.setItem(LOGOUT_FLAG_KEY, '1');
  }
}

// Baca lalu hapus penanda logout manual supaya redirect bersih
export function consumeManualLogoutFlag(): boolean {
  if (typeof window === 'undefined') {
    return false;
  }
  const flagged = window.sessionStorage.getItem(LOGOUT_FLAG_KEY) === '1';
  if (flagged) {
    window.sessionStorage.removeItem(LOGOUT_FLAG_KEY);
  }
  return flagged;
}

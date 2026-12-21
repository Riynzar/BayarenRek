'use client';

import {
  Bell,
  LayoutDashboard,
  LogOut,
  Plus,
  Settings,
  Shield,
  UserPlus,
  Users,
  Wallet,
} from '@/components/icons/pixel-icons';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { ReactNode, useEffect } from 'react';
import {
  NotificationBell,
  useUnreadNotificationsPreview,
} from '@/components/layout/notification-bell';
import { OyenMascot, OyenMiniIcon } from '@/components/mascot/oyen-mascot';
import { useAuth } from '@/hooks/use-auth';
import { getProtectedFileUrl } from '@/lib/api';
import { getInitials } from '@/lib/format';
import { consumeManualLogoutFlag, sanitizeNextPath } from '@/lib/redirect';

// Event kustom untuk memicu aksi tombol + melayang di mobile
export const FAB_ACTION_EVENT = 'bayarenrek:fab-action';

// Daftar menu navigasi utama pengguna
const NAV_LINKS = [
  { href: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { href: '/groups', label: 'Grup', icon: Users },
  { href: '/debts', label: 'Utang Saya', icon: Wallet },
  { href: '/friends', label: 'Teman', icon: UserPlus },
];

// Kerangka layout halaman login: proteksi sesi, navbar desktop & mobile
export function AppShell({ children }: { children: ReactNode }) {
  const { user, isLoading, logout, isLoggingOut } = useAuth();
  const pathname = usePathname();
  const router = useRouter();
  const notifPreview = useUnreadNotificationsPreview(Boolean(user));
  const notificationBadgeCount = notifPreview.data?.unreadCount ?? 0;

  // Redirect ke /login sambil simpan halaman tujuan jika belum login
  useEffect(() => {
    if (!isLoading && !user) {
      if (consumeManualLogoutFlag()) {
        router.replace('/login');
        return;
      }
      const search = typeof window !== 'undefined' ? window.location.search : '';
      const nextTarget = sanitizeNextPath(`${pathname}${search}`);
      const loginDest =
        nextTarget !== '/dashboard'
          ? `/login?next=${encodeURIComponent(nextTarget)}`
          : '/login';
      router.replace(loginDest);
    }
  }, [isLoading, user, pathname, router]);

  if (isLoading || !user) {
    return (
      <div className="min-h-screen flex items-center justify-center p-6">
        <div className="brutal-card px-6 py-5 bg-white flex flex-col items-center gap-3">
          <OyenMascot mood="curious" size={76} interactive={false} />
          <div className="flex items-center gap-2.5">
            <div className="w-4 h-4 rounded-full border-2 border-ink border-t-butter animate-spin" />
            <span className="font-bold text-sm text-ink">
              Oyen lagi ngecek sesi kamu sek...
            </span>
          </div>
        </div>
      </div>
    );
  }

  // Cek apakah menu navigasi sedang aktif sesuai URL
  const isActive = (href: string) =>
    pathname === href || pathname.startsWith(`${href}/`);

  const isGroupsIndex = pathname === '/groups';
  const isGroupDetail = /^\/groups\/[^/]+$/.test(pathname);
  const isEventDetail = /^\/events\/[^/]+$/.test(pathname);

  const fabLabel = isEventDetail
    ? 'Catat pengeluaran baru'
    : isGroupDetail
      ? 'Tambah event baru'
      : 'Buat grup baru';

  // Tangani klik tombol + melayang sesuai halaman yang dibuka
  const handleMobileFabClick = () => {
    if (isGroupsIndex || isGroupDetail || isEventDetail) {
      window.dispatchEvent(new CustomEvent(FAB_ACTION_EVENT));
      return;
    }
    router.push('/groups?create=1');
  };

  const isSystemAdmin = user.systemRole === 'ADMIN';
  const navItems = isSystemAdmin
    ? [...NAV_LINKS, { href: '/admin', label: 'Admin', icon: Shield }]
    : NAV_LINKS;

  return (
    <div className="min-h-screen bg-canvas pb-28 lg:pb-12">
      {/* Desktop Floating Top Pill Navbar (lg+ so 768px tablets never overflow) */}
      <header className="sticky top-4 z-40 px-4 hidden lg:block">
        <nav
          aria-label="Navigasi utama"
          className="max-w-5xl mx-auto bg-white border-2 border-ink rounded-full shadow-brutal px-4 py-2 flex items-center justify-between gap-2 xl:gap-4"
        >
          <Link
            href="/dashboard"
            className="font-extrabold text-lg xl:text-xl tracking-tight text-ink flex items-center gap-2 pl-1.5 whitespace-nowrap shrink-0 group"
          >
            <span className="transition-transform duration-150 group-hover:-rotate-12 group-hover:scale-110">
              <OyenMiniIcon size={28} />
            </span>
            BayarenRek!
          </Link>

          <div className="flex items-center gap-1 xl:gap-1.5 shrink-0">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = isActive(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-current={active ? 'page' : undefined}
                  className={`inline-flex items-center gap-1.5 px-2.5 xl:px-3.5 py-1.5 xl:py-2 rounded-full text-xs xl:text-sm font-bold border-2 whitespace-nowrap shrink-0 transition-colors ${
                    active
                      ? 'bg-butter border-ink text-ink shadow-brutal-sm'
                      : 'border-transparent text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  <Icon className="w-5 h-5 shrink-0" aria-hidden="true" />
                  <span>{item.label}</span>
                </Link>
              );
            })}
          </div>

          <div className="flex items-center gap-1.5 lg:gap-2 shrink-0">
            <NotificationBell />

            <Link
              href="/settings"
              aria-label="Profil dan Pengaturan"
              title="Profil & Pengaturan"
              className={`inline-flex items-center gap-2 pl-1.5 pr-3 py-1 rounded-full border-2 border-ink shadow-brutal-sm shrink-0 transition-colors ${
                isActive('/settings')
                  ? 'bg-butter text-ink'
                  : 'bg-white hover:bg-slate-50 text-ink'
              }`}
            >
              {user.avatarPath ? (
                <img
                  src={getProtectedFileUrl('avatars', user.id, user.avatarPath)}
                  alt={user.name}
                  className="w-7 h-7 rounded-full object-cover border border-ink shrink-0"
                />
              ) : (
                <span className="w-7 h-7 rounded-full bg-lime border border-ink flex items-center justify-center text-xs font-extrabold shrink-0">
                  {getInitials(user.name)}
                </span>
              )}
              <span className="text-xs lg:text-sm font-bold max-w-[90px] truncate whitespace-nowrap">
                {user.username}
              </span>
            </Link>

            <button
              type="button"
              disabled={isLoggingOut}
              onClick={logout}
              aria-label="Keluar dari akun"
              title="Keluar dari akun"
              className="inline-flex items-center justify-center gap-1.5 h-9 lg:h-10 px-2.5 lg:px-3.5 rounded-full border-2 border-ink bg-red-600 hover:bg-red-700 text-white text-xs lg:text-sm font-bold shadow-brutal-sm transition-colors shrink-0 disabled:opacity-60"
            >
              <LogOut className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span className="hidden lg:inline whitespace-nowrap">Keluar</span>
            </button>
          </div>
        </nav>
      </header>

      {/* Mobile & Tablet Compact Header */}
      <header className="lg:hidden sticky top-0 z-30 bg-canvas/95 backdrop-blur-sm border-b-2 border-ink px-3 sm:px-4 py-3 flex items-center justify-between gap-2">
        <Link
          href="/dashboard"
          className="font-extrabold text-base sm:text-lg tracking-tight text-ink flex items-center gap-1.5 sm:gap-2 whitespace-nowrap shrink-0"
        >
          <OyenMiniIcon size={24} />
          BayarenRek!
        </Link>
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          {isSystemAdmin ? (
            <Link
              href="/admin"
              aria-label="Panel Admin Website"
              title="Panel Admin Website"
              className={`w-8 h-8 sm:w-9 sm:h-9 rounded-full border-2 border-ink flex items-center justify-center shadow-brutal-sm transition-colors ${
                isActive('/admin') ? 'bg-butter text-ink' : 'bg-lime text-ink'
              }`}
            >
              <Shield className="w-5 h-5" aria-hidden="true" />
            </Link>
          ) : null}
          <Link
            href="/notifications"
            aria-label="Notifikasi"
            className="relative w-8 h-8 sm:w-9 sm:h-9 rounded-full border-2 border-ink bg-white flex items-center justify-center shadow-brutal-sm"
          >
            <Bell className="w-5 h-5 text-ink" aria-hidden="true" />
            {notificationBadgeCount > 0 ? (
              <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-coral border-[1.5px] border-ink text-[10px] font-extrabold text-ink flex items-center justify-center">
                {notificationBadgeCount > 99 ? '99+' : notificationBadgeCount}
              </span>
            ) : null}
          </Link>
          <Link
            href="/settings"
            aria-label="Profil dan Pengaturan"
            title="Profil & Pengaturan"
            className={`inline-flex items-center gap-1 pl-1 pr-2 sm:gap-1.5 sm:pr-2.5 h-8 sm:h-9 rounded-full border-2 border-ink shadow-brutal-sm transition-colors ${
              isActive('/settings')
                ? 'bg-butter text-ink'
                : 'bg-white text-ink'
            }`}
          >
            {user.avatarPath ? (
              <img
                src={getProtectedFileUrl('avatars', user.id, user.avatarPath)}
                alt={user.name}
                className="w-6 h-6 rounded-full object-cover border border-ink shrink-0"
              />
            ) : (
              <span className="w-6 h-6 rounded-full bg-lime border border-ink flex items-center justify-center text-[10px] font-extrabold shrink-0">
                {getInitials(user.name)}
              </span>
            )}
            <Settings className="w-4 h-4 text-ink shrink-0" aria-hidden="true" />
          </Link>
          <button
            type="button"
            disabled={isLoggingOut}
            onClick={logout}
            aria-label="Keluar dari akun"
            title="Keluar dari akun"
            className="w-8 h-8 sm:w-9 sm:h-9 rounded-full border-2 border-ink bg-red-600 hover:bg-red-700 text-white flex items-center justify-center shadow-brutal-sm transition-colors disabled:opacity-60"
          >
            <LogOut className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
      </header>

      {/* Main Content */}
      <main className="max-w-5xl mx-auto px-4 pt-6 lg:pt-8">{children}</main>

      {/* Mobile & Tablet Floating Bottom Bar with Centered + Button */}
      <nav
        aria-label="Navigasi mobile"
        className="lg:hidden fixed bottom-4 inset-x-4 z-40 max-w-lg mx-auto"
      >
        <div className="bg-white border-2 border-ink rounded-2xl shadow-brutal px-2 py-2 grid grid-cols-5 items-center">
          <Link
            href="/dashboard"
            aria-current={isActive('/dashboard') ? 'page' : undefined}
            className={`flex flex-col items-center gap-0.5 py-1 rounded-xl text-[11px] font-bold ${
              isActive('/dashboard') ? 'bg-butter text-ink' : 'text-slate-600'
            }`}
          >
            <LayoutDashboard className="w-6 h-6" aria-hidden="true" />
            <span>Home</span>
          </Link>

          <Link
            href="/groups"
            aria-current={isActive('/groups') ? 'page' : undefined}
            className={`flex flex-col items-center gap-0.5 py-1 rounded-xl text-[11px] font-bold ${
              isActive('/groups') ? 'bg-butter text-ink' : 'text-slate-600'
            }`}
          >
            <Users className="w-6 h-6" aria-hidden="true" />
            <span>Grup</span>
          </Link>

          <div className="flex justify-center -mt-6">
            <button
              type="button"
              onClick={handleMobileFabClick}
              aria-label={fabLabel}
              title={fabLabel}
              className="brutal-btn w-12 h-12 rounded-full bg-butter text-ink flex items-center justify-center"
            >
              <Plus className="w-6 h-6 stroke-[2.75]" aria-hidden="true" />
            </button>
          </div>

          <Link
            href="/debts"
            aria-current={isActive('/debts') ? 'page' : undefined}
            className={`flex flex-col items-center gap-0.5 py-1 rounded-xl text-[11px] font-bold ${
              isActive('/debts') ? 'bg-butter text-ink' : 'text-slate-600'
            }`}
          >
            <Wallet className="w-6 h-6" aria-hidden="true" />
            <span>Utang</span>
          </Link>

          <Link
            href="/friends"
            aria-current={isActive('/friends') ? 'page' : undefined}
            className={`flex flex-col items-center gap-0.5 py-1 rounded-xl text-[11px] font-bold ${
              isActive('/friends') ? 'bg-butter text-ink' : 'text-slate-600'
            }`}
          >
            <UserPlus className="w-6 h-6" aria-hidden="true" />
            <span>Teman</span>
          </Link>
        </div>
      </nav>
    </div>
  );
}

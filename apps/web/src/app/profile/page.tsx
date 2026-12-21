import { redirect } from 'next/navigation';

// Alihkan rute /profile langsung ke halaman pengaturan /settings
export default function ProfileRedirectPage() {
  redirect('/settings');
}

import type { Metadata } from 'next';
import { Plus_Jakarta_Sans } from 'next/font/google';
import { Toaster } from 'sonner';
import { QueryProvider } from '@/components/providers/query-provider';
import './globals.css';

// Load font Plus Jakarta Sans dari Google Fonts
const plusJakarta = Plus_Jakarta_Sans({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700', '800'],
  variable: '--font-plus-jakarta',
});

// Judul tab dan deskripsi SEO aplikasi
export const metadata: Metadata = {
  title: 'BayarenRek! | Tak Talangi Sek, Tapi Bayaren Rek!',
  description:
    'Split bill dan catat patungan bareng teman tanpa ribet. Tak Talangi Sek, Tapi Bayaren Rek!',
};

// Layout akar: bungkus semua halaman dengan React Query & Toast
export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="id" className={plusJakarta.variable}>
      <body className="font-sans bg-canvas text-ink">
        <QueryProvider>
          {children}
          <Toaster
            position="bottom-right"
            mobileOffset={{ bottom: 92 }}
            closeButton
            toastOptions={{
              className:
                'border-2 border-ink shadow-brutal rounded-xl font-sans text-ink',
            }}
          />
        </QueryProvider>
      </body>
    </html>
  );
}

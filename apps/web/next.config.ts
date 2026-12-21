import type { NextConfig } from 'next';

// Konfigurasi Next.js dan proxy API opsional
const nextConfig: NextConfig = {
  reactStrictMode: true,
  // Teruskan request /api/* ke backend jika pakai proxy same-origin
  async rewrites() {
    // Optional same-origin API proxy (used when deployed on *.vercel.app without a custom domain).
    const backendTarget = (process.env.API_PROXY_TARGET || '').replace(/\/$/, '');
    if (!backendTarget) {
      return [];
    }
    return [
      {
        source: '/api/:path*',
        destination: `${backendTarget}/:path*`,
      },
    ];
  },
};

export default nextConfig;

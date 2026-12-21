import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  reactStrictMode: true,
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

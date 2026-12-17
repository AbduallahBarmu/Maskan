import type { NextConfig } from 'next';
import createNextIntlPlugin from 'next-intl/plugin';

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  // Old addresses: members' Home is the main page, and hosting lives in the account.
  async redirects() {
    return [
      { source: '/home', destination: '/', permanent: false },
      { source: '/hosting', destination: '/account/hosting', permanent: false },
      { source: '/hosting/:path*', destination: '/account/hosting/:path*', permanent: false },
    ];
  },
};

const withNextIntl = createNextIntlPlugin('./src/i18n/request.ts');

export default withNextIntl(nextConfig);

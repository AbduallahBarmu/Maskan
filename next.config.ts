import type { NextConfig } from 'next';
import createNextIntlPlugin from 'next-intl/plugin';

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  // Old addresses: members' Home is the main page, hosting lives in the account, and staff
  // work on trips and events, and appeals, in one place each.
  async redirects() {
    return [
      { source: '/home', destination: '/', permanent: false },
      { source: '/hosting', destination: '/account/hosting', permanent: false },
      { source: '/hosting/:path*', destination: '/account/hosting/:path*', permanent: false },
      { source: '/admin/content', destination: '/admin/posts', permanent: false },
      { source: '/admin/plans', destination: '/admin/posts', permanent: false },
      { source: '/admin/appeals', destination: '/admin/reports?show=appeals', permanent: false },
    ];
  },
};

const withNextIntl = createNextIntlPlugin('./src/i18n/request.ts');

export default withNextIntl(nextConfig);

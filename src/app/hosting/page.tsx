import type { Metadata } from 'next';
import { ComingSoon } from '@/components/ComingSoon';

export const metadata: Metadata = { title: 'Open your home' };

export default function HostingPage() {
  return <ComingSoon title="Open your home" body="Creating a listing is coming soon." />;
}

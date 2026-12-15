import type { Metadata } from 'next';
import { ComingSoon } from '@/components/ComingSoon';

export const metadata: Metadata = { title: 'Events' };

export default function EventsPage() {
  return (
    <ComingSoon
      title="Events"
      body="Study circles, food walks and shared meals. This page is coming soon."
      activeTab="trips"
    />
  );
}

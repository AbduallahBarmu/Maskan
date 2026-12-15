import type { Metadata } from 'next';
import { ComingSoon } from '@/components/ComingSoon';

export const metadata: Metadata = { title: 'My trips' };

export default function TripsPage() {
  return (
    <ComingSoon
      title="My trips"
      body="Your stays, travel plans and events will appear here."
      activeTab="trips"
    />
  );
}

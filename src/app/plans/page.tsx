import type { Metadata } from 'next';
import { ComingSoon } from '@/components/ComingSoon';

export const metadata: Metadata = { title: 'Travel plans' };

export default function PlansPage() {
  return (
    <ComingSoon
      title="Travel plans"
      body="Share your route and find companions. This page is coming soon."
      activeTab="trips"
    />
  );
}

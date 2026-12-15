import type { Metadata } from 'next';
import { ComingSoon } from '@/components/ComingSoon';

export const metadata: Metadata = { title: 'Messages' };

export default function MessagesPage() {
  return (
    <ComingSoon
      title="Messages"
      body="Your conversations with hosts will appear here."
      activeTab="messages"
    />
  );
}

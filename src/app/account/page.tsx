import type { Metadata } from 'next';
import { ComingSoon } from '@/components/ComingSoon';

export const metadata: Metadata = { title: 'Your account' };

export default function AccountPage() {
  return (
    <ComingSoon
      title="Your account"
      body="Profile, verification and privacy settings are coming soon."
      activeTab="account"
    />
  );
}

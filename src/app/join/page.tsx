import type { Metadata } from 'next';
import { ComingSoon } from '@/components/ComingSoon';

export const metadata: Metadata = { title: 'Join Maskan' };

export default function JoinPage() {
  return <ComingSoon title="Join Maskan" body="Sign up and verification are coming soon." />;
}

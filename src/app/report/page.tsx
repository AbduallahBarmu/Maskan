import type { Metadata } from 'next';
import { ComingSoon } from '@/components/ComingSoon';

export const metadata: Metadata = { title: 'Report a problem' };

export default function ReportPage() {
  return (
    <ComingSoon
      title="Report a problem"
      body="In danger now? Call 112, then report to us. Reporting is coming soon."
    />
  );
}

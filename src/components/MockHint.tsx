import { MOCK_MODE } from '@/lib/mock-mode';

/**
 * A dashed note that helps while the backend is sample data, such as the one-time
 * code. Renders nothing once MOCK_MODE is off.
 */
export function MockHint({ children }: { children: React.ReactNode }) {
  if (!MOCK_MODE) return null;
  return (
    <p className="small">
      <span className="badge badge-prop wrap">{children}</span>
    </p>
  );
}

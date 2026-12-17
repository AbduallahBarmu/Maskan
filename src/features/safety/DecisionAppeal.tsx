import { getTranslations } from 'next-intl/server';
import type { Appeal } from '@/types/report';
import { AppealForm } from './AppealForm';

/** Under a rejected listing or event: her one appeal, or where it stands. */
export async function DecisionAppeal({
  appeal,
  kind,
  id,
}: {
  appeal: Appeal | null;
  kind: 'listing' | 'event';
  id: string;
}) {
  const t = await getTranslations('report.standing');
  if (!appeal) return <AppealForm about={{ kind, id }} />;
  return (
    <p className="card" role="status">
      {appeal.decision === 'keep' ? t('appealKept') : t('appealSent')}
    </p>
  );
}

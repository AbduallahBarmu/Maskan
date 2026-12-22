import { AdminSkeleton } from '@/features/admin/AdminSkeleton';
import { Suspense } from 'react';
import type { Metadata } from 'next';
import { connection } from 'next/server';
import { getTranslations } from 'next-intl/server';
import { AddWord, RemoveNever, Thresholds, WordChip } from '@/features/admin/RulesForms';
import { AdminHead } from '@/features/admin/ui';
import { staffCan } from '@/lib/admin-rules';
import { getRules } from '@/server/services/admin/content';
import { getStaffNames, requireStaff } from '@/server/services/admin/core';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('admin.rules');
  return { title: t('title') };
}

/** Read from the same list the services check. */
const PERMS = [
  'review',
  'hold',
  'longHold',
  'ban',
  'readChat',
  'auditLog',
  'tier',
  'rules',
  'deleteAccount',
] as const;

/** Admins only. Trigger words, the safety-check lines, the never-flag list, and who can do what. */
async function ModerationRulesContent() {
  await connection();
  await requireStaff('rules');
  const t = await getTranslations('admin.rules');
  const [rules, staffName] = await Promise.all([getRules(), getStaffNames()]);

  return (
    <>
      <AdminHead eyebrow={t('eyebrow')} title={t('title')} />
      <div className="g2" style={{ gap: 24, alignItems: 'start' }}>
        <section className="card" aria-labelledby="words-title">
          <h2 className="t2" id="words-title">
            {t('triggerWords')}
          </h2>
          <ul className="wordlist">
            {rules.triggerWords.map((w) => (
              <WordChip key={w} word={w} list="trigger" canEdit />
            ))}
          </ul>
          <AddWord list="trigger" />
        </section>
        <section className="card" aria-labelledby="safety-title">
          <h2 className="t2" id="safety-title">
            {t('safety')}
          </h2>
          <Thresholds review={rules.reviewAbove} pause={rules.pauseAbove} canEdit />
        </section>
        <section className="card" aria-labelledby="never-title">
          <h2 className="t2" id="never-title">
            {t('neverFlag')}
          </h2>
          <ul className="col-s" style={{ listStyle: 'none', padding: 0, margin: 0 }}>
            {rules.neverFlag.map((n) => (
              <li key={n.phrase} className="li">
                <div className="col-s" style={{ gap: 0 }}>
                  <b>{n.phrase}</b>
                  <span className="muted">{t('addedBy', { name: staffName(n.by) })}</span>
                </div>
                <RemoveNever phrase={n.phrase} />
              </li>
            ))}
          </ul>
          <AddWord list="never" />
        </section>
        <section className="card" aria-labelledby="perm-title">
          <h2 className="t2" id="perm-title">
            {t('who')}
          </h2>
          <table className="tbl perm">
            <thead>
              <tr>
                <th scope="col">{t('can')}</th>
                <th scope="col">{t('moderator')}</th>
                <th scope="col">{t('supervisor')}</th>
              </tr>
            </thead>
            <tbody>
              {PERMS.map((key) => (
                <tr key={key}>
                  <td data-l={t('can')}>{t(`perm.${key}`)}</td>
                  <td data-l={t('moderator')}>{staffCan('moderator', key) ? t('yes') : t('no')}</td>
                  <td data-l={t('supervisor')}>
                    {staffCan('supervisor', key) ? t('yes') : t('no')}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      </div>
    </>
  );
}

export default function ModerationRules() {
  return (
    <Suspense fallback={<AdminSkeleton />}>
      <ModerationRulesContent />
    </Suspense>
  );
}

import { AdminSkeleton } from '@/features/admin/AdminSkeleton';
import { Suspense } from 'react';
import type { Metadata } from 'next';
import { connection } from 'next/server';
import { getTranslations } from 'next-intl/server';
import { AddWord, RemoveNever, Thresholds, WordChip } from '@/features/admin/RulesForms';
import { AdminHead } from '@/features/admin/ui';
import { staffCan } from '@/lib/admin-rules';
import { getRules } from '@/server/services/admin/content';
import { getStaffViewer, staffName } from '@/server/services/admin/core';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('admin.rules');
  return { title: t('title') };
}

/** Trigger words, the safety-check lines, the never-flag list, and who can do what. */
async function ModerationRulesContent() {
  await connection();
  const t = await getTranslations('admin.rules');
  const { staff } = await getStaffViewer();
  const rules = getRules();
  const canEdit = staffCan(staff.role, 'rules');
  const perms: Array<['review' | 'hold' | 'ban' | 'rules', boolean, boolean]> = [
    ['review', true, true],
    ['hold', true, true],
    ['ban', false, true],
    ['rules', false, true],
  ];

  return (
    <>
      <AdminHead eyebrow={t('eyebrow')} title={t('title')} />
      {!canEdit && (
        <p className="note">
          <span>{t('readOnly')}</span>
        </p>
      )}
      <div className="g2" style={{ gap: 24, alignItems: 'start' }}>
        <section className="card" aria-labelledby="words-title">
          <h2 className="t2" id="words-title">
            {t('triggerWords')}
          </h2>
          <ul className="wordlist">
            {rules.triggerWords.map((w) => (
              <WordChip key={w} word={w} list="trigger" canEdit={canEdit} />
            ))}
          </ul>
          {canEdit && <AddWord list="trigger" />}
        </section>
        <section className="card" aria-labelledby="safety-title">
          <h2 className="t2" id="safety-title">
            {t('safety')}
          </h2>
          <Thresholds review={rules.reviewAbove} pause={rules.pauseAbove} canEdit={canEdit} />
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
                {canEdit && <RemoveNever phrase={n.phrase} />}
              </li>
            ))}
          </ul>
          {canEdit && <AddWord list="never" />}
        </section>
        <section className="card" aria-labelledby="perm-title">
          <h2 className="t2" id="perm-title">
            {t('who')}
          </h2>
          <span className="tag tag-gold">{t('proposal')}</span>
          <table className="tbl perm">
            <thead>
              <tr>
                <th scope="col">{t('can')}</th>
                <th scope="col">{t('moderator')}</th>
                <th scope="col">{t('supervisor')}</th>
              </tr>
            </thead>
            <tbody>
              {perms.map(([key, mod, sup]) => (
                <tr key={key}>
                  <td data-l={t('can')}>{t(`perm.${key}`)}</td>
                  <td data-l={t('moderator')}>{mod ? t('yes') : t('no')}</td>
                  <td data-l={t('supervisor')}>{sup ? t('yes') : t('no')}</td>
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

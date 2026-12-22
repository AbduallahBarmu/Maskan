import { getTranslations } from 'next-intl/server';
import { auditFilter } from '@/features/admin/audit-filter';
import { auditHref, csvCell } from '@/lib/audit';
import { audit, checkedStaffWho, getAuditLog, getStaffNames } from '@/server/services/admin/core';

/**
 * The audit log as a file for spreadsheets, as filtered on the page. Owners only, and the
 * download is itself logged. A POST, so no link or image can start one.
 */
export async function POST(request: Request) {
  const staff = await checkedStaffWho('exportAudit');
  if (!staff) return new Response(null, { status: 404 });
  const filter = auditFilter(Object.fromEntries(await request.formData()));
  const [t, nameOf, entries] = await Promise.all([
    getTranslations('admin.audit'),
    getStaffNames(),
    getAuditLog(filter),
  ]);
  const now = new Date();
  const chosen = Object.entries(filter)
    .filter(([, value]) => value)
    .map(([key, value]) => `${key}: ${value}`);
  const size = `${entries.length} entries`;
  await audit(staff.id, 'auditExported', 'Audit log', [size, ...chosen].join('; '), now);
  const rows = [
    [t('col.time'), t('col.staff'), t('col.action'), t('col.about'), t('col.reason'), t('page')],
    ...entries.map((e) => [
      e.at,
      nameOf(e.staffId),
      t(`actions.${e.action}`),
      e.about,
      e.reason ?? '',
      e.link ? auditHref(e.link) : '',
    ]),
  ];
  // The mark at the start tells Excel the file is UTF-8, so names keep their letters.
  const body = `\uFEFF${rows.map((r) => r.map(csvCell).join(',')).join('\r\n')}\r\n`;
  return new Response(body, {
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="maskan-audit-${now.toISOString().slice(0, 10)}.csv"`,
      'Cache-Control': 'private, no-store',
      'X-Content-Type-Options': 'nosniff',
    },
  });
}

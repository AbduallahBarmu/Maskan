import type { AuditFilter } from '@/server/services/admin/core';
import { AUDIT_ACTIONS } from '@/types/admin';

/** The audit log's filter from its address or its download form; anything else is left out. */
export function auditFilter(p: Record<string, unknown>): AuditFilter {
  const str = (v: unknown) => (typeof v === 'string' && v.trim() ? v.trim() : undefined);
  const day = (v: unknown) => (/^\d{4}-\d{2}-\d{2}$/.test(str(v) ?? '') ? str(v) : undefined);
  return {
    staffId: str(p.staff),
    action: AUDIT_ACTIONS.find((a) => a === p.action),
    from: day(p.from),
    to: day(p.to),
    about: str(p.about),
  };
}

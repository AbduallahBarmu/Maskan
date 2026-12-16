import { cookies } from 'next/headers';
import { getMember } from '@/server/services/members';
import { exportData } from '@/server/services/privacy';
import { can } from '@/lib/permissions';
import { SESSION_COOKIE } from '@/lib/session';

/** A copy of her data as a JSON download. Only for the signed-in member, never cached. */
export async function GET() {
  const id = (await cookies()).get(SESSION_COOKIE)?.value;
  const member = id ? await getMember(id) : undefined;
  if (!member || member.deletedAt || !can(member.roles, 'member')) {
    return new Response('Sign in to download your data.', { status: 401 });
  }
  const now = new Date();
  const data = await exportData(member, now);
  return new Response(JSON.stringify(data, null, 2), {
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Content-Disposition': `attachment; filename="maskan-data-${now.toISOString().slice(0, 10)}.json"`,
      'Cache-Control': 'no-store',
    },
  });
}

import { connection } from 'next/server';
import { getNewsBanner } from '@/server/services/news';
import type { Member } from '@/types/member';
import { NewsBannerCard } from './NewsBannerCard';

/** On Home: the newest important news, one at a time, until she reads or closes it. */
export async function NewsBanner({ member }: { member: Member }) {
  await connection();
  const item = await getNewsBanner(member, new Date());
  return item && <NewsBannerCard key={item.id} {...item} />;
}

import { getTranslations } from 'next-intl/server';
import type { Notice } from '@/types/notice';

const when = (iso: string) =>
  new Intl.DateTimeFormat('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'Europe/Istanbul',
  }).format(new Date(iso));

/** What a member was told, who told her, and whether she read it. */
export async function LetterList({
  letters,
  staffName,
}: {
  letters: Array<{ notice: Notice; name?: string }>;
  staffName: (id: string | undefined) => string;
}) {
  const t = await getTranslations('admin.letters');
  return (
    <ul className="col-s" style={{ listStyle: 'none', padding: 0, margin: 0 }}>
      {letters.map(({ notice: n, name }) => (
        <li key={n.id} className="note">
          <span>
            <b>
              {name ? t('toName', { name }) : t(`kind.${n.kind}`)}
              {n.title ? ` · ${n.title}` : ''}
            </b>
            {n.text && (
              <>
                <br />
                <span className="acc-words">{n.text}</span>
              </>
            )}
            <br />
            <small className="muted">
              {t(n.readAt ? 'byRead' : 'byUnread', {
                name: staffName(n.by),
                date: when(n.at),
                read: n.readAt ? when(n.readAt) : '',
              })}
            </small>
          </span>
        </li>
      ))}
    </ul>
  );
}

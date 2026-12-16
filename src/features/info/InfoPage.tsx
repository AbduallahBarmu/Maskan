import type { ReactNode } from 'react';
import { SiteShell } from '@/components/SiteShell';

/** A plain reading page: title, lead, sections. Trust, guidelines and help. */
export function InfoPage({
  title,
  lead,
  sections,
  footer,
}: {
  title: string;
  lead: string;
  sections: Array<{ id: string; title: string; body: string }>;
  footer?: ReactNode;
}) {
  return (
    <SiteShell>
      <main className="wrap main tight">
        <article className="narrow col">
          <h1 className="d2">{title}</h1>
          <p className="lead">{lead}</p>
          {sections.map((s) => (
            <section key={s.id} className="card" aria-labelledby={`info-${s.id}`}>
              <h2 className="t2" id={`info-${s.id}`}>
                {s.title}
              </h2>
              <p>{s.body}</p>
            </section>
          ))}
          {footer}
        </article>
      </main>
    </SiteShell>
  );
}

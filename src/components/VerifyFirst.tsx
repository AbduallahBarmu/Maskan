import Link from 'next/link';
import { routes } from '@/lib/routes';

/** "Verify first": opens the ID check, which brings her back to `next` once she passes. */
export function VerifyFirst({
  title,
  body,
  action,
  next,
}: {
  title: string;
  body: string;
  action: string;
  next: string;
}) {
  return (
    <>
      <h2 className="t2">{title}</h2>
      <p>{body}</p>
      <div>
        <Link className="btn btn-teal" href={routes.verify(next)}>
          {action}
        </Link>
      </div>
    </>
  );
}

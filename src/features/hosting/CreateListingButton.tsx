'use client';

import { useRouter } from 'next/navigation';
import { useTransition } from 'react';
import { routes } from '@/lib/routes';
import { createDraftAction } from '@/server/actions/hosting';

/** Starts a draft and opens step 1. Drafts are saved, so leaving part way loses nothing. */
export function CreateListingButton({
  label,
  className = 'btn btn-teal',
}: {
  label: string;
  className?: string;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <button
      type="button"
      className={className}
      disabled={pending}
      onClick={() =>
        start(async () => {
          const { id } = await createDraftAction();
          router.push(routes.hostingEdit(id, 1));
        })
      }
    >
      {label}
    </button>
  );
}

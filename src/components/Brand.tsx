import Link from 'next/link';

export interface BrandProps {
  label: string;
}

/** Crescent-and-star mark with the Latin and Arabic wordmark. */
export function Brand({ label }: BrandProps) {
  return (
    <Link className="brand" href="/" aria-label={label}>
      <svg width="30" height="30" viewBox="0 0 32 32" aria-hidden="true">
        <path fill="currentColor" d="M21 4.5a12 12 0 1 0 6.5 20.3A10 10 0 1 1 21 4.5z" />
        <path
          fill="currentColor"
          d="M24 9l1 2.3 2.4.2-1.8 1.6.6 2.4-2.2-1.3-2.1 1.3.5-2.4-1.8-1.6 2.4-.2z"
        />
      </svg>
      <b dir="ltr">Maskan</b>
      <span lang="ar" dir="rtl">
        مَسْكَن
      </span>
    </Link>
  );
}

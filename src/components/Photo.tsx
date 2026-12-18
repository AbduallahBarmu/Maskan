import Image from 'next/image';
import type { CSSProperties, ReactNode } from 'react';

export interface PhotoProps {
  src: string;
  alt: string;
  /** Extra classes on the frame, e.g. "arch ratio-34". */
  className?: string;
  /** Hint for responsive image sizes. */
  sizes?: string;
  /** Above the fold: load at once, with high priority. */
  eager?: boolean;
  style?: CSSProperties;
  children?: ReactNode;
}

/** Rounded photo frame that crops its image to cover. */
export function Photo({
  src,
  alt,
  className,
  sizes = '100vw',
  eager,
  style,
  children,
}: PhotoProps) {
  return (
    <div className={className ? `ph ${className}` : 'ph'} style={style}>
      <Image
        src={src}
        alt={alt}
        fill
        sizes={sizes}
        loading={eager ? 'eager' : undefined}
        fetchPriority={eager ? 'high' : undefined}
        // Stored photos are already sized by the server, and pending ones need her cookie.
        unoptimized={src.startsWith('/api/photos/')}
      />
      {children}
    </div>
  );
}

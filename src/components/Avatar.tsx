import Image from 'next/image';
import { Icon } from './Icon';

export interface AvatarProps {
  name: string;
  photo?: string;
  size?: 'sm' | 'md' | 'lg';
  /** Shows the teal tick for a verified woman. */
  verified?: boolean;
}

const pixels = { sm: 36, md: 48, lg: 76 } as const;

/** Round photo, or the first initial when she has no photo or it is hidden. */
export function Avatar({ name, photo, size = 'md', verified = false }: AvatarProps) {
  const className = size === 'md' ? 'av' : `av ${size}`;
  return (
    <span className={className} role="img" aria-label={name}>
      {photo ? (
        <Image
          src={photo}
          alt=""
          width={pixels[size]}
          height={pixels[size]}
          // Uploaded photos are private (verified women only): the browser fetches them
          // with her session, not the image optimizer.
          unoptimized={photo.startsWith('/api/')}
        />
      ) : (
        <span aria-hidden="true">{name.charAt(0)}</span>
      )}
      {verified && (
        <span className="tick">
          <Icon name="check" size={12} />
        </span>
      )}
    </span>
  );
}

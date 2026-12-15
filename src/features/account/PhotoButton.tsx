'use client';

import { useRef, type ReactNode } from 'react';

export interface PhotoButtonProps {
  children: ReactNode;
  onPick: (file: File) => void;
  /** Which camera phones open first: the back one for an ID, the front one for a selfie. */
  capture?: 'environment' | 'user';
  className?: string;
  disabled?: boolean;
}

/** A button that opens the camera or photo library. The file input itself stays hidden. */
export function PhotoButton({
  children,
  onPick,
  capture,
  className = 'btn btn-teal btn-full',
  disabled,
}: PhotoButtonProps) {
  const input = useRef<HTMLInputElement>(null);
  return (
    <>
      <input
        ref={input}
        type="file"
        accept="image/*"
        capture={capture}
        hidden
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = '';
          if (file) onPick(file);
        }}
      />
      <button
        type="button"
        className={className}
        disabled={disabled}
        onClick={() => input.current?.click()}
      >
        {children}
      </button>
    </>
  );
}

/** What the mock check needs from a photo. The bytes stay on her phone until Phase 3. */
export function photoInfo(file: File) {
  return { fileName: file.name, size: file.size, type: file.type || 'image/jpeg' };
}

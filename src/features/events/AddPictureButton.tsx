/*
 * From Uiverse.io by mrhyddenn - https://uiverse.io/mrhyddenn/popular-sheep-67
 * MIT License, Copyright (c) mrhyddenn
 */

import { PhotoButton } from '@/features/account/PhotoButton';

/** A round plus that opens on hover to show its words. `place` is said to screen readers only. */
export function AddPictureButton({
  label,
  place,
  onPick,
}: {
  label: string;
  place: string;
  onPick: (file: File) => void;
}) {
  return (
    <PhotoButton className="btn-plus" onPick={onPick}>
      <span className="btn-plus-icon" aria-hidden="true" />
      <span className="btn-plus-label">{label}</span>
      <span className="sr-only">{place}</span>
    </PhotoButton>
  );
}

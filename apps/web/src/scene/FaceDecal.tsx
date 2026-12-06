import type { ReactNode } from 'react';
import { FACE_LABELS, type DeviceFace } from './device-faces.js';

export type FaceDecals = Readonly<Partial<Record<DeviceFace, ReactNode>>>;

export function FaceDecal({ face, children }: { readonly face: DeviceFace; readonly children: ReactNode }) {
  return (
    <div
      role="group"
      aria-label={`${FACE_LABELS[face]} face`}
      data-decal-face={face}
      style={{ display: 'grid', placeItems: 'center', width: '100%', height: '100%', padding: 8, boxSizing: 'border-box' }}
    >
      {children}
    </div>
  );
}

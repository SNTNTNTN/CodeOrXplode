import { SerialPlate } from './SerialPlate.js';

export function BottomFacePanel({ serial }: { readonly serial: string }) {
  return (
    <div
      role="group"
      aria-label="Bottom face"
      style={{ display: 'grid', placeItems: 'center', width: '100%', height: '100%', padding: 8, boxSizing: 'border-box' }}
    >
      <SerialPlate serial={serial} />
    </div>
  );
}

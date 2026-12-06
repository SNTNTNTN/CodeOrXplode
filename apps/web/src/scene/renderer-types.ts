import type { DeviceFace } from './device-faces.js';
import type { FaceDecals } from './FaceDecal.js';
import type { Quaternion } from './quaternion.js';
import type { SceneLayout } from './scene-layout.js';

export interface DeviceRendererProps {
  readonly layout: SceneLayout;
  readonly decals: FaceDecals;
  readonly face: DeviceFace | null;
  readonly orientation: Quaternion;
  readonly transitioning: boolean;
  readonly disabled: boolean;
  readonly onSelectFace: (face: DeviceFace) => void;
  readonly onSelectModule: (instanceId: string) => void;
}

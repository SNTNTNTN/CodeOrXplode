import { IDENTITY_QUATERNION, quaternionFromAxisAngle, type Quaternion, type Vector3 } from './quaternion.js';

export const DEVICE_FACES = ['front', 'right', 'back', 'left', 'top', 'bottom'] as const;

export type DeviceFace = (typeof DEVICE_FACES)[number];

export const FACE_LABELS: Readonly<Record<DeviceFace, string>> = {
  front: 'Front',
  right: 'Right',
  back: 'Back',
  left: 'Left',
  top: 'Top',
  bottom: 'Bottom',
};

export const FACE_NORMALS: Readonly<Record<DeviceFace, Vector3>> = {
  front: [0, 0, 1],
  right: [1, 0, 0],
  back: [0, 0, -1],
  left: [-1, 0, 0],
  top: [0, 1, 0],
  bottom: [0, -1, 0],
};

export const CAMERA_DIRECTION: Vector3 = [0, 0, 1];

export const FACE_ORIENTATIONS: Readonly<Record<DeviceFace, Quaternion>> = {
  front: IDENTITY_QUATERNION,
  right: quaternionFromAxisAngle([0, 1, 0], -Math.PI / 2),
  back: quaternionFromAxisAngle([0, 1, 0], Math.PI),
  left: quaternionFromAxisAngle([0, 1, 0], Math.PI / 2),
  top: quaternionFromAxisAngle([1, 0, 0], Math.PI / 2),
  bottom: quaternionFromAxisAngle([1, 0, 0], -Math.PI / 2),
};

export type FaceStep = 1 | -1;

export function isDeviceFace(value: unknown): value is DeviceFace {
  return typeof value === 'string' && (DEVICE_FACES as readonly string[]).includes(value);
}

export function sortFaces(faces: Iterable<DeviceFace>): DeviceFace[] {
  const present = new Set(faces);
  return DEVICE_FACES.filter((face) => present.has(face));
}

export function getAdjacentFace(faces: readonly DeviceFace[], current: DeviceFace, step: FaceStep): DeviceFace | null {
  if (faces.length === 0) {
    return null;
  }
  const index = faces.indexOf(current);
  if (index === -1) {
    return faces[0]!;
  }
  return faces[(index + step + faces.length) % faces.length]!;
}

export function getFaceForKey(faces: readonly DeviceFace[], current: DeviceFace, key: string): DeviceFace | null {
  switch (key) {
    case 'ArrowRight':
      return getAdjacentFace(faces, current, 1);
    case 'ArrowLeft':
      return getAdjacentFace(faces, current, -1);
    case 'ArrowUp':
      return faces.includes('top') ? 'top' : current === 'bottom' ? getAdjacentFace(faces, current, 1) : null;
    case 'ArrowDown':
      return faces.includes('bottom') ? 'bottom' : current === 'top' ? getAdjacentFace(faces, current, 1) : null;
    default:
      return null;
  }
}

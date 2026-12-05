import { describe, expect, it } from 'vitest';
import {
  CAMERA_DIRECTION,
  DEVICE_FACES,
  FACE_NORMALS,
  FACE_ORIENTATIONS,
  getAdjacentFace,
  getFaceForKey,
  isDeviceFace,
  sortFaces,
} from './device-faces.js';
import {
  angleBetweenQuaternions,
  conjugateQuaternion,
  easeInOutCubic,
  IDENTITY_QUATERNION,
  rotateVector,
  slerpQuaternions,
  toCssMatrix3d,
  type Vector3,
} from './quaternion.js';

function expectVector(actual: Vector3, expected: Vector3) {
  actual.forEach((value, index) => expect(value).toBeCloseTo(expected[index]!, 9));
}

describe('face orientations', () => {
  it.each(DEVICE_FACES)('turns the %s face towards the fixed camera', (face) => {
    expectVector(rotateVector(FACE_ORIENTATIONS[face], FACE_NORMALS[face]), CAMERA_DIRECTION);
  });

  it.each(DEVICE_FACES)('places the %s face on its normal so it reads upright when active', (face) => {
    expectVector(rotateVector(conjugateQuaternion(FACE_ORIENTATIONS[face]), CAMERA_DIRECTION), FACE_NORMALS[face]);
    expectVector(rotateVector(FACE_ORIENTATIONS[face], rotateVector(conjugateQuaternion(FACE_ORIENTATIONS[face]), [0, 1, 0])), [0, 1, 0]);
  });

  it('gives every face a distinct target orientation', () => {
    for (const a of DEVICE_FACES) {
      for (const b of DEVICE_FACES) {
        if (a !== b) {
          expect(angleBetweenQuaternions(FACE_ORIENTATIONS[a], FACE_ORIENTATIONS[b])).toBeGreaterThan(1);
        }
      }
    }
  });

  it('converts orientations to CSS matrices in the y-down CSS frame', () => {
    expect(toCssMatrix3d(IDENTITY_QUATERNION)).toBe('matrix3d(1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1)');
    expect(toCssMatrix3d(conjugateQuaternion(FACE_ORIENTATIONS.right))).toBe('matrix3d(0, 0, -1, 0, 0, 1, 0, 0, 1, 0, 0, 0, 0, 0, 0, 1)');
    expect(toCssMatrix3d(conjugateQuaternion(FACE_ORIENTATIONS.top))).toBe('matrix3d(1, 0, 0, 0, 0, 0, 1, 0, 0, -1, 0, 0, 0, 0, 0, 1)');
  });
});

describe('quaternion interpolation', () => {
  it('starts, ends and passes halfway along the shortest arc', () => {
    const from = FACE_ORIENTATIONS.front;
    const to = FACE_ORIENTATIONS.right;
    expect(angleBetweenQuaternions(slerpQuaternions(from, to, 0), from)).toBeCloseTo(0, 6);
    expect(angleBetweenQuaternions(slerpQuaternions(from, to, 1), to)).toBeCloseTo(0, 6);
    expect(angleBetweenQuaternions(slerpQuaternions(from, to, 0.5), from)).toBeCloseTo(Math.PI / 4, 6);
  });

  it('takes the short way when the target has the opposite sign', () => {
    const to = FACE_ORIENTATIONS.left;
    const negated = { x: -to.x, y: -to.y, z: -to.z, w: -to.w };
    expect(angleBetweenQuaternions(slerpQuaternions(FACE_ORIENTATIONS.front, negated, 0.5), FACE_ORIENTATIONS.front)).toBeCloseTo(Math.PI / 4, 6);
  });

  it('clamps progress and eases symmetrically', () => {
    expect(angleBetweenQuaternions(slerpQuaternions(FACE_ORIENTATIONS.front, FACE_ORIENTATIONS.back, 2), FACE_ORIENTATIONS.back)).toBeCloseTo(0, 6);
    expect(easeInOutCubic(-1)).toBe(0);
    expect(easeInOutCubic(0.5)).toBe(0.5);
    expect(easeInOutCubic(2)).toBe(1);
  });
});

describe('face order and keyboard mapping', () => {
  const lateral = ['front', 'right', 'back', 'left'] as const;

  it('sorts faces in canonical order and rejects unknown names', () => {
    expect(sortFaces(['left', 'top', 'front'])).toEqual(['front', 'left', 'top']);
    expect(isDeviceFace('front')).toBe(true);
    expect(isDeviceFace('inside')).toBe(false);
  });

  it('cycles through the available faces only', () => {
    expect(getAdjacentFace(lateral, 'front', 1)).toBe('right');
    expect(getAdjacentFace(lateral, 'front', -1)).toBe('left');
    expect(getAdjacentFace(lateral, 'left', 1)).toBe('front');
    expect(getAdjacentFace(['front', 'back'], 'front', 1)).toBe('back');
    expect(getAdjacentFace([], 'front', 1)).toBeNull();
    expect(getAdjacentFace(['back'], 'front', 1)).toBe('back');
  });

  it('maps arrow keys and ignores top and bottom when they are not active', () => {
    expect(getFaceForKey(lateral, 'front', 'ArrowRight')).toBe('right');
    expect(getFaceForKey(lateral, 'front', 'ArrowLeft')).toBe('left');
    expect(getFaceForKey(lateral, 'front', 'ArrowUp')).toBeNull();
    expect(getFaceForKey(lateral, 'front', 'ArrowDown')).toBeNull();
    expect(getFaceForKey([...lateral, 'top', 'bottom'], 'front', 'ArrowUp')).toBe('top');
    expect(getFaceForKey([...lateral, 'top', 'bottom'], 'front', 'ArrowDown')).toBe('bottom');
    expect(getFaceForKey(lateral, 'front', 'Enter')).toBeNull();
  });
});

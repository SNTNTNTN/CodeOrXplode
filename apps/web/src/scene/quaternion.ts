export interface Quaternion {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly w: number;
}

export type Vector3 = readonly [number, number, number];

export const IDENTITY_QUATERNION: Quaternion = { x: 0, y: 0, z: 0, w: 1 };

const NEARLY_PARALLEL_DOT = 0.9995;

export function normalizeQuaternion(q: Quaternion): Quaternion {
  const length = Math.hypot(q.x, q.y, q.z, q.w);
  if (length === 0) {
    return IDENTITY_QUATERNION;
  }
  return { x: q.x / length, y: q.y / length, z: q.z / length, w: q.w / length };
}

export function quaternionFromAxisAngle(axis: Vector3, angleRad: number): Quaternion {
  const length = Math.hypot(axis[0], axis[1], axis[2]);
  if (length === 0) {
    return IDENTITY_QUATERNION;
  }
  const scale = Math.sin(angleRad / 2) / length;
  return { x: axis[0] * scale, y: axis[1] * scale, z: axis[2] * scale, w: Math.cos(angleRad / 2) };
}

export function multiplyQuaternions(a: Quaternion, b: Quaternion): Quaternion {
  return {
    x: a.w * b.x + a.x * b.w + a.y * b.z - a.z * b.y,
    y: a.w * b.y - a.x * b.z + a.y * b.w + a.z * b.x,
    z: a.w * b.z + a.x * b.y - a.y * b.x + a.z * b.w,
    w: a.w * b.w - a.x * b.x - a.y * b.y - a.z * b.z,
  };
}

export function conjugateQuaternion(q: Quaternion): Quaternion {
  return { x: -q.x, y: -q.y, z: -q.z, w: q.w };
}

export function dotQuaternions(a: Quaternion, b: Quaternion): number {
  return a.x * b.x + a.y * b.y + a.z * b.z + a.w * b.w;
}

export function angleBetweenQuaternions(a: Quaternion, b: Quaternion): number {
  return 2 * Math.acos(Math.min(1, Math.abs(dotQuaternions(normalizeQuaternion(a), normalizeQuaternion(b)))));
}

export function slerpQuaternions(from: Quaternion, to: Quaternion, t: number): Quaternion {
  const progress = Math.min(1, Math.max(0, t));
  const start = normalizeQuaternion(from);
  let end = normalizeQuaternion(to);
  let dot = dotQuaternions(start, end);
  if (dot < 0) {
    end = { x: -end.x, y: -end.y, z: -end.z, w: -end.w };
    dot = -dot;
  }
  if (dot > NEARLY_PARALLEL_DOT) {
    return normalizeQuaternion({
      x: start.x + (end.x - start.x) * progress,
      y: start.y + (end.y - start.y) * progress,
      z: start.z + (end.z - start.z) * progress,
      w: start.w + (end.w - start.w) * progress,
    });
  }
  const totalAngle = Math.acos(dot);
  const angle = totalAngle * progress;
  const sinTotal = Math.sin(totalAngle);
  const startWeight = Math.cos(angle) - (dot * Math.sin(angle)) / sinTotal;
  const endWeight = Math.sin(angle) / sinTotal;
  return normalizeQuaternion({
    x: start.x * startWeight + end.x * endWeight,
    y: start.y * startWeight + end.y * endWeight,
    z: start.z * startWeight + end.z * endWeight,
    w: start.w * startWeight + end.w * endWeight,
  });
}

export function rotateVector(q: Quaternion, vector: Vector3): Vector3 {
  const rotated = multiplyQuaternions(multiplyQuaternions(q, { x: vector[0], y: vector[1], z: vector[2], w: 0 }), conjugateQuaternion(q));
  return [rotated.x, rotated.y, rotated.z];
}

export function quaternionToRotationMatrix(q: Quaternion): readonly (readonly [number, number, number])[] {
  const { x, y, z, w } = normalizeQuaternion(q);
  return [
    [1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)],
    [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)],
    [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)],
  ];
}

function formatMatrixValue(value: number): number {
  const rounded = Number(value.toFixed(6));
  return Object.is(rounded, -0) ? 0 : rounded;
}

export function toCssMatrix3d(q: Quaternion): string {
  const m = quaternionToRotationMatrix(q);
  const yFlip = [1, -1, 1] as const;
  const css = (row: 0 | 1 | 2, column: 0 | 1 | 2) => formatMatrixValue(m[row]![column]! * yFlip[row] * yFlip[column]);
  const values = [
    css(0, 0), css(1, 0), css(2, 0), 0,
    css(0, 1), css(1, 1), css(2, 1), 0,
    css(0, 2), css(1, 2), css(2, 2), 0,
    0, 0, 0, 1,
  ];
  return `matrix3d(${values.join(', ')})`;
}

export function easeInOutCubic(t: number): number {
  const progress = Math.min(1, Math.max(0, t));
  return progress < 0.5 ? 4 * progress ** 3 : 1 - (-2 * progress + 2) ** 3 / 2;
}

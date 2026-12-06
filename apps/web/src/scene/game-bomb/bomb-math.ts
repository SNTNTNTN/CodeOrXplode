export interface Vec3 {
  readonly x: number;
  readonly y: number;
  readonly z: number;
}

export interface MeshData {
  readonly positions: Float32Array;
  readonly normals: Float32Array;
  readonly uvs: Float32Array;
  readonly indices: Uint16Array;
}

export type ModuleFaceSlot = 'right' | 'back' | 'left';

export interface RaycastTargetBox {
  readonly id: ModuleFaceSlot | 'chassis' | 'front';
  readonly min: Vec3;
  readonly max: Vec3;
}

export function vec3(x: number, y: number, z: number): Vec3 {
  return { x, y, z };
}

export function add3(a: Vec3, b: Vec3): Vec3 {
  return { x: a.x + b.x, y: a.y + b.y, z: a.z + b.z };
}

export function sub3(a: Vec3, b: Vec3): Vec3 {
  return { x: a.x - b.x, y: a.y - b.y, z: a.z - b.z };
}

export function scale3(v: Vec3, s: number): Vec3 {
  return { x: v.x * s, y: v.y * s, z: v.z * s };
}

export function dot3(a: Vec3, b: Vec3): number {
  return a.x * b.x + a.y * b.y + a.z * b.z;
}

export function cross3(a: Vec3, b: Vec3): Vec3 {
  return {
    x: a.y * b.z - a.z * b.y,
    y: a.z * b.x - a.x * b.z,
    z: a.x * b.y - a.y * b.x,
  };
}

export function normalize3(v: Vec3): Vec3 {
  const len = Math.hypot(v.x, v.y, v.z);
  if (len < 1e-6) {
    return { x: 0, y: 1, z: 0 };
  }
  return { x: v.x / len, y: v.y / len, z: v.z / len };
}

export function rotateX3(v: Vec3, rad: number): Vec3 {
  const c = Math.cos(rad);
  const s = Math.sin(rad);
  return { x: v.x, y: v.y * c - v.z * s, z: v.y * s + v.z * c };
}

export function rotateY3(v: Vec3, rad: number): Vec3 {
  const c = Math.cos(rad);
  const s = Math.sin(rad);
  return { x: v.x * c + v.z * s, y: v.y, z: -v.x * s + v.z * c };
}

export function rotateZ3(v: Vec3, rad: number): Vec3 {
  const c = Math.cos(rad);
  const s = Math.sin(rad);
  return { x: v.x * c - v.y * s, y: v.x * s + v.y * c, z: v.z };
}

export function mat4Identity(): Float32Array {
  const m = new Float32Array(16);
  m[0] = 1;
  m[5] = 1;
  m[10] = 1;
  m[15] = 1;
  return m;
}

export function mat4Perspective(fovRad: number, aspect: number, near: number, far: number): Float32Array {
  const f = 1 / Math.tan(fovRad / 2);
  const nf = 1 / (near - far);
  const out = new Float32Array(16);
  out[0] = f / aspect;
  out[5] = f;
  out[10] = (far + near) * nf;
  out[11] = -1;
  out[14] = 2 * far * near * nf;
  return out;
}

export function mat4Multiply(a: Float32Array, b: Float32Array): Float32Array {
  const out = new Float32Array(16);
  for (let col = 0; col < 4; col += 1) {
    const b0 = b[col * 4] ?? 0;
    const b1 = b[col * 4 + 1] ?? 0;
    const b2 = b[col * 4 + 2] ?? 0;
    const b3 = b[col * 4 + 3] ?? 0;
    for (let row = 0; row < 4; row += 1) {
      out[col * 4 + row] =
        (a[row] ?? 0) * b0 +
        (a[4 + row] ?? 0) * b1 +
        (a[8 + row] ?? 0) * b2 +
        (a[12 + row] ?? 0) * b3;
    }
  }
  return out;
}

export function mat4Translate(x: number, y: number, z: number): Float32Array {
  const out = mat4Identity();
  out[12] = x;
  out[13] = y;
  out[14] = z;
  return out;
}

export function mat4RotateX(rad: number): Float32Array {
  const c = Math.cos(rad);
  const s = Math.sin(rad);
  const out = mat4Identity();
  out[5] = c;
  out[6] = s;
  out[9] = -s;
  out[10] = c;
  return out;
}

export function mat4RotateY(rad: number): Float32Array {
  const c = Math.cos(rad);
  const s = Math.sin(rad);
  const out = mat4Identity();
  out[0] = c;
  out[2] = -s;
  out[8] = s;
  out[10] = c;
  return out;
}

export function mat4RotateZ(rad: number): Float32Array {
  const c = Math.cos(rad);
  const s = Math.sin(rad);
  const out = mat4Identity();
  out[0] = c;
  out[1] = s;
  out[4] = -s;
  out[5] = c;
  return out;
}

export function composeTransform(
  pos: readonly [number, number, number],
  rot: readonly [number, number, number] = [0, 0, 0],
): Float32Array {
  let m = mat4Translate(pos[0], pos[1], pos[2]);
  if (rot[1] !== 0) {
    m = mat4Multiply(m, mat4RotateY(rot[1]));
  }
  if (rot[0] !== 0) {
    m = mat4Multiply(m, mat4RotateX(rot[0]));
  }
  if (rot[2] !== 0) {
    m = mat4Multiply(m, mat4RotateZ(rot[2]));
  }
  return m;
}

export function mat4NormalMatrix(m: Float32Array): Float32Array {
  const a00 = m[0] ?? 0;
  const a01 = m[1] ?? 0;
  const a02 = m[2] ?? 0;
  const a10 = m[4] ?? 0;
  const a11 = m[5] ?? 0;
  const a12 = m[6] ?? 0;
  const a20 = m[8] ?? 0;
  const a21 = m[9] ?? 0;
  const a22 = m[10] ?? 0;

  const b01 = a22 * a11 - a12 * a21;
  const b11 = -a22 * a10 + a12 * a20;
  const b21 = a21 * a10 - a11 * a20;

  let det = a00 * b01 + a01 * b11 + a02 * b21;
  if (Math.abs(det) < 1e-8) {
    return new Float32Array([1, 0, 0, 0, 1, 0, 0, 0, 1]);
  }
  det = 1 / det;

  return new Float32Array([
    b01 * det,
    b11 * det,
    b21 * det,
    (-a22 * a01 + a02 * a21) * det,
    (a22 * a00 - a02 * a20) * det,
    (-a21 * a00 + a01 * a20) * det,
    (a12 * a01 - a02 * a11) * det,
    (-a12 * a00 + a02 * a10) * det,
    (a11 * a00 - a01 * a10) * det,
  ]);
}

export function createPlane(width: number, height: number): MeshData {
  return createPlaneUv(width, height, 0, 0, 1, 1);
}

export function createPlaneUv(
  width: number,
  height: number,
  u0: number,
  v0: number,
  u1: number,
  v1: number,
): MeshData {
  const hw = width / 2;
  const hh = height / 2;
  return {
    positions: new Float32Array([
      -hw, -hh, 0,
      hw, -hh, 0,
      hw, hh, 0,
      -hw, hh, 0,
    ]),
    normals: new Float32Array([
      0, 0, 1,
      0, 0, 1,
      0, 0, 1,
      0, 0, 1,
    ]),
    uvs: new Float32Array([
      u0, v0,
      u1, v0,
      u1, v1,
      u0, v1,
    ]),
    indices: new Uint16Array([0, 1, 2, 0, 2, 3]),
  };
}

export function createRoundedBox(
  width: number,
  height: number,
  depth: number,
  radius: number,
  segments = 3,
): MeshData {
  const r = Math.min(radius, width * 0.45, height * 0.45, depth * 0.45);
  const ix = Math.max(0.001, width / 2 - r);
  const iy = Math.max(0.001, height / 2 - r);
  const iz = Math.max(0.001, depth / 2 - r);
  const div = segments * 2 + 1;

  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  const axes: readonly {
    readonly dir: Vec3;
    readonly right: Vec3;
    readonly up: Vec3;
  }[] = [
    { dir: vec3(0, 0, 1), right: vec3(1, 0, 0), up: vec3(0, 1, 0) },
    { dir: vec3(0, 0, -1), right: vec3(-1, 0, 0), up: vec3(0, 1, 0) },
    { dir: vec3(1, 0, 0), right: vec3(0, 0, -1), up: vec3(0, 1, 0) },
    { dir: vec3(-1, 0, 0), right: vec3(0, 0, 1), up: vec3(0, 1, 0) },
    { dir: vec3(0, 1, 0), right: vec3(1, 0, 0), up: vec3(0, 0, -1) },
    { dir: vec3(0, -1, 0), right: vec3(1, 0, 0), up: vec3(0, 0, 1) },
  ];

  const coordAlong = (axisIndex: number, t: number): number => {
    if (axisIndex < segments) {
      return -1 + t * 0.32;
    }
    if (axisIndex > div - segments) {
      return 1 - (1 - t) * 0.32;
    }
    const midSpan = div - segments * 2;
    const midStep = (axisIndex - segments) / Math.max(1, midSpan);
    return -0.68 + midStep * 1.36;
  };

  for (const face of axes) {
    const baseVertex = positions.length / 3;
    for (let row = 0; row <= div; row += 1) {
      const vFrac = row / div;
      const vCoord = coordAlong(row, vFrac);
      for (let col = 0; col <= div; col += 1) {
        const uFrac = col / div;
        const uCoord = coordAlong(col, uFrac);

        const cubePt = add3(
          face.dir,
          add3(scale3(face.right, uCoord), scale3(face.up, vCoord)),
        );

        const innerPt = vec3(
          cubePt.x * (width / 2),
          cubePt.y * (height / 2),
          cubePt.z * (depth / 2),
        );

        const clamped = vec3(
          Math.max(-ix, Math.min(ix, innerPt.x)),
          Math.max(-iy, Math.min(iy, innerPt.y)),
          Math.max(-iz, Math.min(iz, innerPt.z)),
        );

        const delta = sub3(innerPt, clamped);
        const normal = normalize3(
          Math.hypot(delta.x, delta.y, delta.z) > 1e-5 ? delta : face.dir,
        );
        const pos = add3(clamped, scale3(normal, r));

        positions.push(pos.x, pos.y, pos.z);
        normals.push(normal.x, normal.y, normal.z);
        uvs.push(uFrac, vFrac);
      }
    }

    const stride = div + 1;
    for (let row = 0; row < div; row += 1) {
      for (let col = 0; col < div; col += 1) {
        const a = baseVertex + row * stride + col;
        const b = a + 1;
        const c = a + stride;
        const d = c + 1;
        indices.push(a, b, d, a, d, c);
      }
    }
  }

  return {
    positions: new Float32Array(positions),
    normals: new Float32Array(normals),
    uvs: new Float32Array(uvs),
    indices: new Uint16Array(indices),
  };
}

export function createCylinder(
  radiusTop: number,
  radiusBottom: number,
  height: number,
  radialSegments = 20,
): MeshData {
  const halfH = height / 2;
  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  const slope = (radiusBottom - radiusTop) / Math.max(1e-4, height);

  for (let i = 0; i <= radialSegments; i += 1) {
    const u = i / radialSegments;
    const theta = u * Math.PI * 2;
    const cosT = Math.cos(theta);
    const sinT = Math.sin(theta);
    const n = normalize3(vec3(cosT, slope, sinT));

    positions.push(radiusTop * cosT, halfH, radiusTop * sinT);
    normals.push(n.x, n.y, n.z);
    uvs.push(u, 1);

    positions.push(radiusBottom * cosT, -halfH, radiusBottom * sinT);
    normals.push(n.x, n.y, n.z);
    uvs.push(u, 0);
  }

  for (let i = 0; i < radialSegments; i += 1) {
    const a = i * 2;
    const b = a + 1;
    const c = a + 2;
    const d = a + 3;
    indices.push(a, b, d, a, d, c);
  }

  if (radiusTop > 1e-4) {
    const topCenterIndex = positions.length / 3;
    positions.push(0, halfH, 0);
    normals.push(0, 1, 0);
    uvs.push(0.5, 0.5);

    for (let i = 0; i <= radialSegments; i += 1) {
      const theta = (i / radialSegments) * Math.PI * 2;
      const cosT = Math.cos(theta);
      const sinT = Math.sin(theta);
      positions.push(radiusTop * cosT, halfH, radiusTop * sinT);
      normals.push(0, 1, 0);
      uvs.push(cosT * 0.5 + 0.5, sinT * 0.5 + 0.5);
    }

    for (let i = 0; i < radialSegments; i += 1) {
      indices.push(topCenterIndex, topCenterIndex + 2 + i, topCenterIndex + 1 + i);
    }
  }

  if (radiusBottom > 1e-4) {
    const bottomCenterIndex = positions.length / 3;
    positions.push(0, -halfH, 0);
    normals.push(0, -1, 0);
    uvs.push(0.5, 0.5);

    for (let i = 0; i <= radialSegments; i += 1) {
      const theta = (i / radialSegments) * Math.PI * 2;
      const cosT = Math.cos(theta);
      const sinT = Math.sin(theta);
      positions.push(radiusBottom * cosT, -halfH, radiusBottom * sinT);
      normals.push(0, -1, 0);
      uvs.push(cosT * 0.5 + 0.5, sinT * 0.5 + 0.5);
    }

    for (let i = 0; i < radialSegments; i += 1) {
      indices.push(bottomCenterIndex, bottomCenterIndex + 1 + i, bottomCenterIndex + 2 + i);
    }
  }

  return {
    positions: new Float32Array(positions),
    normals: new Float32Array(normals),
    uvs: new Float32Array(uvs),
    indices: new Uint16Array(indices),
  };
}

export function createSphere(radius: number, widthSegments = 20, heightSegments = 14): MeshData {
  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let y = 0; y <= heightSegments; y += 1) {
    const v = y / heightSegments;
    const phi = v * Math.PI;
    const sinPhi = Math.sin(phi);
    const cosPhi = Math.cos(phi);

    for (let x = 0; x <= widthSegments; x += 1) {
      const u = x / widthSegments;
      const theta = u * Math.PI * 2;
      const nx = -Math.cos(theta) * sinPhi;
      const ny = cosPhi;
      const nz = Math.sin(theta) * sinPhi;

      positions.push(radius * nx, radius * ny, radius * nz);
      normals.push(nx, ny, nz);
      uvs.push(u, 1 - v);
    }
  }

  const stride = widthSegments + 1;
  for (let y = 0; y < heightSegments; y += 1) {
    for (let x = 0; x < widthSegments; x += 1) {
      const a = y * stride + x;
      const b = a + 1;
      const c = a + stride;
      const d = c + 1;
      if (y !== 0) {
        indices.push(a, c, b);
      }
      if (y !== heightSegments - 1) {
        indices.push(b, c, d);
      }
    }
  }

  return {
    positions: new Float32Array(positions),
    normals: new Float32Array(normals),
    uvs: new Float32Array(uvs),
    indices: new Uint16Array(indices),
  };
}

export function sampleCubicBezier(
  p0: Vec3,
  p1: Vec3,
  p2: Vec3,
  p3: Vec3,
  steps = 26,
): readonly Vec3[] {
  const points: Vec3[] = [];
  for (let i = 0; i <= steps; i += 1) {
    const t = i / steps;
    const inv = 1 - t;
    const w0 = inv * inv * inv;
    const w1 = 3 * inv * inv * t;
    const w2 = 3 * inv * t * t;
    const w3 = t * t * t;
    points.push({
      x: p0.x * w0 + p1.x * w1 + p2.x * w2 + p3.x * w3,
      y: p0.y * w0 + p1.y * w1 + p2.y * w2 + p3.y * w3,
      z: p0.z * w0 + p1.z * w1 + p2.z * w2 + p3.z * w3,
    });
  }
  return points;
}

export function createTube(points: readonly Vec3[], radius: number, radialSegments = 10): MeshData {
  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  if (points.length < 2) {
    return {
      positions: new Float32Array(0),
      normals: new Float32Array(0),
      uvs: new Float32Array(0),
      indices: new Uint16Array(0),
    };
  }

  const tangents: Vec3[] = [];
  for (let i = 0; i < points.length; i += 1) {
    const prev = points[Math.max(0, i - 1)]!;
    const next = points[Math.min(points.length - 1, i + 1)]!;
    tangents.push(normalize3(sub3(next, prev)));
  }

  const firstTangent = tangents[0]!;
  const ref = Math.abs(firstTangent.y) < 0.9 ? vec3(0, 1, 0) : vec3(1, 0, 0);
  let normalAxis = normalize3(cross3(firstTangent, ref));
  let binormalAxis = normalize3(cross3(firstTangent, normalAxis));

  for (let i = 0; i < points.length; i += 1) {
    const tangent = tangents[i]!;
    if (i > 0) {
      const projected = sub3(normalAxis, scale3(tangent, dot3(normalAxis, tangent)));
      if (Math.hypot(projected.x, projected.y, projected.z) > 1e-5) {
        normalAxis = normalize3(projected);
      }
      binormalAxis = normalize3(cross3(tangent, normalAxis));
    }

    const pt = points[i]!;
    const vCoord = i / (points.length - 1);

    for (let j = 0; j <= radialSegments; j += 1) {
      const uCoord = j / radialSegments;
      const angle = uCoord * Math.PI * 2;
      const cosA = Math.cos(angle);
      const sinA = Math.sin(angle);
      const radialDir = add3(scale3(normalAxis, cosA), scale3(binormalAxis, sinA));
      const pos = add3(pt, scale3(radialDir, radius));

      positions.push(pos.x, pos.y, pos.z);
      normals.push(radialDir.x, radialDir.y, radialDir.z);
      uvs.push(uCoord, vCoord);
    }
  }

  const stride = radialSegments + 1;
  for (let i = 0; i < points.length - 1; i += 1) {
    for (let j = 0; j < radialSegments; j += 1) {
      const a = i * stride + j;
      const b = a + 1;
      const c = a + stride;
      const d = c + 1;
      indices.push(a, b, c, b, d, c);
    }
  }

  return {
    positions: new Float32Array(positions),
    normals: new Float32Array(normals),
    uvs: new Float32Array(uvs),
    indices: new Uint16Array(indices),
  };
}

function intersectAabb(origin: Vec3, dir: Vec3, min: Vec3, max: Vec3): number | null {
  let tMin = -Infinity;
  let tMax = Infinity;

  const axes: readonly [number, number, number, number][] = [
    [origin.x, dir.x, min.x, max.x],
    [origin.y, dir.y, min.y, max.y],
    [origin.z, dir.z, min.z, max.z],
  ];

  for (const [o, d, bMin, bMax] of axes) {
    if (Math.abs(d) < 1e-6) {
      if (o < bMin || o > bMax) {
        return null;
      }
      continue;
    }
    let t1 = (bMin - o) / d;
    let t2 = (bMax - o) / d;
    if (t1 > t2) {
      const tmp = t1;
      t1 = t2;
      t2 = tmp;
    }
    tMin = Math.max(tMin, t1);
    tMax = Math.min(tMax, t2);
    if (tMin > tMax) {
      return null;
    }
  }

  if (tMax < 0) {
    return null;
  }
  return tMin >= 0 ? tMin : tMax;
}

export function pickModuleFaceFromRay(
  ndcX: number,
  ndcY: number,
  aspect: number,
  fovRad: number,
  cameraZ: number,
  rootTranslation: Vec3,
  pitch: number,
  yaw: number,
  roll: number,
  targets: readonly RaycastTargetBox[],
): ModuleFaceSlot | null {
  const tanHalf = Math.tan(fovRad / 2);
  const dirWorld = normalize3(vec3(ndcX * aspect * tanHalf, ndcY * tanHalf, -1));
  const originTranslated = vec3(-rootTranslation.x, -rootTranslation.y, cameraZ - rootTranslation.z);
  const originLocal = rotateZ3(rotateY3(rotateX3(originTranslated, -pitch), -yaw), -roll);
  const dirLocal = normalize3(rotateZ3(rotateY3(rotateX3(dirWorld, -pitch), -yaw), -roll));

  let closestT = Infinity;
  let closestId: RaycastTargetBox['id'] | null = null;

  for (const box of targets) {
    const t = intersectAabb(originLocal, dirLocal, box.min, box.max);
    if (t !== null && t < closestT) {
      closestT = t;
      closestId = box.id;
    }
  }

  if (closestId === 'right' || closestId === 'back' || closestId === 'left') {
    return closestId;
  }
  return null;
}

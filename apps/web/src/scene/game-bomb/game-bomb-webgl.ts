import type { Product } from '../../../../../packages/game-engine/modules/whack-an-ide/rules.js';
import { PRODUCT_IMAGES } from '../../modules/jetbrains-logo/product-images.js';
import type { DeviceFace } from '../device-faces.js';
import type { ModuleStatus } from '../scene-layout.js';
import {
  drawBottomSerialPlate,
  drawChassisStencil,
  drawGameTimerScreen,
  drawModuleStatusPlate,
  drawRibbonCable,
  drawTopStickerPlate,
  type GameBombMode,
  type ModuleStatusSlotSummary,
} from './bomb-base-textures.js';
import {
  composeTransform,
  createCylinder,
  createPlane,
  createRoundedBox,
  createSphere,
  createTube,
  mat4Identity,
  mat4Multiply,
  mat4NormalMatrix,
  mat4Perspective,
  mat4RotateX,
  mat4RotateY,
  mat4RotateZ,
  mat4Translate,
  pickModuleFaceFromRay,
  sampleCubicBezier,
  vec3,
  type MeshData,
  type ModuleFaceSlot,
  type RaycastTargetBox,
} from './bomb-math.js';
import {
  buildModuleLayer,
  type BombModuleLayerMount,
  type BuiltModuleLayer,
  type CanvasTextureHandle,
  type MaterialSpec,
  type ModuleLayerAssets,
  type ModuleLayerFrameContext,
} from './bomb-module-layers.js';

export interface GameBombPlacementInput {
  readonly instanceId: string;
  readonly moduleId: string;
  readonly label: string;
  readonly face: ModuleFaceSlot;
  readonly status: ModuleStatus;
  readonly publicState: unknown;
}

export interface GameBombRenderState {
  readonly mode: GameBombMode;
  readonly timerText: string;
  readonly strikes: number;
  readonly maxStrikes: number;
  readonly solvedModules: number;
  readonly totalModules: number;
  readonly shakeKey: number;
  readonly reducedMotion: boolean;
  readonly serial?: string;
  readonly stickerProduct?: Product;
  readonly placements: readonly GameBombPlacementInput[];
}

interface GpuMesh {
  readonly vao: WebGLVertexArrayObject;
  readonly vboPos: WebGLBuffer;
  readonly vboNorm: WebGLBuffer;
  readonly vboUv: WebGLBuffer;
  readonly ebo: WebGLBuffer;
  readonly indexCount: number;
}

interface FrameContext {
  readonly timeSec: number;
  readonly state: GameBombRenderState;
  readonly strikePulse: number;
  readonly accentRgb: readonly [number, number, number];
}

interface DrawItem {
  readonly mesh: GpuMesh;
  readonly localMatrix: Float32Array;
  readonly material: (ctx: FrameContext) => MaterialSpec;
}

interface AnisotropicFilterConfig {
  readonly ext: EXT_texture_filter_anisotropic | null;
  readonly maxSamples: number;
}

const CAMERA_Z = 4.55;
const FOV_RAD = (38 * Math.PI) / 180;
const ROOT_OFFSET_Y = -0.06;
const PITCH_MIN = -1.45;
const PITCH_MAX = 1.45;

const LAYER_MOUNTS: Readonly<Record<ModuleFaceSlot, BombModuleLayerMount>> = {
  right: {
    face: 'right',
    width: 0.78,
    height: 1.44,
    transform: composeTransform([0.91, 0, 0], [0, Math.PI / 2, 0]),
  },
  left: {
    face: 'left',
    width: 0.78,
    height: 1.44,
    transform: composeTransform([-0.91, 0, 0], [0, -Math.PI / 2, 0]),
  },
  back: {
    face: 'back',
    width: 1.38,
    height: 1.44,
    transform: composeTransform([0, 0, -0.47], [0, Math.PI, 0]),
  },
};

const FACE_SNAP_ANGLES: Readonly<Record<DeviceFace, { readonly yaw: number; readonly pitch: number }>> = {
  front: { yaw: 0, pitch: 0.12 },
  right: { yaw: -Math.PI / 2, pitch: 0.08 },
  back: { yaw: Math.PI, pitch: 0.08 },
  left: { yaw: Math.PI / 2, pitch: 0.08 },
  top: { yaw: 0, pitch: 1.32 },
  bottom: { yaw: 0, pitch: -1.32 },
};

const BASE_RAYCAST_BOXES: readonly RaycastTargetBox[] = [
  { id: 'chassis', min: vec3(-0.89, -0.9, -0.46), max: vec3(0.89, 0.9, 0.46) },
  { id: 'front', min: vec3(-0.66, -0.84, 0.44), max: vec3(0.66, 0.78, 0.62) },
];

const MODULE_RAYCAST_BOXES: Readonly<Record<ModuleFaceSlot, RaycastTargetBox>> = {
  right: { id: 'right', min: vec3(0.89, -0.74, -0.41), max: vec3(1.08, 0.74, 0.41) },
  left: { id: 'left', min: vec3(-1.08, -0.74, -0.41), max: vec3(-0.89, 0.74, 0.41) },
  back: { id: 'back', min: vec3(-0.71, -0.74, -0.66), max: vec3(0.71, 0.74, -0.45) },
};

const VERTEX_SHADER = `#version 300 es
precision highp float;

layout(location = 0) in vec3 aPosition;
layout(location = 1) in vec3 aNormal;
layout(location = 2) in vec2 aUv;

uniform mat4 uModel;
uniform mat4 uView;
uniform mat4 uProjection;
uniform mat3 uNormalMatrix;

out vec3 vWorldPos;
out vec3 vNormal;
out vec2 vUv;

void main() {
  vec4 worldPos = uModel * vec4(aPosition, 1.0);
  vWorldPos = worldPos.xyz;
  vNormal = normalize(uNormalMatrix * aNormal);
  vUv = aUv;
  gl_Position = uProjection * uView * worldPos;
}
`;

const FRAGMENT_SHADER = `#version 300 es
precision highp float;

in vec3 vWorldPos;
in vec3 vNormal;
in vec2 vUv;

uniform vec3 uCameraPos;
uniform vec3 uBaseColor;
uniform vec3 uEmissiveColor;
uniform float uEmissiveIntensity;
uniform float uMetallic;
uniform float uRoughness;
uniform int uUseTexture;
uniform sampler2D uTexture;
uniform vec3 uRimColor;
uniform float uStrikeFlash;

out vec4 fragColor;

vec3 toLinear(vec3 srgb) {
  return pow(max(srgb, vec3(0.0)), vec3(2.2));
}

vec3 acesToneMap(vec3 x) {
  return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0);
}

void main() {
  vec3 N = normalize(vNormal);
  vec3 V = normalize(uCameraPos - vWorldPos);

  vec3 texRgb = uUseTexture == 1 ? texture(uTexture, vUv).rgb : vec3(1.0);
  vec3 srgbAlbedo = uUseTexture == 1 ? texRgb : uBaseColor;
  vec3 albedo = toLinear(srgbAlbedo);
  vec3 emissiveBase = toLinear(uUseTexture == 1 ? texRgb : uEmissiveColor);
  vec3 rimLinear = toLinear(uRimColor);

  vec3 keyDir = normalize(vec3(0.65, 0.85, 0.95));
  vec3 keyColor = vec3(1.32, 1.32, 1.30);

  vec3 fillDir = normalize(vec3(-0.85, -0.35, 0.65));
  vec3 fillColor = vec3(0.32, 0.38, 0.50);

  vec3 rimDir = normalize(vec3(-0.6, 0.55, -0.85));

  float ndotlKey = max(dot(N, keyDir), 0.0);
  float ndotlFill = max(dot(N, fillDir), 0.0);

  vec3 Hkey = normalize(keyDir + V);
  float shininess = mix(110.0, 14.0, clamp(uRoughness, 0.05, 1.0));
  float specPow = pow(max(dot(N, Hkey), 0.0), shininess);
  vec3 specTint = mix(vec3(0.04), albedo * 0.72 + vec3(0.20), uMetallic);
  vec3 spec = specTint * specPow * mix(0.45, 1.35, uMetallic);

  float fresnel = pow(1.0 - max(dot(N, V), 0.0), 4.5);
  float rimBack = max(dot(N, rimDir), 0.0) * 0.65 + 0.35;
  vec3 rim = rimLinear * fresnel * rimBack * 0.16;

  vec3 ambient = albedo * mix(0.16, 0.11, uMetallic);
  vec3 diffuse = albedo * (1.0 - uMetallic * 0.45) * (keyColor * ndotlKey + fillColor * ndotlFill * 0.52);
  vec3 emissive = emissiveBase * uEmissiveIntensity;
  vec3 strikeGlow = vec3(0.95, 0.03, 0.05) * uStrikeFlash * (0.10 + 0.55 * fresnel);

  vec3 color = ambient + diffuse + spec + rim + emissive + strikeGlow;
  color = acesToneMap(color);
  color = pow(color, vec3(1.0 / 2.2));

  fragColor = vec4(color, 1.0);
}
`;

function getModeAccent(mode: GameBombMode): readonly [number, number, number] {
  switch (mode) {
    case 'playing':
      return [0.06, 0.52, 1.0];
    case 'caution':
      return [1.0, 0.58, 0.1];
    case 'critical':
    case 'failed':
      return [1.0, 0.06, 0.14];
    case 'solved':
      return [0.13, 0.85, 0.54];
    case 'idle':
    default:
      return [0.22, 0.58, 1.0];
  }
}

function compileShader(gl: WebGL2RenderingContext, type: number, source: string): WebGLShader {
  const shader = gl.createShader(type);
  if (!shader) {
    throw new Error('Unable to create WebGL shader');
  }
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    const info = gl.getShaderInfoLog(shader) ?? 'Shader compile error';
    gl.deleteShader(shader);
    throw new Error(info);
  }
  return shader;
}

function createProgram(gl: WebGL2RenderingContext): WebGLProgram {
  const vs = compileShader(gl, gl.VERTEX_SHADER, VERTEX_SHADER);
  const fs = compileShader(gl, gl.FRAGMENT_SHADER, FRAGMENT_SHADER);
  const program = gl.createProgram();
  if (!program) {
    gl.deleteShader(vs);
    gl.deleteShader(fs);
    throw new Error('Unable to create WebGL program');
  }
  gl.attachShader(program, vs);
  gl.attachShader(program, fs);
  gl.linkProgram(program);
  gl.deleteShader(vs);
  gl.deleteShader(fs);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    const info = gl.getProgramInfoLog(program) ?? 'Program link error';
    gl.deleteProgram(program);
    throw new Error(info);
  }
  return program;
}

function uploadMesh(gl: WebGL2RenderingContext, mesh: MeshData): GpuMesh {
  const vao = gl.createVertexArray();
  const vboPos = gl.createBuffer();
  const vboNorm = gl.createBuffer();
  const vboUv = gl.createBuffer();
  const ebo = gl.createBuffer();
  if (!vao || !vboPos || !vboNorm || !vboUv || !ebo) {
    throw new Error('Unable to allocate WebGL mesh buffers');
  }

  gl.bindVertexArray(vao);

  gl.bindBuffer(gl.ARRAY_BUFFER, vboPos);
  gl.bufferData(gl.ARRAY_BUFFER, mesh.positions, gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0);

  gl.bindBuffer(gl.ARRAY_BUFFER, vboNorm);
  gl.bufferData(gl.ARRAY_BUFFER, mesh.normals, gl.STATIC_DRAW);
  gl.enableVertexAttribArray(1);
  gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 0, 0);

  gl.bindBuffer(gl.ARRAY_BUFFER, vboUv);
  gl.bufferData(gl.ARRAY_BUFFER, mesh.uvs, gl.STATIC_DRAW);
  gl.enableVertexAttribArray(2);
  gl.vertexAttribPointer(2, 2, gl.FLOAT, false, 0, 0);

  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ebo);
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, mesh.indices, gl.STATIC_DRAW);

  gl.bindVertexArray(null);

  return {
    vao,
    vboPos,
    vboNorm,
    vboUv,
    ebo,
    indexCount: mesh.indices.length,
  };
}

function getAnisotropicFilter(gl: WebGL2RenderingContext): AnisotropicFilterConfig {
  const ext =
    gl.getExtension('EXT_texture_filter_anisotropic') ??
    gl.getExtension('WEBKIT_EXT_texture_filter_anisotropic') ??
    gl.getExtension('MOZ_EXT_texture_filter_anisotropic');
  if (!ext) {
    return { ext: null, maxSamples: 1 };
  }
  const rawMax = Number(gl.getParameter(ext.MAX_TEXTURE_MAX_ANISOTROPY_EXT));
  const maxSamples = Number.isFinite(rawMax) && rawMax > 1 ? Math.min(8, rawMax) : 1;
  return { ext, maxSamples };
}

function createCanvasTexture(
  gl: WebGL2RenderingContext,
  width: number,
  height: number,
  aniso: AnisotropicFilterConfig,
): CanvasTextureHandle {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const texture = gl.createTexture();
  if (!texture) {
    throw new Error('Unable to allocate WebGL texture');
  }
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, 1);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  if (aniso.ext && aniso.maxSamples > 1) {
    gl.texParameterf(gl.TEXTURE_2D, aniso.ext.TEXTURE_MAX_ANISOTROPY_EXT, aniso.maxSamples);
  }
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, width, height, 0, gl.RGBA, gl.UNSIGNED_BYTE, canvas);
  gl.generateMipmap(gl.TEXTURE_2D);
  gl.bindTexture(gl.TEXTURE_2D, null);

  return {
    canvas,
    texture,
    upload() {
      gl.bindTexture(gl.TEXTURE_2D, texture);
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, 1);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, canvas);
      gl.generateMipmap(gl.TEXTURE_2D);
      gl.bindTexture(gl.TEXTURE_2D, null);
    },
  };
}

function clampPitch(pitch: number): number {
  return Math.max(PITCH_MIN, Math.min(PITCH_MAX, pitch));
}

function shortestYawDelta(fromYaw: number, toYaw: number): number {
  const diff = ((toYaw - fromYaw + Math.PI) % (Math.PI * 2)) - Math.PI;
  return diff < -Math.PI ? diff + Math.PI * 2 : diff;
}

export class GameBombWebGLScene {
  private readonly gl: WebGL2RenderingContext;
  private readonly program: WebGLProgram;
  private readonly aniso: AnisotropicFilterConfig;
  private readonly meshes: GpuMesh[] = [];
  private readonly textures: WebGLTexture[] = [];
  private readonly drawItems: DrawItem[] = [];
  private readonly layers: BuiltModuleLayer[] = [];
  private readonly layerFaceMap = new Map<ModuleFaceSlot, GameBombPlacementInput>();
  private readonly productImages = new Map<string, HTMLImageElement>();

  private readonly uModel: WebGLUniformLocation | null;
  private readonly uView: WebGLUniformLocation | null;
  private readonly uProjection: WebGLUniformLocation | null;
  private readonly uNormalMatrix: WebGLUniformLocation | null;
  private readonly uCameraPos: WebGLUniformLocation | null;
  private readonly uBaseColor: WebGLUniformLocation | null;
  private readonly uEmissiveColor: WebGLUniformLocation | null;
  private readonly uEmissiveIntensity: WebGLUniformLocation | null;
  private readonly uMetallic: WebGLUniformLocation | null;
  private readonly uRoughness: WebGLUniformLocation | null;
  private readonly uUseTexture: WebGLUniformLocation | null;
  private readonly uTexture: WebGLUniformLocation | null;
  private readonly uRimColor: WebGLUniformLocation | null;
  private readonly uStrikeFlash: WebGLUniformLocation | null;

  private readonly timerTarget: CanvasTextureHandle;
  private readonly statusPlateTarget: CanvasTextureHandle;
  private readonly topStickerTarget: CanvasTextureHandle;
  private readonly bottomSerialTarget: CanvasTextureHandle;
  private readonly stencilTarget: CanvasTextureHandle;
  private readonly ribbonTarget: CanvasTextureHandle;

  private state: GameBombRenderState;
  private rafId = 0;
  private disposed = false;
  private startMs = performance.now();
  private lastScreenAnimMs = 0;
  private lastStaticKey = '';
  private lastLayerTopologyKey = '';
  private lastShakeKey = 0;
  private strikeTriggerMs = -10000;

  private yawOffset = -0.28;
  private pitchOffset = 0.16;
  private yawVelocity = 0;
  private pitchVelocity = 0;
  private targetSnap: { readonly yaw: number; readonly pitch: number } | null = null;
  private dragging = false;

  constructor(canvas: HTMLCanvasElement, initialState: GameBombRenderState) {
    const gl = canvas.getContext('webgl2', {
      alpha: true,
      antialias: true,
      powerPreference: 'high-performance',
    });
    if (!gl) {
      throw new Error('WebGL2 unavailable');
    }

    this.gl = gl;
    this.state = initialState;
    this.lastShakeKey = initialState.shakeKey;
    this.program = createProgram(gl);
    this.aniso = getAnisotropicFilter(gl);

    this.uModel = gl.getUniformLocation(this.program, 'uModel');
    this.uView = gl.getUniformLocation(this.program, 'uView');
    this.uProjection = gl.getUniformLocation(this.program, 'uProjection');
    this.uNormalMatrix = gl.getUniformLocation(this.program, 'uNormalMatrix');
    this.uCameraPos = gl.getUniformLocation(this.program, 'uCameraPos');
    this.uBaseColor = gl.getUniformLocation(this.program, 'uBaseColor');
    this.uEmissiveColor = gl.getUniformLocation(this.program, 'uEmissiveColor');
    this.uEmissiveIntensity = gl.getUniformLocation(this.program, 'uEmissiveIntensity');
    this.uMetallic = gl.getUniformLocation(this.program, 'uMetallic');
    this.uRoughness = gl.getUniformLocation(this.program, 'uRoughness');
    this.uUseTexture = gl.getUniformLocation(this.program, 'uUseTexture');
    this.uTexture = gl.getUniformLocation(this.program, 'uTexture');
    this.uRimColor = gl.getUniformLocation(this.program, 'uRimColor');
    this.uStrikeFlash = gl.getUniformLocation(this.program, 'uStrikeFlash');

    this.timerTarget = this.allocateCanvasTexture(1024, 448);
    this.statusPlateTarget = this.allocateCanvasTexture(1024, 460);
    this.topStickerTarget = this.allocateCanvasTexture(1024, 512);
    this.bottomSerialTarget = this.allocateCanvasTexture(1024, 448);
    this.stencilTarget = this.allocateCanvasTexture(768, 384);
    this.ribbonTarget = this.allocateCanvasTexture(256, 256);

    drawChassisStencil(this.stencilTarget.canvas);
    this.stencilTarget.upload();
    drawRibbonCable(this.ribbonTarget.canvas);
    this.ribbonTarget.upload();

    this.preloadProductImages();
    this.rebuildScene();
    this.syncStaticTextures(true);
    this.syncAnimatedTextures(0);
    this.startLoop();
  }

  private allocateCanvasTexture(width: number, height: number): CanvasTextureHandle {
    const handle = createCanvasTexture(this.gl, width, height, this.aniso);
    this.textures.push(handle.texture);
    return handle;
  }

  private registerMesh(mesh: MeshData): GpuMesh {
    const gpu = uploadMesh(this.gl, mesh);
    this.meshes.push(gpu);
    return gpu;
  }

  private preloadProductImages(): void {
    for (const [id, src] of Object.entries(PRODUCT_IMAGES)) {
      const img = new Image();
      img.onload = () => {
        if (!this.disposed) {
          this.syncStaticTextures(true);
        }
      };
      img.src = src;
      this.productImages.set(id, img);
    }
  }

  private clearGeometry(): void {
    const gl = this.gl;
    for (const mesh of this.meshes) {
      gl.deleteVertexArray(mesh.vao);
      gl.deleteBuffer(mesh.vboPos);
      gl.deleteBuffer(mesh.vboNorm);
      gl.deleteBuffer(mesh.vboUv);
      gl.deleteBuffer(mesh.ebo);
    }
    this.meshes.length = 0;
    this.drawItems.length = 0;
    this.layers.length = 0;
    this.layerFaceMap.clear();
  }

  private buildBaseChassis(): void {
    const brickMesh = this.registerMesh(createRoundedBox(0.84, 1.78, 0.88, 0.075, 3));
    const coreSpineMesh = this.registerMesh(createRoundedBox(0.24, 1.66, 0.78, 0.03, 2));
    const strapMesh = this.registerMesh(createRoundedBox(1.82, 0.19, 0.94, 0.025, 2));
    const boltMesh = this.registerMesh(createCylinder(0.035, 0.035, 0.04, 10));

    const oliveBrickMat = (): MaterialSpec => ({
      color: [0.31, 0.36, 0.24],
      emissive: [0, 0, 0],
      emissiveIntensity: 0,
      metallic: 0.08,
      roughness: 0.76,
    });
    const darkMetalMat = (): MaterialSpec => ({
      color: [0.16, 0.18, 0.22],
      emissive: [0, 0, 0],
      emissiveIntensity: 0,
      metallic: 0.82,
      roughness: 0.34,
    });
    const brushedSteelMat = (): MaterialSpec => ({
      color: [0.38, 0.41, 0.47],
      emissive: [0, 0, 0],
      emissiveIntensity: 0,
      metallic: 0.86,
      roughness: 0.28,
    });
    const brassMat = (): MaterialSpec => ({
      color: [0.76, 0.58, 0.24],
      emissive: [0, 0, 0],
      emissiveIntensity: 0,
      metallic: 0.9,
      roughness: 0.24,
    });

    this.drawItems.push(
      { mesh: brickMesh, localMatrix: composeTransform([-0.45, 0, 0]), material: oliveBrickMat },
      { mesh: brickMesh, localMatrix: composeTransform([0.45, 0, 0]), material: oliveBrickMat },
      { mesh: coreSpineMesh, localMatrix: composeTransform([0, 0, 0]), material: darkMetalMat },
      { mesh: strapMesh, localMatrix: composeTransform([0, 0.52, 0]), material: brushedSteelMat },
      { mesh: strapMesh, localMatrix: composeTransform([0, -0.52, 0]), material: brushedSteelMat },
    );

    const boltSpots: readonly [number, number, number][] = [
      [-0.78, 0.52, 0.475],
      [0.78, 0.52, 0.475],
      [-0.78, -0.52, 0.475],
      [0.78, -0.52, 0.475],
      [-0.78, 0.52, -0.475],
      [0.78, 0.52, -0.475],
      [-0.78, -0.52, -0.475],
      [0.78, -0.52, -0.475],
    ];
    for (const [bx, by, bz] of boltSpots) {
      this.drawItems.push({
        mesh: boltMesh,
        localMatrix: composeTransform([bx, by, bz], [Math.PI / 2, 0, 0]),
        material: darkMetalMat,
      });
    }

    const pcbHousingMesh = this.registerMesh(createRoundedBox(1.26, 0.86, 0.14, 0.03, 2));
    const timerBezelMesh = this.registerMesh(createRoundedBox(1.06, 0.48, 0.05, 0.015, 2));
    const timerScreenMesh = this.registerMesh(createPlane(0.98, 0.41));
    const junctionMesh = this.registerMesh(createRoundedBox(0.38, 0.2, 0.16, 0.03, 2));
    const ledCollarMesh = this.registerMesh(createCylinder(0.048, 0.052, 0.03, 14));
    const ledDomeMesh = this.registerMesh(createSphere(0.038, 16, 12));

    this.drawItems.push(
      { mesh: pcbHousingMesh, localMatrix: composeTransform([0, 0.32, 0.48]), material: darkMetalMat },
      { mesh: timerBezelMesh, localMatrix: composeTransform([0, 0.24, 0.545]), material: brushedSteelMat },
      {
        mesh: timerScreenMesh,
        localMatrix: composeTransform([0, 0.24, 0.573]),
        material: () => ({
          color: [1, 1, 1],
          emissive: [1, 1, 1],
          emissiveIntensity: 0.64,
          metallic: 0.05,
          roughness: 0.2,
          texture: this.timerTarget.texture,
        }),
      },
      { mesh: junctionMesh, localMatrix: composeTransform([0.32, 0.66, 0.48]), material: brushedSteelMat },
    );

    const armedX = -0.46;
    this.drawItems.push(
      {
        mesh: ledCollarMesh,
        localMatrix: composeTransform([armedX, 0.62, 0.555], [Math.PI / 2, 0, 0]),
        material: darkMetalMat,
      },
      {
        mesh: ledDomeMesh,
        localMatrix: composeTransform([armedX, 0.62, 0.57]),
        material: (ctx) => {
          const blink = 0.6 + 0.4 * Math.sin(ctx.timeSec * (ctx.state.mode === 'critical' ? 12 : 4));
          return {
            color: ctx.accentRgb,
            emissive: ctx.accentRgb,
            emissiveIntensity: 0.85 * blink,
            metallic: 0.1,
            roughness: 0.15,
          };
        },
      },
    );

    for (let i = 0; i < 3; i += 1) {
      const lx = -0.28 + i * 0.135;
      this.drawItems.push(
        {
          mesh: ledCollarMesh,
          localMatrix: composeTransform([lx, 0.62, 0.555], [Math.PI / 2, 0, 0]),
          material: darkMetalMat,
        },
        {
          mesh: ledDomeMesh,
          localMatrix: composeTransform([lx, 0.62, 0.57]),
          material: (ctx) => {
            const lit = i < ctx.state.strikes;
            return {
              color: lit ? [1.0, 0.14, 0.18] : [0.22, 0.14, 0.15],
              emissive: lit ? [1.0, 0.08, 0.12] : [0, 0, 0],
              emissiveIntensity: lit ? 1.15 : 0,
              metallic: 0.1,
              roughness: 0.15,
            };
          },
        },
      );
    }

    const ribbonMesh = this.registerMesh(createPlane(0.24, 0.18));
    const statusHousingMesh = this.registerMesh(createRoundedBox(1.26, 0.62, 0.12, 0.03, 2));
    const statusScreenMesh = this.registerMesh(createPlane(1.14, 0.51));
    const frontStencilMesh = this.registerMesh(createPlane(0.22, 0.12));

    this.drawItems.push(
      {
        mesh: ribbonMesh,
        localMatrix: composeTransform([0, -0.15, 0.5]),
        material: () => ({
          color: [0.85, 0.87, 0.9],
          emissive: [0, 0, 0],
          emissiveIntensity: 0,
          metallic: 0.12,
          roughness: 0.55,
          texture: this.ribbonTarget.texture,
        }),
      },
      { mesh: statusHousingMesh, localMatrix: composeTransform([0, -0.5, 0.48]), material: darkMetalMat },
      {
        mesh: statusScreenMesh,
        localMatrix: composeTransform([0, -0.5, 0.543]),
        material: () => ({
          color: [1, 1, 1],
          emissive: [1, 1, 1],
          emissiveIntensity: 0.48,
          metallic: 0.05,
          roughness: 0.24,
          texture: this.statusPlateTarget.texture,
        }),
      },
      {
        mesh: frontStencilMesh,
        localMatrix: composeTransform([-0.72, -0.18, 0.444]),
        material: () => ({
          color: [1, 1, 1],
          emissive: [0, 0, 0],
          emissiveIntensity: 0,
          metallic: 0.06,
          roughness: 0.72,
          texture: this.stencilTarget.texture,
        }),
      },
    );

    const capCanisterMesh = this.registerMesh(createCylinder(0.078, 0.082, 0.22, 18));
    const capCollarMesh = this.registerMesh(createCylinder(0.098, 0.098, 0.065, 18));
    const reactorBaseMesh = this.registerMesh(createCylinder(0.2, 0.23, 0.07, 22));
    const reactorDomeMesh = this.registerMesh(createSphere(0.12, 20, 14));

    this.drawItems.push(
      { mesh: capCanisterMesh, localMatrix: composeTransform([-0.5, 0.95, -0.22]), material: darkMetalMat },
      { mesh: capCollarMesh, localMatrix: composeTransform([-0.5, 0.9, -0.22]), material: brassMat },
      { mesh: capCanisterMesh, localMatrix: composeTransform([-0.26, 0.95, -0.22]), material: darkMetalMat },
      { mesh: capCollarMesh, localMatrix: composeTransform([-0.26, 0.9, -0.22]), material: brassMat },
      { mesh: reactorBaseMesh, localMatrix: composeTransform([0.42, 0.9, -0.2]), material: darkMetalMat },
      {
        mesh: reactorDomeMesh,
        localMatrix: composeTransform([0.42, 0.95, -0.2]),
        material: (ctx) => {
          const speed = ctx.state.mode === 'critical' ? 9.5 : ctx.state.mode === 'caution' ? 5.0 : 2.6;
          const pulse = 0.65 + 0.35 * Math.sin(ctx.timeSec * speed);
          return {
            color: ctx.accentRgb,
            emissive: ctx.accentRgb,
            emissiveIntensity: 0.85 * pulse,
            metallic: 0.15,
            roughness: 0.12,
          };
        },
      },
    );

    const capLeadA = this.registerMesh(
      createTube(
        sampleCubicBezier(
          vec3(-0.5, 1.05, -0.22),
          vec3(-0.46, 1.24, -0.02),
          vec3(0.08, 1.15, 0.42),
          vec3(0.22, 0.74, 0.48),
          20,
        ),
        0.02,
        8,
      ),
    );
    const capLeadB = this.registerMesh(
      createTube(
        sampleCubicBezier(
          vec3(-0.26, 1.05, -0.22),
          vec3(-0.2, 1.19, 0.04),
          vec3(0.16, 1.08, 0.4),
          vec3(0.32, 0.74, 0.46),
          20,
        ),
        0.02,
        8,
      ),
    );
    this.drawItems.push(
      {
        mesh: capLeadA,
        localMatrix: mat4Identity(),
        material: () => ({
          color: [0.14, 0.16, 0.2],
          emissive: [0, 0, 0],
          emissiveIntensity: 0,
          metallic: 0.15,
          roughness: 0.4,
        }),
      },
      {
        mesh: capLeadB,
        localMatrix: mat4Identity(),
        material: () => ({
          color: [0.95, 0.48, 0.1],
          emissive: [0.95, 0.48, 0.1],
          emissiveIntensity: 0.02,
          metallic: 0.12,
          roughness: 0.32,
        }),
      },
    );

    const topPlateBezelMesh = this.registerMesh(createRoundedBox(0.92, 0.03, 0.48, 0.01, 2));
    const topPlateMesh = this.registerMesh(createPlane(0.84, 0.42));
    const bottomPlateBezelMesh = this.registerMesh(createRoundedBox(0.96, 0.03, 0.46, 0.01, 2));
    const bottomPlateMesh = this.registerMesh(createPlane(0.88, 0.39));

    this.drawItems.push(
      {
        mesh: topPlateBezelMesh,
        localMatrix: composeTransform([0, 0.895, 0.14]),
        material: darkMetalMat,
      },
      {
        mesh: topPlateMesh,
        localMatrix: composeTransform([0, 0.912, 0.14], [-Math.PI / 2, 0, 0]),
        material: () => ({
          color: [1, 1, 1],
          emissive: [1, 1, 1],
          emissiveIntensity: 0.36,
          metallic: 0.04,
          roughness: 0.35,
          texture: this.topStickerTarget.texture,
        }),
      },
      {
        mesh: bottomPlateBezelMesh,
        localMatrix: composeTransform([0, -0.895, 0]),
        material: darkMetalMat,
      },
      {
        mesh: bottomPlateMesh,
        localMatrix: composeTransform([0, -0.912, 0], [Math.PI / 2, 0, 0]),
        material: () => ({
          color: [1, 1, 1],
          emissive: [1, 1, 1],
          emissiveIntensity: 0.38,
          metallic: 0.04,
          roughness: 0.35,
          texture: this.bottomSerialTarget.texture,
        }),
      },
    );
  }

  private attachModuleLayers(): void {
    const assets: ModuleLayerAssets = {
      getProductImage: (productId) => this.productImages.get(productId) ?? null,
      createCanvasTexture: (width, height) => this.allocateCanvasTexture(width, height),
    };

    for (const placement of this.state.placements) {
      const mount = LAYER_MOUNTS[placement.face];
      this.layerFaceMap.set(placement.face, placement);

      const built = buildModuleLayer(
        mount,
        placement.moduleId,
        placement.label,
        placement.status,
        placement.publicState,
        assets,
      );
      this.layers.push(built);

      for (const layerItem of built.items) {
        const gpuMesh = this.registerMesh(layerItem.mesh);
        this.drawItems.push({
          mesh: gpuMesh,
          localMatrix: layerItem.localMatrix,
          material: (ctx) => {
            const latest = ctx.state.placements.find((candidate) => candidate.instanceId === placement.instanceId);
            return layerItem.material({
              timeSec: ctx.timeSec,
              mode: ctx.state.mode,
              status: latest?.status ?? placement.status,
              publicState: latest?.publicState ?? placement.publicState,
            });
          },
        });
      }
    }
  }

  private getTopologyKey(state: GameBombRenderState): string {
    return state.placements
      .map((placement) => `${placement.face}:${placement.instanceId}:${placement.moduleId}`)
      .join('|');
  }

  private rebuildScene(): void {
    this.clearGeometry();
    this.buildBaseChassis();
    this.attachModuleLayers();
    this.lastLayerTopologyKey = this.getTopologyKey(this.state);
  }

  public updateState(next: GameBombRenderState): void {
    if (next.shakeKey > this.lastShakeKey) {
      this.lastShakeKey = next.shakeKey;
      this.strikeTriggerMs = performance.now();
    }
    const topologyChanged = this.getTopologyKey(next) !== this.lastLayerTopologyKey;
    this.state = next;
    if (topologyChanged) {
      this.rebuildScene();
    }
    this.syncStaticTextures(topologyChanged);
  }

  public focusFace(face: DeviceFace): void {
    const angles = FACE_SNAP_ANGLES[face];
    this.yawVelocity = 0;
    this.pitchVelocity = 0;
    this.targetSnap = { yaw: angles.yaw, pitch: angles.pitch };
  }

  public onPointerDown(): void {
    this.dragging = true;
    this.targetSnap = null;
  }

  public onPointerDrag(deltaX: number, deltaY: number): void {
    if (!this.dragging) {
      return;
    }
    this.yawOffset += deltaX * 0.011;
    this.pitchOffset = clampPitch(this.pitchOffset + deltaY * 0.01);
    this.yawVelocity = deltaX * 0.011;
    this.pitchVelocity = deltaY * 0.01;
  }

  public onPointerUp(): void {
    this.dragging = false;
  }

  public pickModuleAtClientPoint(clientX: number, clientY: number): string | null {
    const canvas = this.gl.canvas as HTMLCanvasElement;
    const rect = canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) {
      return null;
    }
    const ndcX = ((clientX - rect.left) / rect.width) * 2 - 1;
    const ndcY = 1 - ((clientY - rect.top) / rect.height) * 2;
    const aspect = rect.width / rect.height;

    const targets: RaycastTargetBox[] = [...BASE_RAYCAST_BOXES];
    for (const face of this.layerFaceMap.keys()) {
      targets.push(MODULE_RAYCAST_BOXES[face]);
    }

    const hitFace = pickModuleFaceFromRay(
      ndcX,
      ndcY,
      aspect,
      FOV_RAD,
      CAMERA_Z,
      this.getCurrentRootTranslation(),
      this.pitchOffset,
      this.yawOffset,
      0,
      targets,
    );

    if (!hitFace) {
      return null;
    }
    return this.layerFaceMap.get(hitFace)?.instanceId ?? null;
  }

  private getCurrentRootTranslation(): { readonly x: number; readonly y: number; readonly z: number } {
    return vec3(0, ROOT_OFFSET_Y, 0);
  }

  private syncStaticTextures(force: boolean): void {
    const placementKey = this.state.placements
      .map((p) => `${p.face}:${p.instanceId}:${p.status}:${JSON.stringify(p.publicState ?? null)}`)
      .join(';');

    const key = [
      this.state.mode,
      this.state.timerText,
      this.state.strikes,
      this.state.maxStrikes,
      this.state.solvedModules,
      this.state.totalModules,
      this.state.serial ?? '',
      this.state.stickerProduct ?? '',
      placementKey,
    ].join('|');

    if (!force && key === this.lastStaticKey) {
      return;
    }
    this.lastStaticKey = key;

    drawGameTimerScreen(this.timerTarget.canvas, this.state);
    this.timerTarget.upload();

    const orderedFaces: readonly ModuleFaceSlot[] = ['left', 'back', 'right'];
    const summaries: ModuleStatusSlotSummary[] = orderedFaces
      .map((face) => this.state.placements.find((p) => p.face === face))
      .filter((p): p is GameBombPlacementInput => p !== undefined)
      .map((p) => ({ face: p.face, label: p.label, status: p.status }));
    drawModuleStatusPlate(this.statusPlateTarget.canvas, summaries);
    this.statusPlateTarget.upload();

    const stickerImg = this.state.stickerProduct
      ? (this.productImages.get(this.state.stickerProduct) ?? null)
      : null;
    drawTopStickerPlate(this.topStickerTarget.canvas, this.state.stickerProduct, stickerImg);
    this.topStickerTarget.upload();

    drawBottomSerialPlate(this.bottomSerialTarget.canvas, this.state.serial);
    this.bottomSerialTarget.upload();

    for (const layer of this.layers) {
      const placement = this.state.placements.find((p) => p.face === layer.face);
      if (placement) {
        layer.syncState(placement.status, placement.publicState, this.state.mode);
      }
    }
  }

  private syncAnimatedTextures(timeSec: number): void {
    for (const layer of this.layers) {
      const placement = this.state.placements.find((p) => p.face === layer.face);
      if (placement) {
        layer.syncTick(timeSec, placement.status, placement.publicState, this.state.mode);
      }
    }
  }

  private startLoop(): void {
    const renderFrame = (nowMs: number) => {
      if (this.disposed) {
        return;
      }

      if (nowMs - this.lastScreenAnimMs >= 66) {
        this.lastScreenAnimMs = nowMs;
        this.syncAnimatedTextures((nowMs - this.startMs) / 1000);
      }

      this.draw(nowMs);
      this.rafId = window.requestAnimationFrame(renderFrame);
    };

    this.rafId = window.requestAnimationFrame(renderFrame);
  }

  private draw(nowMs: number): void {
    const gl = this.gl;
    const canvas = gl.canvas as HTMLCanvasElement;
    const clientW = canvas.clientWidth;
    const clientH = canvas.clientHeight;
    if (clientW <= 0 || clientH <= 0) {
      return;
    }

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const targetW = Math.max(1, Math.round(clientW * dpr));
    const targetH = Math.max(1, Math.round(clientH * dpr));

    if (canvas.width !== targetW || canvas.height !== targetH) {
      canvas.width = targetW;
      canvas.height = targetH;
    }

    gl.viewport(0, 0, targetW, targetH);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.DEPTH_TEST);
    gl.enable(gl.CULL_FACE);

    const timeSec = (nowMs - this.startMs) / 1000;
    const strikeAgeMs = nowMs - this.strikeTriggerMs;
    const strikePulse =
      strikeAgeMs >= 0 && strikeAgeMs < 950 ? Math.exp(-strikeAgeMs / 240) : 0;

    if (!this.dragging) {
      if (this.targetSnap) {
        const dyaw = shortestYawDelta(this.yawOffset, this.targetSnap.yaw);
        const dpitch = this.targetSnap.pitch - this.pitchOffset;
        if (Math.abs(dyaw) < 0.006 && Math.abs(dpitch) < 0.006) {
          this.yawOffset = this.targetSnap.yaw;
          this.pitchOffset = this.targetSnap.pitch;
          this.targetSnap = null;
        } else {
          this.yawOffset += dyaw * 0.22;
          this.pitchOffset = clampPitch(this.pitchOffset + dpitch * 0.22);
        }
      } else {
        this.yawOffset += this.yawVelocity;
        this.pitchOffset = clampPitch(this.pitchOffset + this.pitchVelocity);
        this.yawVelocity *= 0.88;
        this.pitchVelocity *= 0.88;
      }
    }

    const recoilZ =
      strikePulse > 0.01 ? Math.sin(strikeAgeMs * 0.05) * 0.14 * strikePulse : 0;
    const criticalJitter =
      !this.state.reducedMotion && this.state.mode === 'critical'
        ? Math.sin(timeSec * 38) * 0.01
        : 0;
    const failTilt = this.state.mode === 'failed' ? 0.14 : 0;

    let rootModel = mat4Translate(criticalJitter, ROOT_OFFSET_Y, 0);
    rootModel = mat4Multiply(rootModel, mat4RotateX(this.pitchOffset));
    rootModel = mat4Multiply(rootModel, mat4RotateY(this.yawOffset));
    rootModel = mat4Multiply(rootModel, mat4RotateZ(recoilZ + failTilt));

    const view = mat4Translate(0, 0, -CAMERA_Z);
    const projection = mat4Perspective(
      FOV_RAD,
      targetW / Math.max(1, targetH),
      0.1,
      25,
    );

    gl.useProgram(this.program);
    gl.uniformMatrix4fv(this.uView, false, view);
    gl.uniformMatrix4fv(this.uProjection, false, projection);
    gl.uniform3f(this.uCameraPos, 0, 0, CAMERA_Z);

    const accentRgb = getModeAccent(this.state.mode);
    gl.uniform3f(this.uRimColor, 0.62, 0.68, 0.78);
    gl.uniform1f(this.uStrikeFlash, strikePulse);
    gl.uniform1i(this.uTexture, 0);

    const frameCtx: FrameContext = {
      timeSec,
      state: this.state,
      strikePulse,
      accentRgb,
    };

    for (const item of this.drawItems) {
      const model = mat4Multiply(rootModel, item.localMatrix);
      const normalMatrix = mat4NormalMatrix(model);
      const mat = item.material(frameCtx);

      gl.uniformMatrix4fv(this.uModel, false, model);
      gl.uniformMatrix3fv(this.uNormalMatrix, false, normalMatrix);
      gl.uniform3f(this.uBaseColor, mat.color[0], mat.color[1], mat.color[2]);
      gl.uniform3f(this.uEmissiveColor, mat.emissive[0], mat.emissive[1], mat.emissive[2]);
      gl.uniform1f(this.uEmissiveIntensity, mat.emissiveIntensity);
      gl.uniform1f(this.uMetallic, mat.metallic);
      gl.uniform1f(this.uRoughness, mat.roughness);

      if (mat.texture) {
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, mat.texture);
        gl.uniform1i(this.uUseTexture, 1);
      } else {
        gl.uniform1i(this.uUseTexture, 0);
      }

      gl.bindVertexArray(item.mesh.vao);
      gl.drawElements(gl.TRIANGLES, item.mesh.indexCount, gl.UNSIGNED_SHORT, 0);
    }

    gl.bindVertexArray(null);
  }

  public dispose(): void {
    if (this.disposed) {
      return;
    }
    this.disposed = true;
    window.cancelAnimationFrame(this.rafId);
    this.clearGeometry();

    const gl = this.gl;
    for (const texture of this.textures) {
      gl.deleteTexture(texture);
    }
    gl.deleteProgram(this.program);
  }
}

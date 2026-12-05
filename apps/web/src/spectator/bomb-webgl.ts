import type { PublicFunctionShooterShot } from '../admin';
import {
  createCylinder,
  createPlane,
  createPlaneUv,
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
  sampleCubicBezier,
  vec3,
  type MeshData,
} from './bomb-geometry';
import {
  drawChassisStencil,
  drawFunctionShooterScreen,
  drawIdeInspectionScreen,
  drawKeypadFace,
  drawPoolTableSurface,
  drawRibbonCable,
  drawTimerScreen,
  type BombTextureMode,
} from './bomb-textures';

export interface BombRenderState {
  readonly mode: BombTextureMode;
  readonly timerText: string;
  readonly strikes: number;
  readonly maxStrikes: number;
  readonly solvedModules: number;
  readonly totalModules: number;
  readonly shakeKey: number;
  readonly latestShot?: PublicFunctionShooterShot;
  readonly reducedMotion: boolean;
}

interface GpuMesh {
  readonly vao: WebGLVertexArrayObject;
  readonly vboPos: WebGLBuffer;
  readonly vboNorm: WebGLBuffer;
  readonly vboUv: WebGLBuffer;
  readonly ebo: WebGLBuffer;
  readonly indexCount: number;
}

interface MaterialSpec {
  readonly color: readonly [number, number, number];
  readonly emissive: readonly [number, number, number];
  readonly emissiveIntensity: number;
  readonly metallic: number;
  readonly roughness: number;
  readonly texture?: WebGLTexture | null;
}

interface DrawItem {
  readonly mesh: GpuMesh;
  readonly localMatrix: Float32Array;
  readonly material: (ctx: FrameContext) => MaterialSpec;
}

interface FrameContext {
  readonly timeSec: number;
  readonly state: BombRenderState;
  readonly strikePulse: number;
  readonly accentRgb: readonly [number, number, number];
}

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
  vec3 fillColor = vec3(0.30, 0.36, 0.48);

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

  vec3 ambient = albedo * mix(0.15, 0.10, uMetallic);
  vec3 diffuse = albedo * (1.0 - uMetallic * 0.45) * (keyColor * ndotlKey + fillColor * ndotlFill * 0.50);
  vec3 emissive = emissiveBase * uEmissiveIntensity;
  vec3 strikeGlow = vec3(0.95, 0.03, 0.05) * uStrikeFlash * (0.10 + 0.55 * fresnel);

  vec3 color = ambient + diffuse + spec + rim + emissive + strikeGlow;
  color = acesToneMap(color);
  color = pow(color, vec3(1.0 / 2.2));

  fragColor = vec4(color, 1.0);
}
`;

function getModeAccent(mode: BombTextureMode): readonly [number, number, number] {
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

interface AnisotropicFilterConfig {
  readonly ext: EXT_texture_filter_anisotropic | null;
  readonly maxSamples: number;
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
): { readonly canvas: HTMLCanvasElement; readonly texture: WebGLTexture } {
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
  return { canvas, texture };
}

function uploadCanvasTexture(
  gl: WebGL2RenderingContext,
  canvas: HTMLCanvasElement,
  texture: WebGLTexture,
): void {
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, 1);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, canvas);
  gl.generateMipmap(gl.TEXTURE_2D);
  gl.bindTexture(gl.TEXTURE_2D, null);
}

function composeTransform(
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

export class BombWebGLScene {
  private readonly gl: WebGL2RenderingContext;
  private readonly program: WebGLProgram;
  private readonly meshes: GpuMesh[] = [];
  private readonly textures: WebGLTexture[] = [];
  private readonly drawItems: DrawItem[] = [];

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

  private readonly timerTarget: { canvas: HTMLCanvasElement; texture: WebGLTexture };
  private readonly keypadTarget: { canvas: HTMLCanvasElement; texture: WebGLTexture };
  private readonly fnTarget: { canvas: HTMLCanvasElement; texture: WebGLTexture };
  private readonly ideTarget: { canvas: HTMLCanvasElement; texture: WebGLTexture };
  private readonly poolTarget: { canvas: HTMLCanvasElement; texture: WebGLTexture };
  private readonly stencilTarget: { canvas: HTMLCanvasElement; texture: WebGLTexture };
  private readonly ribbonTarget: { canvas: HTMLCanvasElement; texture: WebGLTexture };

  private state: BombRenderState;
  private rafId = 0;
  private disposed = false;
  private startMs = performance.now();
  private lastScreenAnimMs = 0;
  private lastStaticKey = '';
  private lastShakeKey = 0;
  private strikeTriggerMs = -10000;

  private yawOffset = -0.34;
  private pitchOffset = 0.22;
  private yawVelocity = 0;
  private pitchVelocity = 0;
  private dragging = false;
  private lastInteractionMs = -10000;

  constructor(canvas: HTMLCanvasElement, initialState: BombRenderState) {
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

    const aniso = getAnisotropicFilter(gl);
    this.timerTarget = createCanvasTexture(gl, 1024, 448, aniso);
    this.keypadTarget = createCanvasTexture(gl, 768, 464, aniso);
    this.fnTarget = createCanvasTexture(gl, 768, 640, aniso);
    this.ideTarget = createCanvasTexture(gl, 768, 600, aniso);
    this.poolTarget = createCanvasTexture(gl, 768, 448, aniso);
    this.stencilTarget = createCanvasTexture(gl, 768, 384, aniso);
    this.ribbonTarget = createCanvasTexture(gl, 256, 256, aniso);

    this.textures.push(
      this.timerTarget.texture,
      this.keypadTarget.texture,
      this.fnTarget.texture,
      this.ideTarget.texture,
      this.poolTarget.texture,
      this.stencilTarget.texture,
      this.ribbonTarget.texture,
    );

    drawChassisStencil(this.stencilTarget.canvas);
    uploadCanvasTexture(gl, this.stencilTarget.canvas, this.stencilTarget.texture);
    drawRibbonCable(this.ribbonTarget.canvas);
    uploadCanvasTexture(gl, this.ribbonTarget.canvas, this.ribbonTarget.texture);

    this.buildBombModel();
    this.syncStaticTextures(true);
    this.syncAnimatedTextures(0);
    this.startLoop();
  }

  private registerMesh(mesh: MeshData): GpuMesh {
    const gpu = uploadMesh(this.gl, mesh);
    this.meshes.push(gpu);
    return gpu;
  }

  private buildBombModel(): void {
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

    const pcbHousingMesh = this.registerMesh(createRoundedBox(1.16, 0.84, 0.14, 0.03, 2));
    const timerBezelMesh = this.registerMesh(createRoundedBox(0.98, 0.44, 0.05, 0.015, 2));
    const timerScreenMesh = this.registerMesh(createPlane(0.90, 0.37));
    const junctionMesh = this.registerMesh(createRoundedBox(0.40, 0.24, 0.20, 0.03, 2));
    const ferruleMesh = this.registerMesh(createCylinder(0.048, 0.052, 0.08, 14));
    const ledCollarMesh = this.registerMesh(createCylinder(0.048, 0.052, 0.03, 14));
    const ledDomeMesh = this.registerMesh(createSphere(0.038, 16, 12));

    this.drawItems.push(
      { mesh: pcbHousingMesh, localMatrix: composeTransform([0, 0.28, 0.48]), material: darkMetalMat },
      { mesh: timerBezelMesh, localMatrix: composeTransform([0, 0.18, 0.545]), material: brushedSteelMat },
      {
        mesh: timerScreenMesh,
        localMatrix: composeTransform([0, 0.18, 0.573]),
        material: () => ({
          color: [1, 1, 1],
          emissive: [1, 1, 1],
          emissiveIntensity: 0.62,
          metallic: 0.05,
          roughness: 0.2,
          texture: this.timerTarget.texture,
        }),
      },
      { mesh: junctionMesh, localMatrix: composeTransform([0.27, 0.62, 0.48]), material: brushedSteelMat },
    );

    const armedX = -0.42;
    this.drawItems.push(
      {
        mesh: ledCollarMesh,
        localMatrix: composeTransform([armedX, 0.55, 0.555], [Math.PI / 2, 0, 0]),
        material: darkMetalMat,
      },
      {
        mesh: ledDomeMesh,
        localMatrix: composeTransform([armedX, 0.55, 0.57]),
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
      const lx = -0.26 + i * 0.125;
      this.drawItems.push(
        {
          mesh: ledCollarMesh,
          localMatrix: composeTransform([lx, 0.55, 0.555], [Math.PI / 2, 0, 0]),
          material: darkMetalMat,
        },
        {
          mesh: ledDomeMesh,
          localMatrix: composeTransform([lx, 0.55, 0.57]),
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

    const ribbonMesh = this.registerMesh(createPlane(0.24, 0.22));
    const keypadDeckMesh = this.registerMesh(createRoundedBox(0.96, 0.66, 0.12, 0.03, 2));
    const keycapMesh = this.registerMesh(createRoundedBox(0.21, 0.105, 0.038, 0.014, 2));
    const frontStencilMesh = this.registerMesh(createPlane(0.22, 0.20));

    this.drawItems.push(
      {
        mesh: frontStencilMesh,
        localMatrix: composeTransform([-0.71, 0.02, 0.444]),
        material: () => ({
          color: [1, 1, 1],
          emissive: [0, 0, 0],
          emissiveIntensity: 0,
          metallic: 0.06,
          roughness: 0.72,
          texture: this.stencilTarget.texture,
        }),
      },
      {
        mesh: ribbonMesh,
        localMatrix: composeTransform([0, -0.17, 0.51]),
        material: () => ({
          color: [0.85, 0.87, 0.9],
          emissive: [0, 0, 0],
          emissiveIntensity: 0,
          metallic: 0.12,
          roughness: 0.55,
          texture: this.ribbonTarget.texture,
        }),
      },
      { mesh: keypadDeckMesh, localMatrix: composeTransform([0, -0.50, 0.48]), material: darkMetalMat },
    );

    const keycapMat = (idx: number): (() => MaterialSpec) => () => ({
      color: idx === 11 ? [0.86, 0.48, 0.16] : [0.68, 0.66, 0.60],
      emissive: idx === 11 ? [0.86, 0.42, 0.1] : [0, 0, 0],
      emissiveIntensity: idx === 11 ? 0.08 : 0,
      metallic: 0.08,
      roughness: 0.48,
    });
    for (let r = 0; r < 4; r += 1) {
      for (let c = 0; c < 3; c += 1) {
        const kx = -0.255 + c * 0.255;
        const ky = -0.315 - r * 0.122;
        const idx = r * 3 + c;
        const u0 = c / 3;
        const u1 = (c + 1) / 3;
        const v1 = 1 - r / 4;
        const v0 = 1 - (r + 1) / 4;
        const keyFaceMesh = this.registerMesh(createPlaneUv(0.185, 0.084, u0, v0, u1, v1));

        this.drawItems.push(
          {
            mesh: keycapMesh,
            localMatrix: composeTransform([kx, ky, 0.542]),
            material: keycapMat(idx),
          },
          {
            mesh: keyFaceMesh,
            localMatrix: composeTransform([kx, ky, 0.563]),
            material: () => ({
              color: [1, 1, 1],
              emissive: [1, 1, 1],
              emissiveIntensity: 0.04,
              metallic: 0.05,
              roughness: 0.45,
              texture: this.keypadTarget.texture,
            }),
          },
        );
      }
    }

    const capCanisterMesh = this.registerMesh(createCylinder(0.082, 0.086, 0.24, 18));
    const capCollarMesh = this.registerMesh(createCylinder(0.102, 0.102, 0.07, 18));
    const reactorBaseMesh = this.registerMesh(createCylinder(0.22, 0.25, 0.08, 22));
    const reactorDomeMesh = this.registerMesh(createSphere(0.13, 20, 14));

    this.drawItems.push(
      { mesh: capCanisterMesh, localMatrix: composeTransform([-0.50, 0.96, 0.08]), material: darkMetalMat },
      { mesh: capCollarMesh, localMatrix: composeTransform([-0.50, 0.91, 0.08]), material: brassMat },
      { mesh: capCanisterMesh, localMatrix: composeTransform([-0.26, 0.96, 0.08]), material: darkMetalMat },
      { mesh: capCollarMesh, localMatrix: composeTransform([-0.26, 0.91, 0.08]), material: brassMat },
      { mesh: reactorBaseMesh, localMatrix: composeTransform([0.38, 0.91, -0.10]), material: darkMetalMat },
      {
        mesh: reactorDomeMesh,
        localMatrix: composeTransform([0.38, 0.96, -0.10]),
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
          vec3(-0.50, 1.07, 0.08),
          vec3(-0.46, 1.24, 0.24),
          vec3(-0.08, 1.14, 0.44),
          vec3(0.09, 0.72, 0.48),
          20,
        ),
        0.02,
        8,
      ),
    );
    const capLeadB = this.registerMesh(
      createTube(
        sampleCubicBezier(
          vec3(-0.26, 1.07, 0.08),
          vec3(-0.22, 1.20, 0.22),
          vec3(-0.04, 1.06, 0.42),
          vec3(0.11, 0.72, 0.44),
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

    const wireColors: readonly (readonly [number, number, number])[] = [
      [0.95, 0.12, 0.16],
      [1.0, 0.56, 0.08],
      [0.06, 0.48, 0.98],
      [0.14, 0.84, 0.54],
    ];
    const clampBracketMesh = this.registerMesh(createRoundedBox(0.10, 0.18, 0.24, 0.02, 2));
    const terminalBlockMesh = this.registerMesh(createRoundedBox(0.10, 0.22, 0.26, 0.02, 2));

    this.drawItems.push(
      { mesh: clampBracketMesh, localMatrix: composeTransform([0.92, 0.22, 0.32]), material: brushedSteelMat },
      { mesh: terminalBlockMesh, localMatrix: composeTransform([0.90, -0.32, 0.32]), material: darkMetalMat },
    );

    wireColors.forEach((rgb, index) => {
      const xStart = 0.14 + index * 0.086;
      const zEnd = 0.24 + index * 0.048;
      const peakY = 1.34 + (index % 2) * 0.16;

      this.drawItems.push({
        mesh: ferruleMesh,
        localMatrix: composeTransform([xStart, 0.74, 0.48]),
        material: darkMetalMat,
      });

      const archPts = sampleCubicBezier(
        vec3(xStart, 0.76, 0.48),
        vec3(xStart + 0.08, peakY, 0.44),
        vec3(0.95 + index * 0.02, peakY * 0.92, 0.38),
        vec3(0.95, 0.24, zEnd),
        28,
      );
      const dropPts = sampleCubicBezier(
        vec3(0.95, 0.24, zEnd),
        vec3(0.98, 0.02, zEnd + 0.03),
        vec3(0.97, -0.18, zEnd + 0.02),
        vec3(0.91, -0.32, zEnd),
        16,
      );
      const wirePts = [...archPts, ...dropPts.slice(1)];
      const wireMesh = this.registerMesh(createTube(wirePts, 0.032, 10));

      this.drawItems.push({
        mesh: wireMesh,
        localMatrix: mat4Identity(),
        material: () => ({
          color: rgb,
          emissive: rgb,
          emissiveIntensity: 0.02,
          metallic: 0.12,
          roughness: 0.30,
        }),
      });
    });

    const rightModuleMesh = this.registerMesh(createRoundedBox(0.54, 0.96, 0.12, 0.025, 2));
    const rightScreenMesh = this.registerMesh(createPlane(0.46, 0.44));
    const knobMesh = this.registerMesh(createCylinder(0.056, 0.062, 0.08, 16));
    const fireBtnMesh = this.registerMesh(createCylinder(0.064, 0.068, 0.07, 16));

    this.drawItems.push(
      {
        mesh: rightModuleMesh,
        localMatrix: composeTransform([0.89, 0.04, -0.14], [0, Math.PI / 2, 0]),
        material: darkMetalMat,
      },
      {
        mesh: rightScreenMesh,
        localMatrix: composeTransform([0.955, 0.19, -0.14], [0, Math.PI / 2, 0]),
        material: () => ({
          color: [1, 1, 1],
          emissive: [1, 1, 1],
          emissiveIntensity: 0.58,
          metallic: 0.05,
          roughness: 0.22,
          texture: this.fnTarget.texture,
        }),
      },
      {
        mesh: knobMesh,
        localMatrix: composeTransform([0.96, -0.24, 0.01], [0, 0, -Math.PI / 2]),
        material: brushedSteelMat,
      },
      {
        mesh: knobMesh,
        localMatrix: composeTransform([0.96, -0.24, -0.14], [0, 0, -Math.PI / 2]),
        material: brushedSteelMat,
      },
      {
        mesh: fireBtnMesh,
        localMatrix: composeTransform([0.96, -0.24, -0.29], [0, 0, -Math.PI / 2]),
        material: () => ({
          color: [0.98, 0.32, 0.08],
          emissive: [0.98, 0.26, 0.04],
          emissiveIntensity: 0.16,
          metallic: 0.15,
          roughness: 0.3,
        }),
      },
    );

    const leftModuleMesh = this.registerMesh(createRoundedBox(0.74, 1.06, 0.12, 0.025, 2));
    const leftScreenMesh = this.registerMesh(createPlane(0.62, 0.48));
    const toggleBaseMesh = this.registerMesh(createCylinder(0.036, 0.04, 0.05, 12));
    const toggleLeverMesh = this.registerMesh(createCylinder(0.015, 0.02, 0.16, 10));
    const sideBtnMesh = this.registerMesh(createCylinder(0.065, 0.072, 0.08, 16));

    this.drawItems.push(
      {
        mesh: leftModuleMesh,
        localMatrix: composeTransform([-0.89, 0.02, 0.0], [0, -Math.PI / 2, 0]),
        material: darkMetalMat,
      },
      {
        mesh: leftScreenMesh,
        localMatrix: composeTransform([-0.955, 0.20, 0.0], [0, -Math.PI / 2, 0]),
        material: () => ({
          color: [1, 1, 1],
          emissive: [1, 1, 1],
          emissiveIntensity: 0.55,
          metallic: 0.05,
          roughness: 0.22,
          texture: this.ideTarget.texture,
        }),
      },
    );

    const toggleZPositions = [-0.20, -0.02, 0.16];
    toggleZPositions.forEach((tz, idx) => {
      this.drawItems.push(
        {
          mesh: toggleBaseMesh,
          localMatrix: composeTransform([-0.96, -0.20, tz], [0, 0, Math.PI / 2]),
          material: brushedSteelMat,
        },
        {
          mesh: toggleLeverMesh,
          localMatrix: composeTransform(
            [-1.02, -0.20 + (idx === 1 ? 0.03 : -0.03), tz],
            [0, 0, Math.PI / 2 + (idx === 1 ? -0.35 : 0.35)],
          ),
          material: brushedSteelMat,
        },
      );
    });

    this.drawItems.push({
      mesh: sideBtnMesh,
      localMatrix: composeTransform([-0.96, -0.38, -0.14], [0, 0, Math.PI / 2]),
      material: () => ({
        color: [0.95, 0.12, 0.16],
        emissive: [0.95, 0.08, 0.12],
        emissiveIntensity: 0.18,
        metallic: 0.15,
        roughness: 0.25,
      }),
    });

    const poolFrameMesh = this.registerMesh(createRoundedBox(1.26, 0.76, 0.10, 0.025, 2));
    const poolFeltMesh = this.registerMesh(createPlane(1.14, 0.64));
    const ballMesh = this.registerMesh(createSphere(0.058, 16, 12));
    const ventFinMesh = this.registerMesh(createRoundedBox(1.18, 0.045, 0.06, 0.01, 2));
    const stencilMesh = this.registerMesh(createPlane(1.10, 0.24));

    this.drawItems.push(
      {
        mesh: poolFrameMesh,
        localMatrix: composeTransform([0, 0.28, -0.47], [0, Math.PI, 0]),
        material: darkMetalMat,
      },
      {
        mesh: poolFeltMesh,
        localMatrix: composeTransform([0, 0.28, -0.523], [0, Math.PI, 0]),
        material: () => ({
          color: [1, 1, 1],
          emissive: [0.25, 0.4, 0.35],
          emissiveIntensity: 0.06,
          metallic: 0.04,
          roughness: 0.7,
          texture: this.poolTarget.texture,
        }),
      },
      {
        mesh: stencilMesh,
        localMatrix: composeTransform([0, -0.74, -0.444], [0, Math.PI, 0]),
        material: () => ({
          color: [1, 1, 1],
          emissive: [0, 0, 0],
          emissiveIntensity: 0,
          metallic: 0.08,
          roughness: 0.68,
          texture: this.stencilTarget.texture,
        }),
      },
    );

    const poolBalls: readonly {
      readonly pos: readonly [number, number];
      readonly rgb: readonly [number, number, number];
    }[] = [
      { pos: [0.28, 0.24], rgb: [0.96, 0.96, 0.98] },
      { pos: [-0.24, 0.38], rgb: [1.0, 0.56, 0.1] },
      { pos: [-0.14, 0.22], rgb: [0.06, 0.5, 1.0] },
      { pos: [-0.34, 0.26], rgb: [0.9, 0.08, 0.95] },
      { pos: [-0.26, 0.14], rgb: [0.14, 0.85, 0.54] },
    ];
    for (const ball of poolBalls) {
      this.drawItems.push({
        mesh: ballMesh,
        localMatrix: composeTransform([ball.pos[0], ball.pos[1], -0.555]),
        material: () => ({
          color: ball.rgb,
          emissive: ball.rgb,
          emissiveIntensity: 0.04,
          metallic: 0.15,
          roughness: 0.14,
        }),
      });
    }

    for (let v = 0; v < 4; v += 1) {
      this.drawItems.push({
        mesh: ventFinMesh,
        localMatrix: composeTransform([0, -0.20 - v * 0.085, -0.46]),
        material: brushedSteelMat,
      });
    }
  }

  public updateState(next: BombRenderState): void {
    if (next.shakeKey > this.lastShakeKey) {
      this.lastShakeKey = next.shakeKey;
      this.strikeTriggerMs = performance.now();
    }
    this.state = next;
    this.syncStaticTextures(false);
  }

  public onPointerDown(): void {
    this.dragging = true;
    this.lastInteractionMs = performance.now();
  }

  public onPointerDrag(deltaX: number, deltaY: number): void {
    if (!this.dragging) {
      return;
    }
    this.yawOffset += deltaX * 0.011;
    this.pitchOffset = Math.max(-0.55, Math.min(0.75, this.pitchOffset + deltaY * 0.009));
    this.yawVelocity = deltaX * 0.011;
    this.pitchVelocity = deltaY * 0.009;
    this.lastInteractionMs = performance.now();
  }

  public onPointerUp(): void {
    this.dragging = false;
    this.lastInteractionMs = performance.now();
  }

  private syncStaticTextures(force: boolean): void {
    const key = [
      this.state.mode,
      this.state.timerText,
      this.state.strikes,
      this.state.maxStrikes,
      this.state.solvedModules,
      this.state.totalModules,
    ].join('|');

    if (!force && key === this.lastStaticKey) {
      return;
    }
    this.lastStaticKey = key;

    drawTimerScreen(this.timerTarget.canvas, this.state);
    uploadCanvasTexture(this.gl, this.timerTarget.canvas, this.timerTarget.texture);

    drawKeypadFace(this.keypadTarget.canvas, this.state.mode);
    uploadCanvasTexture(this.gl, this.keypadTarget.canvas, this.keypadTarget.texture);

    drawPoolTableSurface(this.poolTarget.canvas, this.state.mode);
    uploadCanvasTexture(this.gl, this.poolTarget.canvas, this.poolTarget.texture);
  }

  private syncAnimatedTextures(timeSec: number): void {
    drawFunctionShooterScreen(
      this.fnTarget.canvas,
      timeSec,
      this.state.mode,
      this.state.latestShot,
    );
    uploadCanvasTexture(this.gl, this.fnTarget.canvas, this.fnTarget.texture);

    drawIdeInspectionScreen(this.ideTarget.canvas, timeSec, this.state.mode);
    uploadCanvasTexture(this.gl, this.ideTarget.canvas, this.ideTarget.texture);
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
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const targetW = Math.max(1, Math.round(canvas.clientWidth * dpr));
    const targetH = Math.max(1, Math.round(canvas.clientHeight * dpr));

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
      this.yawOffset += this.yawVelocity;
      this.pitchOffset = Math.max(-0.55, Math.min(0.75, this.pitchOffset + this.pitchVelocity));
      this.yawVelocity *= 0.9;
      this.pitchVelocity *= 0.9;

      if (!this.state.reducedMotion && nowMs - this.lastInteractionMs > 2800) {
        const orbitSpeed =
          this.state.mode === 'critical'
            ? 0.52
            : this.state.mode === 'caution'
              ? 0.42
              : 0.30;
        this.yawOffset += orbitSpeed * 0.016;
        this.pitchOffset += (0.22 - this.pitchOffset) * 0.03;
      }
    }

    const bobAmp = this.state.reducedMotion ? 0 : 0.055;
    const bobSpeed = this.state.mode === 'critical' ? 3.2 : 1.7;
    const bobY = Math.sin(timeSec * bobSpeed) * bobAmp;

    const recoilZ =
      strikePulse > 0.01 ? Math.sin(strikeAgeMs * 0.05) * 0.14 * strikePulse : 0;
    const criticalJitter =
      !this.state.reducedMotion && this.state.mode === 'critical'
        ? Math.sin(timeSec * 38) * 0.014
        : 0;
    const failTilt = this.state.mode === 'failed' ? 0.14 : 0;

    let rootModel = mat4Translate(criticalJitter, bobY - 0.14, 0);
    rootModel = mat4Multiply(rootModel, mat4RotateX(this.pitchOffset));
    rootModel = mat4Multiply(rootModel, mat4RotateY(this.yawOffset));
    rootModel = mat4Multiply(rootModel, mat4RotateZ(recoilZ + failTilt));

    const cameraZ = 4.65;
    const view = mat4Translate(0, 0, -cameraZ);
    const projection = mat4Perspective(
      (38 * Math.PI) / 180,
      targetW / Math.max(1, targetH),
      0.1,
      25,
    );

    gl.useProgram(this.program);
    gl.uniformMatrix4fv(this.uView, false, view);
    gl.uniformMatrix4fv(this.uProjection, false, projection);
    gl.uniform3f(this.uCameraPos, 0, 0, cameraZ);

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

    const gl = this.gl;
    for (const mesh of this.meshes) {
      gl.deleteVertexArray(mesh.vao);
      gl.deleteBuffer(mesh.vboPos);
      gl.deleteBuffer(mesh.vboNorm);
      gl.deleteBuffer(mesh.vboUv);
      gl.deleteBuffer(mesh.ebo);
    }
    for (const texture of this.textures) {
      gl.deleteTexture(texture);
    }
    gl.deleteProgram(this.program);
  }
}

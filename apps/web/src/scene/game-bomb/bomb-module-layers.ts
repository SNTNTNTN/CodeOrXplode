import { readCodeOutputState } from '../../../../../packages/game-engine/modules/code-output/rules.js';
import { FUNCTIONS, readFunctionShooterState } from '../../../../../packages/game-engine/modules/function-shooter/rules.js';
import { readHoldButtonState } from '../../../../../packages/game-engine/modules/hold-button/rules.js';
import { readIdeInspectionState } from '../../../../../packages/game-engine/modules/ide-inspection/rules.js';
import { readIdeKeypadState, type IdeButton } from '../../../../../packages/game-engine/modules/ide-keypad/rules.js';
import { readLetterLockState } from '../../../../../packages/game-engine/modules/letter-lock/rules.js';
import { readPoolState } from '../../../../../packages/game-engine/modules/product-pool/definition.js';
import { TABLE_HEIGHT, TABLE_WIDTH } from '../../../../../packages/game-engine/modules/product-pool/table.js';
import { readTechQuestionsView } from '../../../../../packages/game-engine/modules/tech-questions/rules.js';
import { readWhackState } from '../../../../../packages/game-engine/modules/whack-an-ide/rules.js';
import { readWiresState, type WireColor } from '../../../../../packages/game-engine/modules/wires/rules.js';
import type { ModuleStatus } from '../scene-layout.js';
import { drawRoundRect, type GameBombMode } from './bomb-base-textures.js';
import {
  composeTransform,
  createCylinder,
  createPlane,
  createPlaneUv,
  createRoundedBox,
  createSphere,
  createTube,
  mat4Multiply,
  sampleCubicBezier,
  vec3,
  type MeshData,
  type ModuleFaceSlot,
} from './bomb-math.js';

export interface MaterialSpec {
  readonly color: readonly [number, number, number];
  readonly emissive: readonly [number, number, number];
  readonly emissiveIntensity: number;
  readonly metallic: number;
  readonly roughness: number;
  readonly texture?: WebGLTexture | null;
}

export interface ModuleLayerFrameContext {
  readonly timeSec: number;
  readonly mode: GameBombMode;
  readonly status: ModuleStatus;
  readonly publicState: unknown;
}

export interface ModuleLayerDrawItem {
  readonly localMatrix: Float32Array;
  readonly mesh: MeshData;
  readonly material: (ctx: ModuleLayerFrameContext) => MaterialSpec;
}

export interface CanvasTextureHandle {
  readonly canvas: HTMLCanvasElement;
  readonly texture: WebGLTexture;
  readonly upload: () => void;
}

export interface BombModuleLayerMount {
  readonly face: ModuleFaceSlot;
  readonly width: number;
  readonly height: number;
  readonly transform: Float32Array;
}

export interface ModuleLayerAssets {
  readonly getProductImage: (productId: string) => HTMLImageElement | null;
  readonly createCanvasTexture: (width: number, height: number) => CanvasTextureHandle;
}

export interface BuiltModuleLayer {
  readonly face: ModuleFaceSlot;
  readonly moduleId: string;
  readonly label: string;
  readonly items: readonly ModuleLayerDrawItem[];
  readonly syncState: (status: ModuleStatus, publicState: unknown, mode: GameBombMode) => void;
  readonly syncTick: (timeSec: number, status: ModuleStatus, publicState: unknown, mode: GameBombMode) => void;
}

const DARK_METAL_MAT = (): MaterialSpec => ({
  color: [0.14, 0.16, 0.2],
  emissive: [0, 0, 0],
  emissiveIntensity: 0,
  metallic: 0.82,
  roughness: 0.34,
});

const BRUSHED_STEEL_MAT = (): MaterialSpec => ({
  color: [0.42, 0.45, 0.51],
  emissive: [0, 0, 0],
  emissiveIntensity: 0,
  metallic: 0.86,
  roughness: 0.26,
});

const BRASS_MAT = (): MaterialSpec => ({
  color: [0.78, 0.58, 0.24],
  emissive: [0, 0, 0],
  emissiveIntensity: 0,
  metallic: 0.9,
  roughness: 0.24,
});

const WIRE_RGB: Record<WireColor, readonly [number, number, number]> = {
  blue: [0.1, 0.45, 0.96],
  red: [0.92, 0.14, 0.18],
  white: [0.92, 0.93, 0.96],
  black: [0.1, 0.11, 0.14],
};

const KEYPAD_COLORS: Record<IdeButton, string> = {
  intellij: '#fe315d',
  datagrip: '#21d789',
  pycharm: '#21d789',
  webstorm: '#087cfa',
};

const KEYPAD_SHORT: Record<IdeButton, string> = {
  intellij: 'IJ',
  datagrip: 'DG',
  pycharm: 'PC',
  webstorm: 'WS',
};

function statusRgb(status: ModuleStatus): readonly [number, number, number] {
  if (status === 'solved') {
    return [0.13, 0.85, 0.54];
  }
  if (status === 'strike') {
    return [1.0, 0.14, 0.2];
  }
  return [1.0, 0.58, 0.1];
}

function statusHex(status: ModuleStatus): string {
  if (status === 'solved') {
    return '#21d789';
  }
  if (status === 'strike') {
    return '#ff2438';
  }
  return '#ff9419';
}

function drawModuleHeaderTexture(
  canvas: HTMLCanvasElement,
  label: string,
  status: ModuleStatus,
): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    return;
  }

  const w = 512;
  const h = 112;
  ctx.save();
  ctx.setTransform(canvas.width / w, 0, 0, canvas.height / h, 0, 0);

  ctx.fillStyle = '#0c0f15';
  ctx.fillRect(0, 0, w, h);

  const accent = statusHex(status);
  ctx.fillStyle = accent;
  ctx.fillRect(0, 0, w, 8);

  ctx.strokeStyle = status === 'solved' ? '#21d789' : status === 'strike' ? '#ff2438' : '#2c3344';
  ctx.lineWidth = 4;
  ctx.strokeRect(4, 10, w - 8, h - 14);

  ctx.font = '800 32px "JetBrains Mono", monospace';
  ctx.fillStyle = '#f3f5fa';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(label.toUpperCase().slice(0, 16), 22, 46);

  ctx.font = '800 22px "JetBrains Mono", monospace';
  ctx.fillStyle = accent;
  ctx.fillText(
    status === 'solved' ? 'SOLVED' : status === 'strike' ? 'STRIKE' : 'TAP TO DEFUSE',
    22,
    84,
  );

  ctx.restore();
}

function drawKeypadTile(
  canvas: HTMLCanvasElement,
  buttons: readonly IdeButton[],
  pressed: readonly IdeButton[],
  assets: ModuleLayerAssets,
): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    return;
  }

  const w = 512;
  const h = 512;
  ctx.save();
  ctx.setTransform(canvas.width / w, 0, 0, canvas.height / h, 0, 0);
  ctx.fillStyle = '#141720';
  ctx.fillRect(0, 0, w, h);

  const cellW = w / 2;
  const cellH = h / 2;

  buttons.slice(0, 4).forEach((btn, idx) => {
    const col = idx % 2;
    const row = Math.floor(idx / 2);
    const x = col * cellW;
    const y = row * cellH;
    const isPressed = pressed.includes(btn);

    ctx.fillStyle = isPressed ? '#132a20' : '#1b202d';
    ctx.fillRect(x + 10, y + 10, cellW - 20, cellH - 20);
    ctx.lineWidth = 6;
    ctx.strokeStyle = isPressed ? '#21d789' : KEYPAD_COLORS[btn];
    ctx.strokeRect(x + 12, y + 12, cellW - 24, cellH - 24);

    const img = assets.getProductImage(btn);
    if (img && img.complete && img.naturalWidth > 0) {
      const size = 126;
      ctx.drawImage(img, x + (cellW - size) / 2, y + (cellH - size) / 2 - 10, size, size);
    } else {
      ctx.fillStyle = '#f2f4f8';
      ctx.font = '900 72px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(KEYPAD_SHORT[btn], x + cellW / 2, y + cellH / 2 - 8);
    }

    ctx.fillStyle = isPressed ? '#21d789' : '#9aa4b8';
    ctx.font = '800 22px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    ctx.fillText(KEYPAD_SHORT[btn], x + cellW / 2, y + cellH - 22);
  });

  ctx.restore();
}

function drawFnScreen(
  canvas: HTMLCanvasElement,
  phase: number,
  status: ModuleStatus,
  publicState: unknown,
): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    return;
  }

  const w = 384;
  const h = 320;
  const state = readFunctionShooterState(publicState);
  ctx.save();
  ctx.setTransform(canvas.width / w, 0, 0, canvas.height / h, 0, 0);
  ctx.fillStyle = '#07090e';
  ctx.fillRect(0, 0, w, h);

  ctx.strokeStyle = '#1a2232';
  ctx.lineWidth = 2;
  for (let gx = 1; gx < 5; gx += 1) {
    const x = (gx / 5) * w;
    ctx.beginPath();
    ctx.moveTo(x, 46);
    ctx.lineTo(x, h - 40);
    ctx.stroke();
  }
  for (let gy = 1; gy < 4; gy += 1) {
    const y = 46 + (gy / 4) * (h - 86);
    ctx.beginPath();
    ctx.moveTo(18, y);
    ctx.lineTo(w - 18, y);
    ctx.stroke();
  }

  ctx.fillStyle = '#0f131d';
  ctx.fillRect(0, 0, w, 44);
  ctx.font = '700 18px "JetBrains Mono", monospace';
  ctx.fillStyle = '#9aa4b8';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(state ? `FN · ${state.type.toUpperCase()}` : 'FN · SHOOT', 16, 22);

  const plotTop = 50;
  const plotH = h - 98;
  const plotLeft = 20;
  const plotW = w - 40;

  ctx.save();
  ctx.beginPath();
  for (let i = 0; i <= 42; i += 1) {
    const t = i / 42;
    const xVal = t * 10;
    const yVal = 4.8 + Math.sin(xVal * 0.72 + phase * 1.4) * 2.6 + (t - 0.5) * 1.6;
    const px = plotLeft + t * plotW;
    const py = plotTop + (1 - Math.max(0.2, Math.min(9.8, yVal)) / 10) * plotH;
    if (i === 0) {
      ctx.moveTo(px, py);
    } else {
      ctx.lineTo(px, py);
    }
  }
  ctx.strokeStyle = status === 'solved' ? '#21d789' : '#ff9419';
  ctx.lineWidth = 5;
  ctx.lineCap = 'round';
  ctx.stroke();
  ctx.restore();

  const targetX = state?.targetX ?? 7;
  const targetY = state?.targetY ?? 6;
  const tx = plotLeft + (Math.max(0.5, Math.min(9.5, targetX)) / 10) * plotW;
  const ty = plotTop + (1 - Math.max(0.5, Math.min(9.5, targetY)) / 10) * plotH;

  ctx.fillStyle = '#087cfa';
  ctx.beginPath();
  ctx.arc(tx, ty, 12, 0, Math.PI * 2);
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = '#ffffff';
  ctx.stroke();

  ctx.fillStyle = '#0f131d';
  ctx.fillRect(0, h - 40, w, 40);
  ctx.font = '700 17px "JetBrains Mono", monospace';
  ctx.fillStyle = status === 'solved' ? '#21d789' : '#c8d1e2';
  ctx.textAlign = 'right';
  ctx.fillText(
    status === 'solved' ? 'TARGET HIT' : state ? `f(x) = ${FUNCTIONS[state.type].formula}` : 'f(x) = a·sin(bx)+c',
    w - 16,
    h - 20,
  );
  ctx.restore();
}

function drawIdeScreen(
  canvas: HTMLCanvasElement,
  phase: number,
  status: ModuleStatus,
  publicState: unknown,
): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    return;
  }

  const w = 384;
  const h = 300;
  const state = readIdeInspectionState(publicState);
  ctx.save();
  ctx.setTransform(canvas.width / w, 0, 0, canvas.height / h, 0, 0);
  ctx.fillStyle = '#11131a';
  ctx.fillRect(0, 0, w, h);

  ctx.fillStyle = '#191c26';
  ctx.fillRect(0, 0, w, 44);
  ctx.font = '700 18px "JetBrains Mono", monospace';
  ctx.fillStyle = '#9aa4b8';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(state ? `${state.language.toUpperCase()} · INSPECT` : 'IDE · INSPECT', 16, 22);

  const lines = state
    ? state.code.slice(0, 4)
    : ['fun defuse(w: Wire?) {', '  if (w.armed == true) {', '    cut(w) // NPE!', '  }'];
  const warnLine = state ? Math.min(state.line, lines.length - 1) : 2;

  ctx.font = '600 16px "JetBrains Mono", monospace';
  lines.forEach((lineText, index) => {
    const ly = 72 + index * 36;
    if (index === warnLine) {
      const pulse = 0.16 + 0.1 * Math.sin(phase * 4);
      ctx.fillStyle = status === 'solved' ? 'rgba(33, 215, 137, 0.16)' : `rgba(253, 182, 13, ${pulse})`;
      ctx.fillRect(10, ly - 15, w - 20, 32);
    }

    ctx.fillStyle = '#565c6b';
    ctx.textAlign = 'left';
    ctx.fillText(String(index + 1), 16, ly);

    ctx.fillStyle = index === warnLine && status === 'solved' ? '#21d789' : '#d2d6e0';
    ctx.fillText(lineText.slice(0, 26), 38, ly);
  });

  drawRoundRect(ctx, 18, h - 48, w - 36, 34, 6);
  ctx.fillStyle = status === 'solved' ? '#0f2d21' : '#262111';
  ctx.fill();
  ctx.strokeStyle = status === 'solved' ? '#21d789' : '#fdb60d';
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.font = '700 16px "JetBrains Mono", monospace';
  ctx.fillStyle = status === 'solved' ? '#5ef2b1' : '#ffd166';
  ctx.textAlign = 'center';
  ctx.fillText(status === 'solved' ? 'QUICK FIX APPLIED' : 'ALT+ENTER · QUICK FIX', w / 2, h - 31);
  ctx.restore();
}

function drawPoolFeltTexture(canvas: HTMLCanvasElement, status: ModuleStatus): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    return;
  }

  const w = 384;
  const h = 320;
  ctx.save();
  ctx.setTransform(canvas.width / w, 0, 0, canvas.height / h, 0, 0);
  ctx.fillStyle = '#0e483c';
  ctx.fillRect(0, 0, w, h);

  const radial = ctx.createRadialGradient(w / 2, h / 2, 16, w / 2, h / 2, w * 0.65);
  radial.addColorStop(0, 'rgba(33, 215, 137, 0.24)');
  radial.addColorStop(1, 'rgba(0, 0, 0, 0.35)');
  ctx.fillStyle = radial;
  ctx.fillRect(0, 0, w, h);

  ctx.strokeStyle = 'rgba(255, 255, 255, 0.18)';
  ctx.lineWidth = 3;
  ctx.strokeRect(18, 18, w - 36, h - 36);

  ctx.beginPath();
  ctx.moveTo(18, h * 0.72);
  ctx.lineTo(w - 18, h * 0.72);
  ctx.stroke();

  const pockets: readonly [number, number][] = [
    [18, 18],
    [w - 18, 18],
    [14, h / 2],
    [w - 14, h / 2],
    [18, h - 18],
    [w - 18, h - 18],
  ];
  ctx.fillStyle = '#050608';
  for (const [px, py] of pockets) {
    ctx.beginPath();
    ctx.arc(px, py, 14, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.font = '800 17px "JetBrains Mono", monospace';
  ctx.fillStyle = status === 'solved' ? '#21d789' : 'rgba(255, 255, 255, 0.55)';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'bottom';
  ctx.fillText(status === 'solved' ? 'BALL POTTED' : 'PRODUCT POOL', w / 2, h - 22);
  ctx.restore();
}

function drawHoldButtonPlaque(
  canvas: HTMLCanvasElement,
  status: ModuleStatus,
  publicState: unknown,
): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    return;
  }

  const state = readHoldButtonState(publicState);
  const w = 384;
  const h = 160;
  ctx.save();
  ctx.setTransform(canvas.width / w, 0, 0, canvas.height / h, 0, 0);
  ctx.fillStyle = '#11151f';
  ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = statusHex(status);
  ctx.lineWidth = 4;
  ctx.strokeRect(6, 6, w - 12, h - 12);

  ctx.font = '900 44px "JetBrains Mono", monospace';
  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText((state?.label ?? 'HOLD').toUpperCase(), w / 2, h * 0.45);

  ctx.font = '700 18px "JetBrains Mono", monospace';
  ctx.fillStyle = status === 'solved' ? '#21d789' : '#9aa4b8';
  ctx.fillText(status === 'solved' ? 'RELEASED ON TARGET' : 'PRESS & HOLD TO RELEASE', w / 2, h * 0.8);
  ctx.restore();
}

function drawLetterLockScreen(
  canvas: HTMLCanvasElement,
  status: ModuleStatus,
  publicState: unknown,
): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    return;
  }

  const state = readLetterLockState(publicState);
  const w = 512;
  const h = 280;
  ctx.save();
  ctx.setTransform(canvas.width / w, 0, 0, canvas.height / h, 0, 0);
  ctx.fillStyle = '#0c0f16';
  ctx.fillRect(0, 0, w, h);

  ctx.fillStyle = '#171c29';
  ctx.fillRect(0, 0, w, 54);
  ctx.font = '800 22px "JetBrains Mono", monospace';
  ctx.fillStyle = '#a4b0c6';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(state ? `QUESTION ${state.code}` : 'LETTER LOCK', 20, 27);

  const letters = state
    ? state.slots.map((slot, idx) => slot[state.start[idx] ?? 0] ?? '?')
    : ['C', 'O', 'D', 'E', 'X'];
  const count = letters.length;
  const cardW = Math.min(82, (w - 48 - (count - 1) * 12) / count);
  const totalW = count * cardW + (count - 1) * 12;
  const startX = (w - totalW) / 2;

  letters.forEach((letter, idx) => {
    const x = startX + idx * (cardW + 12);
    const y = 78;
    drawRoundRect(ctx, x, y, cardW, 130, 10);
    ctx.fillStyle = status === 'solved' ? '#123325' : '#1b2232';
    ctx.fill();
    ctx.lineWidth = 4;
    ctx.strokeStyle = status === 'solved' ? '#21d789' : '#4a5570';
    ctx.stroke();

    ctx.font = '900 62px "JetBrains Mono", monospace';
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(letter, x + cardW / 2, y + 68);
  });

  ctx.font = '800 20px "JetBrains Mono", monospace';
  ctx.fillStyle = statusHex(status);
  ctx.textAlign = 'center';
  ctx.fillText(status === 'solved' ? 'UNLOCKED' : 'DIAL WORD & SUBMIT', w / 2, h - 28);
  ctx.restore();
}

function drawCodeOutputScreen(
  canvas: HTMLCanvasElement,
  status: ModuleStatus,
  publicState: unknown,
): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    return;
  }

  const state = readCodeOutputState(publicState);
  const w = 512;
  const h = 340;
  ctx.save();
  ctx.setTransform(canvas.width / w, 0, 0, canvas.height / h, 0, 0);
  ctx.fillStyle = '#090b10';
  ctx.fillRect(0, 0, w, h);

  ctx.fillStyle = '#141926';
  ctx.fillRect(0, 0, w, 46);
  ctx.font = '800 20px "JetBrains Mono", monospace';
  ctx.fillStyle = '#8fa0bd';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(state ? `STDOUT // ${state.code}` : 'STDOUT // CODE', 18, 23);

  const lines = state ? state.lines.slice(0, 5) : ['let x = 2;', 'let y = x * 3;', 'print(y);'];
  ctx.font = '600 22px "JetBrains Mono", monospace';
  ctx.fillStyle = '#dbe4f5';
  lines.forEach((line, idx) => {
    ctx.fillText(line.slice(0, 32), 20, 82 + idx * 36);
  });

  drawRoundRect(ctx, 18, h - 58, w - 36, 40, 8);
  ctx.fillStyle = status === 'solved' ? '#102e22' : '#171c28';
  ctx.fill();
  ctx.strokeStyle = statusHex(status);
  ctx.lineWidth = 3;
  ctx.stroke();

  ctx.font = '800 20px "JetBrains Mono", monospace';
  ctx.fillStyle = statusHex(status);
  ctx.textAlign = 'center';
  ctx.fillText(status === 'solved' ? '> VERIFIED' : '> ENTER OUTPUT WORD', w / 2, h - 38);
  ctx.restore();
}

function drawTechQuestionsScreen(
  canvas: HTMLCanvasElement,
  status: ModuleStatus,
  publicState: unknown,
): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    return;
  }

  const state = readTechQuestionsView(publicState);
  const w = 512;
  const h = 280;
  ctx.save();
  ctx.setTransform(canvas.width / w, 0, 0, canvas.height / h, 0, 0);
  ctx.fillStyle = '#090c14';
  ctx.fillRect(0, 0, w, h);

  ctx.fillStyle = '#151b2b';
  ctx.fillRect(0, 0, w, 48);
  ctx.font = '800 20px "JetBrains Mono", monospace';
  ctx.fillStyle = '#9aa8c2';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  const progress = state
    ? `Q ${Math.min(state.currentIndex + 1, state.questionCount)}/${state.questionCount}`
    : 'TECH QUIZ';
  ctx.fillText(progress, 18, 24);

  ctx.font = '700 22px "JetBrains Mono", monospace';
  ctx.fillStyle = '#edf2fc';
  ctx.textAlign = 'center';
  ctx.fillText(
    status === 'solved'
      ? 'ALL QUESTIONS CLEARED'
      : state?.question?.category.toUpperCase() ?? 'SHORTCUTS & TRIVIA',
    w / 2,
    130,
  );

  ctx.font = '700 18px "JetBrains Mono", monospace';
  ctx.fillStyle = statusHex(status);
  ctx.fillText(status === 'solved' ? 'PASSED' : 'SELECT OPTION A / B / C / D', w / 2, 200);
  ctx.restore();
}

function drawWhackScreen(
  canvas: HTMLCanvasElement,
  status: ModuleStatus,
  publicState: unknown,
): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    return;
  }

  const state = readWhackState(publicState);
  const w = 384;
  const h = 96;
  ctx.save();
  ctx.setTransform(canvas.width / w, 0, 0, canvas.height / h, 0, 0);
  ctx.fillStyle = '#11141c';
  ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = statusHex(status);
  ctx.lineWidth = 3;
  ctx.strokeRect(4, 4, w - 8, h - 8);

  ctx.font = '800 22px "JetBrains Mono", monospace';
  ctx.fillStyle = '#e8ecf6';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText('CHECK TOP STICKER', 18, h / 2);

  ctx.textAlign = 'right';
  ctx.fillStyle = statusHex(status);
  ctx.fillText(state ? `${state.hits}/3` : '0/3', w - 18, h / 2);
  ctx.restore();
}

function drawGenericModuleScreen(
  canvas: HTMLCanvasElement,
  label: string,
  status: ModuleStatus,
): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    return;
  }

  const w = 384;
  const h = 256;
  ctx.save();
  ctx.setTransform(canvas.width / w, 0, 0, canvas.height / h, 0, 0);
  ctx.fillStyle = '#0c0f16';
  ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = statusHex(status);
  ctx.lineWidth = 4;
  ctx.strokeRect(8, 8, w - 16, h - 16);

  ctx.font = '800 26px "JetBrains Mono", monospace';
  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label.toUpperCase(), w / 2, h * 0.44);

  ctx.font = '700 20px "JetBrains Mono", monospace';
  ctx.fillStyle = statusHex(status);
  ctx.fillText(status === 'solved' ? 'SOLVED' : 'TAP TO OPEN', w / 2, h * 0.68);
  ctx.restore();
}

export function buildModuleLayer(
  mount: BombModuleLayerMount,
  moduleId: string,
  label: string,
  initialStatus: ModuleStatus,
  initialPublicState: unknown,
  assets: ModuleLayerAssets,
): BuiltModuleLayer {
  const items: ModuleLayerDrawItem[] = [];
  const { width, height, transform } = mount;

  const pushLocal = (
    mesh: MeshData,
    localMatrix: Float32Array,
    material: (ctx: ModuleLayerFrameContext) => MaterialSpec,
  ) => {
    items.push({
      mesh,
      localMatrix: mat4Multiply(transform, localMatrix),
      material,
    });
  };

  const housingMesh = createRoundedBox(width, height, 0.08, 0.024, 2);
  const boltMesh = createCylinder(0.024, 0.024, 0.032, 10);
  const headerScreenMesh = createPlane(width - 0.14, 0.17);
  const statusCollarMesh = createCylinder(0.04, 0.044, 0.028, 14);
  const statusDomeMesh = createSphere(0.032, 14, 10);
  const trimBarMesh = createRoundedBox(width - 0.1, 0.028, 0.024, 0.008, 1);

  const headerTarget = assets.createCanvasTexture(512, 112);

  pushLocal(housingMesh, composeTransform([0, 0, 0.04]), DARK_METAL_MAT);

  const bx = width / 2 - 0.055;
  const by = height / 2 - 0.055;
  for (const [x, y] of [[-bx, by], [bx, by], [-bx, -by], [bx, -by]] as const) {
    pushLocal(boltMesh, composeTransform([x, y, 0.082], [Math.PI / 2, 0, 0]), BRUSHED_STEEL_MAT);
  }

  const headerY = height / 2 - 0.15;
  pushLocal(
    headerScreenMesh,
    composeTransform([-0.03, headerY, 0.083]),
    () => ({
      color: [1, 1, 1],
      emissive: [1, 1, 1],
      emissiveIntensity: 0.45,
      metallic: 0.05,
      roughness: 0.25,
      texture: headerTarget.texture,
    }),
  );

  const ledX = width / 2 - 0.09;
  pushLocal(
    statusCollarMesh,
    composeTransform([ledX, headerY, 0.084], [Math.PI / 2, 0, 0]),
    BRUSHED_STEEL_MAT,
  );
  pushLocal(
    statusDomeMesh,
    composeTransform([ledX, headerY, 0.096]),
    (ctx) => {
      const rgb = statusRgb(ctx.status);
      const pulse = ctx.status === 'solved' ? 1 : 0.65 + 0.35 * Math.sin(ctx.timeSec * 4.5);
      return {
        color: rgb,
        emissive: rgb,
        emissiveIntensity: (ctx.status === 'solved' ? 1.1 : 0.85) * pulse,
        metallic: 0.1,
        roughness: 0.15,
      };
    },
  );

  pushLocal(
    trimBarMesh,
    composeTransform([0, -height / 2 + 0.06, 0.083]),
    (ctx) => {
      const rgb = statusRgb(ctx.status);
      return {
        color: rgb,
        emissive: rgb,
        emissiveIntensity: ctx.status === 'solved' ? 0.85 : 0.25,
        metallic: 0.12,
        roughness: 0.25,
      };
    },
  );

  const syncHooks: Array<(status: ModuleStatus, publicState: unknown, mode: GameBombMode) => void> = [
    (status) => {
      drawModuleHeaderTexture(headerTarget.canvas, label, status);
      headerTarget.upload();
    },
  ];
  const tickHooks: Array<(timeSec: number, status: ModuleStatus, publicState: unknown, mode: GameBombMode) => void> = [];

  const bodyCenterY = -0.11;
  const bodyW = width - 0.14;
  const bodyH = height - 0.4;

  if (moduleId === 'wires') {
    const railMesh = createRoundedBox(0.08, bodyH * 0.9, 0.04, 0.015, 2);
    const ferruleMesh = createCylinder(0.028, 0.032, 0.045, 12);
    const railX = bodyW / 2 - 0.05;
    pushLocal(railMesh, composeTransform([-railX, bodyCenterY, 0.095]), BRUSHED_STEEL_MAT);
    pushLocal(railMesh, composeTransform([railX, bodyCenterY, 0.095]), BRUSHED_STEEL_MAT);

    const state = readWiresState(initialPublicState);
    const wires: readonly WireColor[] = state?.wires ?? ['red', 'blue', 'white', 'black'];

    wires.forEach((wireColor, idx) => {
      const wy = bodyCenterY + bodyH * 0.3 - idx * (bodyH * 0.2);
      pushLocal(ferruleMesh, composeTransform([-railX + 0.02, wy, 0.105], [0, 0, Math.PI / 2]), BRASS_MAT);
      pushLocal(ferruleMesh, composeTransform([railX - 0.02, wy, 0.105], [0, 0, Math.PI / 2]), BRASS_MAT);

      const archZ = 0.16 + (idx % 2) * 0.035;
      const wholePts = sampleCubicBezier(
        vec3(-railX + 0.03, wy, 0.105),
        vec3(-railX * 0.35, wy + 0.035, archZ),
        vec3(railX * 0.35, wy - 0.035, archZ),
        vec3(railX - 0.03, wy, 0.105),
        22,
      );
      const leftStubPts = sampleCubicBezier(
        vec3(-railX + 0.03, wy, 0.105),
        vec3(-railX * 0.65, wy + 0.02, 0.13),
        vec3(-railX * 0.35, wy + 0.05, 0.15),
        vec3(-0.07, wy + 0.06, 0.14),
        12,
      );
      const rightStubPts = sampleCubicBezier(
        vec3(0.07, wy - 0.06, 0.14),
        vec3(railX * 0.35, wy - 0.05, 0.15),
        vec3(railX * 0.65, wy - 0.02, 0.13),
        vec3(railX - 0.03, wy, 0.105),
        12,
      );

      const wholeMesh = createTube(wholePts, 0.024, 10);
      const leftStubMesh = createTube(leftStubPts, 0.024, 10);
      const rightStubMesh = createTube(rightStubPts, 0.024, 10);
      const rgb = WIRE_RGB[wireColor];

      const isCut = (ctx: ModuleLayerFrameContext) => {
        const s = readWiresState(ctx.publicState);
        return s ? s.cut.includes(wireColor) : false;
      };

      pushLocal(wholeMesh, composeTransform([0, 0, 0]), (ctx) => ({
        color: isCut(ctx) ? [0.14, 0.16, 0.2] : rgb,
        emissive: rgb,
        emissiveIntensity: isCut(ctx) ? 0 : 0.03,
        metallic: 0.12,
        roughness: isCut(ctx) ? 0.9 : 0.32,
      }));
      pushLocal(leftStubMesh, composeTransform([0, 0, 0]), (ctx) => ({
        color: rgb,
        emissive: rgb,
        emissiveIntensity: isCut(ctx) ? 0.06 : 0,
        metallic: 0.12,
        roughness: 0.32,
      }));
      pushLocal(rightStubMesh, composeTransform([0, 0, 0]), (ctx) => ({
        color: rgb,
        emissive: rgb,
        emissiveIntensity: isCut(ctx) ? 0.06 : 0,
        metallic: 0.12,
        roughness: 0.32,
      }));
    });
  } else if (moduleId === 'ide-keypad') {
    const keypadTarget = assets.createCanvasTexture(512, 512);
    const keySize = Math.min(bodyW, bodyH) * 0.42;
    const keyCapMesh = createRoundedBox(keySize, keySize, 0.05, 0.016, 2);
    const ledSmallMesh = createSphere(0.022, 10, 8);
    const gapX = keySize * 0.62;
    const gapY = keySize * 0.62;

    for (let row = 0; row < 2; row += 1) {
      for (let col = 0; col < 2; col += 1) {
        const idx = row * 2 + col;
        const kx = (col === 0 ? -1 : 1) * gapX;
        const ky = bodyCenterY + (row === 0 ? 1 : -1) * gapY;
        const u0 = col / 2;
        const u1 = (col + 1) / 2;
        const v1 = 1 - row / 2;
        const v0 = 1 - (row + 1) / 2;
        const faceMesh = createPlaneUv(keySize * 0.86, keySize * 0.86, u0, v0, u1, v1);

        pushLocal(keyCapMesh, composeTransform([kx, ky, 0.098]), DARK_METAL_MAT);
        pushLocal(faceMesh, composeTransform([kx, ky, 0.125]), () => ({
          color: [1, 1, 1],
          emissive: [1, 1, 1],
          emissiveIntensity: 0.3,
          metallic: 0.06,
          roughness: 0.35,
          texture: keypadTarget.texture,
        }));
        pushLocal(ledSmallMesh, composeTransform([kx + keySize * 0.36, ky + keySize * 0.36, 0.125]), (ctx) => {
          const s = readIdeKeypadState(ctx.publicState);
          const btn = s?.buttons[idx];
          const lit = s ? (btn !== undefined && s.pressed.includes(btn)) || s.solved : false;
          return {
            color: lit ? [0.13, 0.85, 0.54] : [0.22, 0.24, 0.3],
            emissive: lit ? [0.13, 0.85, 0.54] : [0, 0, 0],
            emissiveIntensity: lit ? 1.1 : 0,
            metallic: 0.1,
            roughness: 0.2,
          };
        });
      }
    }

    syncHooks.push((_status, publicState) => {
      const s = readIdeKeypadState(publicState);
      const buttons = s?.buttons ?? ['intellij', 'datagrip', 'pycharm', 'webstorm'];
      const pressed = s?.pressed ?? [];
      drawKeypadTile(keypadTarget.canvas, buttons, pressed, assets);
      keypadTarget.upload();
    });
  } else if (moduleId === 'function-shooter') {
    const fnTarget = assets.createCanvasTexture(768, 640);
    const bezelMesh = createRoundedBox(bodyW * 0.94, bodyH * 0.62, 0.045, 0.018, 2);
    const screenMesh = createPlane(bodyW * 0.84, bodyH * 0.54);
    const knobMesh = createCylinder(0.048, 0.054, 0.07, 16);
    const fireMesh = createCylinder(0.056, 0.062, 0.06, 16);

    const screenY = bodyCenterY + bodyH * 0.14;
    const ctrlY = bodyCenterY - bodyH * 0.32;

    pushLocal(bezelMesh, composeTransform([0, screenY, 0.09]), BRUSHED_STEEL_MAT);
    pushLocal(screenMesh, composeTransform([0, screenY, 0.116]), () => ({
      color: [1, 1, 1],
      emissive: [1, 1, 1],
      emissiveIntensity: 0.58,
      metallic: 0.05,
      roughness: 0.22,
      texture: fnTarget.texture,
    }));
    pushLocal(knobMesh, composeTransform([-bodyW * 0.28, ctrlY, 0.105], [Math.PI / 2, 0, 0]), BRUSHED_STEEL_MAT);
    pushLocal(knobMesh, composeTransform([0, ctrlY, 0.105], [Math.PI / 2, 0, 0]), BRUSHED_STEEL_MAT);
    pushLocal(fireMesh, composeTransform([bodyW * 0.28, ctrlY, 0.105], [Math.PI / 2, 0, 0]), () => ({
      color: [0.98, 0.32, 0.08],
      emissive: [0.98, 0.26, 0.04],
      emissiveIntensity: 0.2,
      metallic: 0.15,
      roughness: 0.3,
    }));

    tickHooks.push((timeSec, status, publicState) => {
      drawFnScreen(fnTarget.canvas, timeSec, status, publicState);
      fnTarget.upload();
    });
  } else if (moduleId === 'ide-inspection') {
    const ideTarget = assets.createCanvasTexture(768, 600);
    const bezelMesh = createRoundedBox(bodyW * 0.94, bodyH * 0.56, 0.045, 0.018, 2);
    const screenMesh = createPlane(bodyW * 0.86, bodyH * 0.48);
    const toggleBaseMesh = createCylinder(0.032, 0.036, 0.04, 12);
    const toggleLeverMesh = createCylinder(0.013, 0.018, 0.13, 10);
    const fixBtnMesh = createCylinder(0.056, 0.062, 0.06, 16);

    const screenY = bodyCenterY + bodyH * 0.16;
    const ctrlY = bodyCenterY - bodyH * 0.28;

    pushLocal(bezelMesh, composeTransform([0, screenY, 0.09]), BRUSHED_STEEL_MAT);
    pushLocal(screenMesh, composeTransform([0, screenY, 0.116]), () => ({
      color: [1, 1, 1],
      emissive: [1, 1, 1],
      emissiveIntensity: 0.55,
      metallic: 0.05,
      roughness: 0.22,
      texture: ideTarget.texture,
    }));

    [-bodyW * 0.3, -bodyW * 0.1, bodyW * 0.1].forEach((tx, idx) => {
      pushLocal(toggleBaseMesh, composeTransform([tx, ctrlY, 0.095], [Math.PI / 2, 0, 0]), BRUSHED_STEEL_MAT);
      pushLocal(
        toggleLeverMesh,
        composeTransform([tx, ctrlY + (idx === 1 ? 0.025 : -0.025), 0.135], [Math.PI / 2 + (idx === 1 ? -0.32 : 0.32), 0, 0]),
        BRUSHED_STEEL_MAT,
      );
    });
    pushLocal(fixBtnMesh, composeTransform([bodyW * 0.32, ctrlY, 0.105], [Math.PI / 2, 0, 0]), () => ({
      color: [0.98, 0.72, 0.08],
      emissive: [0.98, 0.72, 0.08],
      emissiveIntensity: 0.18,
      metallic: 0.15,
      roughness: 0.25,
    }));

    tickHooks.push((timeSec, status, publicState) => {
      drawIdeScreen(ideTarget.canvas, timeSec, status, publicState);
      ideTarget.upload();
    });
  } else if (moduleId === 'product-pool') {
    const poolTarget = assets.createCanvasTexture(768, 640);
    const frameMesh = createRoundedBox(bodyW * 0.94, bodyH * 0.9, 0.05, 0.02, 2);
    const feltMesh = createPlane(bodyW * 0.84, bodyH * 0.8);
    const ballMesh = createSphere(0.046, 14, 10);

    pushLocal(frameMesh, composeTransform([0, bodyCenterY, 0.09]), DARK_METAL_MAT);
    pushLocal(feltMesh, composeTransform([0, bodyCenterY, 0.118]), () => ({
      color: [1, 1, 1],
      emissive: [0.22, 0.4, 0.32],
      emissiveIntensity: 0.08,
      metallic: 0.04,
      roughness: 0.7,
      texture: poolTarget.texture,
    }));

    const state = readPoolState(initialPublicState);
    const ballPalette: readonly (readonly [number, number, number])[] = [
      [0.96, 0.96, 0.98],
      [1.0, 0.56, 0.1],
      [0.06, 0.5, 1.0],
      [0.9, 0.08, 0.95],
      [0.14, 0.85, 0.54],
      [0.95, 0.18, 0.22],
    ];
    const ballCoords: readonly { readonly x: number; readonly y: number; readonly rgb: readonly [number, number, number] }[] = state
      ? state.balls.slice(0, 6).map((ball, i) => ({
          x: ((ball.x / TABLE_WIDTH) - 0.5) * bodyW * 0.68,
          y: bodyCenterY + (0.5 - (ball.y / TABLE_HEIGHT)) * bodyH * 0.68,
          rgb: ball.id === 'JB' ? [0.96, 0.96, 0.98] : ballPalette[(i % (ballPalette.length - 1)) + 1]!,
        }))
      : [
          { x: 0, y: bodyCenterY - bodyH * 0.22, rgb: [0.96, 0.96, 0.98] },
          { x: -0.1, y: bodyCenterY + bodyH * 0.12, rgb: [1.0, 0.56, 0.1] },
          { x: 0.1, y: bodyCenterY + bodyH * 0.12, rgb: [0.06, 0.5, 1.0] },
          { x: 0, y: bodyCenterY + bodyH * 0.24, rgb: [0.9, 0.08, 0.95] },
          { x: 0, y: bodyCenterY + bodyH * 0.02, rgb: [0.14, 0.85, 0.54] },
        ];

    for (const ball of ballCoords) {
      pushLocal(ballMesh, composeTransform([ball.x, ball.y, 0.15]), () => ({
        color: ball.rgb,
        emissive: ball.rgb,
        emissiveIntensity: 0.04,
        metallic: 0.15,
        roughness: 0.15,
      }));
    }

    syncHooks.push((status) => {
      drawPoolFeltTexture(poolTarget.canvas, status);
      poolTarget.upload();
    });
  } else if (moduleId === 'hold-button') {
    const plaqueTarget = assets.createCanvasTexture(768, 320);
    const btnCollarMesh = createCylinder(0.22, 0.24, 0.045, 24);
    const btnDomeMesh = createCylinder(0.18, 0.195, 0.07, 24);
    const plaqueMesh = createPlane(bodyW * 0.86, 0.22);
    const stripMesh = createRoundedBox(0.07, bodyH * 0.52, 0.04, 0.015, 2);

    const btnY = bodyCenterY + 0.08;
    pushLocal(btnCollarMesh, composeTransform([-0.08, btnY, 0.098], [Math.PI / 2, 0, 0]), BRUSHED_STEEL_MAT);
    pushLocal(btnDomeMesh, composeTransform([-0.08, btnY, 0.125], [Math.PI / 2, 0, 0]), (ctx) => ({
      color: ctx.status === 'solved' ? [0.13, 0.85, 0.54] : [0.92, 0.16, 0.22],
      emissive: ctx.status === 'solved' ? [0.13, 0.85, 0.54] : [0.92, 0.12, 0.18],
      emissiveIntensity: 0.22,
      metallic: 0.14,
      roughness: 0.24,
    }));
    pushLocal(stripMesh, composeTransform([bodyW * 0.34, btnY, 0.105]), (ctx) => {
      const pulse = 0.65 + 0.35 * Math.sin(ctx.timeSec * 3.5);
      const rgb: readonly [number, number, number] =
        ctx.status === 'solved' ? [0.13, 0.85, 0.54] : [0.06, 0.52, 1.0];
      return {
        color: rgb,
        emissive: rgb,
        emissiveIntensity: 0.85 * pulse,
        metallic: 0.1,
        roughness: 0.18,
      };
    });
    pushLocal(plaqueMesh, composeTransform([0, bodyCenterY - bodyH * 0.34, 0.088]), () => ({
      color: [1, 1, 1],
      emissive: [1, 1, 1],
      emissiveIntensity: 0.42,
      metallic: 0.05,
      roughness: 0.25,
      texture: plaqueTarget.texture,
    }));

    syncHooks.push((status, publicState) => {
      drawHoldButtonPlaque(plaqueTarget.canvas, status, publicState);
      plaqueTarget.upload();
    });
  } else if (moduleId === 'letter-lock') {
    const lockTarget = assets.createCanvasTexture(768, 420);
    const frameMesh = createRoundedBox(bodyW * 0.94, bodyH * 0.62, 0.045, 0.018, 2);
    const screenMesh = createPlane(bodyW * 0.86, bodyH * 0.52);
    const submitBarMesh = createRoundedBox(bodyW * 0.72, 0.14, 0.05, 0.018, 2);

    const screenY = bodyCenterY + bodyH * 0.12;
    pushLocal(frameMesh, composeTransform([0, screenY, 0.09]), DARK_METAL_MAT);
    pushLocal(screenMesh, composeTransform([0, screenY, 0.116]), () => ({
      color: [1, 1, 1],
      emissive: [1, 1, 1],
      emissiveIntensity: 0.48,
      metallic: 0.05,
      roughness: 0.24,
      texture: lockTarget.texture,
    }));

    const state = readLetterLockState(initialPublicState);
    const drumCount = state?.slots.length ?? 5;
    const drumW = Math.min(0.11, (bodyW * 0.76) / drumCount);
    const drumMesh = createCylinder(drumW * 0.45, drumW * 0.45, 0.06, 12);
    for (let i = 0; i < drumCount; i += 1) {
      const dx = ((i - (drumCount - 1) / 2) * (bodyW * 0.78)) / drumCount;
      pushLocal(drumMesh, composeTransform([dx, screenY - bodyH * 0.22, 0.118], [0, 0, Math.PI / 2]), BRUSHED_STEEL_MAT);
    }

    pushLocal(submitBarMesh, composeTransform([0, bodyCenterY - bodyH * 0.34, 0.105]), (ctx) => ({
      color: ctx.status === 'solved' ? [0.13, 0.85, 0.54] : [0.98, 0.52, 0.12],
      emissive: ctx.status === 'solved' ? [0.13, 0.85, 0.54] : [0.98, 0.48, 0.1],
      emissiveIntensity: 0.18,
      metallic: 0.12,
      roughness: 0.3,
    }));

    syncHooks.push((status, publicState) => {
      drawLetterLockScreen(lockTarget.canvas, status, publicState);
      lockTarget.upload();
    });
  } else if (moduleId === 'code-output') {
    const codeTarget = assets.createCanvasTexture(768, 510);
    const bezelMesh = createRoundedBox(bodyW * 0.94, bodyH * 0.6, 0.045, 0.018, 2);
    const screenMesh = createPlane(bodyW * 0.86, bodyH * 0.52);
    const keyMesh = createRoundedBox(bodyW * 0.19, 0.13, 0.045, 0.014, 2);

    const screenY = bodyCenterY + bodyH * 0.14;
    const keyY = bodyCenterY - bodyH * 0.31;

    pushLocal(bezelMesh, composeTransform([0, screenY, 0.09]), DARK_METAL_MAT);
    pushLocal(screenMesh, composeTransform([0, screenY, 0.116]), () => ({
      color: [1, 1, 1],
      emissive: [1, 1, 1],
      emissiveIntensity: 0.52,
      metallic: 0.05,
      roughness: 0.22,
      texture: codeTarget.texture,
    }));

    for (let i = 0; i < 4; i += 1) {
      const kx = (i - 1.5) * (bodyW * 0.23);
      pushLocal(keyMesh, composeTransform([kx, keyY, 0.098]), i === 3 ? () => ({
        color: [0.96, 0.52, 0.12],
        emissive: [0.96, 0.48, 0.1],
        emissiveIntensity: 0.12,
        metallic: 0.1,
        roughness: 0.35,
      }) : BRUSHED_STEEL_MAT);
    }

    syncHooks.push((status, publicState) => {
      drawCodeOutputScreen(codeTarget.canvas, status, publicState);
      codeTarget.upload();
    });
  } else if (moduleId === 'tech-questions') {
    const techTarget = assets.createCanvasTexture(768, 420);
    const bezelMesh = createRoundedBox(bodyW * 0.94, bodyH * 0.54, 0.045, 0.018, 2);
    const screenMesh = createPlane(bodyW * 0.86, bodyH * 0.46);
    const padMesh = createRoundedBox(bodyW * 0.41, 0.12, 0.045, 0.014, 2);
    const progLedMesh = createSphere(0.026, 12, 8);

    const screenY = bodyCenterY + bodyH * 0.14;
    pushLocal(bezelMesh, composeTransform([0, screenY, 0.09]), DARK_METAL_MAT);
    pushLocal(screenMesh, composeTransform([0, screenY, 0.116]), () => ({
      color: [1, 1, 1],
      emissive: [1, 1, 1],
      emissiveIntensity: 0.5,
      metallic: 0.05,
      roughness: 0.22,
      texture: techTarget.texture,
    }));

    for (let i = 0; i < 3; i += 1) {
      const lx = (i - 1) * 0.12;
      pushLocal(progLedMesh, composeTransform([lx, screenY + bodyH * 0.29, 0.112]), (ctx) => {
        const s = readTechQuestionsView(ctx.publicState);
        const lit = s ? s.solved || i < s.currentIndex : false;
        return {
          color: lit ? [0.13, 0.85, 0.54] : [0.2, 0.22, 0.28],
          emissive: lit ? [0.13, 0.85, 0.54] : [0, 0, 0],
          emissiveIntensity: lit ? 1.1 : 0,
          metallic: 0.1,
          roughness: 0.2,
        };
      });
    }

    for (let row = 0; row < 2; row += 1) {
      for (let col = 0; col < 2; col += 1) {
        const px = (col === 0 ? -1 : 1) * (bodyW * 0.23);
        const py = bodyCenterY - bodyH * 0.24 - row * 0.15;
        pushLocal(padMesh, composeTransform([px, py, 0.098]), BRUSHED_STEEL_MAT);
      }
    }

    syncHooks.push((status, publicState) => {
      drawTechQuestionsScreen(techTarget.canvas, status, publicState);
      techTarget.upload();
    });
  } else if (moduleId === 'whack-an-ide') {
    const whackTarget = assets.createCanvasTexture(768, 192);
    const headerBarMesh = createPlane(bodyW * 0.88, 0.18);
    const holeRingMesh = createCylinder(0.088, 0.096, 0.035, 18);
    const moleCapMesh = createCylinder(0.064, 0.068, 0.05, 16);

    pushLocal(headerBarMesh, composeTransform([0, bodyCenterY + bodyH * 0.36, 0.088]), () => ({
      color: [1, 1, 1],
      emissive: [1, 1, 1],
      emissiveIntensity: 0.42,
      metallic: 0.05,
      roughness: 0.25,
      texture: whackTarget.texture,
    }));

    const stepX = bodyW * 0.29;
    const stepY = bodyH * 0.23;
    for (let r = 0; r < 3; r += 1) {
      for (let c = 0; c < 3; c += 1) {
        const hx = (c - 1) * stepX;
        const hy = bodyCenterY + 0.06 - r * stepY;
        const idx = r * 3 + c;
        pushLocal(holeRingMesh, composeTransform([hx, hy, 0.092], [Math.PI / 2, 0, 0]), DARK_METAL_MAT);
        pushLocal(moleCapMesh, composeTransform([hx, hy, 0.108], [Math.PI / 2, 0, 0]), (ctx) => {
          const activeMole = Math.floor(ctx.timeSec * 1.8) % 9 === idx;
          const solved = ctx.status === 'solved';
          return {
            color: solved ? [0.13, 0.85, 0.54] : activeMole ? [0.98, 0.56, 0.12] : [0.18, 0.2, 0.26],
            emissive: solved ? [0.13, 0.85, 0.54] : activeMole ? [0.98, 0.48, 0.08] : [0, 0, 0],
            emissiveIntensity: solved ? 0.55 : activeMole ? 0.85 : 0,
            metallic: 0.18,
            roughness: 0.3,
          };
        });
      }
    }

    syncHooks.push((status, publicState) => {
      drawWhackScreen(whackTarget.canvas, status, publicState);
      whackTarget.upload();
    });
  } else {
    const genericTarget = assets.createCanvasTexture(768, 512);
    const screenMesh = createPlane(bodyW * 0.84, bodyH * 0.58);
    const btnMesh = createCylinder(0.08, 0.088, 0.06, 18);
    pushLocal(screenMesh, composeTransform([0, bodyCenterY + 0.12, 0.088]), () => ({
      color: [1, 1, 1],
      emissive: [1, 1, 1],
      emissiveIntensity: 0.45,
      metallic: 0.05,
      roughness: 0.25,
      texture: genericTarget.texture,
    }));
    pushLocal(btnMesh, composeTransform([0, bodyCenterY - bodyH * 0.3, 0.105], [Math.PI / 2, 0, 0]), () => ({
      color: [0.98, 0.52, 0.12],
      emissive: [0.98, 0.48, 0.1],
      emissiveIntensity: 0.18,
      metallic: 0.15,
      roughness: 0.3,
    }));

    syncHooks.push((status) => {
      drawGenericModuleScreen(genericTarget.canvas, label, status);
      genericTarget.upload();
    });
  }

  return {
    face: mount.face,
    moduleId,
    label,
    items,
    syncState(status, publicState, mode) {
      for (const hook of syncHooks) {
        hook(status, publicState, mode);
      }
    },
    syncTick(timeSec, status, publicState, mode) {
      for (const hook of tickHooks) {
        hook(timeSec, status, publicState, mode);
      }
    },
  };
}

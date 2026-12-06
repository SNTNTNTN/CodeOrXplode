import { PRODUCT_NAMES, type Product } from '../../../../../packages/game-engine/modules/whack-an-ide/rules.js';
import type { ModuleStatus } from '../scene-layout.js';
import type { ModuleFaceSlot } from './bomb-math.js';

export type GameBombMode = 'idle' | 'playing' | 'caution' | 'critical' | 'solved' | 'failed';

export interface GameTimerTextureState {
  readonly mode: GameBombMode;
  readonly timerText: string;
  readonly strikes: number;
  readonly maxStrikes: number;
  readonly solvedModules: number;
  readonly totalModules: number;
}

export interface ModuleStatusSlotSummary {
  readonly face: ModuleFaceSlot;
  readonly label: string;
  readonly status: ModuleStatus;
}

const MODE_COLORS: Record<GameBombMode, { primary: string; glow: string; badge: string }> = {
  idle: { primary: '#56b4ff', glow: 'rgba(8, 124, 250, 0.72)', badge: 'ARMED // READY' },
  playing: { primary: '#ff9419', glow: 'rgba(255, 148, 25, 0.75)', badge: 'ACTIVE // DEFUSE' },
  caution: { primary: '#ff9419', glow: 'rgba(255, 148, 25, 0.85)', badge: 'CAUTION // TIME' },
  critical: { primary: '#ff2438', glow: 'rgba(255, 2, 29, 0.92)', badge: 'CRITICAL // ALERT' },
  solved: { primary: '#21d789', glow: 'rgba(33, 215, 137, 0.8)', badge: 'SAFE // DEFUSED' },
  failed: { primary: '#ff2438', glow: 'rgba(255, 2, 29, 0.9)', badge: 'DETONATED // FAIL' },
};

const FACE_SHORT_LABEL: Record<ModuleFaceSlot, string> = {
  left: 'LEFT',
  back: 'BACK',
  right: 'RIGHT',
};

export function drawRoundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

export function drawGameTimerScreen(
  canvas: HTMLCanvasElement,
  state: GameTimerTextureState,
): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    return;
  }

  const w = 512;
  const h = 224;
  const palette = MODE_COLORS[state.mode];

  ctx.save();
  ctx.setTransform(canvas.width / w, 0, 0, canvas.height / h, 0, 0);
  ctx.clearRect(0, 0, w, h);

  const bg = ctx.createLinearGradient(0, 0, 0, h);
  bg.addColorStop(0, '#07080b');
  bg.addColorStop(1, '#030406');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  const spectrum = ctx.createLinearGradient(0, 0, w, 0);
  spectrum.addColorStop(0, '#e600ff');
  spectrum.addColorStop(0.5, '#ff021d');
  spectrum.addColorStop(1, '#ff9419');
  ctx.fillStyle = spectrum;
  ctx.fillRect(0, 0, w, 7);

  ctx.fillStyle = 'rgba(255, 255, 255, 0.025)';
  for (let y = 12; y < h; y += 6) {
    ctx.fillRect(0, y, w, 1);
  }

  ctx.strokeStyle = '#252833';
  ctx.lineWidth = 4;
  ctx.strokeRect(6, 12, w - 12, h - 18);

  ctx.font = '800 24px "JetBrains Mono", monospace';
  ctx.fillStyle = '#a4aab8';
  ctx.textBaseline = 'top';
  ctx.textAlign = 'left';
  ctx.fillText(palette.badge, 24, 22);

  const maxStrikes = Math.max(1, state.maxStrikes);
  for (let i = 0; i < maxStrikes; i += 1) {
    const cx = w - 34 - (maxStrikes - 1 - i) * 32;
    const cy = 34;
    const isHit = i < state.strikes;

    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, 10, 0, Math.PI * 2);
    if (isHit) {
      ctx.shadowColor = '#ff021d';
      ctx.shadowBlur = 8;
      ctx.fillStyle = '#ff2438';
    } else {
      ctx.fillStyle = '#1b1d26';
    }
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = isHit ? '#ff8a96' : '#353949';
    ctx.stroke();
    ctx.restore();
  }

  ctx.save();
  ctx.font = '800 120px "JetBrains Mono", monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = 'rgba(255, 255, 255, 0.04)';
  ctx.fillText('88:88', w / 2, h * 0.54);

  const digits = state.mode === 'solved' ? palette : MODE_COLORS.critical;
  ctx.shadowColor = digits.glow;
  ctx.shadowBlur = 6;
  ctx.fillStyle = digits.primary;
  ctx.fillText(state.timerText, w / 2, h * 0.54);
  ctx.shadowBlur = 0;
  ctx.fillText(state.timerText, w / 2, h * 0.54);
  ctx.restore();

  const totalModules = Math.max(1, state.totalModules);
  const barGap = 10;
  const barLeft = 24;
  const barWidth = w - 48;
  const segmentW = (barWidth - barGap * (totalModules - 1)) / totalModules;
  const barY = h - 40;

  for (let i = 0; i < totalModules; i += 1) {
    const sx = barLeft + i * (segmentW + barGap);
    const solved = i < state.solvedModules;
    drawRoundRect(ctx, sx, barY, segmentW, 18, 4);
    ctx.fillStyle = solved ? '#21d789' : '#161820';
    ctx.fill();
    ctx.strokeStyle = solved ? '#6ff5b9' : '#2e3342';
    ctx.lineWidth = 2;
    ctx.stroke();
  }
  ctx.restore();
}

export function drawModuleStatusPlate(
  canvas: HTMLCanvasElement,
  slots: readonly ModuleStatusSlotSummary[],
): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    return;
  }

  const w = 512;
  const h = 230;
  ctx.save();
  ctx.setTransform(canvas.width / w, 0, 0, canvas.height / h, 0, 0);
  ctx.fillStyle = '#090b10';
  ctx.fillRect(0, 0, w, h);

  ctx.strokeStyle = '#262b38';
  ctx.lineWidth = 3;
  ctx.strokeRect(4, 4, w - 8, h - 8);

  ctx.fillStyle = '#121620';
  ctx.fillRect(8, 8, w - 16, 36);

  ctx.font = '800 17px "JetBrains Mono", monospace';
  ctx.fillStyle = '#9aa4b8';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText('MODULES // ROLL TO INSPECT', 20, 26);

  const solvedCount = slots.filter((slot) => slot.status === 'solved').length;
  ctx.textAlign = 'right';
  ctx.fillStyle = solvedCount === slots.length && slots.length > 0 ? '#21d789' : '#ff9419';
  ctx.fillText(`${solvedCount}/${slots.length}`, w - 20, 26);

  const rowStartY = 54;
  const rowH = 50;
  const gap = 8;

  slots.slice(0, 3).forEach((slot, index) => {
    const ry = rowStartY + index * (rowH + gap);
    drawRoundRect(ctx, 16, ry, w - 32, rowH, 8);
    ctx.fillStyle = slot.status === 'solved'
      ? 'rgba(33, 215, 137, 0.12)'
      : slot.status === 'strike'
        ? 'rgba(255, 36, 56, 0.14)'
        : '#121620';
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = slot.status === 'solved'
      ? '#21d789'
      : slot.status === 'strike'
        ? '#ff2438'
        : '#2b3244';
    ctx.stroke();

    const dotColor = slot.status === 'solved'
      ? '#21d789'
      : slot.status === 'strike'
        ? '#ff2438'
        : '#ff9419';
    ctx.beginPath();
    ctx.arc(38, ry + rowH / 2, 8, 0, Math.PI * 2);
    ctx.fillStyle = dotColor;
    ctx.fill();

    ctx.font = '800 16px "JetBrains Mono", monospace';
    ctx.fillStyle = '#8b95aa';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(FACE_SHORT_LABEL[slot.face], 58, ry + rowH / 2);

    ctx.font = '700 19px "JetBrains Mono", monospace';
    ctx.fillStyle = '#f2f4f8';
    ctx.fillText(slot.label.slice(0, 18), 124, ry + rowH / 2);

    ctx.font = '800 15px "JetBrains Mono", monospace';
    ctx.textAlign = 'right';
    ctx.fillStyle = dotColor;
    ctx.fillText(
      slot.status === 'solved' ? 'SOLVED' : slot.status === 'strike' ? 'STRIKE' : 'ACTIVE',
      w - 28,
      ry + rowH / 2,
    );
  });

  ctx.restore();
}

export function drawTopStickerPlate(
  canvas: HTMLCanvasElement,
  product: Product | undefined,
  logoImage?: HTMLImageElement | null,
): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    return;
  }

  const w = 512;
  const h = 256;
  ctx.save();
  ctx.setTransform(canvas.width / w, 0, 0, canvas.height / h, 0, 0);

  if (!product) {
    ctx.fillStyle = '#252932';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#3f4656';
    ctx.lineWidth = 4;
    ctx.strokeRect(8, 8, w - 16, h - 16);
    ctx.font = '800 28px "JetBrains Mono", monospace';
    ctx.fillStyle = '#8c94a8';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('JB-C4 // TOP DECK', w / 2, h / 2);
    ctx.restore();
    return;
  }

  ctx.fillStyle = '#1d2028';
  ctx.fillRect(0, 0, w, h);

  drawRoundRect(ctx, 18, 18, w - 36, h - 36, 20);
  ctx.fillStyle = '#fafafa';
  ctx.fill();
  ctx.setLineDash([12, 8]);
  ctx.lineWidth = 4;
  ctx.strokeStyle = '#8c92a0';
  ctx.stroke();
  ctx.setLineDash([]);

  const name = PRODUCT_NAMES[product];
  if (logoImage && logoImage.complete && logoImage.naturalWidth > 0) {
    const imgSize = 112;
    ctx.drawImage(logoImage, 48, (h - imgSize) / 2, imgSize, imgSize);
    ctx.textAlign = 'left';
    ctx.fillStyle = '#5a6070';
    ctx.font = '800 18px "JetBrains Mono", monospace';
    ctx.textBaseline = 'top';
    ctx.fillText('TARGET STICKER', 182, 68);
    ctx.fillStyle = '#111318';
    ctx.font = '900 44px "JetBrains Mono", monospace';
    ctx.fillText(name, 182, 102);
  } else {
    ctx.textAlign = 'center';
    ctx.fillStyle = '#5a6070';
    ctx.font = '800 20px "JetBrains Mono", monospace';
    ctx.textBaseline = 'middle';
    ctx.fillText('TARGET STICKER', w / 2, 76);
    ctx.fillStyle = '#111318';
    ctx.font = '900 48px "JetBrains Mono", monospace';
    ctx.fillText(name, w / 2, 146);
  }

  ctx.restore();
}

export function drawBottomSerialPlate(
  canvas: HTMLCanvasElement,
  serial: string | undefined,
): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    return;
  }

  const w = 512;
  const h = 224;
  ctx.save();
  ctx.setTransform(canvas.width / w, 0, 0, canvas.height / h, 0, 0);

  if (!serial) {
    ctx.fillStyle = '#1b1f27';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#333946';
    ctx.lineWidth = 4;
    ctx.strokeRect(8, 8, w - 16, h - 16);
    ctx.font = '800 26px "JetBrains Mono", monospace';
    ctx.fillStyle = '#757e92';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('JB-C4 // CHASSIS BASE', w / 2, h / 2);
    ctx.restore();
    return;
  }

  ctx.fillStyle = '#1b1d23';
  ctx.fillRect(0, 0, w, h);

  drawRoundRect(ctx, 16, 16, w - 32, h - 32, 12);
  ctx.fillStyle = '#f4f1e8';
  ctx.fill();
  ctx.lineWidth = 5;
  ctx.strokeStyle = '#18181b';
  ctx.stroke();

  drawRoundRect(ctx, 26, 26, w - 52, h - 52, 8);
  ctx.lineWidth = 2;
  ctx.strokeStyle = '#18181b';
  ctx.stroke();

  ctx.fillStyle = '#374151';
  ctx.font = '800 22px "JetBrains Mono", monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  ctx.fillText('SERIAL NO.', w / 2, 42);

  ctx.fillStyle = '#090a0d';
  ctx.font = '900 62px "JetBrains Mono", monospace';
  ctx.textBaseline = 'middle';
  ctx.fillText(serial, w / 2, 134);

  ctx.restore();
}

export function drawChassisStencil(canvas: HTMLCanvasElement): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    return;
  }

  const w = 384;
  const h = 192;
  ctx.save();
  ctx.setTransform(canvas.width / w, 0, 0, canvas.height / h, 0, 0);
  ctx.clearRect(0, 0, w, h);
  ctx.fillStyle = '#474f3b';
  ctx.fillRect(0, 0, w, h);

  ctx.fillStyle = 'rgba(0, 0, 0, 0.14)';
  for (let i = 0; i < 64; i += 1) {
    const rx = (((i * 73) % 97) / 97) * w;
    const ry = (((i * 41) % 89) / 89) * h;
    ctx.fillRect(rx, ry, 18, 3);
  }

  ctx.fillStyle = 'rgba(20, 22, 18, 0.8)';
  ctx.font = '900 44px "JetBrains Mono", monospace';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillText('C4', 24, 24);

  ctx.font = '800 17px "JetBrains Mono", monospace';
  ctx.fillText('JB-04 // DEFUSE', 24, 76);
  ctx.fillText('CODE OR EXPLODE', 24, 102);

  ctx.save();
  ctx.beginPath();
  ctx.rect(24, h - 42, w - 48, 20);
  ctx.clip();
  ctx.fillStyle = '#151713';
  ctx.fillRect(24, h - 42, w - 48, 20);
  ctx.fillStyle = '#d79619';
  for (let sx = 0; sx < w; sx += 28) {
    ctx.beginPath();
    ctx.moveTo(sx, h - 42);
    ctx.lineTo(sx + 14, h - 42);
    ctx.lineTo(sx + 4, h - 22);
    ctx.lineTo(sx - 10, h - 22);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
  ctx.restore();
}

export function drawRibbonCable(canvas: HTMLCanvasElement): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    return;
  }

  const w = canvas.width;
  const h = canvas.height;
  ctx.fillStyle = '#aeb3be';
  ctx.fillRect(0, 0, w, h);

  const strandCount = 10;
  const strandW = w / strandCount;
  for (let i = 0; i < strandCount; i += 1) {
    ctx.fillStyle = i === 0 ? '#ff3b30' : i % 2 === 0 ? '#8c92a0' : '#cfd4df';
    ctx.fillRect(i * strandW + 1, 0, strandW - 2, h);
  }
}

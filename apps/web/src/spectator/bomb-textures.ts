import type { PublicFunctionShooterShot } from '../admin';

export type BombTextureMode = 'idle' | 'playing' | 'caution' | 'critical' | 'solved' | 'failed';

export interface TimerTextureState {
  readonly mode: BombTextureMode;
  readonly timerText: string;
  readonly strikes: number;
  readonly maxStrikes: number;
  readonly solvedModules: number;
  readonly totalModules: number;
}

const MODE_COLORS: Record<BombTextureMode, { primary: string; glow: string; badge: string }> = {
  idle: { primary: '#56b4ff', glow: 'rgba(8, 124, 250, 0.72)', badge: 'ARMED // READY' },
  playing: { primary: '#ff9419', glow: 'rgba(255, 148, 25, 0.75)', badge: 'ACTIVE // DEFUSE' },
  caution: { primary: '#ff9419', glow: 'rgba(255, 148, 25, 0.85)', badge: 'CAUTION // TIME' },
  critical: { primary: '#ff2438', glow: 'rgba(255, 2, 29, 0.92)', badge: 'CRITICAL // ALERT' },
  solved: { primary: '#21d789', glow: 'rgba(33, 215, 137, 0.8)', badge: 'SAFE // DEFUSED' },
  failed: { primary: '#ff2438', glow: 'rgba(255, 2, 29, 0.9)', badge: 'DETONATED // FAIL' },
};

function drawRoundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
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

export function drawTimerScreen(
  canvas: HTMLCanvasElement,
  state: TimerTextureState,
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

  ctx.font = '800 26px "JetBrains Mono", monospace';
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
  ctx.font = '800 122px "JetBrains Mono", monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = 'rgba(255, 255, 255, 0.04)';
  ctx.fillText('88:88', w / 2, h * 0.54);

  ctx.shadowColor = palette.glow;
  ctx.shadowBlur = 6;
  ctx.fillStyle = palette.primary;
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

export function drawKeypadFace(canvas: HTMLCanvasElement, mode: BombTextureMode): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    return;
  }

  const w = canvas.width;
  const h = canvas.height;
  ctx.clearRect(0, 0, w, h);

  const labels = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '*', '0', '#'];
  const subLabels = ['fn', 'if', '()', '{}', '&&', '||', '==', '!=', '=>', 'alt', '0x', ';'];
  const cols = 3;
  const rows = 4;
  const keyW = w / cols;
  const keyH = h / rows;
  const accent = MODE_COLORS[mode].primary;

  for (let r = 0; r < rows; r += 1) {
    for (let c = 0; c < cols; c += 1) {
      const idx = r * cols + c;
      const x = c * keyW;
      const y = r * keyH;

      const keyGrad = ctx.createLinearGradient(x, y, x, y + keyH);
      keyGrad.addColorStop(0, idx === 11 ? '#f59e38' : '#d6d1c3');
      keyGrad.addColorStop(1, idx === 11 ? '#c86a12' : '#afa99a');
      ctx.fillStyle = keyGrad;
      ctx.fillRect(x, y, keyW, keyH);

      ctx.strokeStyle = idx === 11 ? accent : '#565963';
      ctx.lineWidth = 3;
      ctx.strokeRect(x + 3, y + 3, keyW - 6, keyH - 6);

      ctx.fillStyle = idx === 11 ? '#140c04' : '#14161c';
      ctx.font = '800 50px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(labels[idx] ?? '', x + keyW * 0.42, y + keyH * 0.52);

      ctx.fillStyle = idx === 11 ? '#3d2208' : '#4a4e59';
      ctx.font = '700 22px "JetBrains Mono", monospace';
      ctx.fillText(subLabels[idx] ?? '', x + keyW * 0.72, y + keyH * 0.56);
    }
  }
}

function evalPublicShot(shot: PublicFunctionShooterShot, x: number): number {
  const param = (key: string) => shot.params[key] ?? 0;
  switch (shot.functionType) {
    case 'linear':
      return param('k') * x + param('n');
    case 'quadratic':
      return param('a') * (x - param('p')) ** 2 + param('q');
    case 'sine':
      return param('a') * Math.sin(param('b') * x) + param('c');
    case 'cosine':
      return param('a') * Math.cos(param('b') * x) + param('c');
    case 'absolute':
      return param('a') * Math.abs(x - param('p')) + param('q');
  }
}

export function drawFunctionShooterScreen(
  canvas: HTMLCanvasElement,
  phase: number,
  mode: BombTextureMode,
  latestShot?: PublicFunctionShooterShot,
): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    return;
  }

  const w = 384;
  const h = 320;
  ctx.save();
  ctx.setTransform(canvas.width / w, 0, 0, canvas.height / h, 0, 0);
  ctx.fillStyle = '#07090e';
  ctx.fillRect(0, 0, w, h);

  ctx.strokeStyle = '#1a2232';
  ctx.lineWidth = 2;
  for (let gx = 1; gx < 5; gx += 1) {
    const x = (gx / 5) * w;
    ctx.beginPath();
    ctx.moveTo(x, 48);
    ctx.lineTo(x, h - 42);
    ctx.stroke();
  }
  for (let gy = 1; gy < 4; gy += 1) {
    const y = 48 + (gy / 4) * (h - 90);
    ctx.beginPath();
    ctx.moveTo(18, y);
    ctx.lineTo(w - 18, y);
    ctx.stroke();
  }

  ctx.fillStyle = '#0f131d';
  ctx.fillRect(0, 0, w, 46);
  ctx.font = '700 20px "JetBrains Mono", monospace';
  ctx.fillStyle = '#9aa4b8';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText('FN · SHOOT', 20, 24);

  ctx.fillStyle = mode === 'solved' ? '#21d789' : '#ff9419';
  ctx.beginPath();
  ctx.arc(w - 28, 24, 7, 0, Math.PI * 2);
  ctx.fill();

  const plotTop = 52;
  const plotH = h - 102;
  const plotLeft = 20;
  const plotW = w - 40;

  ctx.save();
  ctx.beginPath();
  const steps = 48;
  for (let i = 0; i <= steps; i += 1) {
    const t = i / steps;
    const xVal = t * 10;
    const yVal = latestShot
      ? evalPublicShot(latestShot, xVal)
      : 4.8 + Math.sin(xVal * 0.72 + phase * 1.4) * 2.8 + (t - 0.5) * 1.8;
    const px = plotLeft + t * plotW;
    const py = plotTop + (1 - Math.max(0.2, Math.min(9.8, yVal)) / 10) * plotH;
    if (i === 0) {
      ctx.moveTo(px, py);
    } else {
      ctx.lineTo(px, py);
    }
  }
  ctx.shadowColor = 'rgba(255, 148, 25, 0.75)';
  ctx.shadowBlur = 8;
  ctx.strokeStyle = '#ff9419';
  ctx.lineWidth = 5;
  ctx.lineCap = 'round';
  ctx.stroke();
  ctx.restore();

  const targetX = latestShot ? latestShot.targetX : 7.5;
  const targetY = latestShot
    ? latestShot.targetY
    : 4.8 + Math.sin(targetX * 0.72 + phase * 1.4) * 2.8 + (targetX / 10 - 0.5) * 1.8;
  const tx = plotLeft + (targetX / 10) * plotW;
  const ty = plotTop + (1 - Math.max(0.5, Math.min(9.5, targetY)) / 10) * plotH;

  ctx.save();
  ctx.shadowColor = '#087cfa';
  ctx.shadowBlur = 8;
  ctx.fillStyle = '#087cfa';
  ctx.beginPath();
  ctx.arc(tx, ty, 12, 0, Math.PI * 2);
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = '#ffffff';
  ctx.stroke();
  ctx.restore();

  ctx.fillStyle = '#0f131d';
  ctx.fillRect(0, h - 42, w, 42);
  ctx.font = '700 19px "JetBrains Mono", monospace';
  ctx.fillStyle = '#c8d1e2';
  ctx.textAlign = 'right';
  ctx.textBaseline = 'middle';
  ctx.fillText(
    latestShot ? `f(x) · ${latestShot.functionType}` : 'f(x) = a·sin(bx) + c',
    w - 20,
    h - 21,
  );
  ctx.restore();
}

export function drawIdeInspectionScreen(
  canvas: HTMLCanvasElement,
  phase: number,
  mode: BombTextureMode,
): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    return;
  }

  const w = 384;
  const h = 300;
  ctx.save();
  ctx.setTransform(canvas.width / w, 0, 0, canvas.height / h, 0, 0);
  ctx.fillStyle = '#11131a';
  ctx.fillRect(0, 0, w, h);

  ctx.fillStyle = '#191c26';
  ctx.fillRect(0, 0, w, 44);
  ctx.font = '700 19px "JetBrains Mono", monospace';
  ctx.fillStyle = '#9aa4b8';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText('IDE · INSPECT', 18, 22);

  ctx.fillStyle = mode === 'solved' ? '#21d789' : '#fdb60d';
  ctx.beginPath();
  ctx.arc(w - 26, 22, 7, 0, Math.PI * 2);
  ctx.fill();

  const lines: readonly { readonly num: string; readonly code: string; readonly color: string }[] = [
    { num: '1', code: 'fun defuse(wire: Wire?) {', color: '#cf8e6d' },
    { num: '2', code: '  if (wire.armed == true) {', color: '#bcbec4' },
    { num: '3', code: '    cut(wire) // NPE!', color: '#f75464' },
    { num: '4', code: '  }', color: '#bcbec4' },
  ];

  ctx.font = '600 18px "JetBrains Mono", monospace';
  ctx.textBaseline = 'middle';
  lines.forEach((line, index) => {
    const ly = 72 + index * 34;
    if (index === 2) {
      const pulse = 0.14 + 0.1 * Math.sin(phase * 4);
      ctx.fillStyle =
        mode === 'solved' ? 'rgba(33, 215, 137, 0.16)' : `rgba(253, 182, 13, ${pulse})`;
      ctx.fillRect(10, ly - 15, w - 20, 30);
    }

    ctx.fillStyle = '#565c6b';
    ctx.textAlign = 'left';
    ctx.fillText(line.num, 16, ly);

    ctx.fillStyle = index === 2 && mode === 'solved' ? '#21d789' : line.color;
    ctx.fillText(line.code, 40, ly);

    if (index === 2 && mode !== 'solved') {
      ctx.strokeStyle = '#fdb60d';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      for (let wx = 42; wx <= 210; wx += 6) {
        const wy = ly + 11 + (((wx / 6) % 2 === 0) ? -2 : 2);
        if (wx === 42) {
          ctx.moveTo(wx, wy);
        } else {
          ctx.lineTo(wx, wy);
        }
      }
      ctx.stroke();
    }
  });

  drawRoundRect(ctx, 18, h - 46, w - 36, 32, 6);
  ctx.fillStyle = mode === 'solved' ? '#0f2d21' : '#262111';
  ctx.fill();
  ctx.strokeStyle = mode === 'solved' ? '#21d789' : '#fdb60d';
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.font = '700 16px "JetBrains Mono", monospace';
  ctx.fillStyle = mode === 'solved' ? '#5ef2b1' : '#ffd166';
  ctx.textAlign = 'center';
  ctx.fillText(mode === 'solved' ? 'QUICK FIX APPLIED' : 'ALT+ENTER · QUICK FIX', w / 2, h - 30);
  ctx.restore();
}

export function drawPoolTableSurface(canvas: HTMLCanvasElement, mode: BombTextureMode): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    return;
  }

  const w = 384;
  const h = 224;
  ctx.save();
  ctx.setTransform(canvas.width / w, 0, 0, canvas.height / h, 0, 0);
  ctx.fillStyle = '#0e483c';
  ctx.fillRect(0, 0, w, h);

  const radial = ctx.createRadialGradient(w / 2, h / 2, 16, w / 2, h / 2, w * 0.6);
  radial.addColorStop(0, 'rgba(33, 215, 137, 0.22)');
  radial.addColorStop(1, 'rgba(0, 0, 0, 0.35)');
  ctx.fillStyle = radial;
  ctx.fillRect(0, 0, w, h);

  ctx.strokeStyle = 'rgba(255, 255, 255, 0.16)';
  ctx.lineWidth = 2;
  ctx.strokeRect(18, 18, w - 36, h - 36);

  ctx.beginPath();
  ctx.moveTo(w * 0.28, 18);
  ctx.lineTo(w * 0.28, h - 18);
  ctx.stroke();

  ctx.setLineDash([8, 6]);
  ctx.strokeStyle = mode === 'critical' ? 'rgba(255, 36, 56, 0.7)' : 'rgba(255, 255, 255, 0.45)';
  ctx.beginPath();
  ctx.moveTo(w * 0.28, h * 0.54);
  ctx.lineTo(w * 0.76, h * 0.34);
  ctx.stroke();
  ctx.setLineDash([]);

  const pockets: readonly [number, number][] = [
    [18, 18],
    [w / 2, 14],
    [w - 18, 18],
    [18, h - 18],
    [w / 2, h - 14],
    [w - 18, h - 18],
  ];
  ctx.fillStyle = '#060708';
  for (const [px, py] of pockets) {
    ctx.beginPath();
    ctx.arc(px, py, 14, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.font = '800 16px "JetBrains Mono", monospace';
  ctx.fillStyle = 'rgba(255, 255, 255, 0.45)';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'bottom';
  ctx.fillText('PRODUCT POOL', w / 2, h - 22);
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
    const rx = ((i * 73) % 97) / 97 * w;
    const ry = ((i * 41) % 89) / 89 * h;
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

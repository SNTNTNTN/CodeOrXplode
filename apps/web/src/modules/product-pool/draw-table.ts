import { THEME } from '@codeorxplode/ui';
import type { ProductCode } from '../../../../../packages/game-engine/modules/product-pool/questions.js';
import { traceAim } from '../../../../../packages/game-engine/modules/product-pool/raycast.js';
import { PRODUCT_IMAGES, type ProductImageId } from '../jetbrains-logo/product-images.js';
import {
  BALL_RADIUS, POCKET_RADIUS, POCKETS, TABLE_HEIGHT, TABLE_WIDTH, type Ball, type Point, type PoolShot,
} from '../../../../../packages/game-engine/modules/product-pool/table.js';

export const RAIL_WIDTH = 30;
export const FRAME_WIDTH = TABLE_WIDTH + RAIL_WIDTH * 2;
export const FRAME_HEIGHT = TABLE_HEIGHT + RAIL_WIDTH * 2;

const COLORS: Record<ProductCode, string> = {
  IJ: '#7b3fe4', PC: '#1f9d55', WS: '#0a84d0', CL: '#ee7a12',
  DG: '#d6338a', TC: '#e2bd17', RD: '#d63a2f', GO: '#0e9c97',
};
const STRIPED: ReadonlySet<ProductCode> = new Set(['DG', 'TC', 'RD', 'GO']);
const LOGO_PRODUCTS: Readonly<Partial<Record<ProductCode, ProductImageId>>> = {
  IJ: 'intellij', PC: 'pycharm', WS: 'webstorm', CL: 'clion', DG: 'datagrip', RD: 'rider', GO: 'goland',
};
const LOGO_SIZE = BALL_RADIUS * 1.5;
const BALL_LOGOS = new Map(
  Object.entries(LOGO_PRODUCTS).map(([code, product]) => {
    const image = new Image();
    image.src = PRODUCT_IMAGES[product];
    return [code, image] as const;
  }),
);

export const BALL_LOGOS_LOADED = Promise.all(
  [...BALL_LOGOS.values()].map((image) => image.decode().catch(() => undefined)),
).then(() => undefined);
const BALL_WHITE = '#f6f3e8';
const BALL_INK = '#1b1b1f';
const SURFACE_CENTER = '#18322e';
const SURFACE_EDGE = '#0b1614';
const RUBBER = '#0b1412';
const SEAM = 'rgba(120, 230, 210, 0.28)';
const GRID = 'rgba(140, 220, 200, 0.06)';
const GRID_STEP = 40;
const ARMED_COLOR = THEME.warning;
const SOLVED_COLOR = THEME.success;
const HEAD_STRING_X = TABLE_WIDTH * 0.25;
const FOOT_SPOT = { x: TABLE_WIDTH * 0.75, y: TABLE_HEIGHT / 2 };
const CUE_STICK_LENGTH = 300;
const ROD_RADIUS = 4;
const CUE_STICK_GAP = 6;
const CUE_STICK_MAX_DRAW = 46;

function circle(context: CanvasRenderingContext2D, center: Point, radius: number): void {
  context.beginPath();
  context.arc(center.x, center.y, radius, 0, 2 * Math.PI);
}

function line(context: CanvasRenderingContext2D, from: Point, to: Point): void {
  context.beginPath();
  context.moveTo(from.x, from.y);
  context.lineTo(to.x, to.y);
  context.stroke();
}

function railPoints(longFractions: readonly number[], shortFractions: readonly number[]): Point[] {
  const railCenter = RAIL_WIDTH / 2;
  return [
    ...longFractions.flatMap((fraction) => [
      { x: TABLE_WIDTH * fraction, y: -railCenter },
      { x: TABLE_WIDTH * fraction, y: TABLE_HEIGHT + railCenter },
    ]),
    ...shortFractions.flatMap((fraction) => [
      { x: -railCenter, y: TABLE_HEIGHT * fraction },
      { x: TABLE_WIDTH + railCenter, y: TABLE_HEIGHT * fraction },
    ]),
  ];
}

function drawScrew(context: CanvasRenderingContext2D, center: Point, turn: number): void {
  const head = context.createRadialGradient(center.x - 1.5, center.y - 1.5, 0, center.x, center.y, 5.5);
  head.addColorStop(0, '#e3e7ec');
  head.addColorStop(1, '#5c636b');
  circle(context, center, 5.5);
  context.fillStyle = head;
  context.fill();
  context.strokeStyle = '#1a1d21';
  context.lineWidth = 1;
  context.stroke();
  const slot = { x: Math.cos(turn) * 3.5, y: Math.sin(turn) * 3.5 };
  context.strokeStyle = '#2a2e33';
  context.lineWidth = 1.4;
  line(context, { x: center.x - slot.x, y: center.y - slot.y }, { x: center.x + slot.x, y: center.y + slot.y });
  line(context, { x: center.x + slot.y, y: center.y - slot.x }, { x: center.x - slot.y, y: center.y + slot.x });
}

function drawLed(context: CanvasRenderingContext2D, center: Point, color: string): void {
  circle(context, center, 5);
  context.fillStyle = '#15181b';
  context.fill();
  context.save();
  context.shadowColor = color;
  context.shadowBlur = 7;
  circle(context, center, 2.8);
  context.fillStyle = color;
  context.fill();
  context.restore();
}

function drawRails(context: CanvasRenderingContext2D, solved: boolean): void {
  const steel = context.createLinearGradient(0, -RAIL_WIDTH, 0, TABLE_HEIGHT + RAIL_WIDTH);
  steel.addColorStop(0, '#62666d');
  steel.addColorStop(0.07, THEME.surfaceRaised);
  steel.addColorStop(0.5, THEME.surface);
  steel.addColorStop(0.93, THEME.surfaceRaised);
  steel.addColorStop(1, THEME.background);
  context.fillStyle = steel;
  context.beginPath();
  context.roundRect(-RAIL_WIDTH, -RAIL_WIDTH, FRAME_WIDTH, FRAME_HEIGHT, 12);
  context.fill();

  context.strokeStyle = 'rgba(255, 255, 255, 0.03)';
  context.lineWidth = 1;
  for (let y = -RAIL_WIDTH + 2; y < TABLE_HEIGHT + RAIL_WIDTH; y += 3) {
    line(context, { x: -RAIL_WIDTH, y }, { x: TABLE_WIDTH + RAIL_WIDTH, y });
  }

  context.strokeStyle = '#1a1d21';
  context.lineWidth = 2;
  context.beginPath();
  context.roundRect(-RAIL_WIDTH, -RAIL_WIDTH, FRAME_WIDTH, FRAME_HEIGHT, 12);
  context.stroke();
  context.strokeStyle = THEME.border;
  context.lineWidth = 1;
  context.beginPath();
  context.roundRect(-RAIL_WIDTH + 3, -RAIL_WIDTH + 3, FRAME_WIDTH - 6, FRAME_HEIGHT - 6, 9);
  context.stroke();

  railPoints([0.25, 0.75], [0.5]).forEach((point, index) => drawScrew(context, point, 0.35 + index * 0.9));
  const ledColor = solved ? SOLVED_COLOR : ARMED_COLOR;
  for (const point of railPoints([0.125, 0.375, 0.625, 0.875], [0.25, 0.75])) drawLed(context, point, ledColor);
}

function drawCrosshair(context: CanvasRenderingContext2D, center: Point): void {
  line(context, { x: center.x - 6, y: center.y }, { x: center.x + 6, y: center.y });
  line(context, { x: center.x, y: center.y - 6 }, { x: center.x, y: center.y + 6 });
}

function drawFelt(context: CanvasRenderingContext2D): void {
  const surface = context.createRadialGradient(
    TABLE_WIDTH / 2, TABLE_HEIGHT / 2, 0, TABLE_WIDTH / 2, TABLE_HEIGHT / 2, TABLE_WIDTH * 0.6,
  );
  surface.addColorStop(0, SURFACE_CENTER);
  surface.addColorStop(1, SURFACE_EDGE);
  context.fillStyle = surface;
  context.fillRect(0, 0, TABLE_WIDTH, TABLE_HEIGHT);

  context.strokeStyle = GRID;
  context.lineWidth = 1;
  for (let x = GRID_STEP; x < TABLE_WIDTH; x += GRID_STEP) line(context, { x, y: 0 }, { x, y: TABLE_HEIGHT });
  for (let y = GRID_STEP; y < TABLE_HEIGHT; y += GRID_STEP) line(context, { x: 0, y }, { x: TABLE_WIDTH, y });

  context.strokeStyle = RUBBER;
  context.lineWidth = 10;
  context.strokeRect(-3, -3, TABLE_WIDTH + 6, TABLE_HEIGHT + 6);
  context.strokeStyle = SEAM;
  context.lineWidth = 1;
  context.strokeRect(2.5, 2.5, TABLE_WIDTH - 5, TABLE_HEIGHT - 5);

  context.strokeStyle = 'rgba(120, 230, 210, 0.2)';
  context.lineWidth = 1.5;
  context.setLineDash([6, 6]);
  line(context, { x: HEAD_STRING_X, y: 0 }, { x: HEAD_STRING_X, y: TABLE_HEIGHT });
  context.setLineDash([]);
  context.strokeStyle = 'rgba(120, 230, 210, 0.4)';
  drawCrosshair(context, FOOT_SPOT);
  drawCrosshair(context, { x: HEAD_STRING_X, y: TABLE_HEIGHT / 2 });
}

function drawPockets(context: CanvasRenderingContext2D): void {
  for (const pocket of POCKETS) {
    const ring = context.createRadialGradient(pocket.x, pocket.y, POCKET_RADIUS, pocket.x, pocket.y, POCKET_RADIUS + 5);
    ring.addColorStop(0, '#9aa1a9');
    ring.addColorStop(1, '#3a3f45');
    circle(context, pocket, POCKET_RADIUS + 5);
    context.fillStyle = ring;
    context.fill();
    context.strokeStyle = '#1a1d21';
    context.lineWidth = 1;
    context.stroke();
    const hole = context.createRadialGradient(pocket.x, pocket.y, 0, pocket.x, pocket.y, POCKET_RADIUS);
    hole.addColorStop(0.6, '#000000');
    hole.addColorStop(1, '#202428');
    circle(context, pocket, POCKET_RADIUS);
    context.fillStyle = hole;
    context.fill();
  }
}

function drawCueStick(context: CanvasRenderingContext2D, cue: Ball, shot: PoolShot): void {
  const back = { x: -Math.cos(shot.angle), y: -Math.sin(shot.angle) };
  const side = { x: -back.y, y: back.x };
  const offset = BALL_RADIUS + CUE_STICK_GAP + shot.power * CUE_STICK_MAX_DRAW;
  const tip = { x: cue.x + back.x * offset, y: cue.y + back.y * offset };
  const along = (distance: number): Point => ({ x: tip.x + back.x * distance, y: tip.y + back.y * distance });
  const butt = along(CUE_STICK_LENGTH);
  const chrome = context.createLinearGradient(
    tip.x - side.x * ROD_RADIUS, tip.y - side.y * ROD_RADIUS, tip.x + side.x * ROD_RADIUS, tip.y + side.y * ROD_RADIUS,
  );
  chrome.addColorStop(0, '#3a3f45');
  chrome.addColorStop(0.35, '#eef1f4');
  chrome.addColorStop(0.6, '#9aa1a9');
  chrome.addColorStop(1, '#2a2e33');

  context.save();
  context.lineCap = 'butt';
  context.strokeStyle = 'rgba(0, 0, 0, 0.3)';
  context.lineWidth = ROD_RADIUS * 2;
  line(context, { x: tip.x + 4, y: tip.y + 6 }, { x: butt.x + 4, y: butt.y + 6 });
  context.strokeStyle = chrome;
  line(context, tip, butt);

  context.strokeStyle = '#17191c';
  context.lineWidth = ROD_RADIUS * 2 + 3;
  line(context, along(CUE_STICK_LENGTH * 0.62), butt);
  context.strokeStyle = 'rgba(255, 255, 255, 0.12)';
  context.lineWidth = 1;
  for (let distance = CUE_STICK_LENGTH * 0.64; distance < CUE_STICK_LENGTH; distance += 7) {
    const center = along(distance);
    line(context, { x: center.x - side.x * 5, y: center.y - side.y * 5 }, { x: center.x + side.x * 5, y: center.y + side.y * 5 });
  }

  context.strokeStyle = ARMED_COLOR;
  context.lineWidth = ROD_RADIUS * 2 + 2;
  line(context, along(CUE_STICK_LENGTH * 0.58), along(CUE_STICK_LENGTH * 0.6));
  context.strokeStyle = '#202326';
  context.lineWidth = ROD_RADIUS * 2 + 1;
  line(context, tip, along(6));
  context.restore();
}

function drawAim(context: CanvasRenderingContext2D, cue: Ball, balls: readonly Ball[], shot: PoolShot): void {
  const { segments, contact } = traceAim(cue, shot.angle, balls);
  context.save();
  context.lineCap = 'round';
  for (const [index, { from, to }] of segments.entries()) {
    context.setLineDash([]);
    context.strokeStyle = index === 0 ? '#ffffff14' : '#ffffff0c';
    context.lineWidth = 4 * BALL_RADIUS;
    line(context, from, to);
    context.strokeStyle = index === 0 ? '#f8fbff' : '#cfe3d6';
    context.lineWidth = 2;
    context.setLineDash([8, 8]);
    line(context, from, to);
  }
  context.setLineDash([]);
  if (contact) {
    circle(context, contact.ghost, BALL_RADIUS);
    context.fillStyle = '#ffffff30';
    context.fill();
    context.strokeStyle = '#ffffffcc';
    context.lineWidth = 2;
    context.stroke();

    const { ball, direction } = contact;
    const start = { x: ball.x + direction.x * (BALL_RADIUS + 3), y: ball.y + direction.y * (BALL_RADIUS + 3) };
    const tip = { x: ball.x + direction.x * 51, y: ball.y + direction.y * 51 };
    line(context, start, tip);
    context.beginPath();
    context.moveTo(tip.x, tip.y);
    context.lineTo(tip.x - direction.x * 9 - direction.y * 5, tip.y - direction.y * 9 + direction.x * 5);
    context.lineTo(tip.x - direction.x * 9 + direction.y * 5, tip.y - direction.y * 9 - direction.x * 5);
    context.closePath();
    context.fillStyle = '#ffffffcc';
    context.fill();
  }
  context.restore();
}

function drawBallShadows(context: CanvasRenderingContext2D, balls: readonly Ball[]): void {
  context.fillStyle = 'rgba(0, 0, 0, 0.3)';
  for (const ball of balls) {
    context.beginPath();
    context.ellipse(ball.x + BALL_RADIUS * 0.18, ball.y + BALL_RADIUS * 0.8, BALL_RADIUS * 0.95, BALL_RADIUS * 0.5, 0, 0, 2 * Math.PI);
    context.fill();
  }
}

function drawBallBody(context: CanvasRenderingContext2D, ball: Ball): void {
  circle(context, ball, BALL_RADIUS);
  if (ball.id === 'JB') {
    context.fillStyle = BALL_WHITE;
    context.fill();
    return;
  }
  if (!STRIPED.has(ball.id)) {
    context.fillStyle = COLORS[ball.id];
    context.fill();
    return;
  }
  context.fillStyle = BALL_WHITE;
  context.fill();
  context.save();
  context.clip();
  context.fillStyle = COLORS[ball.id];
  context.fillRect(ball.x - BALL_RADIUS, ball.y - BALL_RADIUS * 0.58, BALL_RADIUS * 2, BALL_RADIUS * 1.16);
  context.restore();
}

function drawBallLabel(context: CanvasRenderingContext2D, ball: Ball): void {
  if (ball.id === 'JB') return;
  circle(context, ball, BALL_RADIUS * (BALL_LOGOS.has(ball.id) ? 0.9 : 0.8));
  context.fillStyle = BALL_WHITE;
  context.fill();
  const logo = BALL_LOGOS.get(ball.id);
  if (logo?.complete && logo.naturalWidth > 0) {
    context.drawImage(logo, ball.x - LOGO_SIZE / 2, ball.y - LOGO_SIZE / 2, LOGO_SIZE, LOGO_SIZE);
    return;
  }
  context.font = '800 17px system-ui, sans-serif';
  context.fillStyle = BALL_INK;
  context.fillText(ball.id, ball.x, ball.y + 0.5);
}

function drawBallShine(context: CanvasRenderingContext2D, ball: Ball): void {
  const shine = context.createRadialGradient(
    ball.x - BALL_RADIUS * 0.35, ball.y - BALL_RADIUS * 0.4, 0, ball.x, ball.y, BALL_RADIUS * 1.05,
  );
  shine.addColorStop(0, 'rgba(255, 255, 255, 0.6)');
  shine.addColorStop(0.22, 'rgba(255, 255, 255, 0.1)');
  shine.addColorStop(0.6, 'rgba(0, 0, 0, 0)');
  shine.addColorStop(1, 'rgba(0, 0, 0, 0.45)');
  circle(context, ball, BALL_RADIUS);
  context.fillStyle = shine;
  context.fill();
  context.strokeStyle = 'rgba(0, 0, 0, 0.35)';
  context.lineWidth = 1;
  context.stroke();
}

function drawScreenGlass(context: CanvasRenderingContext2D): void {
  context.save();
  context.beginPath();
  context.rect(0, 0, TABLE_WIDTH, TABLE_HEIGHT);
  context.clip();
  context.strokeStyle = 'rgba(0, 0, 0, 0.12)';
  context.lineWidth = 1;
  for (let y = 1; y < TABLE_HEIGHT; y += 3) line(context, { x: 0, y }, { x: TABLE_WIDTH, y });
  const glare = context.createLinearGradient(0, 0, TABLE_WIDTH * 0.6, TABLE_HEIGHT);
  glare.addColorStop(0, 'rgba(255, 255, 255, 0.07)');
  glare.addColorStop(0.35, 'rgba(255, 255, 255, 0.02)');
  glare.addColorStop(0.36, 'rgba(255, 255, 255, 0)');
  context.fillStyle = glare;
  context.fillRect(0, 0, TABLE_WIDTH, TABLE_HEIGHT);
  const vignette = context.createRadialGradient(
    TABLE_WIDTH / 2, TABLE_HEIGHT / 2, TABLE_HEIGHT * 0.45, TABLE_WIDTH / 2, TABLE_HEIGHT / 2, TABLE_WIDTH * 0.62,
  );
  vignette.addColorStop(0, 'rgba(0, 0, 0, 0)');
  vignette.addColorStop(1, 'rgba(0, 0, 0, 0.35)');
  context.fillStyle = vignette;
  context.fillRect(0, 0, TABLE_WIDTH, TABLE_HEIGHT);
  context.restore();
}

export function drawTable(
  context: CanvasRenderingContext2D, balls: readonly Ball[], aim?: PoolShot, solved = false,
): void {
  context.clearRect(-RAIL_WIDTH, -RAIL_WIDTH, FRAME_WIDTH, FRAME_HEIGHT);
  drawRails(context, solved);
  drawFelt(context);
  drawPockets(context);

  const cue = balls.find(({ id }) => id === 'JB');
  if (cue && aim) drawAim(context, cue, balls, aim);

  drawBallShadows(context, balls);
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  for (const ball of balls) {
    drawBallBody(context, ball);
    drawBallLabel(context, ball);
    drawBallShine(context, ball);
  }

  if (cue && aim) drawCueStick(context, cue, aim);
  drawScreenGlass(context);
}

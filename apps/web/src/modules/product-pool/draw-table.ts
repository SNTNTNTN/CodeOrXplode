import type { ProductCode } from '../../../../../packages/game-engine/modules/product-pool/questions.js';
import { traceAim } from '../../../../../packages/game-engine/modules/product-pool/raycast.js';
import {
  BALL_RADIUS, POCKET_RADIUS, POCKETS, TABLE_HEIGHT, TABLE_WIDTH, type Ball, type Point, type PoolShot,
} from '../../../../../packages/game-engine/modules/product-pool/table.js';

const COLORS: Record<ProductCode, string> = {
  IJ: '#a78bfa', PC: '#72f1a5', WS: '#76d5ff', CL: '#ffb472',
  DG: '#ff8fd0', TC: '#dfed79', RD: '#ffa5a1', GO: '#7ee8df',
};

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

function drawAim(context: CanvasRenderingContext2D, cue: Ball, balls: readonly Ball[], shot: PoolShot): void {
  const { segments, contact } = traceAim(cue, shot.angle, balls);
  context.save();
  context.lineCap = 'round';
  for (const [index, { from, to }] of segments.entries()) {
    context.setLineDash([]);
    context.strokeStyle = index === 0 ? '#d8f7ff19' : '#d8f7ff10';
    context.lineWidth = 4 * BALL_RADIUS;
    line(context, from, to);
    context.strokeStyle = index === 0 ? '#e6faff' : '#a1cbda';
    context.lineWidth = 2.5;
    context.setLineDash([8, 8]);
    line(context, from, to);
  }
  context.setLineDash([]);
  if (contact) {
    circle(context, contact.ghost, BALL_RADIUS);
    context.fillStyle = '#d8f7ff3d';
    context.fill();
    context.strokeStyle = '#ddfaff';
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
    context.fillStyle = '#ddfaff';
    context.fill();
  }
  context.restore();
}

export function drawTable(
  context: CanvasRenderingContext2D, balls: readonly Ball[], aim?: PoolShot,
): void {
  context.fillStyle = '#123e3b';
  context.fillRect(0, 0, TABLE_WIDTH, TABLE_HEIGHT);
  context.strokeStyle = '#41605c';
  context.lineWidth = 8;
  context.strokeRect(4, 4, TABLE_WIDTH - 8, TABLE_HEIGHT - 8);
  for (const pocket of POCKETS) {
    circle(context, pocket, POCKET_RADIUS);
    context.fillStyle = '#111b20';
    context.fill();
    context.strokeStyle = '#608381';
    context.lineWidth = 2;
    context.stroke();
  }

  const cue = balls.find(({ id }) => id === 'JB');
  if (cue && aim) drawAim(context, cue, balls, aim);

  context.font = 'bold 21px monospace';
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  for (const ball of balls) {
    circle(context, ball, BALL_RADIUS);
    context.fillStyle = ball.id === 'JB' ? '#fff' : COLORS[ball.id];
    context.fill();
    context.strokeStyle = '#0b2024';
    context.lineWidth = 2;
    context.stroke();
    context.fillStyle = '#102024';
    context.fillText(ball.id, ball.x, ball.y + 1);
  }
}

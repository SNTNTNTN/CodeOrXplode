import { hypot } from '../../src/deterministic-math.js';
import {
  BALL_RADIUS, compareIds, directionOf, distance, POCKET_RADIUS, POCKETS, TABLE_HEIGHT, TABLE_WIDTH,
  type Ball, type BallId, type Point, type PoolShot,
} from './table.js';

export const STEPS_PER_SECOND = 120;
export const MAX_SHOT_STEPS = 288;
export const MIN_SHOT_MS = 1500;
const FRICTION_PER_STEP = 260 / STEPS_PER_SECOND;
const MAX_SPEED = 600;
const DIAMETER = 2 * BALL_RADIUS;

type MovingBall = { id: BallId; x: number; y: number; vx: number; vy: number };
export type PocketEvent = { readonly step: number; readonly ballId: BallId; readonly pocket: number };
export type Simulation = {
  readonly balls: readonly Ball[];
  readonly pocketed: readonly PocketEvent[];
  readonly steps: number;
};

function reflectAtCushions(ball: MovingBall): void {
  const maxX = TABLE_WIDTH - BALL_RADIUS;
  const maxY = TABLE_HEIGHT - BALL_RADIUS;
  if (ball.x <= BALL_RADIUS) {
    ball.x = BALL_RADIUS;
    ball.vx = Math.abs(ball.vx);
  } else if (ball.x >= maxX) {
    ball.x = maxX;
    ball.vx = -Math.abs(ball.vx);
  }
  if (ball.y <= BALL_RADIUS) {
    ball.y = BALL_RADIUS;
    ball.vy = Math.abs(ball.vy);
  } else if (ball.y >= maxY) {
    ball.y = maxY;
    ball.vy = -Math.abs(ball.vy);
  }
}

function collide(first: MovingBall, second: MovingBall): void {
  const dx = second.x - first.x;
  const dy = second.y - first.y;
  const separation = hypot(dx, dy);
  if (separation >= DIAMETER) return;

  const nx = separation === 0 ? 1 : dx / separation;
  const ny = separation === 0 ? 0 : dy / separation;
  const correction = (DIAMETER - separation) / 2;
  first.x -= correction * nx;
  first.y -= correction * ny;
  second.x += correction * nx;
  second.y += correction * ny;

  const closingSpeed = (first.vx - second.vx) * nx + (first.vy - second.vy) * ny;
  if (closingSpeed <= 0) return;
  first.vx -= closingSpeed * nx;
  first.vy -= closingSpeed * ny;
  second.vx += closingSpeed * nx;
  second.vy += closingSpeed * ny;
}

function applyFriction(ball: MovingBall): void {
  const speed = hypot(ball.vx, ball.vy);
  const retained = speed <= FRICTION_PER_STEP ? 0 : (speed - FRICTION_PER_STEP) / speed;
  ball.vx *= retained;
  ball.vy *= retained;
}

function positions(balls: readonly MovingBall[]): Ball[] {
  return balls.map(({ id, x, y }) => ({ id, x, y }));
}

export function findCueRespawn(balls: readonly Ball[]): Point {
  const isFree = (point: Point) => balls.every((ball) => distance(point, ball) >= DIAMETER + 1)
    && POCKETS.every((pocket) => distance(point, pocket) > POCKET_RADIUS + BALL_RADIUS);
  const preferred = { x: TABLE_WIDTH / 4, y: TABLE_HEIGHT / 2 };
  if (isFree(preferred)) return preferred;

  for (let y = 54; y <= TABLE_HEIGHT - 54; y += 38) {
    for (let x = 54; x <= TABLE_WIDTH - 54; x += 38) {
      if (isFree({ x, y })) return { x, y };
    }
  }
  throw new Error('No clear position for the cue ball');
}

export function simulateShot(
  table: readonly Ball[],
  shot: PoolShot,
  recordFrame?: (step: number, balls: readonly Ball[]) => void,
): Simulation {
  const direction = directionOf(shot.angle);
  const speed = shot.power * MAX_SPEED;
  let balls: MovingBall[] = [...table].sort((a, b) => compareIds(a.id, b.id)).map((ball) => ({
    ...ball,
    vx: ball.id === 'JB' ? direction.x * speed : 0,
    vy: ball.id === 'JB' ? direction.y * speed : 0,
  }));
  const pocketed: PocketEvent[] = [];
  let steps = 0;
  recordFrame?.(steps, positions(balls));

  while (steps < MAX_SHOT_STEPS && balls.some(({ vx, vy }) => vx !== 0 || vy !== 0)) {
    steps++;
    for (const ball of balls) {
      ball.x += ball.vx / STEPS_PER_SECOND;
      ball.y += ball.vy / STEPS_PER_SECOND;
    }

    balls = balls.filter((ball) => {
      const pocket = POCKETS.findIndex((point) => distance(point, ball) <= POCKET_RADIUS);
      if (pocket < 0) return true;
      pocketed.push({ step: steps, ballId: ball.id, pocket });
      return false;
    });

    for (const ball of balls) reflectAtCushions(ball);
    for (let pass = 0; pass < 2; pass++) {
      for (const [index, first] of balls.entries()) {
        for (let other = index + 1; other < balls.length; other++) collide(first, balls[other]!);
      }
      for (const ball of balls) reflectAtCushions(ball);
    }
    for (const ball of balls) applyFriction(ball);
    recordFrame?.(steps, positions(balls));
  }

  const settled = positions(balls);
  if (!settled.some(({ id }) => id === 'JB')) {
    settled.push({ id: 'JB', ...findCueRespawn(settled) });
    settled.sort((a, b) => compareIds(a.id, b.id));
  }
  return { balls: settled, pocketed, steps };
}

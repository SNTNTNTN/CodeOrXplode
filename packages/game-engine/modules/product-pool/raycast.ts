import {
  BALL_RADIUS, compareIds, directionOf, POCKET_RADIUS, POCKETS, TABLE_HEIGHT, TABLE_WIDTH,
  type Ball, type Point,
} from './table.js';

const EPSILON = 1e-8;

export type AimSegment = { readonly from: Point; readonly to: Point };
export type AimContact = { readonly ball: Ball; readonly ghost: Point; readonly direction: Point };
export type AimGuide = { readonly segments: readonly AimSegment[]; readonly contact?: AimContact };

function pointAt(origin: Point, direction: Point, travel: number): Point {
  return { x: origin.x + direction.x * travel, y: origin.y + direction.y * travel };
}

function intersectCircle(origin: Point, direction: Point, center: Point, radius: number): number {
  const x = center.x - origin.x;
  const y = center.y - origin.y;
  const projection = x * direction.x + y * direction.y;
  const discriminant = radius * radius - (x * x + y * y - projection * projection);
  if (discriminant < 0 || projection <= 0) return Infinity;
  return Math.max(0, projection - Math.sqrt(discriminant));
}

function findContact(origin: Point, direction: Point, balls: readonly Ball[], limit: number): AimContact | undefined {
  let travel = limit;
  let closest: Ball | undefined;
  for (const ball of balls) {
    if (ball.id === 'JB') continue;
    const distance = intersectCircle(origin, direction, ball, 2 * BALL_RADIUS);
    if (distance < travel || (distance === travel && closest && compareIds(ball.id, closest.id) < 0)) {
      travel = distance;
      closest = ball;
    }
  }
  if (!closest) return undefined;
  const ghost = pointAt(origin, direction, travel);
  return {
    ball: closest,
    ghost,
    direction: { x: (closest.x - ghost.x) / (2 * BALL_RADIUS), y: (closest.y - ghost.y) / (2 * BALL_RADIUS) },
  };
}

export function traceAim(cue: Point, angle: number, balls: readonly Ball[]): AimGuide {
  let origin = cue;
  let direction = directionOf(angle);
  const segments: AimSegment[] = [];
  for (let bounce = 0; bounce <= 1; bounce++) {
    const wallX = direction.x > 0 ? TABLE_WIDTH - BALL_RADIUS : BALL_RADIUS;
    const wallY = direction.y > 0 ? TABLE_HEIGHT - BALL_RADIUS : BALL_RADIUS;
    const tx = Math.abs(direction.x) > EPSILON ? (wallX - origin.x) / direction.x : Infinity;
    const ty = Math.abs(direction.y) > EPSILON ? (wallY - origin.y) / direction.y : Infinity;
    const wall = Math.max(0, Math.min(tx, ty));
    const pocket = Math.min(...POCKETS.map((center) => intersectCircle(origin, direction, center, POCKET_RADIUS)));
    const end = Math.min(pocket, wall);
    const contact = findContact(origin, direction, balls, end);
    if (contact) return { segments: [...segments, { from: origin, to: contact.ghost }], contact };
    const boundary = pointAt(origin, direction, end);
    segments.push({ from: origin, to: boundary });
    if (pocket <= wall) break;
    direction = {
      x: Math.abs(wall - tx) <= EPSILON ? -direction.x : direction.x,
      y: Math.abs(wall - ty) <= EPSILON ? -direction.y : direction.y,
    };
    origin = boundary;
  }
  return { segments };
}

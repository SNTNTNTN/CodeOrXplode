import { cos, hypot, sin } from '../../src/deterministic-math.js';
import type { ProductCode } from './questions.js';

export type Point = { readonly x: number; readonly y: number };
export type BallId = ProductCode | 'JB';
export type Ball = Point & { readonly id: BallId };
export type PoolShot = { readonly angle: number; readonly power: number };

export const PRODUCT_POOL_ID = 'product-pool';
export const TABLE_WIDTH = 640;
export const TABLE_HEIGHT = 360;
export const BALL_RADIUS = 18;
export const POCKET_RADIUS = 28;
export const MIN_POWER = 0.12;
export const FULL_PULL_DISTANCE = 104;
export const FULL_TURN = 2 * Math.PI;
export const POCKETS: readonly Point[] = [
  { x: 0, y: 0 }, { x: TABLE_WIDTH / 2, y: 0 }, { x: TABLE_WIDTH, y: 0 },
  { x: 0, y: TABLE_HEIGHT }, { x: TABLE_WIDTH / 2, y: TABLE_HEIGHT }, { x: TABLE_WIDTH, y: TABLE_HEIGHT },
];

export function directionOf(angle: number): Point {
  return { x: cos(angle), y: sin(angle) };
}

export function distance(a: Point, b: Point): number {
  return hypot(a.x - b.x, a.y - b.y);
}

export function compareIds(a: BallId, b: BallId): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

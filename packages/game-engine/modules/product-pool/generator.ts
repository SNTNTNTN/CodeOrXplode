import { atan2, hypot } from '../../src/deterministic-math.js';
import { simulateShot } from './physics.js';
import { PRODUCTS, QUESTIONS, type ProductCode } from './questions.js';
import { traceAim } from './raycast.js';
import { BALL_RADIUS, compareIds, directionOf, FULL_PULL_DISTANCE, POCKETS, TABLE_HEIGHT, TABLE_WIDTH, type Ball, type Point, type PoolShot } from './table.js';

export const MAX_LAYOUT_ATTEMPTS = 8;

export type PoolPublicState = {
  readonly prompt: string;
  readonly balls: readonly Ball[];
  readonly solved: boolean;
};

const LAYOUT_SLOTS = [78, 180, 282].flatMap((y) => [85, 240, 400, 555].map((x) => ({ x, y })));
const FALLBACK_DISTRACTORS: readonly Point[] = [
  { x: 110, y: 85 }, { x: 530, y: 85 }, { x: 110, y: 275 }, { x: 530, y: 275 },
];

function takeRandom<T>(pool: T[], random: () => number): T {
  return pool.splice(Math.floor(random() * pool.length), 1)[0]!;
}

export function findDirectPot(balls: readonly Ball[], targetId: ProductCode): PoolShot | undefined {
  const cue = balls.find(({ id }) => id === 'JB');
  const target = balls.find(({ id }) => id === targetId);
  if (!cue || !target) return undefined;

  for (const pocket of POCKETS) {
    const pocketDistance = hypot(pocket.x - target.x, pocket.y - target.y);
    if (pocketDistance === 0) continue;
    const ghost = {
      x: target.x - 2 * BALL_RADIUS * (pocket.x - target.x) / pocketDistance,
      y: target.y - 2 * BALL_RADIUS * (pocket.y - target.y) / pocketDistance,
    };
    const angle = atan2(ghost.y - cue.y, ghost.x - cue.x);
    const guide = traceAim(cue, angle, balls);
    if (guide.contact?.ball.id !== targetId || guide.segments.length !== 1) continue;

    for (const power of [0.8, 1]) {
      const aim = directionOf(angle);
      const pullX = cue.x - aim.x * FULL_PULL_DISTANCE * power;
      const pullY = cue.y - aim.y * FULL_PULL_DISTANCE * power;
      if (pullX < 10 || pullX > TABLE_WIDTH - 10 || pullY < 10 || pullY > TABLE_HEIGHT - 10) continue;

      const shot = { angle, power };
      const { pocketed } = simulateShot(balls, shot);
      if (pocketed.length === 1 && pocketed[0]?.ballId === targetId) return shot;
    }
  }
  return undefined;
}

export function generatePool(
  random: () => number,
  attempts = MAX_LAYOUT_ATTEMPTS,
): { publicState: PoolPublicState; solution: ProductCode } {
  const question = QUESTIONS[Math.floor(random() * QUESTIONS.length)]!;
  const available = (Object.keys(PRODUCTS) as ProductCode[]).filter((id) => id !== question.answer);
  const distractorCount = 3 + Math.floor(random() * 2);
  const distractors = Array.from({ length: distractorCount }, () => takeRandom(available, random));
  const ids = ['JB', question.answer, ...distractors] as const;

  for (let attempt = 0; attempt < attempts; attempt++) {
    const slots = [...LAYOUT_SLOTS];
    const balls = ids.map((id) => {
      const slot = takeRandom(slots, random);
      return { id, x: slot.x + (random() - 0.5) * 48, y: slot.y + (random() - 0.5) * 32 };
    });
    if (findDirectPot(balls, question.answer)) {
      return { publicState: { prompt: question.prompt, balls: balls.sort((a, b) => compareIds(a.id, b.id)), solved: false }, solution: question.answer };
    }
  }

  const balls: Ball[] = [
    { id: 'JB', x: 320, y: 225 },
    { id: question.answer, x: 320, y: 95 },
    ...distractors.map((id, index) => ({ id, ...FALLBACK_DISTRACTORS[index]! })),
  ];
  return { publicState: { prompt: question.prompt, balls: balls.sort((a, b) => compareIds(a.id, b.id)), solved: false }, solution: question.answer };
}

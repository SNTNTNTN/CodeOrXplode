import { describe, expect, it } from 'vitest';
import { createPrng, deriveModuleSeed, type EngineAction, type RoundSettings } from '../../src/index.js';
import { findDirectPot, generatePool } from './generator.js';
import { getProductPoolManual } from './manual.js';
import { findCueRespawn, MAX_SHOT_STEPS, simulateShot } from './physics.js';
import { PRODUCTS, QUESTIONS, type ProductCode } from './questions.js';
import { traceAim } from './raycast.js';
import { createProductPoolRound } from './round.js';
import { BALL_RADIUS, compareIds, distance, POCKETS, PRODUCT_POOL_ID, type Ball } from './table.js';
import { evaluatePoolShot, isPoolShot } from './validation.js';

const SETTINGS: RoundSettings = {
  durationMs: 60_000, maxStrikes: 3, strikePenaltyMs: 0, mode: 'solo', difficulty: 'easy',
};

const SIMPLE_TABLE: readonly Ball[] = [
  { id: 'JB', x: 320, y: 225 }, { id: 'WS', x: 320, y: 95 }, { id: 'IJ', x: 110, y: 85 },
];

describe('Product Pool generation', () => {
  it('has 10–12 unique questions covering every product', () => {
    expect(QUESTIONS.length).toBeGreaterThanOrEqual(10);
    expect(QUESTIONS.length).toBeLessThanOrEqual(12);
    expect(new Set(QUESTIONS.map(({ prompt }) => prompt)).size).toBe(QUESTIONS.length);
    expect(new Set(QUESTIONS.map(({ answer }) => answer))).toEqual(new Set(Object.keys(PRODUCTS)));
  });

  it('produces the same puzzle, layout and replay from the same versioned seed', () => {
    const seed = deriveModuleSeed('same', PRODUCT_POOL_ID);
    const first = generatePool(createPrng(seed));
    const second = generatePool(createPrng(seed));
    expect(second).toEqual(first);
    expect(generatePool(createPrng(deriveModuleSeed('same', PRODUCT_POOL_ID, 'other')))).not.toEqual(first);
    const shot = findDirectPot(first.publicState.balls, first.solution)!;
    const framesA: (readonly Ball[])[] = [];
    const framesB: (readonly Ball[])[] = [];
    expect(simulateShot(second.publicState.balls, shot, (_, balls) => framesB.push(balls))).toEqual(
      simulateShot(first.publicState.balls, shot, (_, balls) => framesA.push(balls)),
    );
    expect(framesA).toEqual(framesB);
  });

  it('produces an unobstructed winning shot for 200 versioned seeds', () => {
    const counts = new Set<number>();
    for (let seed = 0; seed < 200; seed++) {
      const { publicState, solution } = generatePool(createPrng(deriveModuleSeed(String(seed), PRODUCT_POOL_ID)));
      const { balls } = publicState;
      const shot = findDirectPot(balls, solution);
      expect(shot, `seed ${seed}`).toBeDefined();
      expect(simulateShot(balls, shot!).pocketed.map(({ ballId }) => ballId)).toEqual([solution]);
      expect(new Set(balls.map(({ id }) => id)).size).toBe(balls.length);
      expect(balls.map(({ id }) => id)).toEqual(balls.map(({ id }) => id).sort(compareIds));
      expect(balls.filter(({ id }) => id === 'JB')).toHaveLength(1);
      for (const [index, ball] of balls.entries()) {
        expect(balls.slice(index + 1).every((other) => distance(ball, other) >= 2 * BALL_RADIUS)).toBe(true);
      }
      counts.add(balls.length - 1);
    }
    expect(counts).toEqual(new Set([4, 5]));
  });

  it.each([0, 0.5, 0.999])('provides a deterministic, playable fallback with draw %s', (draw) => {
    const fallback = generatePool(() => draw, 0);
    const { publicState, solution } = fallback;
    expect(generatePool(() => draw, 0)).toEqual(fallback);
    const shot = findDirectPot(publicState.balls, solution)!;
    expect(simulateShot(publicState.balls, shot).pocketed.map(({ ballId }) => ballId)).toEqual([solution]);
  });

  it('exposes the prompt and sorted ball positions, and publishes an instance-independent manual', () => {
    const game = createProductPoolRound('private-seed', 'pool');
    expect(Object.keys(game.getPublicState(game.initialRound)).sort()).toEqual(['balls', 'prompt', 'solved']);
    for (const ball of game.getPublicState(game.initialRound).balls) {
      expect(Object.keys(ball).sort()).toEqual(['id', 'x', 'y']);
    }
    const manual = getProductPoolManual('easy');
    expect(manual.visibleInformation).toEqual(Object.entries(PRODUCTS).map(([code, name]) => `${code} — ${name}`));
    expect(JSON.stringify(manual)).not.toMatch(/private-seed|solution|answer|Which dedicated/);
  });
});

describe('aim and physics', () => {
  it('sweeps at radius 2R and shows the first contact, ghost and neutral normal', () => {
    const cue = { id: 'JB', x: 100, y: 180 } as const;
    const first = { id: 'CL', x: 235, y: 210 } as const;
    const far = { id: 'DG', x: 330, y: 180 } as const;

    const guide = traceAim(cue, 0, [far, first, cue]);
    expect(guide.segments).toHaveLength(1);
    expect(guide.contact?.ball).toEqual(first);
    expect(guide.contact?.ghost.y).toBe(180);
    expect(distance(guide.contact!.ghost, first)).toBeCloseTo(2 * BALL_RADIUS);
    expect(Math.hypot(guide.contact!.direction.x, guide.contact!.direction.y)).toBeCloseTo(1);
  });

  it('reflects the aim ray and the moving cue ball at the side cushion', () => {
    const cue = { id: 'JB', x: 600, y: 180 } as const;
    const guide = traceAim(cue, 0, [cue]);
    expect(guide.segments).toHaveLength(2);
    expect(guide.segments[0]?.to.x).toBe(622);
    expect(guide.segments[1]?.to.x).toBe(18);
    const track: number[] = [];
    const result = simulateShot([cue], { angle: 0, power: 0.35 }, (_, balls) => track.push(balls[0]!.x));
    expect(Math.max(...track)).toBe(622);
    expect(result.balls[0]!.x).toBeLessThan(620);
    expect(result.steps).toBeLessThan(MAX_SHOT_STEPS);
  });

  it('transfers momentum on a head-on hit and keeps the balls apart', () => {
    const cue = { id: 'JB', x: 100, y: 180 } as const;
    const object = { id: 'GO', x: 145, y: 180 } as const;
    const { balls } = simulateShot([cue, object], { angle: 0, power: 0.4 });
    const cueAfter = balls.find(({ id }) => id === 'JB')!;
    const objectAfter = balls.find(({ id }) => id === 'GO')!;
    expect(cueAfter.x).toBeCloseTo(109, 0);
    expect(objectAfter.x).toBeGreaterThan(220);
    expect(distance(cueAfter, objectAfter)).toBeGreaterThanOrEqual(2 * BALL_RADIUS);
    expect(cueAfter.y).toBe(180);
    expect(objectAfter.y).toBe(180);
  });

  it('captures in a pocket and respawns JB without overlaps', () => {
    const blocker = { id: 'PC', x: 160, y: 180 } as const;
    const result = simulateShot([{ id: 'JB', x: 320, y: 85 }, blocker], { angle: -Math.PI / 2, power: 0.7 });
    expect(result.pocketed).toEqual([{ step: expect.any(Number), ballId: 'JB', pocket: 1 }]);
    const cue = result.balls.find(({ id }) => id === 'JB')!;
    expect(cue).toEqual({ id: 'JB', ...findCueRespawn([blocker]) });
    expect(distance(cue, blocker)).toBeGreaterThan(2 * BALL_RADIUS);
    expect(POCKETS.every((pocket) => distance(cue, pocket) > BALL_RADIUS)).toBe(true);
  });

  it('orders pockets in one tick by ball ID independent of input order', () => {
    const balls: Ball[] = [
      { id: 'IJ', x: 622, y: 18 }, { id: 'GO', x: 18, y: 18 }, { id: 'JB', x: 320, y: 180 },
    ];
    const shot = { angle: 0, power: 0.12 };
    const result = simulateShot(balls, shot);
    expect(result.pocketed).toEqual([{ step: 1, ballId: 'GO', pocket: 0 }, { step: 1, ballId: 'IJ', pocket: 2 }]);
    expect(simulateShot([...balls].reverse(), shot)).toEqual(result);
    expect(evaluatePoolShot({ balls, prompt: 'task', solved: false }, 'IJ', shot)).toMatchObject({
      strike: true, publicState: { solved: true },
    });
  });
});

describe('shot validation and round', () => {
  it.each([
    null, {}, { angle: NaN, power: 0.5 }, { angle: Infinity, power: 0.5 }, { angle: 7, power: 0.5 },
    { angle: 0, power: '1' }, { angle: 0, power: 0.01 }, { angle: 0, power: 1.01 },
    { angle: 0, power: Infinity }, { angle: 0, power: 1, pottedBalls: ['IJ'] },
  ])('rejects an invalid payload %j', (payload) => {
    expect(isPoolShot(payload)).toBe(false);
  });

  it('solves on the correct product, and issues a strike for a wrong one', () => {
    const state = { balls: SIMPLE_TABLE, prompt: 'task', solved: false };
    const shot = { angle: -Math.PI / 2, power: 0.8 };
    expect(evaluatePoolShot(state, 'WS', shot)).toMatchObject({ strike: false, publicState: { solved: true } });
    const wrong = evaluatePoolShot(state, 'IJ', shot);
    expect(wrong.strike).toBe(true);
    expect(wrong.publicState.solved).toBe(false);
    expect(wrong.publicState.balls.map(({ id }) => id)).toEqual(['IJ', 'JB']);
  });

  it('treats an empty shot as neutral', () => {
    const shot = { angle: Math.PI, power: 0.12 };
    expect(evaluatePoolShot({ balls: SIMPLE_TABLE, prompt: 'task', solved: false }, 'WS', shot)).toMatchObject({
      simulation: { pocketed: [] }, strike: false, publicState: { solved: false },
    });
  });

  it('locks during playback, settles once and rejects a repeated or stale action', () => {
    const game = createProductPoolRound('pool-playtest', 'pool');
    const state = game.start(100, SETTINGS);
    const target = state.round.snapshot.modules[0]!.solution as ProductCode;
    const publicState = game.getPublicState(state);
    const pot = findDirectPot(publicState.balls, target)!;
    const action: EngineAction = { actionId: 'shot', moduleId: PRODUCT_POOL_ID, sessionId: 'pool', revision: 0, payload: pot };

    expect(game.submitShot(state, { ...action, payload: { angle: NaN, power: 1 } }, 120)).toBe(state);
    const playing = game.submitShot(state, action, 120);
    expect(playing.activeShot?.playback.durationMs).toBeGreaterThanOrEqual(1500);
    expect(playing.activeShot?.playback.durationMs).toBeLessThanOrEqual(2400);
    expect(game.submitShot(playing, { ...action, actionId: 'another' }, 130)).toBe(playing);
    expect(game.getPublicState(playing)).toEqual(publicState);

    const finishAt = 120 + playing.activeShot!.playback.durationMs;
    expect(game.settleShot(playing, finishAt - 1)).toBe(playing);
    const settled = game.settleShot(playing, finishAt);
    expect(settled).toMatchObject({ lastShot: { solved: true, strike: false }, round: { status: 'solved', strikes: 0 } });
    expect(game.settleShot(settled, finishAt + 1)).toBe(settled);
    expect(game.submitShot(settled, { ...action, revision: 1 }, finishAt + 1)).toBe(settled);
  });

  it('charges exactly one strike for a wrong pot and ignores the same action at the new revision', () => {
    let fixture: { game: ReturnType<typeof createProductPoolRound>; pot: NonNullable<ReturnType<typeof findDirectPot>> } | undefined;
    for (let seed = 0; seed < 20 && !fixture; seed++) {
      const game = createProductPoolRound('wrong-' + seed, 'pool');
      const target = game.initialRound.round.snapshot.modules[0]!.solution;
      const balls = game.getPublicState(game.initialRound).balls;
      for (const { id } of balls) {
        if (id === 'JB' || id === target) continue;
        const pot = findDirectPot(balls, id);
        if (pot) {
          fixture = { game, pot };
          break;
        }
      }
    }
    expect(fixture).toBeDefined();
    const { game, pot } = fixture!;
    const state = game.start(100, SETTINGS);
    const action: EngineAction = { actionId: 'wrong', moduleId: PRODUCT_POOL_ID, sessionId: 'pool', revision: 0, payload: pot };
    const playing = game.submitShot(state, action, 120);
    const settled = game.settleShot(playing, 2520);
    expect(settled).toMatchObject({ lastShot: { strike: true }, round: { status: 'playing', strikes: 1 } });
    expect(game.submitShot(settled, { ...action, revision: 1 }, 2521)).toBe(settled);
    expect(game.submitShot(settled, { ...action, actionId: 'new' }, 2522)).toBe(settled);
  });
});

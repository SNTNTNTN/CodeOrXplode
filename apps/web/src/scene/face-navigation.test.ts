import { describe, expect, it } from 'vitest';
import { FACE_ORIENTATIONS } from './device-faces.js';
import {
  createFaceNavigation,
  DEFAULT_TRANSITION_MS,
  getOrientation,
  isTransitioning,
  MAX_TRANSITION_MS,
  MIN_TRANSITION_MS,
  requestFace,
  selectModule,
  settleFaceNavigation,
  stepFace,
  syncFaces,
} from './face-navigation.js';
import { angleBetweenQuaternions } from './quaternion.js';
import { LATERAL_PLACEMENTS } from './scene-fixtures.js';
import { buildSceneLayout } from './scene-layout.js';

const LATERAL = ['front', 'right', 'back', 'left'] as const;
const DURATION = DEFAULT_TRANSITION_MS;

describe('face navigation', () => {
  it('uses a default transition between 500 and 700 ms', () => {
    expect(DEFAULT_TRANSITION_MS).toBeGreaterThanOrEqual(MIN_TRANSITION_MS);
    expect(DEFAULT_TRANSITION_MS).toBeLessThanOrEqual(MAX_TRANSITION_MS);
  });

  it('starts on the first available face or a valid initial face', () => {
    expect(createFaceNavigation(LATERAL).face).toBe('front');
    expect(createFaceNavigation(['right', 'left']).face).toBe('right');
    expect(createFaceNavigation(LATERAL, 'back').face).toBe('back');
    expect(createFaceNavigation(LATERAL, 'top').face).toBe('front');
    expect(createFaceNavigation([]).face).toBeNull();
  });

  it('animates to the target orientation and settles there', () => {
    const { state, outcome } = requestFace(createFaceNavigation(LATERAL), 'right', 1000, DURATION);

    expect(outcome).toBe('started');
    expect(state.face).toBe('right');
    expect(angleBetweenQuaternions(getOrientation(state, 1000), FACE_ORIENTATIONS.front)).toBeCloseTo(0, 6);
    const midway = angleBetweenQuaternions(getOrientation(state, 1000 + DURATION / 2), FACE_ORIENTATIONS.front);
    expect(midway).toBeGreaterThan(0.1);
    expect(midway).toBeLessThan(Math.PI / 2 - 0.1);
    expect(isTransitioning(state, 1000 + DURATION - 1)).toBe(true);
    expect(isTransitioning(state, 1000 + DURATION)).toBe(false);
    expect(angleBetweenQuaternions(getOrientation(state, 1000 + DURATION), FACE_ORIENTATIONS.right)).toBeCloseTo(0, 6);
    expect(settleFaceNavigation(state, 1000 + DURATION).transition).toBeNull();
    expect(settleFaceNavigation(state, 1000 + 10)).toBe(state);
  });

  it('ignores rapid repeated selections until the running transition finishes', () => {
    let state = createFaceNavigation(LATERAL);
    const first = requestFace(state, 'right', 0, DURATION);
    state = first.state;

    for (const [face, at] of [['back', 10], ['left', 50], ['front', 300], ['back', DURATION - 1]] as const) {
      const result = requestFace(state, face, at, DURATION);
      expect(result.outcome).toBe('busy');
      expect(result.state).toBe(state);
    }
    expect(stepFace(state, 1, 200, DURATION).outcome).toBe('busy');
    expect(state.face).toBe('right');
    expect(angleBetweenQuaternions(getOrientation(state, DURATION), FACE_ORIENTATIONS.right)).toBeCloseTo(0, 6);

    const next = requestFace(state, 'back', DURATION, DURATION);
    expect(next.outcome).toBe('started');
    expect(next.state.transition?.fromFace).toBe('right');
    expect(angleBetweenQuaternions(next.state.transition!.from, FACE_ORIENTATIONS.right)).toBeCloseTo(0, 6);
  });

  it('accepts a new selection after an unsettled but finished transition', () => {
    const { state } = requestFace(createFaceNavigation(LATERAL), 'left', 0, DURATION);
    const result = requestFace(state, 'front', DURATION + 5, DURATION);

    expect(result.outcome).toBe('started');
    expect(angleBetweenQuaternions(result.state.transition!.from, FACE_ORIENTATIONS.left)).toBeCloseTo(0, 6);
  });

  it('reports unchanged and unavailable faces without starting a transition', () => {
    const state = createFaceNavigation(LATERAL);
    expect(requestFace(state, 'front', 0, DURATION)).toEqual({ state, outcome: 'unchanged' });
    expect(requestFace(state, 'top', 0, DURATION)).toEqual({ state, outcome: 'unavailable' });
    expect(stepFace(createFaceNavigation([]), 1, 0, DURATION).outcome).toBe('unavailable');
  });

  it('switches instantly with a zero duration and falls back to the default for invalid durations', () => {
    const instant = requestFace(createFaceNavigation(LATERAL), 'back', 0, 0).state;
    expect(instant).toMatchObject({ face: 'back', transition: null });
    expect(requestFace(createFaceNavigation(LATERAL), 'back', 0, Number.NaN).state.transition?.durationMs).toBe(DEFAULT_TRANSITION_MS);
  });

  it('steps forward and backward through the available faces', () => {
    expect(stepFace(createFaceNavigation(LATERAL), 1, 0, 0).state.face).toBe('right');
    expect(stepFace(createFaceNavigation(LATERAL), -1, 0, 0).state.face).toBe('left');
  });

  it('keeps the face when the layout still has it and resets when it disappears', () => {
    const state = createFaceNavigation(LATERAL, 'back');
    expect(syncFaces(state, [...LATERAL])).toBe(state);
    expect(syncFaces(state, ['back', 'left']).face).toBe('back');
    expect(syncFaces(state, ['front', 'left'])).toMatchObject({ face: 'front', transition: null });
  });
});

describe('module selection', () => {
  const layout = buildSceneLayout(LATERAL_PLACEMENTS);

  it('returns the instance ID of a module on the current face', () => {
    const state = createFaceNavigation(layout.faces);
    expect(selectModule(state, layout, 'front:2', 0)).toBe('front:2');
    expect(selectModule(state, layout, 'front:0', 0)).toBe('front:0');
  });

  it('refuses modules on other faces, unknown IDs and selections during a transition', () => {
    const state = createFaceNavigation(layout.faces);
    expect(selectModule(state, layout, 'right:1', 0)).toBeNull();
    expect(selectModule(state, layout, 'missing', 0)).toBeNull();

    const turning = requestFace(state, 'right', 0, DURATION).state;
    expect(selectModule(turning, layout, 'right:1', DURATION / 2)).toBeNull();
    expect(selectModule(turning, layout, 'front:0', DURATION / 2)).toBeNull();
    expect(selectModule(turning, layout, 'right:1', DURATION)).toBe('right:1');
  });
});

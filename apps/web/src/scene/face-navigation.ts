import { FACE_ORIENTATIONS, getAdjacentFace, type DeviceFace, type FaceStep } from './device-faces.js';
import { easeInOutCubic, IDENTITY_QUATERNION, slerpQuaternions, type Quaternion } from './quaternion.js';
import { findModuleOnFace, type SceneLayout } from './scene-layout.js';

export const DEFAULT_TRANSITION_MS = 600;
export const MIN_TRANSITION_MS = 500;
export const MAX_TRANSITION_MS = 700;

export interface FaceTransition {
  readonly from: Quaternion;
  readonly fromFace: DeviceFace;
  readonly startedAtMs: number;
  readonly durationMs: number;
}

export interface FaceNavigationState {
  readonly faces: readonly DeviceFace[];
  readonly face: DeviceFace | null;
  readonly transition: FaceTransition | null;
}

export type FaceRequestOutcome = 'started' | 'unchanged' | 'busy' | 'unavailable';

export interface FaceRequestResult {
  readonly state: FaceNavigationState;
  readonly outcome: FaceRequestOutcome;
}

export function normalizeTransitionMs(durationMs: number): number {
  return Number.isFinite(durationMs) && durationMs >= 0 ? durationMs : DEFAULT_TRANSITION_MS;
}

export function createFaceNavigation(faces: readonly DeviceFace[], initialFace?: DeviceFace): FaceNavigationState {
  const face = initialFace && faces.includes(initialFace) ? initialFace : (faces[0] ?? null);
  return { faces: [...faces], face, transition: null };
}

function sameFaces(a: readonly DeviceFace[], b: readonly DeviceFace[]): boolean {
  return a.length === b.length && a.every((face, index) => face === b[index]);
}

export function syncFaces(state: FaceNavigationState, faces: readonly DeviceFace[]): FaceNavigationState {
  if (sameFaces(state.faces, faces)) {
    return state;
  }
  if (state.face !== null && faces.includes(state.face)) {
    return { ...state, faces: [...faces] };
  }
  return createFaceNavigation(faces);
}

export function getTransitionProgress(state: FaceNavigationState, nowMs: number): number {
  const { transition } = state;
  if (!transition || transition.durationMs <= 0) {
    return 1;
  }
  return Math.min(1, Math.max(0, (nowMs - transition.startedAtMs) / transition.durationMs));
}

export function isTransitioning(state: FaceNavigationState, nowMs: number): boolean {
  return state.transition !== null && getTransitionProgress(state, nowMs) < 1;
}

export function getOrientation(state: FaceNavigationState, nowMs: number): Quaternion {
  const target = state.face === null ? IDENTITY_QUATERNION : FACE_ORIENTATIONS[state.face];
  if (!state.transition) {
    return target;
  }
  return slerpQuaternions(state.transition.from, target, easeInOutCubic(getTransitionProgress(state, nowMs)));
}

export function settleFaceNavigation(state: FaceNavigationState, nowMs: number): FaceNavigationState {
  return state.transition && !isTransitioning(state, nowMs) ? { ...state, transition: null } : state;
}

export function requestFace(state: FaceNavigationState, face: DeviceFace, nowMs: number, durationMs: number): FaceRequestResult {
  if (!state.faces.includes(face)) {
    return { state, outcome: 'unavailable' };
  }
  if (isTransitioning(state, nowMs)) {
    return { state, outcome: 'busy' };
  }
  const settled = settleFaceNavigation(state, nowMs);
  if (settled.face === face) {
    return { state: settled, outcome: 'unchanged' };
  }
  const duration = normalizeTransitionMs(durationMs);
  const transition = duration > 0 && settled.face !== null
    ? { from: getOrientation(settled, nowMs), fromFace: settled.face, startedAtMs: nowMs, durationMs: duration }
    : null;
  return { state: { ...settled, face, transition }, outcome: 'started' };
}

export function stepFace(state: FaceNavigationState, step: FaceStep, nowMs: number, durationMs: number): FaceRequestResult {
  const target = state.face === null ? null : getAdjacentFace(state.faces, state.face, step);
  return target === null ? { state, outcome: 'unavailable' } : requestFace(state, target, nowMs, durationMs);
}

export function selectModule(state: FaceNavigationState, layout: SceneLayout, instanceId: string, nowMs: number): string | null {
  if (state.face === null || isTransitioning(state, nowMs)) {
    return null;
  }
  return findModuleOnFace(layout, state.face, instanceId)?.instanceId ?? null;
}

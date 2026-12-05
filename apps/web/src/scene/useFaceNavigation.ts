import { useEffect, useRef, useState } from 'react';
import type { DeviceFace, FaceStep } from './device-faces.js';
import {
  createFaceNavigation,
  getOrientation,
  requestFace,
  selectModule,
  settleFaceNavigation,
  stepFace,
  syncFaces,
  type FaceNavigationState,
  type FaceRequestResult,
} from './face-navigation.js';
import type { Quaternion } from './quaternion.js';
import type { SceneLayout } from './scene-layout.js';

function nowMs(): number {
  return typeof performance === 'undefined' ? Date.now() : performance.now();
}

export interface FaceNavigationHandle {
  readonly state: FaceNavigationState;
  readonly orientation: Quaternion;
  readonly transitioning: boolean;
  readonly goToFace: (face: DeviceFace) => FaceRequestResult;
  readonly step: (step: FaceStep) => FaceRequestResult;
  readonly selectModule: (layout: SceneLayout, instanceId: string) => string | null;
}

export function useFaceNavigation(faces: readonly DeviceFace[], transitionMs: number): FaceNavigationHandle {
  const [storedState, setStoredState] = useState(() => createFaceNavigation(faces));
  const [frameMs, setFrameMs] = useState(0);
  const state = syncFaces(storedState, faces);
  const stateRef = useRef(state);
  stateRef.current = state;
  const { transition } = state;

  useEffect(() => {
    if (!transition) {
      return undefined;
    }
    let frame = 0;
    const tick = () => {
      const current = nowMs();
      setFrameMs(current);
      if (current >= transition.startedAtMs + transition.durationMs) {
        setStoredState((previous) => settleFaceNavigation(previous, current));
      } else {
        frame = requestAnimationFrame(tick);
      }
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [transition]);

  const apply = (request: (current: FaceNavigationState, at: number) => FaceRequestResult): FaceRequestResult => {
    const at = nowMs();
    const result = request(stateRef.current, at);
    if (result.state !== stateRef.current) {
      stateRef.current = result.state;
      setFrameMs(at);
      setStoredState(result.state);
    }
    return result;
  };

  return {
    state,
    orientation: getOrientation(state, transition ? Math.max(frameMs, transition.startedAtMs) : 0),
    transitioning: transition !== null,
    goToFace: (face) => apply((current, at) => requestFace(current, face, at, transitionMs)),
    step: (direction) => apply((current, at) => stepFace(current, direction, at, transitionMs)),
    selectModule: (layout, instanceId) => selectModule(stateRef.current, layout, instanceId, nowMs()),
  };
}

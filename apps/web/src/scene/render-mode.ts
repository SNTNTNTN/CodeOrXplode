export type SceneRenderMode = '3d' | '2d';

export type SceneRenderPreference = 'auto' | SceneRenderMode;

export interface CanvasLike {
  getContext(contextId: string): unknown;
}

function createBrowserCanvas(): CanvasLike | null {
  return typeof document === 'undefined' ? null : document.createElement('canvas');
}

export function detectWebGL(createCanvas: () => CanvasLike | null = createBrowserCanvas): boolean {
  try {
    const canvas = createCanvas();
    if (!canvas) {
      return false;
    }
    return ['webgl2', 'webgl', 'experimental-webgl'].some((contextId) => canvas.getContext(contextId) != null);
  } catch {
    return false;
  }
}

export function resolveRenderMode(preference: SceneRenderPreference, webglSupported: boolean): SceneRenderMode {
  if (preference === 'auto') {
    return webglSupported ? '3d' : '2d';
  }
  return preference;
}

export function prefersReducedMotion(): boolean {
  return typeof window !== 'undefined'
    && typeof window.matchMedia === 'function'
    && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

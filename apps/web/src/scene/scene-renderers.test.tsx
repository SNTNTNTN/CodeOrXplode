import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { Device2DView } from './Device2DView.js';
import { DeviceCss3DView, getFacePlacementTransform } from './DeviceCss3DView.js';
import { DeviceScene } from './DeviceScene.js';
import { DEVICE_FACES, FACE_ORIENTATIONS, type DeviceFace } from './device-faces.js';
import { FaceNavigationControls } from './FaceNavigationControls.js';
import { detectWebGL, resolveRenderMode, type CanvasLike } from './render-mode.js';
import type { DeviceRendererProps } from './renderer-types.js';
import { engineLayout, LATERAL_PLACEMENTS, SIX_FACE_PLACEMENTS } from './scene-fixtures.js';
import { buildSceneLayout, type ScenePlacement } from './scene-layout.js';
import { click, collectElements, findByProp } from './scene-test-utils.js';

const RENDERERS = { '2d': Device2DView, '3d': DeviceCss3DView } as const;

function rendererProps(placements: readonly ScenePlacement[], face: DeviceFace, overrides: Partial<DeviceRendererProps> = {}): DeviceRendererProps {
  return {
    layout: buildSceneLayout(placements, { 'front:2': 'solved', 'right:1': 'strike' }),
    face,
    orientation: FACE_ORIENTATIONS[face],
    transitioning: false,
    disabled: false,
    onSelectFace: vi.fn(),
    onSelectModule: vi.fn(),
    ...overrides,
  };
}

function moduleButtons(mode: keyof typeof RENDERERS, props: DeviceRendererProps) {
  return findByProp(RENDERERS[mode](props), 'data-instance-id');
}

function selectEveryModule(mode: keyof typeof RENDERERS, placements: readonly ScenePlacement[], face: DeviceFace) {
  const props = rendererProps(placements, face);
  moduleButtons(mode, props).forEach(click);
  return (props.onSelectModule as ReturnType<typeof vi.fn>).mock.calls.map(([instanceId]) => instanceId);
}

describe('2D and 3D renderers', () => {
  it.each(['front', 'right', 'back', 'left'] as const)('return the same instance IDs for the %s face', (face) => {
    const twoD = selectEveryModule('2d', LATERAL_PLACEMENTS, face);
    const threeD = selectEveryModule('3d', LATERAL_PLACEMENTS, face);

    expect(twoD).toEqual(LATERAL_PLACEMENTS.filter((placement) => placement.face === face).map((placement) => placement.instanceId));
    expect(threeD).toEqual(twoD);
  });

  it('return the same instance IDs for an engine generated layout', () => {
    const placements = engineLayout('booth-7');
    for (const face of buildSceneLayout(placements).faces) {
      expect(selectEveryModule('3d', placements, face)).toEqual(selectEveryModule('2d', placements, face));
    }
  });

  it('show the same statuses and slot positions', () => {
    for (const mode of ['2d', '3d'] as const) {
      const buttons = moduleButtons(mode, rendererProps(LATERAL_PLACEMENTS, 'front'));
      expect(buttons.map((button) => [button.props['data-instance-id'], button.props['data-status']])).toEqual([['front:0', 'unsolved'], ['front:2', 'solved']]);
      expect(buttons.map((button) => (button.props.style as { gridColumn: number }).gridColumn)).toEqual([1, 3]);
    }
  });

  it('disable module buttons while turning or when the scene is disabled', () => {
    for (const mode of ['2d', '3d'] as const) {
      expect(moduleButtons(mode, rendererProps(LATERAL_PLACEMENTS, 'front', { transitioning: true })).every((button) => button.props.disabled)).toBe(true);
      expect(moduleButtons(mode, rendererProps(LATERAL_PLACEMENTS, 'front', { disabled: true })).every((button) => button.props.disabled)).toBe(true);
      expect(moduleButtons(mode, rendererProps(LATERAL_PLACEMENTS, 'front')).some((button) => button.props.disabled)).toBe(false);
    }
  });

  it('render only the active face modules as buttons', () => {
    const threeD = collectElements(DeviceCss3DView(rendererProps(LATERAL_PLACEMENTS, 'right')));
    expect(threeD.filter((element) => element.props['data-instance-id']).map((element) => element.props['data-instance-id'])).toEqual(['right:1']);
  });
});

describe('3D renderer with only four lateral faces', () => {
  const props = rendererProps(LATERAL_PLACEMENTS, 'front');
  const faces = collectElements(DeviceCss3DView(props)).filter((element) => element.props['data-device-face']);

  it('draws all six sides of the device body but only lets available faces be selected', () => {
    expect(faces.map((element) => element.props['data-device-face'])).toEqual([...DEVICE_FACES]);
    const selectable = faces.filter((element) => element.type === 'button');
    expect(selectable.map((element) => element.props['data-device-face'])).toEqual(['right', 'back', 'left']);
    expect(faces.find((element) => element.props['data-device-face'] === 'top')?.props['aria-hidden']).toBe('true');
    expect(faces.find((element) => element.props['data-device-face'] === 'bottom')?.props['aria-hidden']).toBe('true');
  });

  it('turns to a tapped visible side', () => {
    click(faces.find((element) => element.props['data-device-face'] === 'right'));
    expect(props.onSelectFace).toHaveBeenCalledWith('right');
  });

  it('positions each face on its own side of the cube', () => {
    expect(getFacePlacementTransform('front')).toBe('matrix3d(1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1) translateZ(calc(var(--cox-device-size) / 2))');
    expect(new Set(DEVICE_FACES.map(getFacePlacementTransform)).size).toBe(6);
  });
});

describe('face navigation controls', () => {
  it('offer only the available faces and step between them', () => {
    const onSelectFace = vi.fn();
    const layout = buildSceneLayout(LATERAL_PLACEMENTS, { 'front:2': 'solved' });
    const elements = collectElements(FaceNavigationControls({ layout, face: 'front', disabled: false, onSelectFace }));
    const faceButtons = elements.filter((element) => element.props['data-face']);

    expect(faceButtons.map((element) => element.props['data-face'])).toEqual(['front', 'right', 'back', 'left']);
    expect(faceButtons[0]!.props['aria-pressed']).toBe(true);
    expect(faceButtons[0]!.props['aria-label']).toBe('Front face, 1 of 2 solved');
    click(elements.find((element) => element.props['aria-label'] === 'Next face: Right'));
    click(elements.find((element) => element.props['aria-label'] === 'Previous face: Left'));
    click(faceButtons[2]);
    expect(onSelectFace.mock.calls).toEqual([['right'], ['left'], ['back']]);
  });

  it('include top and bottom only when the layout uses them', () => {
    const elements = collectElements(FaceNavigationControls({ layout: buildSceneLayout(SIX_FACE_PLACEMENTS), face: 'front', disabled: false, onSelectFace: vi.fn() }));
    expect(elements.filter((element) => element.props['data-face']).map((element) => element.props['data-face'])).toEqual([...DEVICE_FACES]);
  });
});

describe('WebGL detection and render mode', () => {
  const canvas = (contexts: Record<string, unknown>): CanvasLike => ({ getContext: (id) => contexts[id] ?? null });

  it('detects WebGL from any supported context and fails safely', () => {
    expect(detectWebGL(() => canvas({ webgl2: {} }))).toBe(true);
    expect(detectWebGL(() => canvas({ webgl: {} }))).toBe(true);
    expect(detectWebGL(() => canvas({}))).toBe(false);
    expect(detectWebGL(() => null)).toBe(false);
    expect(detectWebGL(() => { throw new Error('blocked'); })).toBe(false);
    expect(detectWebGL()).toBe(false);
  });

  it('falls back to 2D without WebGL unless a mode is forced', () => {
    expect(resolveRenderMode('auto', true)).toBe('3d');
    expect(resolveRenderMode('auto', false)).toBe('2d');
    expect(resolveRenderMode('2d', true)).toBe('2d');
    expect(resolveRenderMode('3d', false)).toBe('3d');
  });
});

describe('DeviceScene', () => {
  it('renders the 2D fallback when WebGL is unavailable', () => {
    const markup = renderToStaticMarkup(<DeviceScene placements={LATERAL_PLACEMENTS} onSelectModule={vi.fn()} />);

    expect(markup).toContain('data-scene-mode="2d"');
    expect(markup).toContain('data-render-mode="2d"');
    expect(markup).toContain('2D view: 3D graphics are not available on this device.');
    expect(markup).toContain('data-instance-id="front:0"');
    expect(markup).not.toContain('data-instance-id="right:1"');
  });

  it('renders the 3D view when forced and shows the same active face modules', () => {
    const markup = renderToStaticMarkup(<DeviceScene placements={LATERAL_PLACEMENTS} renderMode="3d" onSelectModule={vi.fn()} />);

    expect(markup).toContain('data-render-mode="3d"');
    expect(markup).not.toContain('3D graphics are not available');
    expect(markup.match(/data-instance-id="[^"]+"/g)).toEqual(['data-instance-id="front:0"', 'data-instance-id="front:2"']);
  });

  it('explains an empty layout instead of rendering controls', () => {
    const markup = renderToStaticMarkup(<DeviceScene placements={[]} onSelectModule={vi.fn()} />);

    expect(markup).toContain('No modules are placed on this device.');
    expect(markup).not.toContain('<nav');
  });

  it('disables every control when the scene is disabled', () => {
    const markup = renderToStaticMarkup(<DeviceScene placements={LATERAL_PLACEMENTS} disabled onSelectModule={vi.fn()} />);

    expect(markup).toContain('aria-disabled="true"');
    expect(markup).not.toMatch(/<button(?![^>]*disabled)/);
  });
});

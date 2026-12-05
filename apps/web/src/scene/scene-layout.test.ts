import { describe, expect, it } from 'vitest';
import { engineLayout, LATERAL_PLACEMENTS, SIX_FACE_PLACEMENTS } from './scene-fixtures.js';
import { buildSceneLayout, findModuleOnFace, formatModuleLabel, getColumnCount, getSlotPosition, type ScenePlacement } from './scene-layout.js';

describe('scene layout', () => {
  it('derives active faces from the placements in canonical order', () => {
    expect(buildSceneLayout(LATERAL_PLACEMENTS).faces).toEqual(['front', 'right', 'back', 'left']);
    expect(buildSceneLayout(SIX_FACE_PLACEMENTS).faces).toEqual(['front', 'right', 'back', 'left', 'top', 'bottom']);
    expect(buildSceneLayout(LATERAL_PLACEMENTS.filter((placement) => placement.face !== 'right')).faces).toEqual(['front', 'back', 'left']);
    expect(buildSceneLayout([]).faces).toEqual([]);
  });

  it('maps each module to its face, slot position, label and status', () => {
    const layout = buildSceneLayout(LATERAL_PLACEMENTS, { 'front:2': 'solved', 'right:1': 'strike' }, { 'product-pool': 'Product Pool' });

    expect(layout).toMatchObject({ slotCount: 3, columns: 3 });
    expect(layout.modulesByFace.front).toEqual([
      { instanceId: 'front:0', moduleId: 'function-shooter', face: 'front', slot: 0, label: 'Function Shooter', status: 'unsolved', row: 0, column: 0 },
      { instanceId: 'front:2', moduleId: 'product-pool', face: 'front', slot: 2, label: 'Product Pool', status: 'solved', row: 0, column: 2 },
    ]);
    expect(layout.modulesByFace.right[0]).toMatchObject({ instanceId: 'right:1', status: 'strike', column: 1 });
    expect(layout.modulesByFace.top).toEqual([]);
    expect(findModuleOnFace(layout, 'back', 'back:0')?.moduleId).toBe('product-pool');
    expect(findModuleOnFace(layout, 'front', 'back:0')).toBeUndefined();
  });

  it('accepts the engine layout without changes to shared contracts', () => {
    const placements = engineLayout('seed-42');
    const layout = buildSceneLayout(placements);

    expect(placements).toHaveLength(5);
    expect(layout.faces.every((face) => ['front', 'right', 'back', 'left'].includes(face))).toBe(true);
    const mapped = layout.faces.flatMap((face) => layout.modulesByFace[face].map((module) => module.instanceId));
    expect(mapped.sort()).toEqual(placements.map((placement) => placement.instanceId).sort());
  });

  it('drops invalid, duplicate and colliding placements and ignores unknown statuses', () => {
    const placements = [
      { instanceId: 'a', moduleId: 'x', face: 'front', slot: 0 },
      { instanceId: 'a', moduleId: 'x', face: 'back', slot: 0 },
      { instanceId: 'b', moduleId: 'x', face: 'front', slot: 0 },
      { instanceId: 'c', moduleId: 'x', face: 'inside', slot: 1 },
      { instanceId: 'd', moduleId: 'x', face: 'front', slot: -1 },
      { instanceId: 'e', moduleId: 'x', face: 'front', slot: 1.5 },
      { instanceId: '', moduleId: 'x', face: 'left', slot: 0 },
    ] as unknown as ScenePlacement[];
    const layout = buildSceneLayout(placements, { a: 'exploded' as never });

    expect(layout.faces).toEqual(['front']);
    expect(layout.modulesByFace.front.map((module) => [module.instanceId, module.status])).toEqual([['a', 'unsolved']]);
  });

  it('grows the slot grid for layouts with more slots per face', () => {
    expect(getColumnCount(3)).toBe(3);
    expect(getColumnCount(4)).toBe(2);
    expect(getColumnCount(6)).toBe(3);
    expect(getSlotPosition(3, 2)).toEqual({ row: 1, column: 1 });
    expect(buildSceneLayout([{ instanceId: 'a', moduleId: 'x', face: 'front', slot: 5 }])).toMatchObject({ slotCount: 6, columns: 3 });
  });

  it('formats module type IDs as readable labels', () => {
    expect(formatModuleLabel('function-shooter')).toBe('Function Shooter');
    expect(formatModuleLabel('product_pool')).toBe('Product Pool');
    expect(formatModuleLabel('---')).toBe('---');
  });
});

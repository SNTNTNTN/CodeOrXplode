import type { ModulePlacement } from '@codeorxplode/game-engine';
import { DEVICE_FACES, isDeviceFace, sortFaces, type DeviceFace } from './device-faces.js';

export type ModuleStatus = 'unsolved' | 'solved' | 'strike';

export const MODULE_STATUSES: readonly ModuleStatus[] = ['unsolved', 'solved', 'strike'];

export type ScenePlacement = Pick<ModulePlacement, 'instanceId' | 'moduleId' | 'slot'> & { readonly face: DeviceFace };

export interface SceneModule {
  readonly instanceId: string;
  readonly moduleId: string;
  readonly face: DeviceFace;
  readonly slot: number;
  readonly label: string;
  readonly status: ModuleStatus;
  readonly row: number;
  readonly column: number;
}

export interface SceneLayout {
  readonly faces: readonly DeviceFace[];
  readonly slotCount: number;
  readonly columns: number;
  readonly modulesByFace: Readonly<Record<DeviceFace, readonly SceneModule[]>>;
  readonly decalFaces: readonly DeviceFace[];
}

export const MIN_SLOTS_PER_FACE = 3;

export function formatModuleLabel(moduleId: string): string {
  return moduleId
    .split(/[-_\s]+/)
    .filter(Boolean)
    .map((word) => word[0]!.toUpperCase() + word.slice(1))
    .join(' ') || moduleId;
}

export function getColumnCount(slotCount: number): number {
  return slotCount <= MIN_SLOTS_PER_FACE ? slotCount : Math.ceil(Math.sqrt(slotCount));
}

export function getSlotPosition(slot: number, columns: number): { readonly row: number; readonly column: number } {
  return { row: Math.floor(slot / columns), column: slot % columns };
}

function isValidPlacement(placement: ScenePlacement): boolean {
  return typeof placement.instanceId === 'string'
    && placement.instanceId.length > 0
    && typeof placement.moduleId === 'string'
    && isDeviceFace(placement.face)
    && Number.isInteger(placement.slot)
    && placement.slot >= 0;
}

function toStatus(value: unknown): ModuleStatus {
  return MODULE_STATUSES.includes(value as ModuleStatus) ? (value as ModuleStatus) : 'unsolved';
}

export function buildSceneLayout(
  placements: readonly ScenePlacement[],
  statuses: Readonly<Record<string, ModuleStatus>> = {},
  moduleLabels: Readonly<Record<string, string>> = {},
  decalFaces: readonly DeviceFace[] = [],
): SceneLayout {
  const seenInstances = new Set<string>();
  const seenSlots = new Set<string>();
  const accepted = placements.filter((placement) => {
    const slotKey = `${placement.face}:${placement.slot}`;
    if (!isValidPlacement(placement) || seenInstances.has(placement.instanceId) || seenSlots.has(slotKey)) {
      return false;
    }
    seenInstances.add(placement.instanceId);
    seenSlots.add(slotKey);
    return true;
  });

  const slotCount = Math.max(MIN_SLOTS_PER_FACE, ...accepted.map((placement) => placement.slot + 1));
  const columns = getColumnCount(slotCount);
  const modulesByFace = Object.fromEntries(DEVICE_FACES.map((face) => [face, [] as SceneModule[]])) as Record<DeviceFace, SceneModule[]>;

  for (const placement of [...accepted].sort((a, b) => a.slot - b.slot)) {
    modulesByFace[placement.face].push({
      instanceId: placement.instanceId,
      moduleId: placement.moduleId,
      face: placement.face,
      slot: placement.slot,
      label: moduleLabels[placement.moduleId] ?? formatModuleLabel(placement.moduleId),
      status: toStatus(statuses[placement.instanceId]),
      ...getSlotPosition(placement.slot, columns),
    });
  }

  const moduleFaces = accepted.map((placement) => placement.face);
  return {
    faces: sortFaces([...moduleFaces, ...decalFaces]),
    slotCount,
    columns,
    modulesByFace,
    decalFaces: sortFaces(decalFaces),
  };
}

export function findModuleOnFace(layout: SceneLayout, face: DeviceFace, instanceId: string): SceneModule | undefined {
  return layout.modulesByFace[face].find((module) => module.instanceId === instanceId);
}

export function countSolved(modules: readonly SceneModule[]): number {
  return modules.filter((module) => module.status === 'solved').length;
}

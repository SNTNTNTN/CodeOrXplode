import { getManual, type Difficulty, type ManualEntry } from '@codeorxplode/game-engine';

export interface ManualBookEntry {
  readonly moduleId: string;
  readonly title: string;
  readonly rules: readonly string[];
  readonly visibleInformation: readonly string[];
}

export interface ManualBook {
  readonly difficulty: Difficulty;
  readonly entries: readonly ManualBookEntry[];
  readonly missingModuleIds: readonly string[];
}

export type ManualSource = (difficulty: Difficulty, moduleIds: readonly string[]) => readonly ManualEntry[];

function toBookEntry({ moduleId, title, rules, visibleInformation }: ManualEntry): ManualBookEntry {
  return { moduleId, title, rules: [...rules], visibleInformation: [...visibleInformation] };
}

function findEntry(source: ManualSource, difficulty: Difficulty, moduleId: string): ManualBookEntry | null {
  try {
    const entry = source(difficulty, [moduleId])[0];
    return entry ? toBookEntry(entry) : null;
  } catch {
    return null;
  }
}

export function loadManualBook(difficulty: Difficulty, moduleIds: readonly string[], source: ManualSource = getManual): ManualBook {
  const entries: ManualBookEntry[] = [];
  const missingModuleIds: string[] = [];
  for (const moduleId of [...new Set(moduleIds)].sort()) {
    const entry = findEntry(source, difficulty, moduleId);
    if (entry) {
      entries.push(entry);
    } else {
      missingModuleIds.push(moduleId);
    }
  }
  return { difficulty, entries, missingModuleIds };
}

export function getManualAnchorId(moduleId: string): string {
  return `manual-${moduleId.replace(/[^a-z0-9-]/gi, '-')}`;
}

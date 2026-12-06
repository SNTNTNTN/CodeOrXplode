import { createId } from './create-id.js';

export const PARTICIPANT_ID_KEY = 'codeorxplode.participantId';

let memoryParticipantId: string | null = null;

export function getParticipantId(): string {
  try {
    const storage = window.localStorage;
    const stored = storage.getItem(PARTICIPANT_ID_KEY);
    if (stored) return stored;
    const created = createId();
    storage.setItem(PARTICIPANT_ID_KEY, created);
    return created;
  } catch {
    memoryParticipantId ??= createId();
    return memoryParticipantId;
  }
}

import { validateJoinCode, validateNickname } from './player-input.js';
import { buildLobbyPath } from './player-paths.js';
import type { SessionAdapter } from './session/session-adapter.js';
import type { PlayerMode } from './session/session-types.js';

export type DuoAction = 'create' | 'join';

export interface SetupForm {
  readonly nickname: string;
  readonly mode: PlayerMode;
  readonly duoAction: DuoAction;
  readonly joinCode: string;
}

export interface SetupErrors {
  readonly nickname?: string;
  readonly joinCode?: string;
}

export type SetupRequest =
  | { readonly kind: 'create'; readonly nickname: string; readonly mode: PlayerMode }
  | { readonly kind: 'join'; readonly nickname: string; readonly joinCode: string };

export type SetupValidation =
  | { readonly ok: true; readonly request: SetupRequest }
  | { readonly ok: false; readonly errors: SetupErrors };

export const EMPTY_SETUP_FORM: SetupForm = { nickname: '', mode: 'solo', duoAction: 'create', joinCode: '' };

export function createSetupForm(joinCode?: string): SetupForm {
  return joinCode === undefined ? EMPTY_SETUP_FORM : { ...EMPTY_SETUP_FORM, mode: 'duo', duoAction: 'join', joinCode };
}

export function isJoiningSession(form: SetupForm): boolean {
  return form.mode === 'duo' && form.duoAction === 'join';
}

export function validateSetupForm(form: SetupForm): SetupValidation {
  const nickname = validateNickname(form.nickname);
  const joinCode = isJoiningSession(form) ? validateJoinCode(form.joinCode) : null;
  const errors: SetupErrors = {
    ...(nickname.ok ? {} : { nickname: nickname.error }),
    ...(joinCode && !joinCode.ok ? { joinCode: joinCode.error } : {}),
  };

  if (!nickname.ok || (joinCode && !joinCode.ok)) {
    return { ok: false, errors };
  }
  if (joinCode) {
    return { ok: true, request: { kind: 'join', nickname: nickname.value, joinCode: joinCode.value } };
  }
  return { ok: true, request: { kind: 'create', nickname: nickname.value, mode: form.mode } };
}

export function getSubmitLabel(form: SetupForm): string {
  if (form.mode === 'solo') {
    return 'Start round';
  }
  return form.duoAction === 'join' ? 'Join Duo session' : 'Create Duo session';
}

export async function submitSetupRequest(adapter: SessionAdapter, request: SetupRequest, eventId?: string): Promise<string> {
  const membership = request.kind === 'join'
    ? await adapter.joinSession({ nickname: request.nickname, joinCode: request.joinCode })
    : await adapter.createSession({ nickname: request.nickname, mode: request.mode });
  return buildLobbyPath(membership.session.sessionId, membership.participantId, eventId);
}

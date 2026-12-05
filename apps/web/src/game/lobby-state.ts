import type { Participant, PlayerMode, PlayerRole, PlayerSession } from './session/session-types.js';

export const REQUIRED_ROLES: Readonly<Record<PlayerMode, readonly PlayerRole[]>> = {
  solo: ['solo'],
  duo: ['defuser', 'expert'],
};

export interface LobbyReadiness {
  readonly missingRoles: readonly PlayerRole[];
  readonly waitingFor: readonly Participant[];
  readonly allReady: boolean;
  readonly canStart: boolean;
  readonly isStarter: boolean;
}

export function canRoleStartRound(role: PlayerRole): boolean {
  return role === 'solo' || role === 'defuser';
}

export function findParticipant(session: PlayerSession, participantId: string | null): Participant | undefined {
  return session.participants.find((participant) => participant.participantId === participantId);
}

export function getLobbyReadiness(session: PlayerSession, participantId: string | null): LobbyReadiness {
  const presentRoles = new Set(session.participants.map((participant) => participant.role));
  const missingRoles = REQUIRED_ROLES[session.mode].filter((role) => !presentRoles.has(role));
  const waitingFor = session.participants.filter((participant) => !participant.ready);
  const allReady = missingRoles.length === 0 && waitingFor.length === 0;
  const viewer = findParticipant(session, participantId);
  const isStarter = viewer !== undefined && canRoleStartRound(viewer.role);

  return { missingRoles, waitingFor, allReady, isStarter, canStart: allReady && isStarter && session.status === 'waiting' };
}

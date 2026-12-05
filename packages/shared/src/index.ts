// Shared contracts for the whole team.
// Changing this file requires whole-team agreement (see AGENTS.md).

export interface GameSession {
  sessionId: string;
  seed: string;
  engineVersion: string;
  revision: number;
  // TODO: define remaining fields
}

export interface ModuleInstance {
  moduleId: string;
  seed: string;
  // TODO: define remaining fields
}

export interface ModuleAction {
  sessionId: string;
  moduleId: string;
  actionId: string;
  revision: number;
  // TODO: define remaining fields
}

export interface ModuleProps {
  moduleId: string;
  // TODO: define remaining fields
}

export interface GameSnapshot {
  sessionId: string;
  revision: number;
  engineVersion: string;
  // TODO: define remaining fields
}

export interface EventSettings {
  // TODO: define fields
}

export interface Result {
  sessionId: string;
  // TODO: define remaining fields
}

export interface Reward {
  // TODO: define fields
}

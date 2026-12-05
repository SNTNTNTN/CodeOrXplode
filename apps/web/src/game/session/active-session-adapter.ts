import { createMockSessionAdapter } from './mock-session-adapter.js';
import type { SessionAdapter } from './session-adapter.js';

export const activeSessionAdapter: SessionAdapter = createMockSessionAdapter();

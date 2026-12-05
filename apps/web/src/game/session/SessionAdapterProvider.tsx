import { createContext, useContext, type ReactNode } from 'react';
import { activeSessionAdapter } from './active-session-adapter.js';
import type { SessionAdapter } from './session-adapter.js';

const SessionAdapterContext = createContext<SessionAdapter>(activeSessionAdapter);

export interface SessionAdapterProviderProps {
  readonly adapter: SessionAdapter;
  readonly children?: ReactNode;
}

export function SessionAdapterProvider({ adapter, children }: SessionAdapterProviderProps) {
  return <SessionAdapterContext.Provider value={adapter}>{children}</SessionAdapterContext.Provider>;
}

export function useSessionAdapter(): SessionAdapter {
  return useContext(SessionAdapterContext);
}

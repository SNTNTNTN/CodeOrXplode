import { THEME } from '@codeorxplode/ui';
import type { SessionAdapter } from './session/session-adapter.js';

export function MockAdapterNotice({ adapter }: { readonly adapter: SessionAdapter }) {
  if (adapter.kind !== 'mock') {
    return null;
  }
  return (
    <p
      data-testid="mock-adapter-notice"
      style={{ margin: 0, padding: '6px 10px', borderRadius: 6, border: `1px dashed ${THEME.warning}`, color: THEME.warning, fontSize: 14 }}
    >
      Mock sessions: data stays on this device until the session API is connected.
    </p>
  );
}

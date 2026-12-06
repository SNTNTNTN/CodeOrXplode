import { BRAND_TOKENS } from '../theme/brand-tokens.js';
import type { SessionAdapter } from './session/session-adapter.js';

export function MockAdapterNotice({ adapter }: { readonly adapter: SessionAdapter }) {
  if (adapter.kind !== 'mock') {
    return null;
  }
  return (
    <p
      data-testid="mock-adapter-notice"
      style={{
        margin: 0,
        padding: '8px 10px',
        borderRadius: 4,
        border: `1px dashed ${BRAND_TOKENS.warning}`,
        color: BRAND_TOKENS.warning,
        fontFamily: BRAND_TOKENS.fontMono,
        fontSize: 12,
      }}
    >
      Mock sessions: data stays on this device until the session API is connected.
    </p>
  );
}

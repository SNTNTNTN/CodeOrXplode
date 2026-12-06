import { BRAND_TOKENS } from '../theme/brand-tokens.js';

export function SerialPlate({ serial }: { readonly serial: string }) {
  return (
    <div
      role="img"
      aria-label={`Serial number ${serial.split('').join(' ')}`}
      data-serial={serial}
      style={{
        display: 'grid',
        justifyItems: 'center',
        gap: 4,
        padding: '10px 12px',
        borderRadius: 6,
        background: '#f4f1e8',
        border: '2px solid #1b1b1b',
        boxShadow: 'inset 0 0 0 3px #f4f1e8, inset 0 0 0 4px #1b1b1b',
        color: '#1b1b1b',
        boxSizing: 'border-box',
        width: '100%',
      }}
    >
      <span style={{ fontFamily: BRAND_TOKENS.fontSans, fontSize: 11, fontWeight: 700, letterSpacing: 3 }}>SERIAL NO.</span>
      <span style={{ fontFamily: BRAND_TOKENS.fontMono, fontSize: 'clamp(18px, 6vw, 28px)', fontWeight: 800, letterSpacing: 3 }}>{serial}</span>
    </div>
  );
}

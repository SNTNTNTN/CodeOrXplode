import type { IdeButton } from '../../../../../packages/game-engine/modules/ide-keypad/rules.js';

type LogoStyle = { readonly initials: string; readonly colors: readonly string[] };

const LOGO_STYLES: Readonly<Record<IdeButton, LogoStyle>> = {
  intellij: { initials: 'IJ', colors: ['#fe315d', '#f97a12', '#087cfa'] },
  datagrip: { initials: 'DG', colors: ['#22d88f', '#9775f8', '#ff45ed'] },
  pycharm: { initials: 'PC', colors: ['#21d789', '#fcf84a', '#07c3f2'] },
  webstorm: { initials: 'WS', colors: ['#07c3f2', '#087cfa', '#fcf84a'] },
};

export function IdeLogo({ ide, size = 64 }: { readonly ide: IdeButton; readonly size?: number }) {
  const { initials, colors } = LOGO_STYLES[ide];
  const gradientId = `ide-logo-${ide}`;
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id={gradientId} x1="0" y1="0" x2="1" y2="1">
          {colors.map((color, index) => (
            <stop key={color} offset={`${(index / (colors.length - 1)) * 100}%`} stopColor={color} />
          ))}
        </linearGradient>
      </defs>
      <path d="M8 4 H52 L60 12 V56 L56 60 H12 L4 52 V8 Z" fill={`url(#${gradientId})`} />
      <rect x="14" y="14" width="36" height="36" fill="#000" />
      <text x="18" y="34" fill="#fff" fontFamily="'JetBrains Mono', ui-monospace, monospace" fontSize="15" fontWeight="800">
        {initials}
      </text>
      <rect x="18" y="41" width="14" height="3" fill="#fff" />
    </svg>
  );
}

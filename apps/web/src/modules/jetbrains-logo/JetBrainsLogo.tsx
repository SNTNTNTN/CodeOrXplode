export interface JetBrainsLogoProps {
  readonly id: string;
  readonly initials: string;
  readonly colors: readonly string[];
  readonly size?: number;
  readonly fluid?: boolean;
}

export function JetBrainsLogo({ id, initials, colors, size = 64, fluid = false }: JetBrainsLogoProps) {
  const gradientId = `jetbrains-logo-${id}`;
  return (
    <svg
      width={fluid ? '100%' : size}
      height={fluid ? undefined : size}
      viewBox="0 0 64 64"
      aria-hidden="true"
      focusable="false"
      style={fluid ? { display: 'block' } : undefined}
    >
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

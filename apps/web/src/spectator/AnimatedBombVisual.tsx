export interface AnimatedBombVisualProps {
  readonly mode: 'idle' | 'playing' | 'critical' | 'solved' | 'failed';
  readonly strikes?: number;
  readonly maxStrikes?: number;
}

export function AnimatedBombVisual({
  mode,
  strikes = 0,
  maxStrikes = 3,
}: AnimatedBombVisualProps) {
  return (
    <div className={`jb-bomb jb-bomb-${mode}`} aria-hidden="true">
      <svg className="jb-bomb-svg" viewBox="0 0 260 220">
        <defs>
          <linearGradient id="jbSpectrum" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#E600FF" />
            <stop offset="52%" stopColor="#FF021D" />
            <stop offset="100%" stopColor="#FF9419" />
          </linearGradient>
        </defs>

        <rect x="26" y="34" width="208" height="156" rx="18" fill="#19191C" stroke="#383A42" strokeWidth="3" />
        <rect x="38" y="46" width="184" height="4" rx="2" fill="url(#jbSpectrum)" />

        <circle className="jb-bomb-ring-outer" cx="130" cy="118" r="48" fill="none" stroke="url(#jbSpectrum)" strokeWidth="2.5" strokeDasharray="10 6" />
        <circle className="jb-bomb-ring-inner" cx="130" cy="118" r="34" fill="#000000" stroke="#6B57FF" strokeWidth="2.5" />
        <circle className="jb-bomb-core" cx="130" cy="118" r="16" fill="url(#jbSpectrum)" />

        <rect x="44" y="64" width="46" height="24" rx="6" fill="#25262B" stroke="#383A42" />
        <rect x="52" y="72" width="14" height="8" rx="2" fill="#087CFA" />
        <rect x="70" y="72" width="12" height="8" rx="2" fill="#21D789" />

        {Array.from({ length: maxStrikes }, (_, index) => {
          const isLit = index < strikes;
          const x = 166 + index * 16;
          return (
            <circle
              key={index}
              cx={x}
              cy={76}
              r={5.5}
              fill={isLit ? '#FF021D' : '#25262B'}
              stroke={isLit ? '#FF9419' : '#383A42'}
              strokeWidth="1.5"
            />
          );
        })}

        <path d="M 44 168 H 96 M 164 168 H 216" stroke="#383A42" strokeWidth="3" strokeLinecap="round" />
      </svg>
    </div>
  );
}

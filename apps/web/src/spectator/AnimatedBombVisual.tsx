export type BombVisualMode = 'idle' | 'playing' | 'caution' | 'critical' | 'solved' | 'failed';

export interface AnimatedBombVisualProps {
  readonly mode?: BombVisualMode;
  readonly strikes?: number;
  readonly maxStrikes?: number;
  readonly solvedModules?: number;
  readonly totalModules?: number;
  readonly timerText?: string;
  readonly activeCount?: number;
  readonly shakeKey?: number;
}

export function AnimatedBombVisual({
  mode = 'idle',
  strikes = 0,
  maxStrikes = 3,
  solvedModules = 0,
  totalModules = 4,
  timerText = '03:00',
  shakeKey = 0,
}: AnimatedBombVisualProps) {
  const safeMaxStrikes = Math.max(1, maxStrikes);
  const safeTotalModules = Math.max(1, totalModules);

  return (
    <div className={`jb-bomb-stage jb-bomb-${mode}`} aria-hidden="true">
      <div className="jb-bomb-aura" />
      <div
        key={shakeKey > 0 ? `shake-${shakeKey}` : 'steady'}
        className={`jb-cube-shaker ${shakeKey > 0 ? 'jb-cube-shaker-hit' : ''}`}
      >
        <div className="jb-cube-scene">
          <div className="jb-cube">
            <div className="jb-cube-face jb-cube-front">
              <div className="jb-face-trim" />
              <div className="jb-face-header">
                <span className="jb-face-tag">TIMER</span>
                <div className="jb-face-leds">
                  {Array.from({ length: safeMaxStrikes }, (_, index) => (
                    <span
                      key={index}
                      className={`jb-face-led ${index < strikes ? 'jb-face-led-hot' : ''}`}
                    />
                  ))}
                </div>
              </div>
              <div className="jb-face-timer">{timerText}</div>
              <div
                className="jb-face-bars"
                style={{ gridTemplateColumns: `repeat(${safeTotalModules}, 1fr)` }}
              >
                {Array.from({ length: safeTotalModules }, (_, index) => (
                  <span
                    key={index}
                    className={`jb-face-bar ${index < solvedModules ? 'jb-face-bar-solved' : ''}`}
                  />
                ))}
              </div>
            </div>

            <div className="jb-cube-face jb-cube-right">
              <div className="jb-face-header">
                <span className="jb-face-tag">FN · SHOOT</span>
                <span className="jb-face-dot jb-dot-green" />
              </div>
              <svg className="jb-face-plot" viewBox="0 0 140 84">
                <rect width="140" height="84" rx="4" fill="#09090B" stroke="#2B2D30" />
                <path
                  d="M 35 0 V 84 M 70 0 V 84 M 105 0 V 84 M 0 28 H 140 M 0 56 H 140"
                  stroke="#1E1F24"
                  strokeWidth="1"
                />
                <path
                  d="M 10 72 Q 58 64 128 16"
                  fill="none"
                  stroke="#FF9419"
                  strokeWidth="3"
                  strokeLinecap="round"
                />
                <circle cx="106" cy="29" r="5" fill="#087CFA" stroke="#FFFFFF" strokeWidth="1.5" />
              </svg>
              <div className="jb-face-meta">y = 0.5x + 1</div>
            </div>

            <div className="jb-cube-face jb-cube-left">
              <div className="jb-face-header">
                <span className="jb-face-tag">WIRES · 04</span>
                <span className="jb-face-dot jb-dot-orange" />
              </div>
              <svg className="jb-face-wires" viewBox="0 0 140 94">
                <rect x="6" y="8" width="12" height="78" rx="3" fill="#2B2D30" />
                <rect x="122" y="8" width="12" height="78" rx="3" fill="#2B2D30" />
                <path
                  d="M 18 22 C 52 14, 88 30, 122 22"
                  fill="none"
                  stroke="#FF021D"
                  strokeWidth="4.5"
                  strokeLinecap="round"
                />
                <path
                  d="M 18 40 C 56 48, 84 32, 122 40"
                  fill="none"
                  stroke="#087CFA"
                  strokeWidth="4.5"
                  strokeLinecap="round"
                />
                <path
                  d="M 18 58 C 52 50, 88 66, 122 58"
                  fill="none"
                  stroke="#21D789"
                  strokeWidth="4.5"
                  strokeLinecap="round"
                />
                <path
                  d="M 18 76 C 58 84, 82 68, 122 76"
                  fill="none"
                  stroke="#FF9419"
                  strokeWidth="4.5"
                  strokeLinecap="round"
                />
              </svg>
            </div>

            <div className="jb-cube-face jb-cube-top">
              <div className="jb-core-ring-outer">
                <div className="jb-core-ring-inner">
                  <div className="jb-core-center" />
                </div>
              </div>
            </div>

            <div className="jb-cube-face jb-cube-back">
              <div className="jb-face-header">
                <span className="jb-face-tag">SN · JB-04</span>
                <span className="jb-face-dot jb-dot-red" />
              </div>
              <div className="jb-face-vents">
                <span />
                <span />
                <span />
                <span />
                <span />
              </div>
              <div className="jb-face-meta">CODE OR EXPLODE</div>
            </div>

            <div className="jb-cube-face jb-cube-bottom" />
          </div>
        </div>
      </div>
      <div className="jb-cube-shadow" />
    </div>
  );
}

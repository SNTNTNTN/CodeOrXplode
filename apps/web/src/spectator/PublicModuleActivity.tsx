import type { PublicFunctionShooterShot, SpectatorModuleEvent } from '../admin/booth-contract';

function evaluateShotCurve(shot: PublicFunctionShooterShot, x: number): number {
  const param = (name: string) => shot.params[name] ?? 0;
  switch (shot.functionType) {
    case 'linear':
      return param('k') * x + param('n');
    case 'quadratic':
      return param('a') * (x - param('p')) ** 2 + param('q');
    case 'sine':
      return param('a') * Math.sin(param('b') * x) + param('c');
    case 'cosine':
      return param('a') * Math.cos(param('b') * x) + param('c');
    case 'absolute':
      return param('a') * Math.abs(x - param('p')) + param('q');
  }
}

function buildCurvePath(shot: PublicFunctionShooterShot): string {
  const width = 240;
  const height = 140;
  const points: string[] = [];

  for (let step = 0; step <= 40; step += 1) {
    const x = (step / 40) * 10;
    const y = evaluateShotCurve(shot, x);
    const svgX = (x / 10) * width;
    const svgY = height - (y / 10) * height;
    const clampedY = Math.max(-20, Math.min(height + 20, svgY));
    points.push(`${step === 0 ? 'M' : 'L'} ${svgX.toFixed(1)} ${clampedY.toFixed(1)}`);
  }

  return points.join(' ');
}

export interface PublicModuleActivityProps {
  readonly events: readonly SpectatorModuleEvent[];
}

export function PublicModuleActivity({ events }: PublicModuleActivityProps) {
  const latestShotEvent = events.find((event) => event.publicShot !== undefined);
  const shot = latestShotEvent?.publicShot;

  return (
    <section className="spectator-panel spectator-activity-panel">
      <div className="spectator-panel-head">
        <h2>Validated Module Telemetry</h2>
        <span className="spectator-public-tag">PUBLIC FEED</span>
      </div>

      {shot ? (
        <div className="spectator-shot-card">
          <div className="spectator-shot-meta">
            <span>Function Shooter · {shot.functionType}</span>
            <span className={`spectator-shot-badge ${shot.hit ? 'spectator-shot-hit' : 'spectator-shot-miss'}`}>
              {shot.hit ? 'HIT · SOLVED' : 'MISS · STRIKE'}
            </span>
          </div>
          <svg
            className="spectator-shot-svg"
            viewBox="0 0 240 140"
            role="img"
            aria-label={`Public Function Shooter shot plot (${shot.functionType})`}
          >
            <rect width="240" height="140" rx="8" fill="#000000" />
            <path d="M 60 0 V 140 M 120 0 V 140 M 180 0 V 140 M 0 35 H 240 M 0 70 H 240 M 0 105 H 240" stroke="#25262B" strokeWidth="1" />
            <path d={buildCurvePath(shot)} fill="none" stroke="#FF9419" strokeWidth="3.5" strokeLinecap="round" />
            <circle
              cx={(shot.targetX / 10) * 240}
              cy={140 - (shot.targetY / 10) * 140}
              r="7.5"
              fill="#087CFA"
              stroke="#FFFFFF"
              strokeWidth="2"
            />
          </svg>
        </div>
      ) : null}

      {events.length === 0 ? (
        <p className="spectator-muted">Waiting for next validated module action...</p>
      ) : (
        <ul className="spectator-events">
          {events.map((event) => (
            <li key={event.eventId} className={`spectator-event-item spectator-event-${event.outcome}`}>
              <span className="spectator-event-module">{event.moduleType}</span>
              <span>{event.summary}</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

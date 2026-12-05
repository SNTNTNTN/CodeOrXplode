import { useState } from 'react';
import { ActionButton, ModuleContainer } from '@codeorxplode/ui';
import {
  evaluateFunction, FUNCTIONS, type FunctionShooterState, type Shot,
} from '../../../../../packages/game-engine/modules/function-shooter/rules.js';
import type { ShotOutcome } from '../../../../../packages/game-engine/modules/function-shooter/round.js';

const PLOT_WIDTH = 320;
const PLOT_HEIGHT = 224;
const TICKS = [0, 2, 4, 6, 8, 10];
const OUTCOME_LABELS: Record<ShotOutcome, string> = {
  hit: 'Target hit',
  miss: 'Miss · strike added',
  rejected: 'Shot rejected',
};

export interface FunctionShooterProps {
  readonly publicState: FunctionShooterState;
  readonly onAction: (shot: Shot) => void;
  readonly outcome?: ShotOutcome;
  readonly disabled?: boolean;
  readonly pending?: boolean;
}

function xToPixel(x: number): number {
  return x * PLOT_WIDTH / 10;
}

function yToPixel(y: number): number {
  return (10 - y) * PLOT_HEIGHT / 10;
}

function Trajectory({ shot, state, fired }: {
  shot: Shot;
  state: FunctionShooterState;
  fired: boolean;
}) {
  const maxX = fired ? 10 : 2.5;
  const points = Array.from({ length: 101 }, (_, index) => {
    const x = maxX * index / 100;
    return `${xToPixel(x)},${yToPixel(evaluateFunction(shot, x))}`;
  }).join(' ');

  return (
    <svg viewBox="-24 -12 360 255" width="100%" role="img"
      aria-label={`Target at x ${state.targetX}, y ${state.targetY.toFixed(2)}. ${fired ? 'Full trajectory' : 'Aiming preview'}.`}>
      <svg width={PLOT_WIDTH} height={PLOT_HEIGHT} style={{ overflow: 'hidden' }}>
        {TICKS.map((tick) => (
          <path key={tick}
            d={`M ${xToPixel(tick)} 0 V ${PLOT_HEIGHT} M 0 ${yToPixel(tick)} H ${PLOT_WIDTH}`}
            stroke="#3a3e49" fill="none" />
        ))}
        <polyline points={points} stroke="#ff922e" strokeWidth="2.5" fill="none"
          strokeDasharray={fired ? undefined : '5 4'} />
      </svg>
      {TICKS.map((tick) => (
        <g key={tick} fill="#c2c7d3" fontSize="10" fontFamily="monospace">
          <text x={xToPixel(tick)} y={PLOT_HEIGHT + 15} textAnchor="middle">{tick}</text>
          <text x={-6} y={yToPixel(tick) + 3} textAnchor="end">{tick}</text>
        </g>
      ))}
      <circle cx={xToPixel(state.targetX)} cy={yToPixel(state.targetY)} r="6"
        fill="#39a8ff" stroke="#c0e7ff" strokeWidth="2" />
    </svg>
  );
}

function FunctionShooterControls({ publicState, onAction, outcome, disabled, pending }: FunctionShooterProps) {
  const { type, solved } = publicState;
  const { formula, sliders } = FUNCTIONS[type];
  const [params, setParams] = useState(() => Object.fromEntries(sliders.map(({ name, initial }) => [name, initial])));
  const [fired, setFired] = useState(false);
  const shot = { type, params };
  const controlsDisabled = disabled || pending || solved;
  const confirmedOutcome = solved ? 'hit' : fired && !pending ? outcome : undefined;

  return (
    <ModuleContainer
      label="Function Shooter"
      title={`f(x) = ${formula}`}
      status={confirmedOutcome
        ? <span style={{ color: confirmedOutcome === 'hit' ? '#56de91' : undefined }}>{OUTCOME_LABELS[confirmedOutcome]}</span>
        : pending ? 'Checking shot…' : 'Aim at the blue target'}
      stageAspectRatio={360 / 255}
      controls={
        <>
          {sliders.map(({ name, min, max, step }) => (
            <label key={name} style={{ display: 'grid', gap: 2, fontFamily: 'monospace' }}>
              <span>{name} = {params[name]}</span>
              <input aria-label={name} type="range" min={min} max={max} step={step}
                value={params[name]} disabled={controlsDisabled}
                onChange={(event) => {
                  const value = event.currentTarget.valueAsNumber;
                  setParams((previous) => ({ ...previous, [name]: value }));
                  setFired(false);
                }} />
            </label>
          ))}
          <ActionButton fullWidth disabled={controlsDisabled} onClick={() => {
            setFired(true);
            onAction(shot);
          }}>FIRE</ActionButton>
        </>
      }
    >
      <Trajectory shot={shot} state={publicState} fired={fired} />
    </ModuleContainer>
  );
}

export function FunctionShooter(props: FunctionShooterProps) {
  const { type, targetX, targetY } = props.publicState;
  return <FunctionShooterControls key={JSON.stringify([type, targetX, targetY])} {...props} />;
}

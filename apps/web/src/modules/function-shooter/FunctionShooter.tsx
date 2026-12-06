import { useEffect, useRef, useState } from 'react';
import { ActionButton, MIN_TOUCH_TARGET_PX, ModuleContainer, THEME } from '@codeorxplode/ui';
import {
  evaluate, FUNCTIONS, getSliderValues, HIT_TOLERANCE, PLOT_MAX, PREVIEW_MAX_X,
  type FunctionShooterState, type FunctionType, type Parameters, type Shot, type SliderConfig,
} from '../../../../../packages/game-engine/modules/function-shooter/rules.js';
import type { ShotOutcome } from '../../../../../packages/game-engine/modules/function-shooter/round.js';
import { createGameSoundPlayer, readStoredMute } from '../../game/round/game-sound.js';

const PLOT_WIDTH = 320;
const PLOT_HEIGHT = 224;
const TICKS = [0, 2, 4, 6, 8, 10];
const SAMPLE_COUNT = 120;
const SHOT_ANIMATION_MS = 600;
const CURVE_COLOR = '#ff922e';
const TARGET_COLOR = '#39a8ff';
const OUTCOME_LABELS: Record<ShotOutcome, string> = {
  hit: 'Target hit',
  miss: 'Miss · strike added',
  rejected: 'Shot rejected',
};
const FORMULA_WITH_VALUES: Record<FunctionType, (value: (name: string) => string) => string> = {
  linear: (value) => `${value('k')}·x + ${value('n')}`,
  quadratic: (value) => `${value('a')}·(x − ${value('p')})² + ${value('q')}`,
  sine: (value) => `${value('a')}·sin(${value('b')}·x) + ${value('c')}`,
  cosine: (value) => `${value('a')}·cos(${value('b')}·x) + ${value('c')}`,
  absolute: (value) => `${value('a')}·|x − ${value('p')}| + ${value('q')}`,
};

export interface ShotReport extends Shot {
  readonly hit: boolean;
}

export interface FunctionShooterProps {
  readonly publicState: FunctionShooterState;
  readonly onAction: (shot: Shot) => void;
  readonly outcome?: ShotOutcome;
  readonly outcomeKey?: number;
  readonly disabled?: boolean;
  readonly pending?: boolean;
  readonly onSolved?: () => void;
  readonly onStrike?: () => void;
  readonly onShot?: (report: ShotReport) => void;
}

function xToPixel(x: number): number {
  return x * PLOT_WIDTH / PLOT_MAX;
}

function yToPixel(y: number): number {
  return (PLOT_MAX - y) * PLOT_HEIGHT / PLOT_MAX;
}

function formatNumber(value: number): string {
  return value < 0 ? `−${-value}` : String(value);
}

function formatFormula({ type, params }: Shot): string {
  return `f(x) = ${FORMULA_WITH_VALUES[type]((name) => formatNumber(params[name]!))}`;
}

function useShotProgress(shotCount: number): number {
  const [animation, setAnimation] = useState({ shotCount: 0, progress: 1 });
  useEffect(() => {
    if (shotCount === 0) return undefined;
    const startedAt = performance.now();
    let frame = 0;
    const advance = (now: number) => {
      const progress = Math.min(1, (now - startedAt) / SHOT_ANIMATION_MS);
      setAnimation({ shotCount, progress });
      if (progress < 1) frame = requestAnimationFrame(advance);
    };
    frame = requestAnimationFrame(advance);
    return () => cancelAnimationFrame(frame);
  }, [shotCount]);
  return animation.shotCount === shotCount ? animation.progress : 0;
}

function Plot({ shot, state, curveMaxX, dashed }: {
  shot: Shot;
  state: FunctionShooterState;
  curveMaxX: number;
  dashed: boolean;
}) {
  const points = Array.from({ length: SAMPLE_COUNT + 1 }, (_, index) => {
    const x = curveMaxX * index / SAMPLE_COUNT;
    return `${xToPixel(x)},${yToPixel(evaluate(shot.type, shot.params, x))}`;
  }).join(' ');

  return (
    <svg viewBox="-24 -12 360 255" width="100%" role="img"
      aria-label={`Target at x ${state.targetX}, y ${state.targetY.toFixed(2)}. ${dashed ? 'Aiming preview' : 'Full trajectory'}.`}>
      <svg width={PLOT_WIDTH} height={PLOT_HEIGHT} style={{ overflow: 'hidden' }}>
        {TICKS.map((tick) => (
          <path key={tick}
            d={`M ${xToPixel(tick)} 0 V ${PLOT_HEIGHT} M 0 ${yToPixel(tick)} H ${PLOT_WIDTH}`}
            stroke={tick === 0 ? THEME.textMuted : '#3a3e49'} fill="none" />
        ))}
        <ellipse cx={xToPixel(state.targetX)} cy={yToPixel(state.targetY)}
          rx={xToPixel(HIT_TOLERANCE)} ry={PLOT_HEIGHT * HIT_TOLERANCE / PLOT_MAX}
          fill={TARGET_COLOR} fillOpacity="0.12" stroke={TARGET_COLOR} strokeOpacity="0.45" />
        <polyline points={points} stroke={CURVE_COLOR} strokeWidth="2.5" fill="none"
          strokeLinejoin="round" strokeDasharray={dashed ? '5 4' : undefined} />
      </svg>
      {TICKS.map((tick) => (
        <g key={tick} fill={THEME.textMuted} fontSize="10" fontFamily="monospace">
          <text x={xToPixel(tick)} y={PLOT_HEIGHT + 15} textAnchor="middle">{tick}</text>
          <text x={-6} y={yToPixel(tick) + 3} textAnchor="end">{tick}</text>
        </g>
      ))}
      <circle cx={xToPixel(state.targetX)} cy={yToPixel(state.targetY)} r="6"
        fill={TARGET_COLOR} stroke="#c0e7ff" strokeWidth="2" />
    </svg>
  );
}

function ParameterSlider({ slider, value, disabled, onChange }: {
  slider: SliderConfig;
  value: number;
  disabled: boolean;
  onChange: (value: number) => void;
}) {
  const values = getSliderValues(slider);
  return (
    <label style={{
      display: 'grid', gridTemplateColumns: '2ch minmax(0, 1fr) 5ch', alignItems: 'center', gap: 12,
      minHeight: MIN_TOUCH_TARGET_PX, fontFamily: THEME.fontMono,
    }}>
      <span>{slider.name}</span>
      <input type="range" aria-label={slider.name} aria-valuetext={formatNumber(value)}
        min={0} max={values.length - 1} step={1} value={values.indexOf(value)} disabled={disabled}
        onChange={(event) => onChange(values[event.currentTarget.valueAsNumber]!)} />
      <output style={{ textAlign: 'right' }}>{formatNumber(value)}</output>
    </label>
  );
}

function StatusLed({ solved }: { solved: boolean }) {
  const color = solved ? THEME.success : THEME.danger;
  return (
    <span aria-label={solved ? 'Solved' : 'Armed'} role="img" style={{
      display: 'inline-block', width: 12, height: 12, borderRadius: '50%',
      background: color, boxShadow: `0 0 8px ${color}`, flex: 'none',
    }} />
  );
}

const SHOOT_SOUND = createGameSoundPlayer();

function FunctionShooterControls({
  publicState, onAction, outcome, outcomeKey, disabled, pending, onSolved, onStrike, onShot,
}: FunctionShooterProps) {
  const { type, solved } = publicState;
  const { sliders } = FUNCTIONS[type];
  const [params, setParams] = useState<Parameters>(() => Object.fromEntries(sliders.map(({ name, initial }) => [name, initial])));
  const [fired, setFired] = useState(false);
  const [shotCount, setShotCount] = useState(0);
  const progress = useShotProgress(shotCount);
  const firedShot = useRef<Shot | undefined>(undefined);
  const reportedKey = useRef(outcomeKey);
  const shot = { type, params };
  const animating = fired && progress < 1;
  const controlsDisabled = Boolean(disabled || pending || solved || animating);
  const showSolved = solved && !animating;
  const confirmedOutcome = showSolved ? 'hit' : fired && !pending && !animating ? outcome : undefined;

  useEffect(() => {
    if (animating || outcomeKey === undefined || outcomeKey === reportedKey.current || !firedShot.current) return;
    if (outcome !== 'hit' && outcome !== 'miss') return;
    reportedKey.current = outcomeKey;
    const hit = outcome === 'hit';
    onShot?.({ ...firedShot.current, hit });
    if (hit) onSolved?.();
    else onStrike?.();
  }, [animating, outcome, outcomeKey, onShot, onSolved, onStrike]);

  return (
    <ModuleContainer
      label="Function Shooter"
      title={formatFormula(shot)}
      status={
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
          <StatusLed solved={showSolved} />
          {confirmedOutcome
            ? <span style={{ color: confirmedOutcome === 'hit' ? THEME.success : undefined }}>{OUTCOME_LABELS[confirmedOutcome]}</span>
            : pending || animating ? 'Shooting…' : 'Aim at the blue target'}
        </span>
      }
      stageAspectRatio={360 / 255}
      controls={
        <>
          {sliders.map((slider) => (
            <ParameterSlider key={slider.name} slider={slider} value={params[slider.name]!} disabled={controlsDisabled}
              onChange={(value) => {
                setParams((previous) => ({ ...previous, [slider.name]: value }));
                setFired(false);
              }} />
          ))}
          <ActionButton fullWidth disabled={controlsDisabled} onClick={() => {
            if (!readStoredMute()) SHOOT_SOUND.play('shoot');
            firedShot.current = shot;
            setFired(true);
            setShotCount((count) => count + 1);
            onAction(shot);
          }}>SHOOT</ActionButton>
        </>
      }
    >
      <Plot shot={shot} state={publicState}
        curveMaxX={fired ? PLOT_MAX * progress : PREVIEW_MAX_X} dashed={!fired} />
    </ModuleContainer>
  );
}

export function FunctionShooter(props: FunctionShooterProps) {
  const { type, targetX, targetY } = props.publicState;
  return <FunctionShooterControls key={JSON.stringify([type, targetX, targetY])} {...props} />;
}

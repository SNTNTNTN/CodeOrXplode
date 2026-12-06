import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { ModuleContainer, THEME } from '@codeorxplode/ui';
import type { WhackOutcome } from '../../../../../packages/game-engine/modules/whack-an-ide/round.js';
import {
  getPop, HITS_TO_SOLVE, HOLE_COUNT, POP_UP_MS, PRODUCT_NAMES, type Product, type WhackPayload, type WhackState,
} from '../../../../../packages/game-engine/modules/whack-an-ide/rules.js';
import { ProductLogo } from './ProductLogo.js';
import { usePageVisible } from './usePageVisible.js';

const READY_MS = 1200;
const BONK_MS = 260;
const HOLES = Array.from({ length: HOLE_COUNT }, (_, hole) => hole);
const WHACK_CSS = `
@keyframes cox-whack-rise { from { transform: translateY(85%); } to { transform: translateY(0); } }
@keyframes cox-whack-bonk { from { transform: scale(1, 1); opacity: 1; } to { transform: scale(1.25, 0.35); opacity: 0; } }
`;
const OUTCOME_LABELS: Readonly<Record<WhackOutcome, string>> = {
  hit: 'Whacked the right logo',
  strike: 'Wrong logo or a target got away · strike added',
  rejected: 'Action not counted',
};

type Phase = 'ready' | 'waiting' | 'up';
type Bonk = { readonly hole: number; readonly product: Product; readonly id: number };

export interface WhackAnIdeProps {
  readonly publicState: WhackState;
  readonly onAction: (payload: WhackPayload) => void;
  readonly outcome?: WhackOutcome;
  readonly active?: boolean;
  readonly disabled?: boolean;
  readonly pending?: boolean;
}

function getStatus(solved: boolean, running: boolean, phase: Phase, outcome: WhackOutcome | undefined) {
  if (solved) return <span style={{ color: THEME.success }}>Module solved</span>;
  if (outcome) return <span style={{ color: outcome === 'strike' ? THEME.danger : THEME.success }}>{OUTCOME_LABELS[outcome]}</span>;
  if (running && phase === 'ready') return 'Get ready…';
  return 'Whack the logo from the Top face sticker';
}

export function WhackAnIde({ publicState, onAction, outcome, active = true, disabled = false, pending = false }: WhackAnIdeProps) {
  const { target, cursor, hits, solved } = publicState;
  const pageVisible = usePageVisible();
  const visible = active && pageVisible;
  const running = visible && !disabled && !pending && !solved;
  const [index, setIndex] = useState(cursor);
  const [phase, setPhase] = useState<Phase>('ready');
  const [bonk, setBonk] = useState<Bonk | null>(null);
  const onActionRef = useRef(onAction);
  onActionRef.current = onAction;
  const pop = getPop(publicState, Math.max(index, cursor));

  useEffect(() => {
    setIndex((current) => Math.max(current, cursor));
  }, [cursor]);

  useEffect(() => {
    if (!visible) setPhase('ready');
  }, [visible]);

  useEffect(() => {
    if (!running) return undefined;
    const advance = () => {
      setIndex(pop.index + 1);
      setPhase('waiting');
    };
    const timer = phase === 'ready'
      ? setTimeout(() => setPhase('waiting'), READY_MS)
      : phase === 'waiting'
        ? setTimeout(() => setPhase('up'), pop.delayMs)
        : setTimeout(() => {
          if (pop.product === target) onActionRef.current({ action: 'escape', pop: pop.index });
          advance();
        }, POP_UP_MS);
    return () => clearTimeout(timer);
  }, [running, phase, pop.index, pop.delayMs, pop.product, target]);

  useEffect(() => {
    if (!bonk) return undefined;
    const timer = setTimeout(() => setBonk(null), BONK_MS);
    return () => clearTimeout(timer);
  }, [bonk]);

  function whack(hole: number) {
    if (!running || phase !== 'up' || hole !== pop.hole) return;
    onAction({ action: 'whack', pop: pop.index });
    setBonk({ hole, product: pop.product, id: pop.index });
    setIndex(pop.index + 1);
    setPhase('waiting');
  }

  function handleKeyDown(event: KeyboardEvent<HTMLButtonElement>, hole: number) {
    if (event.key !== 'Enter' && event.key !== ' ') return;
    event.preventDefault();
    if (!event.repeat) whack(hole);
  }

  return (
    <ModuleContainer
      label="Whack-an-IDE"
      title="Whack-an-IDE"
      status={getStatus(solved, running, phase, outcome)}
    >
      <style>{WHACK_CSS}</style>
      <div style={{ width: '100%', display: 'grid', justifyItems: 'center', gap: 10, padding: 12, boxSizing: 'border-box' }}>
        <div role="status" aria-label={`Hits ${hits} of ${HITS_TO_SOLVE}`} style={{ display: 'flex', gap: 8 }}>
          {Array.from({ length: HITS_TO_SOLVE }, (_, slot) => (
            <span key={slot} aria-hidden="true" style={{
              width: 18, height: 18, borderRadius: '50%', border: '2px solid #3e2a14',
              background: slot < hits ? THEME.success : '#5d4326', boxShadow: slot < hits ? `0 0 8px ${THEME.success}` : undefined,
            }} />
          ))}
        </div>
        <div
          role="group"
          aria-label="Holes"
          style={{
            width: 'min(100%, 360px)', display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '6%',
            padding: '7%', boxSizing: 'border-box', borderRadius: 14,
            background: 'radial-gradient(circle at 30% 20%, #7a5530, #5b3d1f 60%, #4a3118)',
            border: '8px solid #b07a3a', boxShadow: 'inset 0 0 0 3px #8a5a26, 0 6px 14px rgba(0, 0, 0, 0.45)',
            touchAction: 'manipulation', userSelect: 'none', WebkitUserSelect: 'none',
          }}
        >
          {HOLES.map((hole) => {
            const up = running && phase === 'up' && pop.hole === hole;
            const bonked = bonk?.hole === hole ? bonk : null;
            return (
              <button
                key={hole}
                type="button"
                data-hole={hole}
                data-up={up ? pop.product : undefined}
                aria-label={up ? `Hole ${hole + 1}: ${PRODUCT_NAMES[pop.product]}` : `Hole ${hole + 1}: empty`}
                disabled={!running}
                onPointerDown={() => whack(hole)}
                onKeyDown={(event) => handleKeyDown(event, hole)}
                onContextMenu={(event) => event.preventDefault()}
                style={{
                  position: 'relative', aspectRatio: '1', padding: 0, border: 'none', background: 'transparent',
                  cursor: running ? 'pointer' : 'default', opacity: 1, overflow: 'visible',
                }}
              >
                <span aria-hidden="true" style={{
                  position: 'absolute', left: '4%', right: '4%', bottom: '8%', height: '42%', borderRadius: '50%',
                  background: 'radial-gradient(ellipse at 50% 40%, #0d0804 55%, #2a1a0c 75%)',
                  boxShadow: '0 0 0 5px #a07a4c, 0 0 0 8px #6e4f2c',
                }} />
                <span aria-hidden="true" style={{
                  position: 'absolute', left: 0, right: 0, bottom: '28%', height: '90%', overflow: 'hidden',
                  display: 'flex', alignItems: 'flex-end', justifyContent: 'center', pointerEvents: 'none',
                }}>
                  {up ? (
                    <span key={pop.index} style={{ display: 'flex', width: '78%', animation: 'cox-whack-rise 90ms ease-out' }}>
                      <ProductLogo product={pop.product} fluid />
                    </span>
                  ) : bonked ? (
                    <span key={`bonk-${bonked.id}`} style={{
                      display: 'flex', width: '78%', transformOrigin: '50% 100%', animation: `cox-whack-bonk ${BONK_MS}ms ease-in forwards`,
                    }}>
                      <ProductLogo product={bonked.product} fluid />
                    </span>
                  ) : null}
                </span>
              </button>
            );
          })}
        </div>
        {!visible || solved ? null : (
          <p style={{ margin: 0, color: THEME.textMuted, fontSize: 13, textAlign: 'center' }}>
            Logos stay up for half a second. Closing the module pauses the holes.
          </p>
        )}
      </div>
    </ModuleContainer>
  );
}

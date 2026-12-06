import { MIN_TOUCH_TARGET_PX, ModuleContainer, THEME } from '@codeorxplode/ui';
import type { CSSProperties } from 'react';
import type { WiresOutcome } from '../../../../../packages/game-engine/modules/wires/round.js';
import type { WireColor, WiresState } from '../../../../../packages/game-engine/modules/wires/rules.js';

const WIRE_STYLES: Readonly<Record<WireColor, { readonly fill: string; readonly edge: string; readonly label: string }>> = {
  blue: { fill: '#1e63d6', edge: '#0d3a86', label: 'Blue' },
  red: { fill: '#d32f2f', edge: '#7f1414', label: 'Red' },
  white: { fill: '#f4f4f4', edge: '#9e9e9e', label: 'White' },
  black: { fill: '#1b1b1b', edge: '#000000', label: 'Black' },
};
const COPPER = '#d9893b';
const WIRES_CSS = `
@keyframes cox-wire-left { from { transform: translateX(0) rotate(0); } to { transform: translateX(-6px) rotate(4deg); } }
@keyframes cox-wire-right { from { transform: translateX(0) rotate(0); } to { transform: translateX(6px) rotate(-4deg); } }
`;
const OUTCOME_LABELS: Readonly<Record<WiresOutcome, string>> = {
  solved: 'Correct wire · module defused',
  strike: 'Wrong wire · strike added',
  rejected: 'That wire is already cut',
};

export interface WiresProps {
  readonly publicState: WiresState;
  readonly onAction: (wire: WireColor) => void;
  readonly outcome?: WiresOutcome;
  readonly disabled?: boolean;
  readonly pending?: boolean;
}

function getStatus(solved: boolean, pending: boolean, outcome: WiresOutcome | undefined) {
  if (solved) return <span style={{ color: THEME.success }}>{OUTCOME_LABELS.solved}</span>;
  if (pending) return 'Cutting…';
  if (outcome) return <span style={{ color: outcome === 'strike' ? THEME.danger : undefined }}>{OUTCOME_LABELS[outcome]}</span>;
  return 'Follow the first manual rule that applies and cut one wire';
}

function wireStyle(color: WireColor): CSSProperties {
  const { fill, edge } = WIRE_STYLES[color];
  return {
    height: 14,
    borderRadius: 7,
    background: `linear-gradient(180deg, rgba(255, 255, 255, 0.35) 0%, ${fill} 35%, ${fill} 70%, ${edge} 100%)`,
    border: `1px solid ${edge}`,
    boxSizing: 'border-box',
  };
}

function Terminal() {
  return (
    <span aria-hidden="true" style={{
      width: 22, height: 22, flex: 'none', borderRadius: '50%',
      background: 'radial-gradient(circle at 35% 35%, #f0f0f0, #9a9a9a 60%, #5d5d5d)',
      boxShadow: 'inset 0 0 0 2px #4a4a4a', position: 'relative', zIndex: 1,
    }} />
  );
}

function CutEnd({ side }: { readonly side: 'left' | 'right' }) {
  return (
    <span aria-hidden="true" style={{
      position: 'absolute', top: '50%', [side === 'left' ? 'right' : 'left']: -7, width: 10, height: 6,
      marginTop: -3, borderRadius: 2, background: `repeating-linear-gradient(90deg, ${COPPER} 0 2px, #f3b878 2px 3px)`,
    }} />
  );
}

export function Wires({ publicState, onAction, outcome, disabled = false, pending = false }: WiresProps) {
  const { wires, cut, solved } = publicState;
  const locked = disabled || pending || solved;

  return (
    <ModuleContainer label="Wires" title="Wires" status={getStatus(solved, pending, outcome)}>
      <style>{WIRES_CSS}</style>
      <div style={{ width: '100%', padding: 12, boxSizing: 'border-box' }}>
        <div
          role="group"
          aria-label="Wires from top to bottom"
          style={{
            display: 'grid', gap: 6, padding: '14px 10px', borderRadius: 12,
            background: 'linear-gradient(180deg, #7b8088, #5f646b)', border: '3px solid #3c4046',
            boxShadow: 'inset 0 2px 6px rgba(0, 0, 0, 0.45)',
          }}
        >
          {wires.map((color, index) => {
            const isCut = cut.includes(color);
            const { label } = WIRE_STYLES[color];
            return (
              <button
                key={color}
                type="button"
                data-wire={color}
                data-cut={isCut || undefined}
                aria-label={`${label} wire, position ${index + 1}${isCut ? ', cut' : ''}`}
                disabled={locked || isCut}
                onClick={() => onAction(color)}
                style={{
                  display: 'flex', alignItems: 'center', gap: 0, width: '100%', minHeight: MIN_TOUCH_TARGET_PX + 8,
                  padding: '0 4px', border: 'none', borderRadius: 8, background: 'transparent', opacity: 1,
                  cursor: locked || isCut ? 'default' : 'pointer', touchAction: 'manipulation',
                }}
              >
                <Terminal />
                {isCut ? (
                  <span style={{ flex: 1, display: 'flex', alignItems: 'center', gap: '12%' }}>
                    <span style={{
                      ...wireStyle(color), position: 'relative', flex: 1, transformOrigin: '0 50%',
                      animation: 'cox-wire-left 220ms ease-out forwards',
                    }}><CutEnd side="left" /></span>
                    <span style={{
                      ...wireStyle(color), position: 'relative', flex: 1, transformOrigin: '100% 50%',
                      animation: 'cox-wire-right 220ms ease-out forwards',
                    }}><CutEnd side="right" /></span>
                  </span>
                ) : (
                  <span style={{ ...wireStyle(color), flex: 1, margin: '0 -2px' }} />
                )}
                <Terminal />
              </button>
            );
          })}
        </div>
      </div>
    </ModuleContainer>
  );
}

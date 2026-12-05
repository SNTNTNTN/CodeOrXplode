import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { ProductPool } from './index.js';
import { shotFromPull } from './controls.js';

const PUBLIC_STATE = { prompt: 'Which dedicated Java IDE?', balls: [{ id: 'JB', x: 100, y: 100 }], solved: false } as const;
const IGNORE_SHOT = () => undefined;

describe('ProductPool', () => {
  it('shows the prompt, Canvas and touch instructions in ModuleContainer', () => {
    const html = renderToStaticMarkup(<ProductPool publicState={PUBLIC_STATE} onAction={IGNORE_SHOT} />);
    expect(html).toContain('cox-module-stage');
    expect(html).toContain(PUBLIC_STATE.prompt);
    expect(html).toContain('touch-action:none');
    expect(html).toContain('Available balls: JB');
  });

  it('marks the table busy and locked during confirmed playback', () => {
    const html = renderToStaticMarkup(<ProductPool publicState={PUBLIC_STATE} onAction={IGNORE_SHOT}
      playback={{ startedAt: 100, durationMs: 1500, frames: [PUBLIC_STATE.balls] }} />);
    expect(html).toContain('Shot in progress');
    expect(html).toContain('aria-busy="true" aria-disabled="true"');
  });
});

describe('pull-back controls', () => {
  const cue = { x: 100, y: 100 };
  it('cancels taps, movement jitter and a drag that returns near JB', () => {
    expect(shotFromPull(cue, cue, cue, 0.55)).toBeUndefined();
    expect(shotFromPull(cue, { x: 135, y: 100 }, { x: 135, y: 100 }, 0.55)).toBeUndefined();
    expect(shotFromPull(cue, { x: 104, y: 103 }, { x: 60, y: 100 }, 0.55)).toBeUndefined();
  });
  it('aims in the opposite direction and caps power', () => {
    const shot = shotFromPull(cue, { x: 100, y: 220 }, cue, 0.55);
    expect(shot).toEqual({ angle: -Math.PI / 2, power: 1 });
  });
});

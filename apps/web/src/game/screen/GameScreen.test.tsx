import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { TEST_ROUND_SETTINGS, createGameRound, getGameRoundView, startGameRound, submitModuleAction } from '../round/game-round.js';
import { TWO_MODULE_IDS, solutionFor, twoModuleEngine, wrongAnswerFor } from '../round/test-engine.js';
import { GameHud } from './GameHud.js';
import { GameScreen } from './GameScreen.js';
import { ModuleOverlay } from './ModuleOverlay.js';
import { RoundResult } from './RoundResult.js';

const SEED = 'screen-seed';
const SERVER_LAYOUT_EFFECT_WARNING = 'useLayoutEffect does nothing on the server';
const originalConsoleError = console.error;

beforeAll(() => {
  vi.spyOn(console, 'error').mockImplementation((message?: unknown, ...rest: unknown[]) => {
    if (typeof message === 'string' && message.includes(SERVER_LAYOUT_EFFECT_WARNING)) {
      return;
    }
    originalConsoleError(message, ...rest);
  });
});

afterAll(() => {
  vi.restoreAllMocks();
});
const silentPlayer = { play: () => undefined };

function startedRound() {
  return startGameRound(createGameRound({ sessionId: 's', seed: SEED, moduleIds: TWO_MODULE_IDS, engine: twoModuleEngine }), 0);
}

describe('GameScreen', () => {
  it('renders the status bar and the device with the real registry module', () => {
    const markup = renderToStaticMarkup(
      <MemoryRouter>
        <GameScreen sessionId="s" seed={SEED} moduleIds={['test-module']} clock={() => 0} soundPlayer={silentPlayer} renderMode="2d" />
      </MemoryRouter>,
    );

    expect(markup).toContain('aria-label="Round status"');
    expect(markup).toContain('05:00');
    expect(markup).toContain('aria-label="Solved 0 of 1"');
    expect(markup).toContain('Test Module');
    expect(markup).not.toContain('Round result');
  });

  it('lets a Solo player switch between the device and a preloaded manual', () => {
    const fetchSpy = vi.fn();
    vi.stubGlobal('fetch', fetchSpy);
    const deviceFirst = renderToStaticMarkup(
      <MemoryRouter>
        <GameScreen sessionId="s" seed={SEED} moduleIds={['test-module']} clock={() => 0} soundPlayer={silentPlayer} renderMode="2d" />
      </MemoryRouter>,
    );
    const manualFirst = renderToStaticMarkup(
      <MemoryRouter>
        <GameScreen sessionId="s" seed={SEED} moduleIds={['test-module']} clock={() => 0} soundPlayer={silentPlayer} renderMode="2d" initialPanel="manual" />
      </MemoryRouter>,
    );
    vi.unstubAllGlobals();

    expect(fetchSpy).not.toHaveBeenCalled();
    expect(deviceFirst).toContain('aria-label="Solo view"');
    expect(deviceFirst).toMatch(/aria-pressed="true" aria-controls="solo-panel-device"/);
    expect(deviceFirst).toMatch(/<div id="solo-panel-manual" hidden="">/);
    expect(deviceFirst).toContain('Defusal manual');
    expect(manualFirst).toMatch(/aria-pressed="true" aria-controls="solo-panel-manual"/);
    expect(manualFirst).toMatch(/<div id="solo-panel-device" hidden="">/);
    expect(manualFirst).toContain('Submit one digit from 0 to 9.');
  });

  it('never shows the seed or module solutions', () => {
    const markup = renderToStaticMarkup(
      <MemoryRouter>
        <GameScreen sessionId="s" seed={SEED} moduleIds={['test-module']} clock={() => 0} soundPlayer={silentPlayer} renderMode="2d" initialPanel="manual" />
      </MemoryRouter>,
    );

    expect(markup).not.toContain(SEED);
    expect(markup).not.toMatch(/solution/i);
  });
});

describe('GameHud', () => {
  it('shows strikes, solved count and the mute state', () => {
    const alphaSolution = solutionFor(twoModuleEngine, 'alpha', SEED);
    const betaSolution = solutionFor(twoModuleEngine, 'beta', SEED);
    const solved = submitModuleAction(startedRound(), { moduleId: 'alpha', payload: alphaSolution, now: 1_000 });
    const struck = submitModuleAction(solved, { moduleId: 'beta', payload: wrongAnswerFor(betaSolution), now: 2_000 });
    const markup = renderToStaticMarkup(<GameHud view={getGameRoundView(struck, 2_000)} muted onToggleMuted={() => undefined} />);

    expect(markup).toContain(`aria-label="Strikes 1 of ${TEST_ROUND_SETTINGS.maxStrikes}"`);
    expect(markup).toContain('aria-label="Solved 1 of 2"');
    expect(markup).toContain('04:58');
    expect(markup).toContain('aria-pressed="true"');
    expect(markup).toContain('Unmute sound');
  });

  it('flags low time', () => {
    const view = getGameRoundView(startedRound(), TEST_ROUND_SETTINGS.durationMs - 10_000);

    expect(renderToStaticMarkup(<GameHud view={view} muted={false} onToggleMuted={() => undefined} />)).toContain('data-low="true"');
  });
});

describe('ModuleOverlay', () => {
  it('renders the registered module view and a way back to the device', () => {
    const markup = renderToStaticMarkup(
      <ModuleOverlay moduleId="test-module" publicState={{ solved: false }} solved={false} onAction={() => undefined} onBack={() => undefined} />,
    );

    expect(markup).toContain('Test Module');
    expect(markup.match(/<button/g)).toHaveLength(11);
    expect(markup).toContain('Back to device');
  });

  it('explains when a module has no view', () => {
    const markup = renderToStaticMarkup(
      <ModuleOverlay moduleId="unknown" publicState={null} solved={false} onAction={() => undefined} onBack={() => undefined} />,
    );

    expect(markup).toContain('not available');
  });
});

describe('RoundResult', () => {
  it('reports a defused device', () => {
    const alphaSolution = solutionFor(twoModuleEngine, 'alpha', SEED);
    const betaSolution = solutionFor(twoModuleEngine, 'beta', SEED);
    const halfway = submitModuleAction(startedRound(), { moduleId: 'alpha', payload: alphaSolution, now: 1_000 });
    const won = submitModuleAction(halfway, { moduleId: 'beta', payload: betaSolution, now: 65_000 });
    const markup = renderToStaticMarkup(<MemoryRouter><RoundResult view={getGameRoundView(won, 65_000)} /></MemoryRouter>);

    expect(markup).toContain('Device defused');
    expect(markup).toContain('Score 01:05');
    expect(markup).toContain('href="/play"');
  });

  it('reports why the device exploded', () => {
    let round = startedRound();
    const betaSolution = solutionFor(twoModuleEngine, 'beta', SEED);
    for (let attempt = 1; attempt <= TEST_ROUND_SETTINGS.maxStrikes; attempt += 1) {
      round = submitModuleAction(round, { moduleId: 'beta', payload: wrongAnswerFor(betaSolution), now: attempt });
    }
    const markup = renderToStaticMarkup(<MemoryRouter><RoundResult view={getGameRoundView(round, 10)} /></MemoryRouter>);

    expect(markup).toContain('Device exploded');
    expect(markup).toContain('Too many strikes.');
  });
});

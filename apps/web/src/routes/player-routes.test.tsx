import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter, useRoutes } from 'react-router';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { createMockSessionAdapter, SessionAdapterProvider } from '../game/index.js';
import { appRoutes } from './index';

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

function AppRoutes() {
  return useRoutes(appRoutes);
}

function renderPath(path: string) {
  return renderToStaticMarkup(
    <SessionAdapterProvider adapter={createMockSessionAdapter({ partnerJoinDelayMs: null })}>
      <MemoryRouter initialEntries={[path]}>
        <AppRoutes />
      </MemoryRouter>
    </SessionAdapterProvider>,
  );
}

describe('player routes', () => {
  it('shows the start screen with links to setup and join', () => {
    const markup = renderPath('/');

    expect(markup).toMatch(/<h1 id="start-title"[^>]*>Code<span[^>]*>Or<\/span>Xplode<\/h1>/);
    expect(markup).toContain('href="/play"');
    expect(markup).toContain('href="/join"');
  });

  it('shows the setup form in Solo by default and marks the mock adapter', () => {
    const markup = renderPath('/play');

    expect(markup).toContain('Nickname or team name');
    expect(markup).toMatch(/checked="" value="solo"/);
    expect(markup).not.toContain('Join code');
    expect(markup).toContain('Continue to round setup');
    expect(markup).toContain('data-testid="mock-adapter-notice"');
  });

  it('prefills Duo join from a join link', () => {
    const markup = renderPath('/join/AB3X7K');

    expect(markup).toMatch(/checked="" value="duo"/);
    expect(markup).toMatch(/checked="" value="join"/);
    expect(markup).toContain('value="AB3X7K"');
    expect(markup).toContain('Join Duo session');
  });

  it('opens manual join code entry without a code', () => {
    const markup = renderPath('/join');

    expect(markup).toContain('Join code');
    expect(markup).toMatch(/name="joinCode"[^>]*value=""/);
  });

  it('shows a loading state for the lobby before the session arrives', () => {
    expect(renderPath('/lobby/mock-session-1?participant=p1')).toContain('Loading session');
  });

  it('starts a test round on the game screen', () => {
    const markup = renderPath('/game?seed=route-seed');

    expect(markup).toContain('aria-label="Round status"');
    expect(markup).toContain('aria-label="Solved 0 of 1"');
    expect(markup).toContain('Test Module');
  });
});

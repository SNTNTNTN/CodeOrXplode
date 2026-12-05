import { describe, expect, it } from 'vitest';
import { appRoutes } from './index';

describe('@codeorxplode/web routes', () => {
  it('defines the player flow and placeholder routes', () => {
    const paths = appRoutes.map((r) => (r.index ? '/' : `/${r.path}`));
    expect(paths).toEqual(['/', '/play', '/join', '/join/:code', '/lobby/:sessionId', '/game', '/admin', '/leaderboard', '/spectator']);
  });
});

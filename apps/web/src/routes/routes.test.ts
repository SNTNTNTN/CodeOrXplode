import { describe, expect, it } from 'vitest';
import { appRoutes } from './index';

describe('@codeorxplode/web routes', () => {
  it('defines the placeholder routes', () => {
    const paths = appRoutes.map((r) => (r.index ? '/' : `/${r.path}`));
    expect(paths).toEqual(['/', '/game', '/admin', '/leaderboard', '/spectator']);
  });
});

import type { RouteObject } from 'react-router';
import { AdminPage } from './AdminPage';
import { GamePage } from './GamePage';
import { HomePage } from './HomePage';
import { LeaderboardPage } from './LeaderboardPage';
import { SpectatorPage } from './SpectatorPage';

export const appRoutes: RouteObject[] = [
  { index: true, element: <HomePage /> },
  { path: 'game', element: <GamePage /> },
  { path: 'admin', element: <AdminPage /> },
  { path: 'leaderboard', element: <LeaderboardPage /> },
  { path: 'spectator', element: <SpectatorPage /> },
];

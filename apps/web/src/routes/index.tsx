import type { RouteObject } from 'react-router';
import { AdminPage } from './AdminPage';
import { GamePage } from './GamePage';
import { HomePage } from './HomePage';
import { JoinPage } from './JoinPage';
import { LeaderboardPage } from './LeaderboardPage';
import { LobbyPage } from './LobbyPage';
import { NotFoundPage } from './NotFoundPage';
import { PlayPage } from './PlayPage';
import { ResultPage } from './ResultPage';
import { SpectatorPage } from './SpectatorPage';

export const appRoutes: RouteObject[] = [
  { index: true, element: <HomePage /> },
  { path: 'play', element: <PlayPage /> },
  { path: 'join', element: <JoinPage /> },
  { path: 'join/:code', element: <JoinPage /> },
  { path: 'lobby/:sessionId', element: <LobbyPage /> },
  { path: 'game', element: <GamePage /> },
  { path: 'result/:sessionId', element: <ResultPage /> },
  { path: 'admin', element: <AdminPage /> },
  { path: 'leaderboard', element: <LeaderboardPage /> },
  { path: 'spectator', element: <SpectatorPage /> },
  { path: '*', element: <NotFoundPage /> },
];

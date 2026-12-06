import { Link, Outlet, useSearchParams } from 'react-router';

const DEV_NAV_PARAM = 'dev';

function useDevNavEnabled(): boolean {
  const [searchParams] = useSearchParams();
  return searchParams.get(DEV_NAV_PARAM) === '1';
}

export function App() {
  const devNavEnabled = useDevNavEnabled();

  return (
    <>
      {devNavEnabled ? (
        <nav>
          <Link to="/">Home</Link> | <Link to="/game">Game</Link> | <Link to="/admin">Admin</Link> |{' '}
          <Link to="/leaderboard">Leaderboard</Link> | <Link to="/spectator">Spectator</Link>
        </nav>
      ) : null}
      <main>
        <Outlet />
      </main>
    </>
  );
}

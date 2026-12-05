import { Link, Outlet } from 'react-router';

export function App() {
  return (
    <>
      <nav>
        <Link to="/">Home</Link> | <Link to="/game">Game</Link> | <Link to="/admin">Admin</Link> |{' '}
        <Link to="/leaderboard">Leaderboard</Link> | <Link to="/spectator">Spectator</Link>
      </nav>
      <main>
        <Outlet />
      </main>
    </>
  );
}

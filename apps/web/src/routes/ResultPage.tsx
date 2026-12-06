import { Navigate, useParams } from 'react-router';
import { PLAYER_PATHS, ResultScreen } from '../game/index.js';

export function ResultPage() {
  const { sessionId } = useParams();
  return sessionId ? <ResultScreen key={sessionId} sessionId={sessionId} /> : <Navigate to={PLAYER_PATHS.start} replace />;
}

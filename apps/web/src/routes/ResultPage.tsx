import { Navigate, useParams, useSearchParams } from 'react-router';
import { EVENT_ID_PARAM, parseEventIdParam, PLAYER_PATHS, ResultScreen } from '../game/index.js';

export function ResultPage() {
  const { sessionId } = useParams();
  const [searchParams] = useSearchParams();
  const eventId = parseEventIdParam(searchParams.get(EVENT_ID_PARAM));
  return sessionId
    ? <ResultScreen key={sessionId} sessionId={sessionId} eventId={eventId} />
    : <Navigate to={PLAYER_PATHS.start} replace />;
}

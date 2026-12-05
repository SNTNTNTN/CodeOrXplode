import { useParams } from 'react-router';
import { PlayerSetupScreen } from '../game/index.js';

export function JoinPage() {
  const { code = '' } = useParams();
  return <PlayerSetupScreen key={code} initialJoinCode={code} />;
}

import { useEffect, useState } from 'react';
import { useLocation, useNavigate, useSearchParams } from 'react-router';
import {
  createRoundSeed,
  createSessionApi,
  OFFLINE_MODULE_PARAM,
  parseReplayModuleId,
  readGameNavigationState,
  RoundGameScreen,
  RoundLoading,
  SEED_PARAM,
  useRoundSource,
} from '../game/index.js';

export function GamePage() {
  const [searchParams] = useSearchParams();
  const location = useLocation();
  const navigate = useNavigate();
  const [options] = useState(() => {
    const navigation = readGameNavigationState(location.state);
    return {
      api: createSessionApi(),
      nickname: navigation.nickname,
      fresh: navigation.fresh,
      practiceSeed: searchParams.get(SEED_PARAM)?.trim() || null,
      offlineModuleId: parseReplayModuleId(searchParams.get(OFFLINE_MODULE_PARAM)),
      createSeed: createRoundSeed,
    };
  });
  const state = useRoundSource(options);

  useEffect(() => {
    if (location.state !== null) {
      navigate({ pathname: location.pathname, search: location.search }, { replace: true, state: null });
    }
  }, [location, navigate]);

  return state.status === 'ready'
    ? <RoundGameScreen source={state.source} />
    : <RoundLoading message={state.status === 'error' ? state.message : null} />;
}

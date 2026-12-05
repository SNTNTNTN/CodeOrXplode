import { PlayerScreen } from '@codeorxplode/ui';
import { useMemo, useState } from 'react';
import { loadManualBook, ManualView } from '../../manual/index.js';
import { DeviceScene, type ModuleStatus, type SceneRenderPreference } from '../../scene/index.js';
import { TEST_ROUND_DIFFICULTY, type GameEngine } from '../round/game-round.js';
import type { GameSoundPlayer } from '../round/game-sound.js';
import { useGameRound } from '../round/useGameRound.js';
import { GAME_SCREEN_CSS } from './game-screen-css.js';
import { GameHud } from './GameHud.js';
import { ModuleOverlay } from './ModuleOverlay.js';
import { RoundResult } from './RoundResult.js';
import { SoloPanelSwitch, type SoloPanel } from './SoloPanelSwitch.js';

export interface GameScreenProps {
  readonly sessionId: string;
  readonly seed: string;
  readonly moduleIds: readonly string[];
  readonly engine?: GameEngine;
  readonly clock?: () => number;
  readonly soundPlayer?: GameSoundPlayer;
  readonly renderMode?: SceneRenderPreference;
  readonly initialPanel?: SoloPanel;
}

export function GameScreen({ sessionId, seed, moduleIds, engine, clock, soundPlayer, renderMode, initialPanel = 'device' }: GameScreenProps) {
  const { view, publicStates, placements, sendAction, muted, toggleMuted } = useGameRound({ sessionId, seed, moduleIds, engine, clock, soundPlayer });
  const [manual] = useState(() => loadManualBook(TEST_ROUND_DIFFICULTY, placements.map((placement) => placement.moduleId)));
  const [panel, setPanel] = useState<SoloPanel>(initialPanel);
  const [openInstanceId, setOpenInstanceId] = useState<string | null>(null);
  const finished = view.status === 'solved' || view.status === 'failed';
  const openPlacement = finished ? undefined : placements.find((placement) => placement.instanceId === openInstanceId);

  const statuses = useMemo(() => Object.fromEntries(
    placements.map((placement): [string, ModuleStatus] => [
      placement.instanceId,
      view.solvedModuleIds.includes(placement.moduleId) ? 'solved' : 'unsolved',
    ]),
  ), [placements, view.solvedModuleIds]);

  return (
    <PlayerScreen>
      <style>{GAME_SCREEN_CSS}</style>
      <GameHud view={view} muted={muted} onToggleMuted={toggleMuted} />
      {finished ? <RoundResult view={view} /> : null}
      <SoloPanelSwitch panel={panel} onChange={setPanel} />
      <div id="solo-panel-manual" hidden={panel !== 'manual'}>
        <ManualView book={manual} />
      </div>
      <div id="solo-panel-device" hidden={panel !== 'device'}>
        {openPlacement ? (
          <ModuleOverlay
            moduleId={openPlacement.moduleId}
            publicState={publicStates[openPlacement.moduleId]}
            solved={view.solvedModuleIds.includes(openPlacement.moduleId)}
            onAction={(payload) => sendAction(openPlacement.moduleId, payload)}
            onBack={() => setOpenInstanceId(null)}
          />
        ) : null}
        <div hidden={openPlacement !== undefined}>
          <DeviceScene
            placements={placements}
            statuses={statuses}
            disabled={finished}
            renderMode={renderMode}
            onSelectModule={setOpenInstanceId}
          />
        </div>
      </div>
    </PlayerScreen>
  );
}

import { useMemo, useState } from 'react';
import { readSerial } from '../../../../../packages/game-engine/modules/ide-keypad/rules.js';
import { readWhackTarget } from '../../../../../packages/game-engine/modules/whack-an-ide/rules.js';
import { loadManualBook, ManualView, type ManualBook } from '../../manual/index.js';
import { MODULE_LABELS } from '../../modules/registry.js';
import { ProductSticker } from '../../modules/whack-an-ide/ProductLogo.js';
import { DeviceScene, SerialPlate, type FaceDecals, type GameBombMode, type ModuleStatus, type SceneRenderPreference } from '../../scene/index.js';
import { formatRemainingTime, type RoundController } from '../round/game-round.js';
import type { GameSoundPlayer } from '../round/game-sound.js';
import { useGameRound } from '../round/useGameRound.js';
import type { OfflinePreparation } from '../round/useRoundSource.js';
import { ConnectionStatus } from './ConnectionStatus.js';
import { PlayerShell } from '../PlayerShell.js';
import { GameHud, LOW_TIME_MS, MuteButton } from './GameHud.js';
import { ModuleOverlay } from './ModuleOverlay.js';
import { RoundResult } from './RoundResult.js';
import { SoloPanelSwitch, type SoloPanel } from './SoloPanelSwitch.js';
import './game-screen.css';

export interface GameScreenProps {
  readonly eventId?: string;
  readonly controller: RoundController;
  readonly preparation?: OfflinePreparation | null;
  readonly onPlayAgain?: () => void;
  readonly clock?: () => number;
  readonly soundPlayer?: GameSoundPlayer;
  readonly renderMode?: SceneRenderPreference;
  readonly initialPanel?: SoloPanel;
}

function resolveBombMode(
  status: 'waiting' | 'playing' | 'solved' | 'failed',
  remainingMs: number,
  strikes: number,
  maxStrikes: number,
): GameBombMode {
  if (status === 'solved') {
    return 'solved';
  }
  if (status === 'failed') {
    return 'failed';
  }
  if (status === 'waiting') {
    return 'idle';
  }
  if (remainingMs <= LOW_TIME_MS || strikes >= Math.max(1, maxStrikes - 1)) {
    return 'critical';
  }
  if (strikes > 0 || remainingMs <= LOW_TIME_MS * 2) {
    return 'caution';
  }
  return 'playing';
}

export function GameScreen({
  eventId,
  controller,
  preparation = null,
  onPlayAgain = () => undefined,
  clock,
  soundPlayer,
  renderMode,
  initialPanel = 'device',
}: GameScreenProps) {
  const {
    model,
    mode,
    connection,
    pendingModuleIds,
    attempts,
    offlineResult,
    offlineSyncStatus,
    offlineSyncError,
    retryOfflineSync,
    resultError,
    sendAction,
  } = controller;
  const { view, muted, toggleMuted } = useGameRound(model, { clock, soundPlayer });
  const { placements, publicStates } = model;
  const [manual] = useState(() => loadManualBook(model.difficulty, placements.map((placement) => placement.moduleId)));
  const [panel, setPanel] = useState<SoloPanel>(initialPanel);
  const [openInstanceId, setOpenInstanceId] = useState<string | null>(null);
  const [mountedInstanceIds, setMountedInstanceIds] = useState<readonly string[]>([]);
  const finished = view.status === 'solved' || view.status === 'failed';
  const serial = Object.values(publicStates).map(readSerial).find((value) => value !== undefined);
  const stickerProduct = Object.values(publicStates).map(readWhackTarget).find((value) => value !== undefined);
  const decals = useMemo((): FaceDecals => ({
    ...(stickerProduct ? { top: <ProductSticker product={stickerProduct} /> } : {}),
    ...(serial ? { bottom: <SerialPlate serial={serial} /> } : {}),
  }), [stickerProduct, serial]);
  const openPlacement = finished ? undefined : placements.find((placement) => placement.instanceId === openInstanceId);

  const openModuleId = openPlacement?.moduleId;
  const visibleManual = useMemo((): ManualBook => (openModuleId ? {
    ...manual,
    entries: manual.entries.filter((entry) => entry.moduleId === openModuleId),
    missingModuleIds: manual.missingModuleIds.filter((moduleId) => moduleId === openModuleId),
  } : manual), [manual, openModuleId]);

  const statuses = useMemo(() => Object.fromEntries(
    placements.map((placement): [string, ModuleStatus] => {
      if (view.solvedModuleIds.includes(placement.moduleId)) {
        return [placement.instanceId, 'solved'];
      }
      return [placement.instanceId, attempts[placement.moduleId]?.outcome === 'miss' ? 'strike' : 'unsolved'];
    }),
  ), [placements, view.solvedModuleIds, attempts]);

  const bombMode = resolveBombMode(view.status, view.remainingMs, view.strikes, view.maxStrikes);
  const timerText = formatRemainingTime(view.remainingMs);

  const openModule = (instanceId: string) => {
    setOpenInstanceId(instanceId);
    setMountedInstanceIds((current) => (current.includes(instanceId) ? current : [...current, instanceId]));
  };

  return (
    <PlayerShell headerMeta={<MuteButton muted={muted} onToggleMuted={toggleMuted} />}>
      <ConnectionStatus mode={mode} connection={connection} pendingCount={pendingModuleIds.length} preparation={preparation} />
      {finished ? null : <GameHud view={view} />}
      {finished ? (
        <RoundResult
          eventId={eventId}
          view={view}
          mode={mode}
          connection={connection}
          details={model}
          offlineResult={offlineResult}
          offlineSyncStatus={offlineSyncStatus}
          offlineSyncError={offlineSyncError}
          onRetryOfflineSync={retryOfflineSync}
          resultError={resultError}
          onPlayAgain={onPlayAgain}
        />
      ) : null}
      {finished ? null : (
        <>
          <SoloPanelSwitch panel={panel} onChange={setPanel} />
          <div id="solo-panel-manual" className="player-section game-panel" hidden={panel !== 'manual'}>
            <ManualView book={visibleManual} />
          </div>
          <div id="solo-panel-device" className="player-section game-panel" hidden={panel !== 'device'}>
            {placements
              .filter((placement) => mountedInstanceIds.includes(placement.instanceId))
              .map((placement) => (
                <ModuleOverlay
                  key={placement.instanceId}
                  moduleId={placement.moduleId}
                  publicState={publicStates[placement.moduleId]}
                  solved={view.solvedModuleIds.includes(placement.moduleId)}
                  lastAttempt={attempts[placement.moduleId]}
                  pending={pendingModuleIds.includes(placement.moduleId)}
                  disabled={view.status !== 'playing'}
                  hidden={placement.instanceId !== openPlacement?.instanceId}
                  remainingMs={view.remainingMs}
                  active={panel === 'device' && placement.instanceId === openPlacement?.instanceId}
                  onAction={(payload) => sendAction(placement.moduleId, payload)}
                  onBack={() => setOpenInstanceId(null)}
                />
              ))}
            <div hidden={openPlacement !== undefined}>
              <DeviceScene
                placements={placements}
                statuses={statuses}
                moduleLabels={MODULE_LABELS}
                publicStates={publicStates}
                timerText={timerText}
                strikes={view.strikes}
                maxStrikes={view.maxStrikes}
                bombMode={bombMode}
                serial={serial}
                stickerProduct={stickerProduct}
                decals={decals}
                disabled={finished}
                renderMode={renderMode}
                onSelectModule={openModule}
              />
            </div>
          </div>
        </>
      )}
    </PlayerShell>
  );
}

export {
  applyOfflineMove,
  assertSupportedEngine,
  createOfflineRound,
  getRemainingMs,
  OFFLINE_MODULE_IDS,
  OfflineEngineVersionError,
  startOfflineRound,
  syncOfflineClock,
} from './offline-round.js';
export type { CreateOfflineRoundInput, OfflineActionEntry, OfflineMove, OfflineMoveResult, OfflineRound } from './offline-round.js';
export { OFFLINE_DB_NAME, OFFLINE_DB_VERSION, openOfflineStorage } from './storage.js';
export type { OfflineStorage, OpenOfflineStorageOptions, PendingAction } from './storage.js';
export { reconcilePendingActions } from './sync.js';
export { ACTIVE_ROUND_KEY, resumeActiveOfflineRound, saveActiveOfflineRound } from './offline-session.js';
export type {
  DroppedAction,
  ReconcileResult,
  ReconcileTransport,
  ServerActionRequest,
  ServerActionResponse,
  ServerSessionState,
} from './sync.js';
export { getOfflineReadiness, requestPersistentStorage } from './service-worker.js';
export type { OfflineReadiness, OfflineReadinessEnvironment } from './service-worker.js';
export {
  clearOfflineTicket,
  loadOfflineTicket,
  OFFLINE_TICKET_KEY,
  OFFLINE_TICKETS_PATH,
  OfflineTicketError,
  requestOfflineTicket,
  saveOfflineTicket,
} from './offline-ticket.js';
export type { OfflineTicket, OfflineTicketRequest } from './offline-ticket.js';
export {
  claimOfflineResult,
  createOfflineResultExport,
  encodeOfflineResult,
  listOfflineResults,
  MAX_OFFLINE_PAYLOAD_CHARS,
  MAX_QR_PAYLOAD_BYTES,
  OFFLINE_PAYLOAD_TAG,
  OFFLINE_PAYLOAD_VERSION,
  OFFLINE_RESULTS_KEY,
  OfflineResultError,
  payloadBytes,
  removeOfflineResult,
  saveOfflineResult,
} from './result-payload.js';
export type {
  OfflineClaim,
  OfflineRecording,
  OfflineResultErrorCode,
  OfflineResultExport,
  OfflineResultTransport,
  RecordedAction,
} from './result-payload.js';
export { buildResultQrMatrix, qrMatrixToPath, RESULT_QR_BORDER } from './result-qr.js';
export { OfflineResultExportView } from './OfflineResultExportView.js';
export type { OfflineResultExportViewProps } from './OfflineResultExportView.js';

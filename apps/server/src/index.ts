import { existsSync, readFileSync } from 'node:fs';
import { createServer as createHttpServer, type Server as HttpServer } from 'node:http';
import { createServer as createHttpsServer } from 'node:https';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import express from 'express';
import { Server as SocketIOServer } from 'socket.io';
import { createAdminAuth, createApiRouter, createBoothRouter, MAX_PAYLOAD_BYTES, type AdminAuthOptions } from './api/index.js';
import {
  DEFAULT_BACKUP_DIR,
  DEFAULT_BACKUP_INTERVAL_MS,
  DEFAULT_BACKUPS_KEPT,
  startBackupSchedule,
  type BackupOptions,
  type BackupSchedule,
} from './database/backup.js';
import { checkDatabase, DEFAULT_DB_PATH, openDatabase, runMigrations, type Db } from './database/index.js';
import { loadEnvFiles } from './env.js';
import { createEventService, type EventService } from './events/index.js';
import { createLeaderboardService, type LeaderboardService } from './leaderboard/index.js';
import { listLanAddresses } from './network.js';
import { createOfflineResultService, createOfflineResultsRouter, type OfflineResultService } from './results/index.js';
import { createRewardService, type RewardService } from './rewards/index.js';
import {
  createSessionService,
  DEFAULT_ROUND_SETTINGS,
  PLAYABLE_MODULE_IDS,
  type SessionService,
  type SessionServiceOptions,
} from './sessions/index.js';
import { registerSocketHandlers } from './sockets/index.js';

export const WEB_DIST = fileURLToPath(new URL('../../web/dist', import.meta.url));
const REPO_ROOT_ENV_PATH = fileURLToPath(new URL('../../../.env', import.meta.url));

export interface TlsFiles {
  certPath: string;
  keyPath: string;
}

export interface ServerOptions {
  dbPath?: string;
  webDist?: string;
  tls?: TlsFiles;
  admin?: AdminAuthOptions;
  roundSettings?: SessionServiceOptions['roundSettings'];
  now?: () => number;
  backup?: BackupOptions;
}

export interface CodeOrXplodeServer {
  app: express.Express;
  httpServer: HttpServer;
  io: SocketIOServer;
  db: Db;
  sessions: SessionService;
  offlineResults: OfflineResultService;
  events: EventService;
  rewards: RewardService;
  leaderboard: LeaderboardService;
  backups: BackupSchedule | null;
  close: () => Promise<void>;
}

export function createServer(options: ServerOptions = {}): CodeOrXplodeServer {
  const startedAt = Date.now();
  const webDist = options.webDist ?? WEB_DIST;
  const dbPath = options.dbPath ?? DEFAULT_DB_PATH;
  const db: Db = openDatabase(dbPath);
  runMigrations(db);
  const backups =
    options.backup && dbPath !== ':memory:'
      ? startBackupSchedule(db, options.backup, (error) => console.error('database backup failed', error))
      : null;
  const events = createEventService({
    db,
    now: options.now,
    defaults: {
      roundSettings: { ...DEFAULT_ROUND_SETTINGS, ...options.roundSettings },
      difficulty: 'easy',
      activeModuleTypes: PLAYABLE_MODULE_IDS,
      moduleCount: 3,
    },
  });
  events.ensureActive();
  const sessions = createSessionService({ db, now: options.now, roundSettings: options.roundSettings, events });
  const rewards = createRewardService({ db, events, now: options.now });
  const leaderboard = createLeaderboardService({ db, events });
  const adminAuth = createAdminAuth(options.admin);
  const offlineResults = createOfflineResultService({ db, now: options.now, roundSettings: options.roundSettings, events });

  const app = express();
  app.disable('x-powered-by');

  app.get('/health', (_req, res) => {
    const dbOk = checkDatabase(db);
    res.status(dbOk ? 200 : 503).json({
      status: dbOk ? 'ok' : 'error',
      db: dbOk ? 'ok' : 'error',
      uptimeMs: Date.now() - startedAt,
    });
  });

  app.use('/api', createOfflineResultsRouter({ offlineResults, adminAuth }));
  app.use('/api', createBoothRouter({ events, rewards, leaderboard, adminAuth, maxPayloadBytes: MAX_PAYLOAD_BYTES }));
  app.use('/api', createApiRouter({ sessions, adminAuth }));

  app.use(express.static(webDist));
  app.get('*', (_req, res, next) => {
    res.sendFile(path.join(webDist, 'index.html'), (err) => {
      if (err) next();
    });
  });

  const httpServer: HttpServer = options.tls
    ? createHttpsServer(
        { cert: readFileSync(options.tls.certPath), key: readFileSync(options.tls.keyPath) },
        app,
      )
    : createHttpServer(app);
  const io = new SocketIOServer(httpServer, { maxHttpBufferSize: MAX_PAYLOAD_BYTES });
  registerSocketHandlers(io, sessions);
  sessions.resumeActiveSessions();

  async function close(): Promise<void> {
    sessions.close();
    await new Promise<void>((resolve) => io.close(() => resolve()));
    if (backups) {
      backups.stop();
      if (db.open) await backups.runBackup('shutdown');
    }
    if (db.open) db.close();
  }

  return { app, httpServer, io, db, sessions, offlineResults, events, rewards, leaderboard, backups, close };
}

function readTlsFromEnv(env: NodeJS.ProcessEnv): TlsFiles | undefined {
  const certPath = env.TLS_CERT;
  const keyPath = env.TLS_KEY;
  if (!certPath && !keyPath) return undefined;
  if (!certPath || !keyPath) {
    throw new Error('Set both TLS_CERT and TLS_KEY to enable HTTPS, or neither for HTTP.');
  }
  return { certPath, keyPath };
}

function readBackupFromEnv(env: NodeJS.ProcessEnv): BackupOptions {
  const intervalMs = Number(env.BACKUP_INTERVAL_MS ?? DEFAULT_BACKUP_INTERVAL_MS);
  const keep = Number(env.BACKUP_KEEP ?? DEFAULT_BACKUPS_KEPT);
  if (!Number.isSafeInteger(intervalMs) || intervalMs < 0) throw new Error('BACKUP_INTERVAL_MS must be 0 or more');
  if (!Number.isSafeInteger(keep) || keep < 1) throw new Error('BACKUP_KEEP must be 1 or more');
  return { dir: env.BACKUP_DIR ?? DEFAULT_BACKUP_DIR, intervalMs, keep };
}

function start(): void {
  loadEnvFiles([path.resolve(process.cwd(), '.env'), REPO_ROOT_ENV_PATH]);
  const port = Number(process.env.PORT ?? 3000);
  const host = process.env.HOST ?? '0.0.0.0';
  const tls = readTlsFromEnv(process.env);
  const dbPath = process.env.DB_PATH ?? DEFAULT_DB_PATH;
  const server = createServer({
    dbPath,
    tls,
    admin: { password: process.env.ADMIN_PASSWORD, secret: process.env.ADMIN_SECRET },
    backup: readBackupFromEnv(process.env),
  });
  const protocol = tls ? 'https' : 'http';

  if (!existsSync(path.join(WEB_DIST, 'index.html'))) {
    console.warn(`web build not found at ${WEB_DIST}; run "npm run build" to serve the app`);
  }

  server.httpServer.listen(port, host, () => {
    console.log(`database: ${dbPath}`);
    if (server.backups) console.log(`backups: ${process.env.BACKUP_DIR ?? DEFAULT_BACKUP_DIR}`);
    if (!process.env.ADMIN_PASSWORD) console.warn('ADMIN_PASSWORD is not set; admin login is disabled');
    console.log(`server listening on ${protocol}://localhost:${port}`);
    const lanAddresses = listLanAddresses();
    for (const address of lanAddresses) {
      console.log(`  on your network: ${protocol}://${address}:${port}`);
      console.log(`  admin: ${protocol}://${address}:${port}/admin`);
    }
    if (lanAddresses.length === 0) {
      console.log(`  admin: ${protocol}://localhost:${port}/admin`);
    }
  });

  let shuttingDown = false;
  const shutdown = (signal: NodeJS.Signals) => {
    if (shuttingDown) return;
    shuttingDown = true;
    console.log(`${signal} received, shutting down`);
    server.close().then(
      () => process.exit(0),
      (error: unknown) => {
        console.error(error);
        process.exit(1);
      },
    );
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

const isMain = process.argv[1] !== undefined && import.meta.url === pathToFileURL(process.argv[1]).href;

if (isMain) {
  start();
}

import { copyFileSync, existsSync, mkdirSync, readdirSync, rmSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import Database from 'better-sqlite3';
import type { Db } from './index.js';

export const DEFAULT_BACKUP_DIR = fileURLToPath(new URL('../../data/backups', import.meta.url));
export const DEFAULT_BACKUP_INTERVAL_MS = 5 * 60_000;
export const DEFAULT_BACKUPS_KEPT = 48;

const BACKUP_FILE_PATTERN = /^codeorxplode-.+\.db$/;

export interface BackupOptions {
  dir: string;
  intervalMs: number;
  keep: number;
}

export interface BackupInfo {
  readonly file: string;
  readonly sizeBytes: number;
  readonly modifiedAtMs: number;
}

function timestampForFile(nowMs: number): string {
  return new Date(nowMs).toISOString().replace(/[:.]/g, '-');
}

export function backupFileName(nowMs: number, label = ''): string {
  return `codeorxplode-${timestampForFile(nowMs)}${label ? `-${label}` : ''}.db`;
}

export async function backupDatabase(db: Db, dir: string, nowMs: number = Date.now(), label = ''): Promise<string> {
  mkdirSync(dir, { recursive: true });
  const target = path.join(dir, backupFileName(nowMs, label));
  await db.backup(target);
  return target;
}

export function listBackups(dir: string): BackupInfo[] {
  if (!existsSync(dir)) return [];
  return readdirSync(dir)
    .filter((file) => BACKUP_FILE_PATTERN.test(file))
    .map((file) => {
      const stats = statSync(path.join(dir, file));
      return { file: path.join(dir, file), sizeBytes: stats.size, modifiedAtMs: stats.mtimeMs };
    })
    .sort((a, b) => b.modifiedAtMs - a.modifiedAtMs || b.file.localeCompare(a.file));
}

export function pruneBackups(dir: string, keep: number): string[] {
  const removed = listBackups(dir)
    .filter((backup) => !backup.file.endsWith('-before-restore.db'))
    .slice(Math.max(1, keep))
    .map((backup) => backup.file);
  for (const file of removed) rmSync(file, { force: true });
  return removed;
}

export function verifyBackupFile(file: string): void {
  if (!existsSync(file)) throw new Error(`Backup file not found: ${file}`);
  const db = new Database(file, { readonly: true, fileMustExist: true });
  try {
    const integrity = db.pragma('integrity_check', { simple: true });
    if (integrity !== 'ok') throw new Error(`Backup failed the integrity check: ${String(integrity)}`);
    const hasMigrations = db
      .prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'schema_migrations'")
      .get();
    if (!hasMigrations) throw new Error('This file is not a CodeOrXplode database');
  } finally {
    db.close();
  }
}

export async function restoreDatabase(
  source: string,
  dbPath: string,
  safetyDir: string,
  nowMs: number = Date.now(),
): Promise<{ safetyCopy: string | null }> {
  verifyBackupFile(source);
  let safetyCopy: string | null = null;
  if (existsSync(dbPath)) {
    const current = new Database(dbPath, { fileMustExist: true });
    try {
      safetyCopy = await backupDatabase(current, safetyDir, nowMs, 'before-restore');
    } finally {
      current.close();
    }
  }
  mkdirSync(path.dirname(dbPath), { recursive: true });
  for (const suffix of ['', '-wal', '-shm']) rmSync(`${dbPath}${suffix}`, { force: true });
  copyFileSync(source, dbPath);
  return { safetyCopy };
}

export function startBackupSchedule(db: Db, options: BackupOptions, onError: (error: unknown) => void) {
  let running: Promise<string | null> | null = null;

  function runBackup(label = ''): Promise<string | null> {
    if (running) return running;
    running = backupDatabase(db, options.dir, Date.now(), label)
      .then((file) => {
        pruneBackups(options.dir, options.keep);
        return file;
      })
      .catch((error: unknown) => {
        onError(error);
        return null;
      })
      .finally(() => {
        running = null;
      });
    return running;
  }

  const timer = options.intervalMs > 0 ? setInterval(() => void runBackup(), options.intervalMs) : undefined;
  timer?.unref();

  return {
    runBackup,
    stop: () => {
      if (timer) clearInterval(timer);
    },
  };
}

export type BackupSchedule = ReturnType<typeof startBackupSchedule>;

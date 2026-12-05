import path from 'node:path';
import { DEFAULT_BACKUP_DIR, listBackups, restoreDatabase } from '../database/backup.js';
import { DEFAULT_DB_PATH } from '../database/index.js';

const dbPath = process.env.DB_PATH ?? DEFAULT_DB_PATH;
const backupDir = process.env.BACKUP_DIR ?? DEFAULT_BACKUP_DIR;
const port = Number(process.env.PORT ?? 3000);

async function serverIsRunning(): Promise<boolean> {
  try {
    await fetch(`http://127.0.0.1:${port}/health`, { signal: AbortSignal.timeout(1000) });
    return true;
  } catch (error) {
    const cause = (error as { cause?: { code?: string } }).cause;
    return cause?.code !== 'ECONNREFUSED';
  }
}

function chooseSource(argument: string | undefined): string {
  if (argument && argument !== 'latest') return path.resolve(argument);
  const latest = listBackups(backupDir).find((backup) => !backup.file.endsWith('-before-restore.db'));
  if (!latest) throw new Error(`No backups found in ${backupDir}`);
  return latest.file;
}

try {
  if (await serverIsRunning()) {
    throw new Error(`The server is still running on port ${port}. Stop it (Ctrl+C) before restoring.`);
  }
  const source = chooseSource(process.argv[2]);
  const { safetyCopy } = await restoreDatabase(source, dbPath, backupDir);
  console.log(`Restored ${source}`);
  console.log(`into ${dbPath}`);
  if (safetyCopy) console.log(`The previous database was saved as ${safetyCopy}`);
  console.log('Start the server again with: npm run start -w @codeorxplode/server');
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
}

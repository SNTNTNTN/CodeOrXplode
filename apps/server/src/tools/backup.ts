import { backupDatabase, DEFAULT_BACKUP_DIR, listBackups } from '../database/backup.js';
import { DEFAULT_DB_PATH, openDatabase } from '../database/index.js';

const dbPath = process.env.DB_PATH ?? DEFAULT_DB_PATH;
const backupDir = process.env.BACKUP_DIR ?? DEFAULT_BACKUP_DIR;

if (process.argv.includes('--list')) {
  const backups = listBackups(backupDir);
  if (backups.length === 0) console.log(`No backups in ${backupDir}`);
  for (const backup of backups) {
    console.log(`${new Date(backup.modifiedAtMs).toLocaleString()}  ${(backup.sizeBytes / 1024).toFixed(0)} KB  ${backup.file}`);
  }
} else {
  const db = openDatabase(dbPath);
  try {
    const file = await backupDatabase(db, backupDir);
    console.log(`Backup saved: ${file}`);
  } finally {
    db.close();
  }
}

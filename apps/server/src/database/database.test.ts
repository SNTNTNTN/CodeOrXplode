import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  checkDatabase,
  isUniqueConstraintError,
  listMigrationFiles,
  openDatabase,
  runMigrations,
  withTransaction,
  type Db,
} from './index.js';

const EXPECTED_TABLES = ['actions', 'claims', 'events', 'results', 'rewards', 'sessions', 'settings'];

function tableNames(db: Db): string[] {
  return db
    .prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY name")
    .all()
    .map((row) => (row as { name: string }).name);
}

function insertSession(db: Db, sessionId: string): void {
  db.prepare('INSERT INTO sessions (session_id, seed, engine_version) VALUES (?, ?, ?)').run(
    sessionId,
    'seed-1',
    '0.0.0',
  );
}

function insertAction(db: Db, actionId: string, sessionId: string): void {
  db.prepare('INSERT INTO actions (action_id, session_id, module_id, revision) VALUES (?, ?, ?, ?)').run(
    actionId,
    sessionId,
    'test-module',
    1,
  );
}

describe('migrations', () => {
  let tempDir: string;

  beforeEach(() => {
    tempDir = mkdtempSync(path.join(tmpdir(), 'codeorxplode-db-'));
  });

  afterEach(() => {
    rmSync(tempDir, { recursive: true, force: true });
  });

  it('creates every table on a fresh database', () => {
    const db = openDatabase(':memory:');
    const applied = runMigrations(db);

    expect(applied).toEqual(listMigrationFiles());
    expect(tableNames(db)).toEqual(expect.arrayContaining([...EXPECTED_TABLES, 'schema_migrations']));
    db.close();
  });

  it('is a no-op when run twice', () => {
    const db = openDatabase(':memory:');
    runMigrations(db);

    expect(runMigrations(db)).toEqual([]);
    db.close();
  });

  it('keeps data across a restart on the same file', () => {
    const dbPath = path.join(tempDir, 'nested', 'test.db');
    const first = openDatabase(dbPath);
    runMigrations(first);
    insertSession(first, 'session-a');
    first.close();

    const second = openDatabase(dbPath);
    expect(runMigrations(second)).toEqual([]);
    expect(second.prepare('SELECT session_id FROM sessions').all()).toEqual([{ session_id: 'session-a' }]);
    second.close();
  });

  it('applies only new migration files after a restart', () => {
    const migrationsDir = path.join(tempDir, 'migrations');
    const dbPath = path.join(tempDir, 'test.db');
    mkdirSync(migrationsDir);
    writeFileSync(path.join(migrationsDir, '001_a.sql'), 'CREATE TABLE a (id INTEGER);');

    const first = openDatabase(dbPath);
    expect(runMigrations(first, migrationsDir)).toEqual(['001_a.sql']);
    first.close();

    writeFileSync(path.join(migrationsDir, '002_b.sql'), 'CREATE TABLE b (id INTEGER);');
    const second = openDatabase(dbPath);
    expect(runMigrations(second, migrationsDir)).toEqual(['002_b.sql']);
    expect(tableNames(second)).toEqual(expect.arrayContaining(['a', 'b']));
    second.close();
  });

  it('rolls back a failing migration and does not record it', () => {
    const migrationsDir = path.join(tempDir, 'broken');
    mkdirSync(migrationsDir);
    writeFileSync(
      path.join(migrationsDir, '001_broken.sql'),
      'CREATE TABLE half_done (id INTEGER); THIS IS NOT SQL;',
    );
    const db = openDatabase(':memory:');

    expect(() => runMigrations(db, migrationsDir)).toThrow();
    expect(tableNames(db)).not.toContain('half_done');
    expect(db.prepare('SELECT COUNT(*) AS count FROM schema_migrations').get()).toEqual({ count: 0 });
    db.close();
  });
});

describe('schema constraints', () => {
  let db: Db;

  beforeEach(() => {
    db = openDatabase(':memory:');
    runMigrations(db);
  });

  afterEach(() => {
    db.close();
  });

  it('rejects a duplicate sessionId', () => {
    insertSession(db, 'session-a');

    let error: unknown;
    try {
      insertSession(db, 'session-a');
    } catch (caught) {
      error = caught;
    }
    expect(isUniqueConstraintError(error)).toBe(true);
  });

  it('rejects a duplicate actionId', () => {
    insertSession(db, 'session-a');
    insertAction(db, 'action-1', 'session-a');

    expect(() => insertAction(db, 'action-1', 'session-a')).toThrow(/UNIQUE/);
  });

  it('rejects an action for an unknown session', () => {
    expect(() => insertAction(db, 'action-1', 'missing')).toThrow(/FOREIGN KEY/);
  });

  it('allows only one claim per session', () => {
    insertSession(db, 'session-a');
    const rewardId = db.prepare("INSERT INTO rewards (name, stock) VALUES ('Sticker', 10)").run().lastInsertRowid;
    const claim = db.prepare('INSERT INTO claims (reward_id, session_id, code) VALUES (?, ?, ?)');
    claim.run(rewardId, 'session-a', 'CODE-1');

    expect(() => claim.run(rewardId, 'session-a', 'CODE-2')).toThrow(/UNIQUE/);
  });
});

describe('withTransaction', () => {
  let db: Db;

  beforeEach(() => {
    db = openDatabase(':memory:');
    runMigrations(db);
  });

  afterEach(() => {
    db.close();
  });

  it('commits when the callback succeeds', () => {
    const result = withTransaction(db, () => {
      insertSession(db, 'session-a');
      insertAction(db, 'action-1', 'session-a');
      return 'done';
    });

    expect(result).toBe('done');
    expect(db.prepare('SELECT COUNT(*) AS count FROM actions').get()).toEqual({ count: 1 });
  });

  it('rolls back everything when the callback throws', () => {
    expect(() =>
      withTransaction(db, () => {
        insertSession(db, 'session-a');
        insertAction(db, 'action-1', 'session-a');
        insertAction(db, 'action-1', 'session-a');
      }),
    ).toThrow(/UNIQUE/);

    expect(db.prepare('SELECT COUNT(*) AS count FROM sessions').get()).toEqual({ count: 0 });
    expect(db.prepare('SELECT COUNT(*) AS count FROM actions').get()).toEqual({ count: 0 });
  });
});

describe('checkDatabase', () => {
  it('reports an open database as healthy and a closed one as not', () => {
    const db = openDatabase(':memory:');
    expect(checkDatabase(db)).toBe(true);
    db.close();
    expect(checkDatabase(db)).toBe(false);
  });
});

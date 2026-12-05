import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { listMigrationFiles } from './database/index.js';
import { createServer } from './index.js';

describe('@codeorxplode/server', () => {
  const tempDir = mkdtempSync(path.join(tmpdir(), 'codeorxplode-server-'));
  const webDist = path.join(tempDir, 'web');
  mkdirSync(webDist);
  writeFileSync(path.join(webDist, 'index.html'), '<!doctype html><title>CodeOrXplode</title>');

  const server = createServer({ dbPath: path.join(tempDir, 'server.db'), webDist });
  let baseUrl = '';

  beforeAll(async () => {
    await new Promise<void>((resolve) => server.httpServer.listen(0, '127.0.0.1', resolve));
    baseUrl = `http://127.0.0.1:${(server.httpServer.address() as AddressInfo).port}`;
  });

  afterAll(async () => {
    await server.close();
    rmSync(tempDir, { recursive: true, force: true });
  });

  it('GET /health reports server and database ok', async () => {
    const res = await fetch(`${baseUrl}/health`);
    const body = (await res.json()) as Record<string, unknown>;

    expect(res.status).toBe(200);
    expect(body).toMatchObject({ status: 'ok', db: 'ok' });
    expect(typeof body.uptimeMs).toBe('number');
  });

  it('runs migrations on startup', () => {
    const row = server.db.prepare("SELECT name FROM schema_migrations WHERE name = '001_init.sql'").get();
    expect(row).toEqual({ name: '001_init.sql' });
  });

  it('serves index.html for client-side routes', async () => {
    const res = await fetch(`${baseUrl}/admin/rewards`);

    expect(res.status).toBe(200);
    expect(await res.text()).toContain('CodeOrXplode');
  });

  it('closes the database on close()', async () => {
    const other = createServer({ dbPath: ':memory:', webDist });
    await other.close();

    expect(other.db.open).toBe(false);
  });
});

describe('restart', () => {
  it('reopens an existing database file without re-running migrations', async () => {
    const tempDir = mkdtempSync(path.join(tmpdir(), 'codeorxplode-restart-'));
    const dbPath = path.join(tempDir, 'restart.db');

    const first = createServer({ dbPath, webDist: tempDir });
    first.db.prepare("INSERT INTO settings (key, value) VALUES ('roundSeconds', '120')").run();
    await first.close();

    const second = createServer({ dbPath, webDist: tempDir });
    expect(second.db.prepare('SELECT value FROM settings WHERE key = ?').get('roundSeconds')).toEqual({
      value: '120',
    });
    expect(second.db.prepare('SELECT COUNT(*) AS count FROM schema_migrations').get()).toEqual({
      count: listMigrationFiles().length,
    });
    await second.close();

    rmSync(tempDir, { recursive: true, force: true });
  });
});

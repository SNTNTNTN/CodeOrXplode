import { mkdtempSync, rmSync } from 'node:fs';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import path from 'node:path';
import type { Db } from '../src/database/index.js';
import { createServer, type CodeOrXplodeServer, type ServerOptions } from '../src/index.js';

export function readSolution(db: Db, sessionId: string): number {
  const row = db.prepare('SELECT state FROM sessions WHERE session_id = ?').get(sessionId) as { state: string };
  const state = JSON.parse(row.state) as { round: { snapshot: { modules: { solution: number }[] } } };
  return state.round.snapshot.modules[0]!.solution;
}

export function wrongAnswerFor(solution: number): number {
  return (solution + 1) % 10;
}

export interface RunningServer {
  server: CodeOrXplodeServer;
  baseUrl: string;
  dbPath: string;
  stop: () => Promise<void>;
}

export function createTempDir(prefix: string): { dir: string; remove: () => void } {
  const dir = mkdtempSync(path.join(tmpdir(), prefix));
  return { dir, remove: () => rmSync(dir, { recursive: true, force: true }) };
}

export async function startServer(dir: string, options: ServerOptions = {}): Promise<RunningServer> {
  const dbPath = options.dbPath ?? path.join(dir, 'test.db');
  const server = createServer({ webDist: dir, ...options, dbPath });
  await new Promise<void>((resolve) => server.httpServer.listen(0, '127.0.0.1', resolve));
  const { port } = server.httpServer.address() as AddressInfo;
  return { server, baseUrl: `http://127.0.0.1:${port}`, dbPath, stop: () => server.close() };
}

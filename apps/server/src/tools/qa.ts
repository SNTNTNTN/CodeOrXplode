import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { io as connect, type Socket } from 'socket.io-client';
import { backupDatabase, restoreDatabase } from '../database/backup.js';
import { openDatabase } from '../database/index.js';
import { createServer, WEB_DIST, type CodeOrXplodeServer, type ServerOptions } from '../index.js';
import { listLanAddresses } from '../network.js';

const SESSION_COUNT = Number(process.env.QA_SESSIONS ?? 20);
const ADMIN_PASSWORD = 'qa-admin';
const REPORT_DIR = fileURLToPath(new URL('../../data/qa-reports', import.meta.url));

interface ScenarioResult {
  name: string;
  passed: boolean;
  durationMs: number;
  details: Record<string, unknown>;
  errors: string[];
}

interface Running {
  server: CodeOrXplodeServer;
  baseUrl: string;
  port: number;
}

interface ApiResponse {
  status: number;
  data: Record<string, any>;
}

interface Player {
  sessionId: string;
  playerToken: string;
  participantId: string;
}

const workDir = mkdtempSync(path.join(tmpdir(), 'codeorxplode-qa-'));
const openSockets = new Set<Socket>();

async function startServer(dbPath: string, extra: Partial<ServerOptions> = {}, port = 0): Promise<Running> {
  const server = createServer({ dbPath, admin: { password: ADMIN_PASSWORD }, webDist: WEB_DIST, ...extra });
  await new Promise<void>((resolve) => server.httpServer.listen(port, '0.0.0.0', resolve));
  const actualPort = (server.httpServer.address() as AddressInfo).port;
  return { server, port: actualPort, baseUrl: `http://127.0.0.1:${actualPort}` };
}

async function stopServer(running: Running): Promise<void> {
  for (const socket of openSockets) socket.disconnect();
  openSockets.clear();
  running.server.httpServer.closeAllConnections();
  await running.server.close();
  await new Promise<void>((resolve) => running.server.httpServer.close(() => resolve()));
  await sleep(50);
}

async function api(baseUrl: string, method: string, route: string, body?: unknown, token?: string): Promise<ApiResponse> {
  const response = await fetch(`${baseUrl}/api${route}`, {
    method,
    headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) },
    body: body === undefined ? undefined : typeof body === 'string' ? body : JSON.stringify(body),
    signal: AbortSignal.timeout(10_000),
  });
  const text = await response.text();
  let data: Record<string, any>;
  try {
    data = JSON.parse(text) as Record<string, any>;
  } catch {
    data = { raw: text };
  }
  return { status: response.status, data };
}

async function adminToken(baseUrl: string): Promise<string> {
  const response = await api(baseUrl, 'POST', '/admin/login', { password: ADMIN_PASSWORD });
  return response.data.token as string;
}

function openSocket(baseUrl: string): Promise<Socket> {
  const socket = connect(baseUrl, { transports: ['websocket'], forceNew: true, reconnection: false, timeout: 5000 });
  openSockets.add(socket);
  socket.on('disconnect', () => openSockets.delete(socket));
  return new Promise((resolve, reject) => {
    socket.once('connect', () => resolve(socket));
    socket.once('connect_error', reject);
  });
}

async function emit(socket: Socket, event: string, payload: unknown): Promise<Record<string, any>> {
  return (await socket.timeout(5000).emitWithAck(event, payload)) as Record<string, any>;
}

function solutionFor(server: CodeOrXplodeServer, sessionId: string): number {
  const row = server.db.prepare('SELECT state FROM sessions WHERE session_id = ?').get(sessionId) as { state: string };
  const state = JSON.parse(row.state) as { round: { snapshot: { modules: { moduleId: string; solution: number }[] } } };
  return state.round.snapshot.modules.find((module) => module.moduleId === 'test-module')!.solution;
}

function count(server: CodeOrXplodeServer, sql: string, ...params: unknown[]): number {
  return (server.db.prepare(sql).get(...params) as { count: number }).count;
}

async function createPlayer(baseUrl: string, index: number, participantId = `qa-participant-${index}`): Promise<Player> {
  const events = await api(baseUrl, 'GET', '/events');
  const eventId = events.data.currentEventId as string;
  const created = await api(baseUrl, 'POST', '/sessions', { nickname: `QA ${index}`, participantId, eventId });
  if (created.status !== 201) throw new Error(`create session failed: ${created.status} ${JSON.stringify(created.data)}`);
  return { sessionId: created.data.sessionId, playerToken: created.data.playerToken, participantId };
}

async function scenario(name: string, run: (details: Record<string, unknown>, errors: string[]) => Promise<void>) {
  const startedAt = Date.now();
  const details: Record<string, unknown> = {};
  const errors: string[] = [];
  try {
    await run(details, errors);
  } catch (error) {
    errors.push(error instanceof Error ? error.message : String(error));
  }
  const result = { name, passed: errors.length === 0, durationMs: Date.now() - startedAt, details, errors };
  console.log(`${result.passed ? 'PASS' : 'FAIL'}  ${name} (${result.durationMs} ms)`);
  for (const error of errors) console.log(`      ${error}`);
  return result;
}

function expect(errors: string[], condition: boolean, message: string): void {
  if (!condition) errors.push(message);
}

async function playToSolved(running: Running, player: Player, latencies: number[]): Promise<Record<string, any>> {
  const socket = await openSocket(running.baseUrl);
  try {
    const joined = await emit(socket, 'session:join', { sessionId: player.sessionId, token: player.playerToken });
    if (!joined.ok) throw new Error(`join failed: ${joined.error}`);
    const started = await emit(socket, 'session:start', { sessionId: player.sessionId });
    if (!started.ok) throw new Error(`start failed: ${started.error}`);
    const solution = solutionFor(running.server, player.sessionId);
    let revision = started.session.revision as number;
    for (const answer of [(solution + 1) % 10, solution]) {
      const sentAt = Date.now();
      const outcome = await emit(socket, 'module:action', {
        sessionId: player.sessionId,
        actionId: `${player.sessionId}-${answer}-${revision}`,
        moduleId: 'test-module',
        revision,
        payload: answer,
      });
      latencies.push(Date.now() - sentAt);
      if (!outcome.ok || !outcome.accepted) throw new Error(`action rejected: ${outcome.error ?? outcome.rejectionReason}`);
      revision = outcome.session.revision as number;
    }
    const final = await emit(socket, 'session:join', { sessionId: player.sessionId, token: player.playerToken });
    return final.session as Record<string, any>;
  } finally {
    socket.disconnect();
  }
}

function percentile(values: number[], fraction: number): number {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * fraction))] ?? 0;
}

async function main(): Promise<void> {
  const results: ScenarioResult[] = [];
  const mainDb = path.join(workDir, 'main.db');
  const running = await startServer(mainDb);
  const solvedPlayers: Player[] = [];

  results.push(
    await scenario(`${SESSION_COUNT} concurrent sessions over Socket.IO`, async (details, errors) => {
      const spectator = await openSocket(running.baseUrl);
      const finishedIds = new Set<string>();
      spectator.on('game:finished', (event: { sessionId: string }) => finishedIds.add(event.sessionId));
      await emit(spectator, 'spectator:join', {});
      const players = await Promise.all(Array.from({ length: SESSION_COUNT }, (_, index) => createPlayer(running.baseUrl, index)));
      const latencies: number[] = [];
      const outcomes = await Promise.allSettled(players.map((player) => playToSolved(running, player, latencies)));
      await sleep(200);
      const solved = outcomes.filter((outcome) => outcome.status === 'fulfilled' && outcome.value.status === 'solved');
      for (const outcome of outcomes) {
        if (outcome.status === 'rejected') errors.push(String(outcome.reason));
      }
      solvedPlayers.push(...players.filter((_, index) => outcomes[index]?.status === 'fulfilled'));
      const resultRows = count(running.server, "SELECT COUNT(*) AS count FROM results WHERE outcome = 'won' AND strikes = 1");
      Object.assign(details, {
        sessions: SESSION_COUNT,
        solved: solved.length,
        resultRows,
        spectatorFinishedEvents: finishedIds.size,
        actionLatencyP50Ms: percentile(latencies, 0.5),
        actionLatencyP95Ms: percentile(latencies, 0.95),
        actionLatencyMaxMs: Math.max(0, ...latencies),
      });
      expect(errors, solved.length === SESSION_COUNT, `only ${solved.length}/${SESSION_COUNT} rounds solved`);
      expect(errors, resultRows === SESSION_COUNT, `expected ${SESSION_COUNT} result rows, found ${resultRows}`);
      expect(errors, finishedIds.size === SESSION_COUNT, `spectator saw ${finishedIds.size} finished rounds`);
      spectator.disconnect();
    }),
  );

  results.push(
    await scenario('duplicate and stale actions', async (details, errors) => {
      const player = await createPlayer(running.baseUrl, 900);
      await api(running.baseUrl, 'POST', `/sessions/${player.sessionId}/start`, {}, player.playerToken);
      const wrong = (solutionFor(running.server, player.sessionId) + 1) % 10;
      const action = { actionId: 'qa-duplicate-action', moduleId: 'test-module', revision: 0, payload: wrong };
      const socket = await openSocket(running.baseUrl);
      await emit(socket, 'session:join', { sessionId: player.sessionId, token: player.playerToken });
      const replies = await Promise.all([
        emit(socket, 'module:action', { sessionId: player.sessionId, ...action }),
        api(running.baseUrl, 'POST', `/sessions/${player.sessionId}/actions`, action, player.playerToken).then((r) => r.data),
        emit(socket, 'module:action', { sessionId: player.sessionId, ...action }),
      ]);
      const stale = await emit(socket, 'module:action', { sessionId: player.sessionId, ...action, actionId: 'qa-stale' });
      socket.disconnect();
      const accepted = replies.filter((reply) => reply.accepted === true).length;
      const duplicates = replies.filter((reply) => reply.rejectionReason === 'DUPLICATE_ACTION').length;
      const session = (await api(running.baseUrl, 'GET', `/sessions/${player.sessionId}`, undefined, player.playerToken)).data.session;
      const storedActions = count(running.server, 'SELECT COUNT(*) AS count FROM actions WHERE session_id = ?', player.sessionId);
      Object.assign(details, { accepted, duplicates, staleReason: stale.rejectionReason, revision: session.revision, strikes: session.strikes, storedActions });
      expect(errors, accepted === 1 && duplicates === 2, `expected 1 accepted and 2 duplicates, got ${accepted}/${duplicates}`);
      expect(errors, stale.rejectionReason === 'STALE_REVISION', `stale action returned ${stale.rejectionReason}`);
      expect(errors, session.revision === 1 && session.strikes === 1, 'duplicates changed the session state');
      expect(errors, storedActions === 1, `expected 1 stored action, found ${storedActions}`);
    }),
  );

  results.push(
    await scenario('reconnect restores the snapshot', async (details, errors) => {
      const player = await createPlayer(running.baseUrl, 901);
      const first = await openSocket(running.baseUrl);
      await emit(first, 'session:join', { sessionId: player.sessionId, token: player.playerToken });
      const started = await emit(first, 'session:start', { sessionId: player.sessionId });
      const before = started.session;
      first.disconnect();
      await sleep(500);
      const second = await openSocket(running.baseUrl);
      const rejoined = await emit(second, 'session:join', { sessionId: player.sessionId, token: player.playerToken });
      const unjoined = await openSocket(running.baseUrl);
      const blocked = await emit(unjoined, 'module:action', { sessionId: player.sessionId, actionId: 'x', moduleId: 'test-module', revision: 0, payload: 1 });
      const wrongToken = await emit(unjoined, 'session:join', { sessionId: player.sessionId, token: 'not-the-token' });
      const solution = solutionFor(running.server, player.sessionId);
      const solved = await emit(second, 'module:action', {
        sessionId: player.sessionId,
        actionId: 'qa-reconnect-solve',
        moduleId: 'test-module',
        revision: rejoined.session.revision,
        payload: solution,
      });
      second.disconnect();
      unjoined.disconnect();
      Object.assign(details, {
        deadlineKept: rejoined.session.deadlineAtMs === before.deadlineAtMs,
        statusAfterReconnect: rejoined.session.status,
        actionWithoutJoin: blocked.error,
        joinWithWrongToken: wrongToken.error,
        finalStatus: solved.session?.status,
      });
      expect(errors, rejoined.session.deadlineAtMs === before.deadlineAtMs, 'deadline changed after reconnect');
      expect(errors, rejoined.session.status === 'playing', `status after reconnect is ${rejoined.session.status}`);
      expect(errors, blocked.error === 'UNAUTHORIZED', 'action without session:join was not rejected');
      expect(errors, wrongToken.error === 'UNAUTHORIZED', 'join with a wrong token was not rejected');
      expect(errors, solved.session?.status === 'solved', 'round could not be finished after reconnect');
    }),
  );

  results.push(
    await scenario('reward claims under concurrency', async (details, errors) => {
      const token = await adminToken(running.baseUrl);
      const stock = 5;
      const created = await api(running.baseUrl, 'POST', '/admin/rewards', { name: 'QA sticker', initialStock: stock }, token);
      const claims = await Promise.all(
        solvedPlayers.map((player) =>
          api(running.baseUrl, 'POST', '/rewards/claims', { sessionId: player.sessionId }, player.playerToken),
        ),
      );
      const issued = claims.filter((claim) => claim.status === 201).length;
      const unavailable = claims.filter((claim) => claim.data.error === 'REWARD_UNAVAILABLE').length;
      const repeat = await Promise.all(
        solvedPlayers.slice(0, 3).map((player) =>
          api(running.baseUrl, 'POST', '/rewards/claims', { sessionId: player.sessionId }, player.playerToken),
        ),
      );
      const twin = await createPlayer(running.baseUrl, 902, solvedPlayers[0]!.participantId);
      const solution = solutionFor(running.server, twin.sessionId);
      await api(running.baseUrl, 'POST', `/sessions/${twin.sessionId}/start`, {}, twin.playerToken);
      await api(running.baseUrl, 'POST', `/sessions/${twin.sessionId}/actions`, { actionId: 'qa-twin', moduleId: 'test-module', revision: 0, payload: solution }, twin.playerToken);
      const twinClaim = await api(running.baseUrl, 'POST', '/rewards/claims', { sessionId: twin.sessionId }, twin.playerToken);
      const remaining = (running.server.db.prepare('SELECT stock FROM rewards WHERE id = ?').get(Number(created.data.reward.rewardId)) as { stock: number }).stock;
      const claimRows = count(running.server, 'SELECT COUNT(*) AS count FROM claims');
      Object.assign(details, { requests: claims.length, stock, issued, unavailable, remaining, claimRows, secondSessionSameParticipant: twinClaim.data.error ?? twinClaim.status });
      expect(errors, issued === Math.min(stock, solvedPlayers.length), `issued ${issued} rewards from stock ${stock}`);
      expect(errors, remaining === stock - issued && remaining >= 0, `stock is ${remaining}`);
      expect(errors, claimRows === issued, `found ${claimRows} claim rows for ${issued} issued`);
      expect(errors, issued + unavailable === claims.length, 'some claims failed with an unexpected error');
      expect(errors, repeat.every((r) => r.status === 200 || r.data.error === 'REWARD_UNAVAILABLE'), 'repeating a claim was not idempotent');
      expect(errors, twinClaim.status !== 201, 'the same participant got a second reward');
    }),
  );

  results.push(
    await scenario('duplicate offline QR import', async (details, errors) => {
      const token = await adminToken(running.baseUrl);
      const ticket = (await api(running.baseUrl, 'POST', '/offline/tickets', { nickname: 'QA offline', participantId: 'qa-offline' })).data.ticket;
      const payload = JSON.stringify(['cxr', 1, ticket.sessionId, ticket.token, ticket.engineVersion, Date.now() - 60_000, null, ['solved', 1000, 0, 1000], [[500, 0, { tampered: true }]]]);
      const first = await api(running.baseUrl, 'POST', '/admin/offline-results/import', { payload }, token);
      const second = await api(running.baseUrl, 'POST', '/admin/offline-results/import', { payload }, token);
      const forged = await api(running.baseUrl, 'POST', '/admin/offline-results/import', { payload: payload.replace(ticket.token, 'forged-token') }, token);
      const rows = count(running.server, 'SELECT COUNT(*) AS count FROM offline_imports WHERE session_id = ?', ticket.sessionId);
      const results = count(running.server, 'SELECT COUNT(*) AS count FROM results WHERE session_id = ?', ticket.sessionId);
      Object.assign(details, { firstStatus: first.data.result?.status, secondStatus: second.data.result?.status, forgedTokenHttp: forged.status, importRows: rows, resultRows: results });
      expect(errors, first.data.result?.status !== 'approved', 'a tampered result was approved automatically');
      expect(errors, second.data.result?.status === 'duplicate', `second import returned ${second.data.result?.status}`);
      expect(errors, forged.status === 401, `forged token returned ${forged.status}`);
      expect(errors, rows === 1 && results === 0, 'duplicate import created extra rows');
    }),
  );

  results.push(
    await scenario('payload limits', async (details, errors) => {
      const big = JSON.stringify({ nickname: 'x', padding: 'y'.repeat(20_000) });
      const rest = await api(running.baseUrl, 'POST', '/sessions', big);
      const socket = await openSocket(running.baseUrl);
      const disconnected = new Promise<string>((resolve) => socket.once('disconnect', resolve));
      socket.emit('spectator:join', { padding: 'z'.repeat(20_000) });
      const reason = await Promise.race([disconnected, sleep(3000).then(() => 'still connected')]);
      socket.disconnect();
      const health = await fetch(`${running.baseUrl}/health`).then((r) => r.status);
      Object.assign(details, { restStatus: rest.status, socketResult: reason, healthAfter: health });
      expect(errors, rest.status === 413, `oversized REST body returned ${rest.status}`);
      expect(errors, reason !== 'still connected', 'oversized socket message was accepted');
      expect(errors, health === 200, 'server unhealthy after oversized payloads');
    }),
  );

  results.push(
    await scenario('LAN access and local-only assets', async (details, errors) => {
      const addresses = listLanAddresses();
      const reachable: string[] = [];
      for (const address of addresses) {
        const status = await fetch(`http://${address}:${running.port}/health`, { signal: AbortSignal.timeout(3000) })
          .then((r) => r.status)
          .catch(() => 0);
        if (status === 200) reachable.push(address);
        else errors.push(`/health not reachable on ${address}`);
      }
      const externalRefs: string[] = [];
      if (existsSync(WEB_DIST)) {
        const files = readdirSync(WEB_DIST, { recursive: true })
          .map(String)
          .filter((file) => /\.(html|css|webmanifest|json)$/.test(file));
        for (const file of files) {
          const content = readFileSync(path.join(WEB_DIST, file), 'utf8');
          for (const match of content.matchAll(/(?:src|href)=["'](https?:\/\/[^"']+)|url\((["']?)(https?:\/\/[^)"']+)|@import\s+["'](https?:\/\/[^"']+)/g)) {
            externalRefs.push(`${file}: ${match[1] ?? match[3] ?? match[4]}`);
          }
        }
      }
      Object.assign(details, { lanAddresses: addresses, reachable, webBuildPresent: existsSync(WEB_DIST), externalRefs });
      expect(errors, externalRefs.length === 0, `web build loads external resources: ${externalRefs.join(', ')}`);
      if (!existsSync(WEB_DIST)) errors.push('web build missing; run npm run build first');
    }),
  );

  results.push(
    await scenario('backup and restore while running', async (details, errors) => {
      const before = count(running.server, 'SELECT COUNT(*) AS count FROM results');
      const claimsBefore = count(running.server, 'SELECT COUNT(*) AS count FROM claims');
      const file = await backupDatabase(running.server.db, path.join(workDir, 'backups'));
      const target = path.join(workDir, 'restored.db');
      await restoreDatabase(file, target, path.join(workDir, 'backups'));
      const restored = openDatabase(target);
      const after = (restored.prepare('SELECT COUNT(*) AS count FROM results').get() as { count: number }).count;
      const claimsAfter = (restored.prepare('SELECT COUNT(*) AS count FROM claims').get() as { count: number }).count;
      restored.close();
      Object.assign(details, { resultsBefore: before, resultsAfter: after, claimsBefore, claimsAfter });
      expect(errors, before === after && claimsBefore === claimsAfter, 'restored database differs from the original');
    }),
  );

  const confirmedResults = count(running.server, 'SELECT COUNT(*) AS count FROM results');
  const confirmedClaims = count(running.server, 'SELECT COUNT(*) AS count FROM claims');
  await stopServer(running);

  results.push(
    await scenario('server restart keeps results, claims and deadlines', async (details, errors) => {
      const reopened = await startServer(mainDb);
      const results = count(reopened.server, 'SELECT COUNT(*) AS count FROM results');
      const claims = count(reopened.server, 'SELECT COUNT(*) AS count FROM claims');
      await stopServer(reopened);

      const timedDb = path.join(workDir, 'timed.db');
      const durationMs = 4000;
      let server = await startServer(timedDb, { roundSettings: { durationMs } });
      const player = await createPlayer(server.baseUrl, 903);
      const waiting = await createPlayer(server.baseUrl, 904);
      const started = (await api(server.baseUrl, 'POST', `/sessions/${player.sessionId}/start`, {}, player.playerToken)).data.session;
      const port = server.port;
      await stopServer(server);
      server = await startServer(timedDb, { roundSettings: { durationMs } }, port);
      const afterRestart = (await api(server.baseUrl, 'GET', `/sessions/${player.sessionId}`, undefined, player.playerToken)).data.session;
      const waitingAfter = (await api(server.baseUrl, 'GET', `/sessions/${waiting.sessionId}`, undefined, waiting.playerToken)).data.session;
      await stopServer(server);
      await sleep(Math.max(0, started.deadlineAtMs - Date.now()) + 500);
      server = await startServer(timedDb, { roundSettings: { durationMs } }, port);
      await sleep(100);
      const expired = (await api(server.baseUrl, 'GET', `/spectator/sessions/${player.sessionId}`)).data.session;
      const expiredResult = count(server.server, "SELECT COUNT(*) AS count FROM results WHERE session_id = ? AND outcome = 'lost'", player.sessionId);
      await stopServer(server);
      Object.assign(details, {
        resultsBeforeRestart: confirmedResults,
        resultsAfterRestart: results,
        claimsBeforeRestart: confirmedClaims,
        claimsAfterRestart: claims,
        deadlineKept: afterRestart.deadlineAtMs === started.deadlineAtMs,
        statusAfterRestart: afterRestart.status,
        waitingAfterRestart: waitingAfter.status,
        expiredWhileDown: expired.status,
        expiredReason: expired.reason,
        expiredResultRows: expiredResult,
      });
      expect(errors, results === confirmedResults, `results changed across restart: ${confirmedResults} -> ${results}`);
      expect(errors, claims === confirmedClaims, `claims changed across restart: ${confirmedClaims} -> ${claims}`);
      expect(errors, afterRestart.deadlineAtMs === started.deadlineAtMs, 'deadline changed across restart');
      expect(errors, afterRestart.status === 'playing' && waitingAfter.status === 'waiting', 'session status changed across restart');
      expect(errors, expired.status === 'failed' && expired.reason === 'expired', `round that expired while down is ${expired.status}`);
      expect(errors, expiredResult === 1, 'no result for the round that expired while the server was down');
    }),
  );

  results.push(
    await scenario('deadline timeout without requests', async (details, errors) => {
      const server = await startServer(path.join(workDir, 'timeout.db'), { roundSettings: { durationMs: 1500 } });
      const spectator = await openSocket(server.baseUrl);
      const finished = new Promise<Record<string, unknown>>((resolve) => spectator.once('game:finished', resolve));
      await emit(spectator, 'spectator:join', {});
      const player = await createPlayer(server.baseUrl, 905);
      await api(server.baseUrl, 'POST', `/sessions/${player.sessionId}/start`, {}, player.playerToken);
      const event = await Promise.race([finished, sleep(4000).then(() => null)]);
      const late = await api(server.baseUrl, 'POST', `/sessions/${player.sessionId}/actions`, { actionId: 'qa-late', moduleId: 'test-module', revision: 0, payload: 1 }, player.playerToken);
      const resultRows = count(server.server, "SELECT COUNT(*) AS count FROM results WHERE session_id = ? AND outcome = 'lost'", player.sessionId);
      await stopServer(server);
      Object.assign(details, { finishedEvent: event, lateAction: late.data.rejectionReason, resultRows });
      expect(errors, event?.reason === 'expired', 'no game:finished event at the deadline');
      expect(errors, late.data.rejectionReason === 'ROUND_NOT_ACTIVE', `late action returned ${late.data.rejectionReason}`);
      expect(errors, resultRows === 1, 'expired round has no result');
    }),
  );

  const report = {
    finishedAt: new Date().toISOString(),
    node: process.version,
    platform: `${process.platform} ${process.arch}`,
    sessionCount: SESSION_COUNT,
    passed: results.filter((result) => result.passed).length,
    failed: results.filter((result) => !result.passed).length,
    scenarios: results,
  };
  mkdirSync(REPORT_DIR, { recursive: true });
  const reportFile = path.join(REPORT_DIR, `qa-${report.finishedAt.replace(/[:.]/g, '-')}.json`);
  writeFileSync(reportFile, `${JSON.stringify(report, null, 2)}\n`);
  console.log(`\n${report.passed} passed, ${report.failed} failed. Report: ${reportFile}`);
  if (report.failed > 0) process.exitCode = 1;
}

try {
  await main();
} finally {
  for (const socket of openSockets) socket.disconnect();
  rmSync(workDir, { recursive: true, force: true });
}

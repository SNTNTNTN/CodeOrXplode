import { spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { basename, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { runInNewContext } from 'node:vm';
import { build } from 'esbuild';

const PACKAGE_DIR = fileURLToPath(new URL('..', import.meta.url));
const FIXTURE_DIR = join(PACKAGE_DIR, 'fixtures');
const TIMEOUT_MS = 60_000;
const SWEEP_SEEDS = 100;
const KNOWN_BROWSERS = {
  win32: [
    'C:/Program Files/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    'C:/Program Files/Mozilla Firefox/firefox.exe',
  ],
  darwin: [
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
    '/Applications/Firefox.app/Contents/MacOS/firefox',
  ],
  linux: ['/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/microsoft-edge', '/usr/bin/firefox'],
};

function requestedBrowsers() {
  const fromArgs = process.argv.slice(2).flatMap((arg, index, args) => (args[index - 1] === '--browser' ? [arg] : []));
  const fromEnv = (process.env.REPLAY_BROWSERS ?? '').split(';').filter(Boolean);
  const requested = [...fromArgs, ...fromEnv];
  return requested.length > 0 ? requested : (KNOWN_BROWSERS[process.platform] ?? []).filter((path) => existsSync(path));
}

function loadFixtures() {
  return readdirSync(FIXTURE_DIR)
    .filter((file) => file.endsWith('.replay.json'))
    .sort()
    .map((file) => ({ name: file.replace('.replay.json', ''), ...JSON.parse(readFileSync(join(FIXTURE_DIR, file), 'utf8')) }));
}

async function bundleReplay() {
  const output = await build({
    entryPoints: [join(PACKAGE_DIR, 'src/replay/index.ts')],
    bundle: true,
    format: 'iife',
    globalName: 'EngineReplay',
    platform: 'neutral',
    target: 'es2022',
    write: false,
  });
  return output.outputFiles[0].text;
}

const RUNNER = `
  const SWEEP_SEEDS = ${SWEEP_SEEDS};
  globalThis.runReplayFixtures = (fixtures) => fixtures.map(({ name, replay, expected }) => {
    try {
      const { parseReplay, runReplay, serializeReplay, replayResultsEqual } = EngineReplay;
      const result = runReplay(parseReplay(serializeReplay(replay)));
      return { name, matchesExpected: replayResultsEqual(result, expected), result };
    } catch (error) {
      return { name, matchesExpected: false, error: String(error) };
    }
  });
  globalThis.runReplaySweep = (template) => ['function-shooter', 'product-pool'].flatMap((moduleId) =>
    Array.from({ length: SWEEP_SEEDS }, (_, index) => {
      const payload = moduleId === 'product-pool'
        ? { angle: ((index * 0.37) % 6.28) - 3.14, power: 0.9 }
        : { type: 'linear', params: { k: 0, n: 5 } };
      const actions = [{ actionId: 'shot', moduleId, revision: 0, atMs: 1000, payload }];
      return JSON.stringify(EngineReplay.runReplay({ ...template, moduleId, seed: 'sweep-' + index, actions }));
    })).join(',');
`;

function runInNode(bundle, fixtures) {
  const context = {};
  runInNewContext(`${bundle};${RUNNER}`, context);
  return {
    outcomes: JSON.parse(JSON.stringify(context.runReplayFixtures(fixtures))),
    sweep: context.runReplaySweep(fixtures[0].replay),
  };
}

function page(bundle, fixtures) {
  const data = JSON.stringify(fixtures).replaceAll('<', '\\u003c');
  return `<!doctype html><meta charset="utf-8"><title>Replay check</title><script>${bundle};${RUNNER}
    const fixtures = ${data};
    const outcomes = runReplayFixtures(fixtures);
    const sweep = runReplaySweep(fixtures[0].replay);
    fetch('/result', { method: 'POST', body: JSON.stringify({ userAgent: navigator.userAgent, outcomes, sweep }) });
  </script>`;
}

function launch(browser, url) {
  const profile = mkdtempSync(join(tmpdir(), 'cox-replay-'));
  const firefox = basename(browser).toLowerCase().includes('firefox');
  const args = firefox
    ? ['-headless', '-no-remote', '-profile', profile, url]
    : ['--headless=new', '--disable-gpu', '--no-first-run', '--no-default-browser-check', `--user-data-dir=${profile}`, url];
  const child = spawn(browser, args, { stdio: 'ignore' });
  return () => {
    if (process.platform === 'win32') spawnSync('taskkill', ['/pid', String(child.pid), '/T', '/F'], { stdio: 'ignore' });
    else child.kill('SIGKILL');
    setTimeout(() => rmSync(profile, { recursive: true, force: true, maxRetries: 5 }), 1_000);
  };
}

function runInBrowser(browser, html) {
  return new Promise((resolve) => {
    let stop = () => undefined;
    const server = createServer((request, response) => {
      if (request.method === 'POST' && request.url === '/result') {
        let body = '';
        request.on('data', (chunk) => { body += chunk; });
        request.on('end', () => {
          response.end('ok');
          finish(JSON.parse(body));
        });
        return;
      }
      response.setHeader('content-type', 'text/html; charset=utf-8');
      response.end(html);
    });
    const timer = setTimeout(() => finish({ error: `no result within ${TIMEOUT_MS / 1000} s` }), TIMEOUT_MS);
    function finish(value) {
      clearTimeout(timer);
      stop();
      server.close();
      resolve(value);
    }
    server.listen(0, '127.0.0.1', () => {
      stop = launch(browser, `http://127.0.0.1:${server.address().port}/`);
    });
  });
}

const fixtures = loadFixtures();
const bundle = await bundleReplay();
const nodeRun = runInNode(bundle, fixtures);
const browsers = requestedBrowsers();
let failed = browsers.length === 0;

function firstDifference(actual, expected, path = '$') {
  if (Object.is(actual, expected)) return undefined;
  if (typeof actual !== 'object' || typeof expected !== 'object' || actual === null || expected === null) {
    return `${path}: ${JSON.stringify(actual)} instead of ${JSON.stringify(expected)}`;
  }
  for (const key of new Set([...Object.keys(actual), ...Object.keys(expected)])) {
    const found = firstDifference(actual[key], expected[key], Array.isArray(actual) ? `${path}[${key}]` : `${path}.${key}`);
    if (found) return found;
  }
  return undefined;
}

const report = (environment, { outcomes, sweep }) => {
  for (const outcome of outcomes) {
    const fixture = fixtures.find(({ name }) => name === outcome.name);
    const node = nodeRun.outcomes.find(({ name }) => name === outcome.name);
    const sameAsNode = JSON.stringify(node?.result) === JSON.stringify(outcome.result);
    const ok = outcome.matchesExpected && sameAsNode;
    failed ||= !ok;
    const detail = outcome.error ?? (ok ? '' : firstDifference(outcome.result, fixture.expected));
    console.log(`${ok ? 'PASS' : 'FAIL'}  ${environment}  ${outcome.name}${detail ? `  ${detail}` : ''}`);
  }
  const sweepOk = sweep === nodeRun.sweep;
  failed ||= !sweepOk;
  console.log(`${sweepOk ? 'PASS' : 'FAIL'}  ${environment}  sweep of ${2 * SWEEP_SEEDS} seeds matches Node byte for byte`);
};

report(`node ${process.version}`, nodeRun);
if (browsers.length === 0) console.log('FAIL  no browser found; pass --browser <path> or set REPLAY_BROWSERS');
for (const browser of browsers) {
  const result = await runInBrowser(browser, page(bundle, fixtures));
  if (result.error) {
    failed = true;
    console.log(`FAIL  ${basename(browser)}  ${result.error}`);
  } else {
    report(result.userAgent, result);
  }
}
process.exitCode = failed ? 1 : 0;

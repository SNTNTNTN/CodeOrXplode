import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';

const ENV_KEY_PATTERN = /^[A-Za-z_][A-Za-z0-9_]*$/;

function parseEnvValue(rawValue: string): string {
  const trimmed = rawValue.trim();
  if (trimmed.length >= 2 && trimmed.startsWith('"') && trimmed.endsWith('"')) {
    return trimmed
      .slice(1, -1)
      .replace(/\\n/g, '\n')
      .replace(/\\r/g, '\r')
      .replace(/\\t/g, '\t')
      .replace(/\\"/g, '"')
      .replace(/\\\\/g, '\\');
  }
  if (trimmed.length >= 2 && trimmed.startsWith("'") && trimmed.endsWith("'")) {
    return trimmed.slice(1, -1);
  }
  return trimmed;
}

export function parseEnvFile(content: string): Record<string, string> {
  const parsed: Record<string, string> = {};
  for (const rawLine of content.split(/\r?\n/)) {
    const trimmed = rawLine.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const withoutExport = trimmed.startsWith('export ') ? trimmed.slice(7).trim() : trimmed;
    const separatorIndex = withoutExport.indexOf('=');
    if (separatorIndex === -1) continue;
    const key = withoutExport.slice(0, separatorIndex).trim();
    if (!ENV_KEY_PATTERN.test(key)) continue;
    const rawValue = withoutExport.slice(separatorIndex + 1);
    parsed[key] = parseEnvValue(rawValue);
  }
  return parsed;
}

export function loadEnvFiles(filePaths: readonly string[], target: NodeJS.ProcessEnv = process.env): void {
  const visited = new Set<string>();
  for (const candidate of filePaths) {
    const resolved = path.resolve(candidate);
    if (visited.has(resolved)) continue;
    visited.add(resolved);
    if (!existsSync(resolved)) continue;
    const entries = parseEnvFile(readFileSync(resolved, 'utf8'));
    for (const [key, value] of Object.entries(entries)) {
      if (target[key] === undefined) {
        target[key] = value;
      }
    }
  }
}

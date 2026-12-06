import type { QuestionOption } from '../../../../../packages/game-engine/modules/tech-questions/rules.js';

export type KeyPlatform = 'mac' | 'default';

const APPLE_USER_AGENT = /Macintosh|Mac OS X|iPhone|iPad|iPod/i;

export function detectKeyPlatform(userAgent: string | undefined): KeyPlatform {
  return userAgent && APPLE_USER_AGENT.test(userAgent) ? 'mac' : 'default';
}

export function getOptionLabel(option: QuestionOption, platform: KeyPlatform): string {
  return platform === 'mac' && option.textMac ? option.textMac : option.text;
}

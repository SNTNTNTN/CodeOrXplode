import type { IdeButton } from '../../../../../packages/game-engine/modules/ide-keypad/rules.js';
import { JetBrainsLogo } from '../jetbrains-logo/JetBrainsLogo.js';

type LogoStyle = { readonly initials: string; readonly colors: readonly string[] };

const LOGO_STYLES: Readonly<Record<IdeButton, LogoStyle>> = {
  intellij: { initials: 'IJ', colors: ['#fe315d', '#f97a12', '#087cfa'] },
  datagrip: { initials: 'DG', colors: ['#22d88f', '#9775f8', '#ff45ed'] },
  pycharm: { initials: 'PC', colors: ['#21d789', '#fcf84a', '#07c3f2'] },
  webstorm: { initials: 'WS', colors: ['#07c3f2', '#087cfa', '#fcf84a'] },
};

export function IdeLogo({ ide, size = 64 }: { readonly ide: IdeButton; readonly size?: number }) {
  return <JetBrainsLogo id={`ide-${ide}`} size={size} {...LOGO_STYLES[ide]} />;
}

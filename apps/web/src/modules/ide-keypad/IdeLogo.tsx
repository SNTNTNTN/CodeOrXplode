import type { IdeButton } from '../../../../../packages/game-engine/modules/ide-keypad/rules.js';
import { JetBrainsLogo } from '../jetbrains-logo/JetBrainsLogo.js';

export function IdeLogo({ ide, size = 64 }: { readonly ide: IdeButton; readonly size?: number }) {
  return <JetBrainsLogo product={ide} size={size} />;
}

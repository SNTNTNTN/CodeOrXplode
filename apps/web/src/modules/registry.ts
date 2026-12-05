import type { StateValue } from '@codeorxplode/game-engine';
import type { ComponentType } from 'react';
import { TestModule } from './test-module/index.js';

export interface ModuleViewProps {
  readonly publicState: StateValue;
  readonly onAction: (payload: unknown) => void;
}

export const moduleRegistry: Readonly<Partial<Record<string, ComponentType<ModuleViewProps>>>> = {
  'test-module': TestModule,
};

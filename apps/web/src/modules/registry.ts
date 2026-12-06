import type { StateValue } from '@codeorxplode/game-engine';
import type { ComponentType } from 'react';
import { CodeOutputModule } from './code-output/CodeOutputModule.js';
import { FunctionShooterModule } from './function-shooter/FunctionShooterModule.js';
import { HoldButtonModule } from './hold-button/HoldButtonModule.js';
import { IdeInspectionModule } from './ide-inspection/IdeInspectionModule.js';
import { IdeKeypadModule } from './ide-keypad/IdeKeypadModule.js';
import { LetterLockModule } from './letter-lock/LetterLockModule.js';
import { getPoolSettleMs } from './product-pool/pool-playback.js';
import { ProductPoolModule } from './product-pool/ProductPoolModule.js';
import { TechQuestionsModule } from './tech-questions/TechQuestionsModule.js';
import { TestModule } from './test-module/index.js';
import { WhackAnIdeModule } from './whack-an-ide/WhackAnIdeModule.js';
import { WiresModule } from './wires/WiresModule.js';

export type ModuleOutcome = 'hit' | 'miss' | 'rejected';

export interface ModuleAttempt {
  readonly outcome: ModuleOutcome;
  readonly payload: unknown;
  readonly previousState: StateValue;
  readonly at: number;
}

export interface ModuleViewProps {
  readonly publicState: StateValue;
  readonly onAction: (payload: unknown) => void;
  readonly lastAttempt?: ModuleAttempt;
  readonly pending?: boolean;
  readonly disabled?: boolean;
  readonly remainingMs?: number;
  readonly active?: boolean;
}

export interface ModuleRegistration {
  readonly label: string;
  readonly View: ComponentType<ModuleViewProps>;
  readonly getSettleMs?: (attempt: ModuleAttempt | undefined) => number;
}

export const moduleRegistry: Readonly<Partial<Record<string, ModuleRegistration>>> = {
  'code-output': { label: 'Code Output', View: CodeOutputModule },
  'function-shooter': { label: 'Function Shooter', View: FunctionShooterModule },
  'hold-button': { label: 'Hold Button', View: HoldButtonModule },
  'ide-inspection': { label: 'IDE Inspection', View: IdeInspectionModule },
  'ide-keypad': { label: 'IDE Keypad', View: IdeKeypadModule },
  'letter-lock': { label: 'Letter Lock', View: LetterLockModule },
  'product-pool': { label: 'Product Pool', View: ProductPoolModule, getSettleMs: getPoolSettleMs },
  'tech-questions': { label: 'Tech Questions', View: TechQuestionsModule },
  'test-module': { label: 'Test Module', View: TestModule },
  'whack-an-ide': { label: 'Whack-an-IDE', View: WhackAnIdeModule },
  wires: { label: 'Wires', View: WiresModule },
};

export const GAME_MODULE_IDS: readonly string[] = ['code-output', 'function-shooter', 'hold-button', 'ide-inspection', 'ide-keypad', 'letter-lock', 'product-pool', 'tech-questions', 'whack-an-ide', 'wires'];

export const MODULE_LABELS: Readonly<Record<string, string>> = Object.fromEntries(
  Object.entries(moduleRegistry).flatMap(([moduleId, registration]) => (registration ? [[moduleId, registration.label]] : [])),
);

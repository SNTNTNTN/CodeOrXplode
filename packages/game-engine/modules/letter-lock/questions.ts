export type LetterLockQuestion = {
  readonly code: string;
  readonly prompt: string;
  readonly answer: string;
};

export const QUESTIONS: readonly LetterLockQuestion[] = [
  { code: '01', prompt: 'The JetBrains agentic development environment where several coding agents work on tasks side by side.', answer: 'AIR' },
  { code: '02', prompt: 'The JetBrains AI coding agent that plans and carries out multi-step tasks inside the IDE.', answer: 'JUNIE' },
  { code: '03', prompt: 'The JetBrains IDE for .NET and Unity game development.', answer: 'RIDER' },
  { code: '04', prompt: 'The JetBrains IDE for C and C++.', answer: 'CLION' },
  { code: '05', prompt: 'The JetBrains Kotlin framework for building asynchronous servers and HTTP clients.', answer: 'KTOR' },
  { code: '06', prompt: 'The three-letter abbreviation of the JetBrains language workbench for designing domain-specific languages.', answer: 'MPS' },
  { code: '07', prompt: 'The JetBrains IDE built for test automation.', answer: 'AQUA' },
  { code: '08', prompt: 'The key you press twice in a JetBrains IDE to open Search Everywhere.', answer: 'SHIFT' },
  { code: '09', prompt: 'On Windows and Linux, the key you press together with Enter to show context actions and quick-fixes.', answer: 'ALT' },
  { code: '10', prompt: 'The name of the official Kotlin mascot.', answer: 'KODEE' },
];

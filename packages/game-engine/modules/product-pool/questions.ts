export const PRODUCTS = {
  IJ: 'IntelliJ IDEA',
  PC: 'PyCharm',
  WS: 'WebStorm',
  CL: 'CLion',
  DG: 'DataGrip',
  TC: 'TeamCity',
  RD: 'Rider',
  GO: 'GoLand',
} as const;

export type ProductCode = keyof typeof PRODUCTS;
export type PoolQuestion = { readonly prompt: string; readonly answer: ProductCode };

export const QUESTIONS: readonly PoolQuestion[] = [
  { prompt: 'Which dedicated Java and Kotlin IDE should you use to refactor a Spring Boot service?', answer: 'IJ' },
  { prompt: 'Which dedicated Python IDE should you use to debug a failing pytest fixture?', answer: 'PC' },
  { prompt: 'Which dedicated JavaScript and TypeScript IDE should you use to debug a Next.js app?', answer: 'WS' },
  { prompt: 'Which dedicated C and C++ IDE should you use to debug a segfault in a CMake project?', answer: 'CL' },
  { prompt: 'Which standalone database IDE should you use to inspect a PostgreSQL schema?', answer: 'DG' },
  { prompt: 'Which CI server should run the build and test chain after each push?', answer: 'TC' },
  { prompt: 'Which dedicated .NET IDE should you use to refactor a C# solution?', answer: 'RD' },
  { prompt: 'Which dedicated Go IDE should you use to debug a running goroutine?', answer: 'GO' },
  { prompt: 'Which dedicated database IDE should you use to compare tables in two database schemas?', answer: 'DG' },
  { prompt: 'Which CI server should host a versioned build chain configured with Kotlin DSL?', answer: 'TC' },
  { prompt: 'Which dedicated .NET and game development IDE should you use to debug a Unity C# script?', answer: 'RD' },
  { prompt: 'Which dedicated JavaScript and TypeScript IDE should you use to trace a Vue component?', answer: 'WS' },
];

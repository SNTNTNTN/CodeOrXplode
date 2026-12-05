export type HoldButtonWord = {
  readonly label: string;
  readonly digit: number;
};

export const WORDS: readonly HoldButtonWord[] = [
  { label: 'KOTLIN', digit: 1 },
  { label: 'AIR', digit: 2 },
  { label: 'GIT', digit: 3 },
  { label: 'DEBUG', digit: 4 },
  { label: 'REFACTOR', digit: 5 },
  { label: 'JUNIE', digit: 6 },
  { label: 'COMPILE', digit: 7 },
  { label: 'DEPLOY', digit: 8 },
  { label: 'COMMIT', digit: 9 },
];

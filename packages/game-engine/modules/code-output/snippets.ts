export type CodeSnippet = {
  readonly code: string;
  readonly lines: readonly string[];
  readonly output: string;
};

export type OutputWord = {
  readonly output: string;
  readonly word: string;
};

function program(body: readonly string[]): readonly string[] {
  return ['#include <stdio.h>', '', 'int main(void) {', ...body.map((line) => `    ${line}`), '    return 0;', '}'];
}

export const SNIPPETS: readonly CodeSnippet[] = [
  {
    code: 'C-01',
    output: '15',
    lines: program([
      'int s = 0;',
      'for (int i = 1; i <= 5; i++)',
      '    s += i;',
      'printf("%d", s);',
    ]),
  },
  {
    code: 'C-02',
    output: '-2',
    lines: program([
      'int n = 10;',
      'do {',
      '    n -= 3;',
      '} while (n > 0);',
      'printf("%d", n);',
    ]),
  },
  {
    code: 'C-03',
    output: '5',
    lines: program([
      'int x = 2, r = 0;',
      'switch (x) {',
      '    case 1: r += 1;',
      '    case 2: r += 2;',
      '    case 3: r += 3;',
      '        break;',
      '    default: r += 10;',
      '}',
      'printf("%d", r);',
    ]),
  },
  {
    code: 'C-04',
    output: '19',
    lines: program([
      'int n = 4096, s = 0;',
      'while (n > 0) {',
      '    s += n % 10;',
      '    n /= 10;',
      '}',
      'printf("%d", s);',
    ]),
  },
  {
    code: 'C-05',
    output: '16',
    lines: program([
      'int x = 1;',
      'for (int i = 0; i < 4; i++)',
      '    x <<= 1;',
      'printf("%d", x);',
    ]),
  },
  {
    code: 'C-06',
    output: '6',
    lines: program([
      'int c = 0;',
      'for (int i = 0; i < 3; i++)',
      '    for (int j = i; j < 3; j++)',
      '        c++;',
      'printf("%d", c);',
    ]),
  },
  {
    code: 'C-07',
    output: 'C',
    lines: program([
      "char c = 'A';",
      'c += 2;',
      'printf("%c", c);',
    ]),
  },
  {
    code: 'C-08',
    output: 'GUB',
    lines: program([
      'char s[] = "BUG";',
      'for (int i = 2; i >= 0; i--)',
      '    printf("%c", s[i]);',
    ]),
  },
  {
    code: 'C-09',
    output: '8',
    lines: program([
      'int a = 0, b = 1;',
      'for (int i = 0; i < 6; i++) {',
      '    int t = a + b;',
      '    a = b;',
      '    b = t;',
      '}',
      'printf("%d", a);',
    ]),
  },
  {
    code: 'C-10',
    output: '12',
    lines: program([
      'int s = 0;',
      'for (int i = 0; i < 10; i++) {',
      '    if (i % 2) continue;',
      '    if (i > 6) break;',
      '    s += i;',
      '}',
      'printf("%d", s);',
    ]),
  },
];

export const OUTPUT_WORDS: readonly OutputWord[] = [
  { output: '-2', word: 'SEGFAULT' },
  { output: '1', word: 'NULL' },
  { output: '2', word: 'TABS' },
  { output: '5', word: 'FOOBAR' },
  { output: '6', word: 'VIM' },
  { output: '8', word: 'SPAGHETTI' },
  { output: '9', word: 'KISS' },
  { output: '10', word: 'YAK' },
  { output: '12', word: 'BIKESHED' },
  { output: '13', word: 'YOLO' },
  { output: '15', word: 'DUCK' },
  { output: '16', word: 'DEADBEEF' },
  { output: '18', word: 'SPACES' },
  { output: '19', word: 'HEISENBUG' },
  { output: '20', word: 'CAFEBABE' },
  { output: '32', word: 'RTFM' },
  { output: 'B', word: 'HELLOWORLD' },
  { output: 'C', word: 'COFFEE' },
  { output: 'BUG', word: 'FEATURE' },
  { output: 'GUB', word: 'LGTM' },
];

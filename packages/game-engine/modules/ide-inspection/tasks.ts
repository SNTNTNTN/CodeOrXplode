export const LANGUAGES = ['Kotlin', 'Java', 'TypeScript'] as const;

export type Language = (typeof LANGUAGES)[number];

export interface InspectionTask {
  readonly id: string;
  readonly language: Language;
  readonly finding: string;
  readonly code: readonly string[];
  readonly line: number;
  readonly target: string;
  readonly fix: string;
  readonly distractors: readonly [string, string, string];
}

export const TASKS: readonly InspectionTask[] = [
  {
    id: 'kotlin-size-zero',
    language: 'Kotlin',
    finding: 'The size of a collection is compared with zero.',
    code: [
      'fun describe(items: List<String>): String {',
      '    if (items.size == 0) return "No items"',
      '    return items.joinToString()',
      '}',
    ],
    line: 1,
    target: 'items.size == 0',
    fix: 'items.isEmpty()',
    distractors: ['items.isNotEmpty()', 'items.first().isEmpty()', 'items.size < 0'],
  },
  {
    id: 'java-string-reference-equality',
    language: 'Java',
    finding: 'Strings are compared by reference with \'==\'.',
    code: [
      'boolean isAdmin(String role) {',
      '    return role == "admin";',
      '}',
    ],
    line: 1,
    target: 'role == "admin"',
    fix: '"admin".equals(role)',
    distractors: ['role != "admin"', 'role.equals("Admin")', 'role.contains("admin")'],
  },
  {
    id: 'typescript-loose-equality',
    language: 'TypeScript',
    finding: 'Equality is checked with the type-coercing \'==\' operator.',
    code: [
      'function isDone(status: string) {',
      '  return status == \'done\';',
      '}',
    ],
    line: 1,
    target: 'status == \'done\'',
    fix: 'status === \'done\'',
    distractors: ['status !== \'done\'', 'status = \'done\'', 'status == \'Done\''],
  },
  {
    id: 'typescript-prefer-const',
    language: 'TypeScript',
    finding: '\'tax\' is declared with \'let\' but is never reassigned.',
    code: [
      'function total(prices: number[]) {',
      '  let tax = 0.2;',
      '  return prices.reduce((sum, price) => sum + price, 0) * (1 + tax);',
      '}',
    ],
    line: 1,
    target: 'let tax = 0.2;',
    fix: 'const tax = 0.2;',
    distractors: ['var tax = 0.2;', 'let tax = 0;', 'const tax = 2;'],
  },
  {
    id: 'java-boolean-literal-comparison',
    language: 'Java',
    finding: 'A boolean expression is compared with a boolean literal.',
    code: [
      'void save(boolean dirty) {',
      '    if (dirty == true) {',
      '        write();',
      '    }',
      '}',
    ],
    line: 1,
    target: 'dirty == true',
    fix: 'dirty',
    distractors: ['!dirty', 'dirty == false', 'true'],
  },
  {
    id: 'kotlin-filter-size',
    language: 'Kotlin',
    finding: 'A temporary list is created only to read its size.',
    code: [
      'fun adults(ages: List<Int>): Int {',
      '    return ages.filter { it >= 18 }.size',
      '}',
    ],
    line: 1,
    target: 'ages.filter { it >= 18 }.size',
    fix: 'ages.count { it >= 18 }',
    distractors: ['ages.count { it < 18 }', 'ages.size', 'ages.filter { it >= 18 }.first()'],
  },
  {
    id: 'java-deprecated-wrapper-constructor',
    language: 'Java',
    finding: 'A deprecated wrapper class constructor is called.',
    code: [
      'Integer defaultLimit() {',
      '    return new Integer(100);',
      '}',
    ],
    line: 1,
    target: 'new Integer(100)',
    fix: 'Integer.valueOf(100)',
    distractors: ['Integer.valueOf(10)', 'new Integer(-100)', 'Integer.parseInt("1000")'],
  },
  {
    id: 'kotlin-string-template',
    language: 'Kotlin',
    finding: 'Strings are joined with \'+\' where a string template fits.',
    code: [
      'fun greet(name: String): String {',
      '    return "Hello, " + name + "!"',
      '}',
    ],
    line: 1,
    target: '"Hello, " + name + "!"',
    fix: '"Hello, $name!"',
    distractors: ['"Hello, name!"', '"Hello, ${name.length}!"', '"Hello, " + name'],
  },
  {
    id: 'kotlin-null-check-elvis',
    language: 'Kotlin',
    finding: 'An if-else null check can be replaced with a safe call.',
    code: [
      'fun nameLength(name: String?): Int {',
      '    return if (name != null) name.length else 0',
      '}',
    ],
    line: 1,
    target: 'if (name != null) name.length else 0',
    fix: 'name?.length ?: 0',
    distractors: ['name!!.length', 'name?.length ?: -1', 'name.length'],
  },
  {
    id: 'java-string-length-zero',
    language: 'Java',
    finding: 'The length of a string is compared with zero.',
    code: [
      'boolean hasTitle(String title) {',
      '    return title.length() != 0;',
      '}',
    ],
    line: 1,
    target: 'title.length() != 0',
    fix: '!title.isEmpty()',
    distractors: ['title.isEmpty()', 'title.length() > 1', 'title.equals("")'],
  },
  {
    id: 'typescript-optional-chaining',
    language: 'TypeScript',
    finding: 'A chain of \'&&\' checks guards nested property access.',
    code: [
      'function city(user?: { address?: { city: string } }) {',
      '  return user && user.address && user.address.city;',
      '}',
    ],
    line: 1,
    target: 'user && user.address && user.address.city',
    fix: 'user?.address?.city',
    distractors: ['user!.address!.city', 'user?.address', 'user.address.city'],
  },
];

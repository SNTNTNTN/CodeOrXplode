import { THEME } from '@codeorxplode/ui';

const KEYWORDS = new Set(['int', 'char', 'for', 'while', 'do', 'if', 'switch', 'case', 'break', 'continue', 'default', 'return', 'void']);
const TOKEN_PATTERN = /(#include\s*<[^>]+>|"[^"]*"|'[^']*'|[A-Za-z_]\w*|\d+|\s+|.)/g;
const COLORS = {
  keyword: '#cc7832',
  string: '#6a8759',
  number: '#6897bb',
  call: '#ffc66d',
  directive: '#bbb529',
  plain: '#a9b7c6',
} as const;

type TokenKind = keyof typeof COLORS;

function classify(token: string, next: string | undefined): TokenKind {
  if (token.startsWith('#')) return 'directive';
  if (token.startsWith('"') || token.startsWith("'")) return 'string';
  if (/^\d+$/.test(token)) return 'number';
  if (KEYWORDS.has(token)) return 'keyword';
  if (/^[A-Za-z_]\w*$/.test(token) && next === '(') return 'call';
  return 'plain';
}

function CodeLine({ line }: { readonly line: string }) {
  const tokens = line.match(TOKEN_PATTERN) ?? [];
  return (
    <>
      {tokens.map((token, index) => (
        <span key={index} style={{ color: COLORS[classify(token, tokens[index + 1])] }}>{token}</span>
      ))}
    </>
  );
}

export function CodeScreen({ code, lines }: { readonly code: string; readonly lines: readonly string[] }) {
  return (
    <figure aria-label={`Program ${code}`} style={{ margin: 0, width: '100%', minWidth: 0 }}>
      <figcaption style={{
        display: 'flex', justifyContent: 'space-between', padding: '6px 12px', borderRadius: '8px 8px 0 0',
        background: '#3c3f41', color: THEME.textMuted, fontFamily: THEME.fontMono, fontSize: 12,
      }}>
        <span>main.c</span>
        <span>{code}</span>
      </figcaption>
      <pre style={{
        margin: 0, padding: '10px 0', overflowX: 'auto', borderRadius: '0 0 8px 8px', background: '#2b2b2b',
        border: '1px solid #3c3f41', fontFamily: THEME.fontMono, fontSize: 'clamp(12px, 3.4vw, 14px)', lineHeight: 1.55,
      }}>
        <code>
          {lines.map((line, index) => (
            <div key={index} style={{ display: 'flex', whiteSpace: 'pre' }}>
              <span aria-hidden="true" style={{ width: 32, flex: 'none', paddingRight: 10, textAlign: 'right', color: '#606366', userSelect: 'none' }}>
                {index + 1}
              </span>
              <span style={{ paddingRight: 12 }}><CodeLine line={line} /></span>
            </div>
          ))}
        </code>
      </pre>
    </figure>
  );
}

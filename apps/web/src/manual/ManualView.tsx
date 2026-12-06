import { BRAND_TOKENS } from '../theme/brand-tokens.js';
import { formatModuleLabel } from '../scene/scene-layout.js';
import { getManualAnchorId, type ManualBook, type ManualBookEntry } from './manual-book.js';

export interface ManualViewProps {
  readonly book: ManualBook;
}

const DIFFICULTY_LABELS = { easy: 'Easy', medium: 'Medium', hard: 'Hard' } as const;

function ManualEntrySection({ entry }: { readonly entry: ManualBookEntry }) {
  const headingId = `${getManualAnchorId(entry.moduleId)}-title`;
  return (
    <section
      id={getManualAnchorId(entry.moduleId)}
      aria-labelledby={headingId}
      style={{ display: 'flex', flexDirection: 'column', gap: 8, paddingTop: 16, borderTop: `1px solid ${BRAND_TOKENS.rule}`, scrollMarginTop: 16 }}
    >
      <h3 id={headingId} style={{ margin: 0, fontSize: 20, fontWeight: 900, lineHeight: 1.1, letterSpacing: '-0.02em', textTransform: 'uppercase' }}>{entry.title}</h3>
      <ol style={{ margin: 0, paddingLeft: 22, display: 'grid', gap: 6, color: BRAND_TOKENS.text }}>
        {entry.rules.map((rule) => <li key={rule}>{rule}</li>)}
      </ol>
      {entry.visibleInformation.length > 0 ? (
        <>
          <h4 style={{ margin: '4px 0 0', fontFamily: BRAND_TOKENS.fontMono, fontSize: 12, fontWeight: 700, color: BRAND_TOKENS.textMuted, textTransform: 'uppercase', letterSpacing: '0.1em' }}>What the module shows</h4>
          <ul style={{ margin: 0, paddingLeft: 22, display: 'grid', gap: 4, color: BRAND_TOKENS.textSubtle }}>
            {entry.visibleInformation.map((information) => <li key={information}>{information}</li>)}
          </ul>
        </>
      ) : null}
    </section>
  );
}

export function ManualView({ book }: ManualViewProps) {
  return (
    <article aria-labelledby="manual-title" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <header style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 8 }}>
        <h2 id="manual-title" style={{ margin: 0, fontFamily: BRAND_TOKENS.fontMono, fontSize: 12, fontWeight: 700, color: BRAND_TOKENS.textMuted, textTransform: 'uppercase', letterSpacing: '0.1em' }}>Defusal manual</h2>
        <span style={{ color: BRAND_TOKENS.accent, fontFamily: BRAND_TOKENS.fontMono, fontSize: 12, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.1em' }}>{DIFFICULTY_LABELS[book.difficulty]}</span>
      </header>
      {book.entries.length > 1 ? (
        <nav aria-label="Manual contents">
          <ul style={{ margin: 0, padding: 0, listStyle: 'none', display: 'flex', flexWrap: 'wrap', gap: 8 }}>
            {book.entries.map((entry) => (
              <li key={entry.moduleId}>
                <a href={`#${getManualAnchorId(entry.moduleId)}`} style={{ display: 'inline-flex', alignItems: 'center', minHeight: 44, padding: '0 12px', borderRadius: 4, border: `1px solid ${BRAND_TOKENS.border}`, color: BRAND_TOKENS.text, fontFamily: BRAND_TOKENS.fontMono, fontSize: 13, textDecoration: 'none' }}>
                  {entry.title}
                </a>
              </li>
            ))}
          </ul>
        </nav>
      ) : null}
      {book.entries.length === 0 ? <p role="status" style={{ margin: 0 }}>No manual pages are available for this device.</p> : null}
      {book.entries.map((entry) => <ManualEntrySection key={entry.moduleId} entry={entry} />)}
      {book.missingModuleIds.length > 0 ? (
        <p role="note" style={{ margin: 0, color: BRAND_TOKENS.warning }}>
          No manual page yet for: {book.missingModuleIds.map(formatModuleLabel).join(', ')}.
        </p>
      ) : null}
    </article>
  );
}

import { useId, type InputHTMLAttributes } from 'react';
import { MIN_TOUCH_TARGET_PX, THEME } from './theme.js';

export interface TextFieldProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'id'> {
  readonly label: string;
  readonly hint?: string;
  readonly error?: string;
  readonly monospace?: boolean;
}

export function TextField({ label, hint, error, monospace = false, style, ...rest }: TextFieldProps) {
  const inputId = useId();
  const hintId = `${inputId}-hint`;
  const errorId = `${inputId}-error`;
  const describedBy = [hint ? hintId : null, error ? errorId : null].filter(Boolean).join(' ') || undefined;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 6, minWidth: 0 }}>
      <label htmlFor={inputId} style={{ fontWeight: 600 }}>{label}</label>
      <input
        id={inputId}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy}
        {...rest}
        style={{
          width: '100%',
          minWidth: 0,
          minHeight: MIN_TOUCH_TARGET_PX,
          padding: '10px 12px',
          borderRadius: 8,
          border: `1px solid ${error ? THEME.danger : THEME.border}`,
          background: THEME.surface,
          color: THEME.text,
          fontSize: 16,
          fontFamily: monospace ? THEME.fontMono : undefined,
          ...style,
        }}
      />
      {hint ? <span id={hintId} style={{ color: THEME.textMuted, fontSize: 14 }}>{hint}</span> : null}
      {error ? <span id={errorId} role="alert" style={{ color: THEME.danger, fontSize: 14 }}>{error}</span> : null}
    </div>
  );
}

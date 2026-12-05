import type { ButtonHTMLAttributes, CSSProperties } from 'react';
import { MIN_TOUCH_TARGET_PX, THEME } from './theme.js';

export type ActionButtonVariant = 'primary' | 'secondary' | 'ghost';

export interface ActionButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  readonly variant?: ActionButtonVariant;
  readonly fullWidth?: boolean;
}

const VARIANT_STYLES: Record<ActionButtonVariant, CSSProperties> = {
  primary: { background: THEME.accent, color: THEME.accentText, border: `1px solid ${THEME.accent}` },
  secondary: { background: THEME.surfaceRaised, color: THEME.text, border: `1px solid ${THEME.border}` },
  ghost: { background: 'transparent', color: THEME.text, border: `1px solid ${THEME.border}` },
};

export function ActionButton({ variant = 'primary', fullWidth = false, type = 'button', style, ...rest }: ActionButtonProps) {
  return (
    <button
      type={type}
      {...rest}
      style={{
        minWidth: MIN_TOUCH_TARGET_PX,
        minHeight: MIN_TOUCH_TARGET_PX,
        width: fullWidth ? '100%' : undefined,
        padding: '10px 16px',
        borderRadius: 8,
        fontWeight: 600,
        cursor: 'pointer',
        ...VARIANT_STYLES[variant],
        ...style,
      }}
    />
  );
}

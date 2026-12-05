import type { CSSProperties, ReactNode } from 'react';
import { MIN_TOUCH_TARGET_PX, THEME } from './theme.js';

export const MODULE_CONTAINER_MAX_WIDTH_PX = 720;
export const MODULE_STAGE_MIN_HEIGHT_PX = 240;

export const MODULE_CONTAINER_CSS = `
.cox-module, .cox-module *, .cox-module *::before, .cox-module *::after { box-sizing: border-box; }
.cox-module-stage > canvas, .cox-module-stage > svg, .cox-module-stage > img, .cox-module-stage > video { display: block; max-width: 100%; max-height: 100%; }
.cox-module-controls { min-width: 0; }
.cox-module-controls input[type="range"] { width: 100%; min-height: ${MIN_TOUCH_TARGET_PX}px; margin: 0; accent-color: ${THEME.accent}; }
.cox-module button { min-width: ${MIN_TOUCH_TARGET_PX}px; min-height: ${MIN_TOUCH_TARGET_PX}px; }
`;

export interface ModuleContainerProps {
  readonly children?: ReactNode;
  readonly title?: ReactNode;
  readonly status?: ReactNode;
  readonly controls?: ReactNode;
  readonly stageAspectRatio?: number;
  readonly disabled?: boolean;
  readonly label?: string;
}

export function getStageStyle(stageAspectRatio?: number): CSSProperties {
  const hasAspectRatio = typeof stageAspectRatio === 'number' && Number.isFinite(stageAspectRatio) && stageAspectRatio > 0;
  return {
    position: 'relative',
    width: '100%',
    minWidth: 0,
    minHeight: hasAspectRatio ? undefined : MODULE_STAGE_MIN_HEIGHT_PX,
    aspectRatio: hasAspectRatio ? String(stageAspectRatio) : undefined,
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    borderRadius: 8,
    background: THEME.background,
  };
}

export function ModuleContainer({ children, title, status, controls, stageAspectRatio, disabled = false, label }: ModuleContainerProps) {
  const interactionStyle: CSSProperties = disabled ? { pointerEvents: 'none', opacity: 0.6 } : {};

  return (
    <section
      className="cox-module"
      aria-label={label}
      aria-disabled={disabled || undefined}
      style={{
        width: '100%',
        maxWidth: MODULE_CONTAINER_MAX_WIDTH_PX,
        minWidth: 0,
        margin: '0 auto',
        display: 'flex',
        flexDirection: 'column',
        gap: 12,
        padding: 12,
        overflow: 'hidden',
        borderRadius: 12,
        border: `1px solid ${THEME.border}`,
        background: THEME.surface,
        color: THEME.text,
      }}
    >
      <style>{MODULE_CONTAINER_CSS}</style>
      {title || status ? (
        <header style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 8, minWidth: 0 }}>
          {title ? <h2 style={{ margin: 0, fontFamily: THEME.fontMono, fontSize: 18 }}>{title}</h2> : null}
          {status ? <div role="status" style={{ minWidth: 0 }}>{status}</div> : null}
        </header>
      ) : null}
      <div className="cox-module-stage" style={{ ...getStageStyle(stageAspectRatio), ...interactionStyle }}>
        {children}
      </div>
      {controls ? (
        <div className="cox-module-controls" style={{ display: 'grid', gap: 12, ...interactionStyle }}>
          {controls}
        </div>
      ) : null}
    </section>
  );
}

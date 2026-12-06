import { BRAND_TOKENS } from '../theme/brand-tokens.js';
import { FaceDecal } from './FaceDecal.js';
import { FaceModuleGrid } from './FaceModuleGrid.js';
import type { DeviceRendererProps } from './renderer-types.js';
import { countSolved } from './scene-layout.js';

export function Device2DView({ layout, decals, face, transitioning, disabled, onSelectModule }: DeviceRendererProps) {
  if (face === null) {
    return null;
  }
  const modules = layout.modulesByFace[face];

  return (
    <div
      data-render-mode="2d"
      style={{
        width: '100%',
        maxWidth: 360,
        margin: '0 auto',
        display: 'flex',
        flexDirection: 'column',
        gap: 10,
        padding: 12,
        borderRadius: 6,
        border: `2px solid ${BRAND_TOKENS.border}`,
        background: BRAND_TOKENS.surface,
        boxSizing: 'border-box',
      }}
    >
      {modules.length > 0 ? (
        <span style={{ alignSelf: 'flex-end', fontFamily: BRAND_TOKENS.fontMono, fontSize: 14, color: BRAND_TOKENS.textMuted }}>
          {countSolved(modules)}/{modules.length} solved
        </span>
      ) : null}
      <div style={{ aspectRatio: '1', width: '100%' }}>
        {decals[face] ? <FaceDecal face={face}>{decals[face]}</FaceDecal> : <FaceModuleGrid
          face={face}
          modules={modules}
          slotCount={layout.slotCount}
          columns={layout.columns}
          interactive={!disabled && !transitioning}
          onSelectModule={onSelectModule}
        />}
      </div>
    </div>
  );
}

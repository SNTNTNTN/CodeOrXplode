import { THEME } from '@codeorxplode/ui';
import { FACE_LABELS } from './device-faces.js';
import { BottomFacePanel } from './BottomFacePanel.js';
import { FaceModuleGrid } from './FaceModuleGrid.js';
import type { DeviceRendererProps } from './renderer-types.js';
import { countSolved } from './scene-layout.js';

export function Device2DView({ layout, face, transitioning, disabled, onSelectModule }: DeviceRendererProps) {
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
        borderRadius: 12,
        border: `2px solid ${THEME.border}`,
        background: THEME.surface,
        boxSizing: 'border-box',
      }}
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap', fontFamily: THEME.fontMono, fontSize: 14 }}>
        <span style={{ fontWeight: 700 }}>{FACE_LABELS[face]} face</span>
        {modules.length > 0 ? <span style={{ color: THEME.textMuted }}>{countSolved(modules)}/{modules.length} solved</span> : null}
      </div>
      <div style={{ aspectRatio: '1', width: '100%' }}>
        {face === 'bottom' && layout.serial ? <BottomFacePanel serial={layout.serial} /> : <FaceModuleGrid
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

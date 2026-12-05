import { ActionButton, THEME } from '@codeorxplode/ui';

export type SoloPanel = 'device' | 'manual';

const PANELS: readonly { readonly panel: SoloPanel; readonly label: string }[] = [
  { panel: 'device', label: 'Device' },
  { panel: 'manual', label: 'Manual' },
];

export interface SoloPanelSwitchProps {
  readonly panel: SoloPanel;
  readonly onChange: (panel: SoloPanel) => void;
}

export function SoloPanelSwitch({ panel, onChange }: SoloPanelSwitchProps) {
  return (
    <nav aria-label="Solo view" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
      {PANELS.map((option) => {
        const selected = option.panel === panel;
        return (
          <ActionButton
            key={option.panel}
            variant={selected ? 'primary' : 'secondary'}
            aria-pressed={selected}
            aria-controls={`solo-panel-${option.panel}`}
            onClick={() => onChange(option.panel)}
            style={selected ? undefined : { color: THEME.textMuted }}
          >
            {option.label}
          </ActionButton>
        );
      })}
    </nav>
  );
}

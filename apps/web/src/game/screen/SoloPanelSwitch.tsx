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
    <nav aria-label="Solo view" className="player-section game-tabs">
      {PANELS.map((option) => (
        <button
          key={option.panel}
          type="button"
          className="game-tab"
          aria-pressed={option.panel === panel}
          aria-controls={`solo-panel-${option.panel}`}
          onClick={() => onChange(option.panel)}
        >
          {option.label}
        </button>
      ))}
    </nav>
  );
}

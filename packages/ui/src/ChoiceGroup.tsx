import { useId } from 'react';
import { MIN_TOUCH_TARGET_PX, THEME } from './theme.js';

export interface ChoiceOption<T extends string> {
  readonly value: T;
  readonly label: string;
  readonly description?: string;
}

export interface ChoiceGroupProps<T extends string> {
  readonly legend: string;
  readonly options: readonly ChoiceOption<T>[];
  readonly value: T;
  readonly onChange: (value: T) => void;
  readonly disabled?: boolean;
}

export function ChoiceGroup<T extends string>({ legend, options, value, onChange, disabled = false }: ChoiceGroupProps<T>) {
  const groupName = useId();

  return (
    <fieldset disabled={disabled} style={{ margin: 0, padding: 0, border: 0, minWidth: 0 }}>
      <legend style={{ padding: 0, marginBottom: 6, fontWeight: 600 }}>{legend}</legend>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(120px, 1fr))', gap: 8 }}>
        {options.map((option) => {
          const selected = option.value === value;
          return (
            <label
              key={option.value}
              style={{
                display: 'flex',
                gap: 10,
                alignItems: 'flex-start',
                minHeight: MIN_TOUCH_TARGET_PX,
                padding: '10px 12px',
                borderRadius: 8,
                border: `${selected ? 2 : 1}px solid ${selected ? THEME.accent : THEME.border}`,
                background: selected ? THEME.surfaceRaised : THEME.surface,
                cursor: disabled ? 'not-allowed' : 'pointer',
                minWidth: 0,
              }}
            >
              <input
                type="radio"
                name={groupName}
                value={option.value}
                checked={selected}
                onChange={() => onChange(option.value)}
                style={{ width: 20, height: 20, margin: '2px 0 0', flex: 'none', accentColor: THEME.accent }}
              />
              <span style={{ display: 'flex', flexDirection: 'column', minWidth: 0 }}>
                <span style={{ fontWeight: 600 }}>{option.label}</span>
                {option.description ? (
                  <span style={{ color: THEME.textMuted, fontSize: 14 }}>{option.description}</span>
                ) : null}
              </span>
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}

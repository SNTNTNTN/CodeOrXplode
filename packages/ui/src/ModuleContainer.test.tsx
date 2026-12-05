import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { ActionButton } from './ActionButton.js';
import { ChoiceGroup } from './ChoiceGroup.js';
import { getStageStyle, MODULE_CONTAINER_CSS, ModuleContainer } from './ModuleContainer.js';
import { TextField } from './TextField.js';
import { MIN_TOUCH_TARGET_PX } from './theme.js';

describe('ModuleContainer', () => {
  it('keeps supporting callers that only pass children', () => {
    const empty = renderToStaticMarkup(<ModuleContainer />);
    const withChildren = renderToStaticMarkup(<ModuleContainer><p>legacy</p></ModuleContainer>);

    expect(empty).toContain('class="cox-module-stage"');
    expect(withChildren).toMatch(/class="cox-module-stage"[^>]*><p>legacy<\/p>/);
    expect(withChildren).not.toContain('<header');
    expect(withChildren).not.toContain('class="cox-module-controls"');
  });

  it('renders a canvas stage, slider controls, title and status without overflowing', () => {
    const markup = renderToStaticMarkup(
      <ModuleContainer
        label="Function Shooter"
        title="f(x) = kx + n"
        status="Aiming"
        stageAspectRatio={4 / 3}
        controls={<input type="range" min={-5} max={5} step={0.5} aria-label="k" />}
      >
        <canvas width={640} height={480} />
      </ModuleContainer>,
    );

    expect(markup).toContain('aria-label="Function Shooter"');
    expect(markup).toMatch(/class="cox-module-stage"[^>]*><canvas/);
    expect(markup).toMatch(/class="cox-module-controls"[^>]*><input type="range"/);
    expect(markup).toContain('role="status"');
    expect(markup).toContain('max-width:720px');
    expect(markup).toContain('min-width:0');
    expect(markup).toContain('overflow:hidden');
    expect(MODULE_CONTAINER_CSS).toContain('.cox-module-stage > canvas');
    expect(MODULE_CONTAINER_CSS).toContain('max-width: 100%');
    expect(MODULE_CONTAINER_CSS).toContain(`min-height: ${MIN_TOUCH_TARGET_PX}px`);
  });

  it('uses a valid aspect ratio for the stage and falls back to a minimum height', () => {
    expect(getStageStyle(2)).toMatchObject({ aspectRatio: '2', width: '100%', minWidth: 0 });
    expect(getStageStyle(2).minHeight).toBeUndefined();
    for (const invalid of [undefined, 0, -1, Number.NaN, Number.POSITIVE_INFINITY]) {
      expect(getStageStyle(invalid).aspectRatio).toBeUndefined();
      expect(getStageStyle(invalid).minHeight).toBe(240);
    }
  });

  it('blocks interaction while disabled', () => {
    const markup = renderToStaticMarkup(
      <ModuleContainer disabled controls={<button type="button">Fire</button>}>
        <canvas />
      </ModuleContainer>,
    );

    expect(markup).toContain('aria-disabled="true"');
    expect(markup.match(/pointer-events:none/g)).toHaveLength(2);
  });
});

describe('touch primitives', () => {
  it('give buttons, inputs and choices at least a 44 px touch target', () => {
    const button = renderToStaticMarkup(<ActionButton>Go</ActionButton>);
    const field = renderToStaticMarkup(<TextField label="Nickname" error="Too short" />);
    const choices = renderToStaticMarkup(
      <ChoiceGroup legend="Mode" value="solo" onChange={() => undefined} options={[{ value: 'solo', label: 'Solo' }, { value: 'duo', label: 'Duo' }]} />,
    );

    expect(button).toContain(`min-height:${MIN_TOUCH_TARGET_PX}px`);
    expect(button).toContain(`min-width:${MIN_TOUCH_TARGET_PX}px`);
    expect(button).toContain('type="button"');
    expect(field).toContain(`min-height:${MIN_TOUCH_TARGET_PX}px`);
    expect(field).toContain('aria-invalid="true"');
    expect(field).toContain('role="alert"');
    expect(choices.match(new RegExp(`min-height:${MIN_TOUCH_TARGET_PX}px`, 'g'))).toHaveLength(2);
    expect(choices).toMatch(/checked="" value="solo"/);
    expect(choices).not.toMatch(/checked="" value="duo"/);
  });
});

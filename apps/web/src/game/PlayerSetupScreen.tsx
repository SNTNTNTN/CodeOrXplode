import { ActionButton, ChoiceGroup, PlayerScreen, TextField, THEME, type ChoiceOption } from '@codeorxplode/ui';
import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router';
import { syncPendingOfflineResults } from '../offline/index.js';
import { MockAdapterNotice } from './MockAdapterNotice.js';
import { JOIN_CODE_LENGTH, NICKNAME_MAX_LENGTH } from './player-input.js';
import { PLAYER_PATHS } from './player-paths.js';
import {
  createSetupForm,
  getSubmitLabel,
  isJoiningSession,
  submitSetupRequest,
  validateSetupForm,
  type DuoAction,
  type SetupErrors,
  type SetupForm,
} from './player-setup.js';
import { openRoundStorage } from './round/round-storage.js';
import { useSessionAdapter } from './session/SessionAdapterProvider.js';
import { SessionAdapterError, type PlayerMode } from './session/session-types.js';

const MODE_OPTIONS: readonly ChoiceOption<PlayerMode>[] = [
  { value: 'solo', label: 'Solo', description: 'One phone: device and manual.' },
  { value: 'duo', label: 'Duo', description: 'Defuser and Expert on two phones.' },
];

const DUO_ACTION_OPTIONS: readonly ChoiceOption<DuoAction>[] = [
  { value: 'create', label: 'Create session', description: 'You are the Defuser.' },
  { value: 'join', label: 'Join with code', description: 'You are the Expert.' },
];

export interface PlayerSetupScreenProps {
  readonly initialJoinCode?: string;
}

export function PlayerSetupScreen({ initialJoinCode }: PlayerSetupScreenProps) {
  const adapter = useSessionAdapter();
  const navigate = useNavigate();
  const [form, setForm] = useState<SetupForm>(() => createSetupForm(initialJoinCode));
  const [errors, setErrors] = useState<SetupErrors>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    const syncQueuedResults = () => {
      void openRoundStorage()
        .then((storage) => syncPendingOfflineResults(storage))
        .catch(() => undefined);
    };
    syncQueuedResults();
    window.addEventListener('online', syncQueuedResults);
    return () => {
      window.removeEventListener('online', syncQueuedResults);
    };
  }, []);

  const updateForm = (patch: Partial<SetupForm>) => {
    setForm((current) => ({ ...current, ...patch }));
    setSubmitError(null);
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (submitting) {
      return;
    }
    const validation = validateSetupForm(form);
    if (!validation.ok) {
      setErrors(validation.errors);
      return;
    }
    setErrors({});
    setSubmitting(true);
    try {
      navigate(await submitSetupRequest(adapter, validation.request));
    } catch (error) {
      setSubmitError(error instanceof SessionAdapterError ? error.message : 'Could not reach the game session. Try again.');
      setSubmitting(false);
    }
  };

  return (
    <PlayerScreen title="New round" subtitle="Tell the device who is defusing it.">
      <MockAdapterNotice adapter={adapter} />
      <form noValidate onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
        <TextField
          label="Nickname or team name"
          name="nickname"
          autoComplete="nickname"
          autoCapitalize="words"
          enterKeyHint="next"
          maxLength={NICKNAME_MAX_LENGTH * 2}
          value={form.nickname}
          error={errors.nickname}
          hint={`2–${NICKNAME_MAX_LENGTH} characters, shown on the leaderboard.`}
          onChange={(event) => updateForm({ nickname: event.target.value })}
        />
        <ChoiceGroup legend="Mode" options={MODE_OPTIONS} value={form.mode} onChange={(mode) => updateForm({ mode })} />
        {form.mode === 'duo' ? (
          <ChoiceGroup legend="Duo session" options={DUO_ACTION_OPTIONS} value={form.duoAction} onChange={(duoAction) => updateForm({ duoAction })} />
        ) : null}
        {isJoiningSession(form) ? (
          <TextField
            label="Join code"
            name="joinCode"
            monospace
            autoComplete="off"
            autoCapitalize="characters"
            spellCheck={false}
            inputMode="text"
            maxLength={JOIN_CODE_LENGTH + 4}
            value={form.joinCode}
            error={errors.joinCode}
            hint="Shown on the Defuser’s phone."
            style={{ letterSpacing: '0.2em', textTransform: 'uppercase' }}
            onChange={(event) => updateForm({ joinCode: event.target.value })}
          />
        ) : null}
        {submitError ? <p role="alert" style={{ margin: 0, color: THEME.danger }}>{submitError}</p> : null}
        <ActionButton type="submit" fullWidth disabled={submitting}>
          {submitting ? 'Connecting…' : getSubmitLabel(form)}
        </ActionButton>
      </form>
      <Link to={PLAYER_PATHS.start} style={{ alignSelf: 'flex-start', display: 'inline-flex', alignItems: 'center', minHeight: 44, minWidth: 44 }}>
        Back
      </Link>
    </PlayerScreen>
  );
}

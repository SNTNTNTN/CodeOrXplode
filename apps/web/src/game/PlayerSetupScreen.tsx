import { useEffect, useId, useState, type FormEvent, type InputHTMLAttributes } from 'react';
import { Link, useNavigate } from 'react-router';
import { syncPendingOfflineResults } from '../offline/index.js';
import { MockAdapterNotice } from './MockAdapterNotice.js';
import { JOIN_CODE_LENGTH, NICKNAME_MAX_LENGTH } from './player-input.js';
import { buildEventPath, PLAYER_PATHS, type GameNavigationState } from './player-paths.js';
import { PlayerShell } from './PlayerShell.js';
import {
  createSetupForm,
  getSubmitLabel,
  isJoiningSession,
  submitSetupRequest,
  validateSetupForm,
  type SetupErrors,
  type SetupForm,
} from './player-setup.js';
import { openRoundStorage } from './round/round-storage.js';
import { useSessionAdapter } from './session/SessionAdapterProvider.js';
import { SessionAdapterError } from './session/session-types.js';
import './player-setup.css';

interface SetupFieldProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'id'> {
  readonly label: string;
  readonly hint: string;
  readonly error?: string;
}

function SetupField({ label, hint, error, className, ...rest }: SetupFieldProps) {
  const inputId = useId();
  const hintId = `${inputId}-hint`;
  const errorId = `${inputId}-error`;

  return (
    <div className="player-setup-field">
      <label htmlFor={inputId} className="player-label">{label}</label>
      <input
        id={inputId}
        className={className ? `player-setup-input ${className}` : 'player-setup-input'}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${hintId} ${errorId}` : hintId}
        {...rest}
      />
      <span id={hintId} className="player-setup-hint">{hint}</span>
      {error ? <span id={errorId} role="alert" className="player-setup-error">{error}</span> : null}
    </div>
  );
}

export interface PlayerSetupScreenProps {
  readonly eventId: string;
  readonly eventName?: string;
  readonly initialJoinCode?: string;
}

export function PlayerSetupScreen({ eventId, eventName, initialJoinCode }: PlayerSetupScreenProps) {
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
      if (validation.request.kind === 'create') {
        const state: GameNavigationState = { fresh: true, nickname: validation.request.nickname };
        navigate(buildEventPath(PLAYER_PATHS.game, eventId), { state });
        return;
      }
      navigate(await submitSetupRequest(adapter, validation.request, eventId));
    } catch (error) {
      setSubmitError(error instanceof SessionAdapterError ? error.message : 'Could not reach the game session. Try again.');
      setSubmitting(false);
    }
  };

  return (
    <PlayerShell>
      <section className="player-section player-setup-hero" aria-labelledby="setup-title">
        {eventName ? <p className="player-label">{eventName}</p> : null}
        <h1 id="setup-title" className="player-setup-headline">New round</h1>
        <p className="player-setup-subline">Tell the device who is defusing it.</p>
        <MockAdapterNotice adapter={adapter} />
      </section>
      <form noValidate onSubmit={handleSubmit} className="player-section player-setup-form">
        <SetupField
          label="Nickname or team name"
          name="nickname"
          autoComplete="nickname"
          autoCapitalize="words"
          enterKeyHint={isJoiningSession(form) ? 'next' : 'go'}
          maxLength={NICKNAME_MAX_LENGTH * 2}
          value={form.nickname}
          error={errors.nickname}
          hint={`2–${NICKNAME_MAX_LENGTH} characters, shown on the leaderboard.`}
          onChange={(event) => updateForm({ nickname: event.target.value })}
        />
        {isJoiningSession(form) ? (
          <SetupField
            label="Join code"
            name="joinCode"
            className="player-setup-input-code"
            autoComplete="off"
            autoCapitalize="characters"
            spellCheck={false}
            inputMode="text"
            enterKeyHint="go"
            maxLength={JOIN_CODE_LENGTH + 4}
            value={form.joinCode}
            error={errors.joinCode}
            hint="Shown on the Defuser’s phone."
            onChange={(event) => updateForm({ joinCode: event.target.value })}
          />
        ) : null}
        {submitError ? <p role="alert" className="player-setup-error">{submitError}</p> : null}
        <div className="player-setup-actions">
          <button type="submit" className="player-button" disabled={submitting}>
            {submitting ? 'Connecting…' : getSubmitLabel(form)}
          </button>
          <Link to={buildEventPath(PLAYER_PATHS.start, eventId)} className="player-button player-button-secondary">
            Back
          </Link>
        </div>
      </form>
    </PlayerShell>
  );
}

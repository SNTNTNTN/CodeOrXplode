import { useState, type FormEvent } from 'react';
import jetbrainsMonoWhite from '../spectator/assets/jetbrains-mono-white.svg';
import type { AdminLoginResult } from './booth-contract';

export interface AdminLoginProps {
  readonly isMock: boolean;
  readonly mockPasswordHint?: string;
  readonly showDevNav?: boolean;
  readonly onLogin: (password: string) => Promise<AdminLoginResult>;
}

export function AdminLogin({
  isMock,
  mockPasswordHint,
  showDevNav = false,
  onLogin,
}: AdminLoginProps) {
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!password.trim()) {
      setErrorMessage('Enter the admin password');
      return;
    }

    try {
      setSubmitting(true);
      setErrorMessage(null);
      const result = await onLogin(password);
      if (!result.ok) {
        setErrorMessage(result.message);
      } else {
        setPassword('');
      }
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : 'Unable to sign in');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className={`booth-shell ${showDevNav ? 'booth-shell-with-nav' : ''}`}>
      <div className="jb-spectrum-bar" />
      <header className="booth-topbar">
        <div className="booth-topbar-brand">
          <img src={jetbrainsMonoWhite} alt="JetBrains" className="booth-logo" />
          <span className="booth-divider" aria-hidden="true" />
          <span className="booth-event-meta">Booth Operator Console</span>
        </div>
        {!import.meta.env.PROD && isMock ? (
          <span className="booth-mock-banner">DEV MOCK DATA</span>
        ) : (
          <span className="booth-live-banner">LIVE API</span>
        )}
      </header>

      <div className="booth-content">
        <div className="booth-login-card">
          <h1>Booth Admin Sign In</h1>
          <p className="booth-muted">
            Sign in with the booth operator password to manage events, rounds, and rewards.
          </p>

          {!import.meta.env.PROD && isMock && mockPasswordHint ? (
            <p className="booth-hint">
              Dev mock password: <code>{mockPasswordHint}</code>
            </p>
          ) : null}

          {errorMessage ? (
            <div className="booth-error" role="alert">
              {errorMessage}
            </div>
          ) : null}

          <form className="booth-form" onSubmit={handleSubmit}>
            <label className="booth-field">
              <span>Admin Password</span>
              <input
                type="password"
                className="booth-input"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                autoComplete="current-password"
                disabled={submitting}
              />
            </label>

            <button type="submit" className="booth-btn booth-btn-primary" disabled={submitting}>
              {submitting ? 'Signing in...' : 'Sign In'}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}

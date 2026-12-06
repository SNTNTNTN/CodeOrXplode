import type { ReactNode } from 'react';
import jetbrainsMonoWhite from '../spectator/assets/jetbrains-mono-white.svg';
import './player-shell.css';

export interface PlayerShellProps {
  readonly className?: string;
  readonly headerMeta?: ReactNode;
  readonly children?: ReactNode;
}

export function PlayerShell({ className, headerMeta, children }: PlayerShellProps) {
  return (
    <div className={className ? `player-shell ${className}` : 'player-shell'}>
      <div className="jb-spectrum-bar" />
      <header className="player-header">
        <img src={jetbrainsMonoWhite} alt="JetBrains" className="player-logo" />
        <span className="player-rule-v" aria-hidden="true" />
        <span className="player-title">CodeOrXplode</span>
        {headerMeta ? <div className="player-header-meta">{headerMeta}</div> : null}
      </header>
      <div className="player-column">{children}</div>
    </div>
  );
}

export function TimerText({ text }: { readonly text: string }) {
  const [minutes, seconds] = text.split(':');
  return seconds === undefined ? <>{text}</> : (
    <>
      {minutes}
      <span className="player-timer-colon">:</span>
      {seconds}
    </>
  );
}

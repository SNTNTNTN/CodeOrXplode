import jetbrainsMonoWhite from '../spectator/assets/jetbrains-mono-white.svg';
import './not-found.css';

export function NotFoundPage() {
  return (
    <div className="not-found-shell">
      <div className="jb-spectrum-bar" />
      <header className="not-found-header">
        <img src={jetbrainsMonoWhite} alt="JetBrains" className="not-found-logo" />
        <span className="not-found-rule" aria-hidden="true" />
        <span className="not-found-title">CodeOrXplode</span>
      </header>
      <section className="not-found-body" aria-labelledby="not-found-heading">
        <p className="not-found-code" aria-hidden="true">
          404
        </p>
        <h1 id="not-found-heading" className="not-found-heading">
          Nothing to defuse here
        </h1>
        <p className="not-found-copy">This page does not exist or you do not have access to it.</p>
      </section>
    </div>
  );
}

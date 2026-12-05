import { THEME } from '@codeorxplode/ui';

export const GAME_SCREEN_CSS = `
@keyframes cox-strike-shake { 0%, 100% { transform: translateX(0); } 20%, 60% { transform: translateX(-4px); } 40%, 80% { transform: translateX(4px); } }
@keyframes cox-solved-pulse { 0% { transform: scale(1); } 40% { transform: scale(1.25); color: ${THEME.success}; } 100% { transform: scale(1); } }
@keyframes cox-overlay-in { from { opacity: 0; transform: translateY(12px); } to { opacity: 1; transform: translateY(0); } }
@keyframes cox-timer-warning { 50% { color: ${THEME.danger}; } }
.cox-hud-strikes[data-animate="true"] { animation: cox-strike-shake 360ms ease-in-out; }
.cox-hud-solved[data-animate="true"] { display: inline-block; animation: cox-solved-pulse 480ms ease-out; }
.cox-hud-timer[data-low="true"] { animation: cox-timer-warning 1s steps(1) infinite; }
.cox-module-overlay, .cox-round-result { animation: cox-overlay-in 220ms ease-out; }
@media (prefers-reduced-motion: reduce) {
  .cox-hud-strikes, .cox-hud-solved, .cox-hud-timer, .cox-module-overlay, .cox-round-result { animation: none !important; }
}
`;

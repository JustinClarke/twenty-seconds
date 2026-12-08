import type { ReactNode } from 'react';

/** Signed seconds with a real minus sign. */
export const sgn = (v: number, dp = 2) => `${v > 0 ? '+' : v < 0 ? '−' : ''}${Math.abs(v).toFixed(dp)}`;

/** SVG group that fades/rises in when `on` becomes true (instant under .capture). */
export function Fade({ on, children, dy = 6, delay = 0 }: { on: boolean; children: ReactNode; dy?: number; delay?: number }) {
  return (
    <g className="b-fade" style={{ opacity: on ? 1 : 0, transform: `translateY(${on ? 0 : dy}px)`, transitionDelay: on ? `${delay}ms` : '0ms', pointerEvents: 'none' }}>
      {children}
    </g>
  );
}

/** Spread label y-positions so none are closer than `gap`. Input/ouput keyed by index. */
export function spreadLabels(ys: number[], gap: number): number[] {
  const idx = ys.map((y, i) => [y, i] as const).sort((a, b) => a[0] - b[0]);
  const out = ys.slice();
  let prev = -Infinity;
  for (const [y, i] of idx) { out[i] = Math.max(y, prev + gap); prev = out[i]; }
  return out;
}

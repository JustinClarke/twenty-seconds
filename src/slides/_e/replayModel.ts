/**
 * Pure helpers for the replay slide: race progress, time gaps, snapped car positions.
 * Everything is derived from race.json + track.json (no numbers typed in).
 */
import trackJson from '../../data/track.json';
import raceJson from '../../data/race.json';
import { TRACK, hiResAt, pointAt } from '../../world/model';

const T = trackJson as any;
const R = raceJson as any;

const LS: Record<string, { s: number[]; l: (number | null)[] }> = {};
for (const [code, v] of Object.entries<any>(T.replay.lapStartCum)) LS[code] = { s: v.lapStart, l: v.lapTime };
export const CODES: string[] = R.drivers.map((d: any) => d.code);
export const TOTAL: number = R.meta.laps;

/** race.gapHamVer by lap (positive = HAM behind VER) */
export const GAP: Record<number, number> = {};
(R.gapLaps as number[]).forEach((lap, i) => { if (R.gapHamVer[i] != null) GAP[lap] = R.gapHamVer[i]; });

export const cumAt = (code: string, lap: number): number => R.laps[code].cum[lap - 1];

/** Completed laps (fractional) for one car at race time t. null = not running (retired / lapped out). */
export function progress(code: string, t: number): number | null {
  const L = LS[code]; if (!L) return null;
  const n = L.s.length;
  let lo = 0, hi = n - 1;
  if (t < L.s[0]) return 0;
  while (lo < hi) { const m = (lo + hi + 1) >> 1; if (L.s[m] <= t) lo = m; else hi = m - 1; }
  const lt = L.l[lo];
  if (lt == null || !isFinite(lt)) return null;
  if (t > L.s[lo] + lt) return lo === n - 1 && n === TOTAL ? n : null;
  return lo + (t - L.s[lo]) / lt;
}
/** Race time at which `code` reaches progress x. */
export function reach(code: string, x: number): number {
  const L = LS[code];
  const n = L.s.length;
  const i = Math.max(0, Math.min(Math.floor(x), n - 1));
  return L.s[i] + (x - i) * (L.l[i] ?? 0);
}
/** Seconds `a` is behind `b` at the same point of track (positive = a behind b). */
export function timeGap(a: string, b: string, t: number): number {
  const pa = progress(a, t); if (pa == null) return 0;
  return t - reach(b, pa);
}
/** HAM minus VER, positive = HAM behind. Matches race.gapHamVer at every line crossing. */
export function gapHV(t: number): number {
  const tt = Math.min(t, cumAt('HAM', TOTAL));
  return timeGap('HAM', 'VER', tt);
}
export const lapOf = (p: number) => Math.max(1, Math.min(TOTAL, Math.ceil(p - 1e-6)));

export function compoundAt(code: string, lap: number): { c: string; age: number } {
  const L = R.laps[code];
  const i = Math.min(lap, L.lap.length) - 1;
  return { c: (L.compound[i] ?? 'H') as string, age: (L.tyreLife[i] ?? 0) as number };
}

/* ---------------- track projection ---------------- */
const xs: number[] = T.line.x, ys: number[] = T.line.y, ds: number[] = T.line.d;
const N = xs.length;
/** Project a point onto the centreline polyline; returns fractional distance d (0..1). */
export function project(x: number, y: number): number {
  let best = 1e18, bd = 0;
  for (let i = 0; i < N; i++) {
    const j = (i + 1) % N;
    const ax = xs[i], ay = ys[i], bx = xs[j], by = ys[j];
    const dx = bx - ax, dy = by - ay;
    const len2 = dx * dx + dy * dy || 1;
    let k = ((x - ax) * dx + (y - ay) * dy) / len2; k = k < 0 ? 0 : k > 1 ? 1 : k;
    const px = ax + dx * k - x, py = ay + dy * k - y;
    const dd = px * px + py * py;
    if (dd < best) { best = dd; const d0 = ds[i], d1 = j === 0 ? 1 : ds[j]; bd = d0 + (d1 - d0) * k; }
  }
  return bd;
}

/** side of the pit lane: +1/-1 such that the pit offset moves toward screen-down on the main straight */
const nrm = (d: number) => {
  const a = pointAt(d - 0.002), b = pointAt(d + 0.002);
  const dx = b.x - a.x, dy = b.y - a.y, l = Math.hypot(dx, dy) || 1;
  return { x: -dy / l, y: dx / l };
};
const SIDE = nrm(0.0).y >= 0 ? 1 : -1;
export const PIT_OFFSET = 24; // map units
export const PIT_D0 = TRACK.pitEntryD, PIT_D1 = TRACK.pitExitD;
const pitSpan = (d: number) => (d >= PIT_D0 ? d - PIT_D0 : d + 1 - PIT_D0) / (1 - PIT_D0 + PIT_D1);

/** Pit lane centreline as an SVG path (offset from the track by PIT_OFFSET). */
export function pitLanePath(): string {
  let s = '';
  const n = 40, span = 1 - PIT_D0 + PIT_D1;
  for (let i = 0; i <= n; i++) {
    const d = (PIT_D0 + (span * i) / n) % 1;
    const p = pointAt(d), nn = nrm(d);
    const k = Math.min(1, Math.min(i, n - i) / 4);
    s += `${i ? 'L' : 'M'}${(p.x + nn.x * SIDE * PIT_OFFSET * k).toFixed(1)},${(p.y + nn.y * SIDE * PIT_OFFSET * k).toFixed(1)}`;
  }
  return s;
}

export interface Pos { x: number; y: number; d: number; pit: number }
/** HAM / VER on the map: real 1 Hz positions, snapped to the centreline, drawn in the pit lane while flagged. */
export function hiPos(code: 'HAM' | 'VER', t: number): Pos | null {
  const h = hiResAt(code, t); if (!h) return null;
  const d = project(h.x, h.y);
  const pit = ((hiResAt(code, t - 1.5)?.pit ? 1 : 0) + (hiResAt(code, t - 0.5)?.pit ? 1 : 0) + (hiResAt(code, t + 0.5)?.pit ? 1 : 0) + (hiResAt(code, t + 1.5)?.pit ? 1 : 0)) / 4;
  const p = pointAt(d), nn = nrm(d);
  const k = h.pit || pit > 0 ? Math.max(pit, h.pit ? 1 : 0) : 0;
  return { x: p.x + nn.x * SIDE * PIT_OFFSET * k, y: p.y + nn.y * SIDE * PIT_OFFSET * k, d, pit: k };
}
export { pitSpan };

/** Moment (race s) HAM first leads VER on the road during lap 67, by the same time-gap the tower uses. */
export function findPassTime(): number {
  const a = cumAt('HAM', 66), b = cumAt('HAM', 67);
  for (let t = a; t <= b; t += 0.25) if (gapHV(t) < 0) return t;
  return a;
}

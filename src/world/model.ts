/**
 * Track + car-position model shared by the World background, TrackMap, and any slide
 * that needs to put cars on the Hungaroring. Pure functions over src/data/track.json + race.json.
 */
import trackJson from '../data/track.json';
import raceJson from '../data/race.json';

const T = trackJson as any;
const R = raceJson as any;

const xs: number[] = T.line.x, ys: number[] = T.line.y, ds: number[] = T.line.d;
const N = xs.length;

const pad = 40;
const W = T.transform.width as number, H = T.transform.height as number;

function pathFrom(i0: number, i1: number) {
  let s = `M${xs[i0].toFixed(1)},${ys[i0].toFixed(1)}`;
  for (let i = i0 + 1; i <= i1; i++) s += `L${xs[i % N].toFixed(1)},${ys[i % N].toFixed(1)}`;
  return s;
}

/** Point on the centreline at fractional distance d (0..1, wraps). */
export function pointAt(d: number): { x: number; y: number } {
  d = ((d % 1) + 1) % 1;
  // ds is monotone 0..~1; binary search
  let lo = 0, hi = N - 1;
  while (hi - lo > 1) { const m = (lo + hi) >> 1; if (ds[m] <= d) lo = m; else hi = m; }
  const d0 = ds[lo], d1 = hi === lo ? 1 : ds[hi];
  const k = d1 > d0 ? (d - d0) / (d1 - d0) : 0;
  return { x: xs[lo] + (xs[hi] - xs[lo]) * k, y: ys[lo] + (ys[hi] - ys[lo]) * k };
}

const idxAt = (d: number) => { let i = 0; while (i < N - 1 && ds[i] < d) i++; return i; };

export const TRACK = {
  vb: `${-pad} ${-pad} ${W + pad * 2} ${H + pad * 2}`,
  width: W, height: H,
  d: pathFrom(0, N - 1) + 'Z',
  lengthM: T.lengthM as number,
  drs: (T.drs as { fromD: number; toD: number }[]),
  pitEntryD: T.pitEntryD as number, pitExitD: T.pitExitD as number,
  corners: (T.corners as any[]).map((c) => ({
    label: `${c.n}${c.letter ?? ''}`, n: c.n as number, x: c.x as number, y: c.y as number, d: c.d as number,
    lx: c.x + (c.lx ?? 0) * 44, ly: c.y + (c.ly ?? 0) * 44,
  })),
  /** SVG path along the centreline between two fractional distances */
  segment(fromD: number, toD: number) {
    // zones may wrap past the line (toD > 1 or toD < fromD)
    const wrap = toD > 1 || toD < fromD;
    const a = idxAt(fromD), b = idxAt(wrap ? (toD > 1 ? toD - 1 : toD) : toD);
    return wrap ? pathFrom(a, N - 1) + ' ' + pathFrom(0, b) : pathFrom(a, b);
  },
  pointAt,
};

/* ---------------- cars ---------------- */
export interface CarPos { code: string; x: number; y: number; color: string; d: number }

const DRIVERS: { code: string; teamColor: string; finish: number }[] = R.drivers;
const COLOR: Record<string, string> = Object.fromEntries(DRIVERS.map((d) => [d.code, d.teamColor]));
COLOR.VER = '#3a5bff'; // lifted for contrast on black (matches --rbr)
const LAPSTART: Record<string, { lapStart: number[]; lapTime: number[] }> = T.replay.lapStartCum;
const leaderCum: number[] = R.leaderCum;

/** Race time (s) when the leader completed `lap` (1-based). Lap 0 = start. */
export function timeAtLapEnd(lap: number): number {
  if (lap <= 0) return 0;
  return leaderCum[Math.min(lap, leaderCum.length) - 1];
}

/** Fractional track distance for one driver at race time t, or null if retired / not started. */
export function driverDistanceAt(code: string, t: number): { lap: number; d: number } | null {
  const L = LAPSTART[code];
  if (!L) return null;
  const n = L.lapStart.length;
  for (let i = n - 1; i >= 0; i--) {
    const s = L.lapStart[i], lt = L.lapTime[i];
    if (t >= s) {
      if (lt == null || !isFinite(lt)) return null;
      if (t > s + lt) return i === n - 1 ? (DRIVERS.find((d) => d.code === code)?.finish ? { lap: n, d: 0 } : null) : null;
      return { lap: i + 1, d: (t - s) / lt };
    }
  }
  return { lap: 0, d: 0 };
}

/** All cars at race time t (lap-fraction interpolation; good to ~a car length on a clean lap). */
export function carPositionsAt(t: number): CarPos[] {
  const out: CarPos[] = [];
  for (const { code } of DRIVERS) {
    const r = driverDistanceAt(code, t);
    if (!r) continue;
    const p = pointAt(r.d);
    out.push({ code, x: p.x, y: p.y, color: COLOR[code] ?? '#888', d: r.d });
  }
  return out;
}

/** High-fidelity HAM/VER positions (1 Hz, real pos_data) for t in [hiRes.t0, hiRes.t1]. */
const HI = T.replay.hiRes as { t: number[]; HAM: { x: number[]; y: number[]; pit: number[] }; VER: { x: number[]; y: number[]; pit: number[] } };
export const HIRES = { t0: HI.t[0], t1: HI.t[HI.t.length - 1] };
export function hiResAt(code: 'HAM' | 'VER', t: number): { x: number; y: number; pit: boolean } | null {
  const i0 = Math.floor(t - HI.t[0]);
  if (i0 < 0 || i0 >= HI.t.length - 1) return null;
  const k = t - HI.t[0] - i0, s = HI[code];
  return { x: s.x[i0] + (s.x[i0 + 1] - s.x[i0]) * k, y: s.y[i0] + (s.y[i0 + 1] - s.y[i0]) * k, pit: !!s.pit[i0] };
}
export const TEAM_COLOR_OF = COLOR;

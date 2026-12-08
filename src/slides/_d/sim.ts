import { STRATEGY, RACE } from '../../data/types';

const P = STRATEGY.simParams;
const A47 = STRATEGY.atLap47;

/** Everything the two vote slides and the simulator read, straight from the data files. */
export const SIM = {
  gap0: A47.hamVer.gapS,                                   // HAM behind VER at the end of lap 47
  loss: P.pitLossHamMeasuredS ?? P.pitLossModelS,          // HAM's measured stop loss
  lossModel: P.pitLossModelS,
  lossField: RACE.meta.pitLossMeasuredMedianS,
  inShare: P.pitLossInLapShare,                            // share of the loss that lands on the in-lap
  thresh: P.overtaking.passThresholdGapS,                  // ASSUMPTION: within this gap = "through"
  lapsLeft: A47.lapsRemaining,
  modelRate: P.freshMediumOffset.modelComponentsMeanS ?? 0.366, // dbt tyre component, s/lap
  fadeSlope: P.freshMediumOffset.observedSlopePerLapS ?? 0.089, // growth of the advantage per lap (observed)
  startLap: 47,
  lastLap: 47 + A47.lapsRemaining,
  p3: A47.hamToP3,
};

export interface SimPoint { lap: number; gap: number }

/**
 * Gap HAM -> VER (positive = HAM behind) at the end of each lap 47..70 if HAM pits at the end of `pitAfter`
 * (default lap 47 = in-lap 48) and then gains `rate` s/lap on VER's old hards.
 * `fade`: the advantage grows by fadeSlope per lap (VER's tyres age), centred on the middle of the run.
 */
export function project(rate: number, fade = false, pitAfter = 47): SimPoint[] {
  const out: SimPoint[] = [];
  let g = SIM.gap0;
  const first = pitAfter + 2;
  const mid = (first + SIM.lastLap) / 2;
  for (let lap = SIM.startLap; lap <= SIM.lastLap; lap++) {
    if (lap === SIM.startLap) { out.push({ lap, gap: g }); continue; }
    if (lap === pitAfter + 1) g += SIM.loss * SIM.inShare;
    else if (lap === pitAfter + 2) g += SIM.loss * (1 - SIM.inShare);
    else if (lap > pitAfter + 2) g -= Math.max(0, fade ? rate + SIM.fadeSlope * (lap - mid) : rate);
    out.push({ lap, gap: g });
  }
  return out;
}

/** First lap whose end-of-lap gap is within the pass threshold; null = never. */
export function catchLap(pts: SimPoint[]): number | null {
  const hit = pts.find((p) => p.lap > 49 && p.gap <= SIM.thresh);
  return hit ? hit.lap : null;
}

/** Smallest advantage (s/lap) whose projection is within the pass threshold by the flag. Bisection (works with fade too). */
export function breakEven(fade = false): number {
  let lo = 0, hi = 4;
  for (let i = 0; i < 50; i++) {
    const mid = (lo + hi) / 2;
    if (catchLap(project(mid, fade)) !== null) hi = mid; else lo = mid;
  }
  return hi;
}

/** Closed form for the flat case: (gap0 + loss - threshold) / laps of racing left after the out-lap. */
export const BREAK_EVEN_FLAT = (SIM.gap0 + SIM.loss - SIM.thresh) / (SIM.lastLap - 49);

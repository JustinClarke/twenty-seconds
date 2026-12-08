import { RACE, STRATEGY } from '../../data/types';

/** Local wall-clock time at the end of lap `lap` (leader), from lights-out + leaderCum. */
export function localClockAtLapEnd(lap: number): string {
  const [h, m, s] = RACE.meta.lightsOutLocal.split(':').map(Number);
  const t = h * 3600 + m * 60 + s + Math.round(RACE.leaderCum[lap - 1] as number);
  const p = (n: number) => String(n).padStart(2, '0');
  return `${p(Math.floor(t / 3600) % 24)}:${p(Math.floor(t / 60) % 60)}:${p(t % 60)}`;
}

export const TEAM_OF: Record<string, string> = Object.fromEntries(RACE.drivers.map((d) => [d.code, d.teamColor]));
export const NAME_OF: Record<string, string> = Object.fromEntries(RACE.drivers.map((d) => [d.code, d.last]));

/** Net cost of HAM's stop, seen as the gap to VER at the end of his out-lap, and what it takes to win it back. */
export function breakEven() {
  const outLap = RACE.pits.filter((p) => p.code === 'HAM').map((p) => p.lap).sort((a, b) => b - a)[0] + 1; // 49
  const gapAfter = RACE.gapHamVer[outLap - 1] as number; // 19.231
  const lapsToCatch = RACE.meta.laps - outLap; // 21
  return { outLap, gapAfter, lapsToCatch, perLap: gapAfter / lapsToCatch, lapsRemaining: STRATEGY.atLap47.lapsRemaining };
}

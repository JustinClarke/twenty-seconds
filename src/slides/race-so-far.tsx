import { useMemo } from 'react';
import * as d3 from 'd3';
import type { SlideDef, SlideProps } from '../deck/types';
import { SlideFrame, Kicker, Radio } from '../ui/Chrome';
import { Panel } from '../ui/Panel';
import { TimingTower, usePlayhead, DRIVER_COLOR, type TowerRow } from '../ui/atoms';
import { RACE } from '../data/types';
import { TEAM_OF } from './_a/shared';
import './race-so-far.css';

const LAP = 47;
const gap = (RACE.gapHamVer as (number | null)[]).slice(0, LAP);
const ev = RACE.events.filter((e) => e.lap <= LAP);
const verPit = ev.find((e) => e.kind === 'pit' && e.code === 'VER')!;
const hamPit = ev.find((e) => e.kind === 'pit' && e.code === 'HAM')!;
const verBack = ev.find((e) => e.kind === 'lead' && e.code === 'VER' && e.lap > verPit.lap)!; // VER back in front at the line
const close1 = ev.find((e) => e.kind === 'close')!;
const closest = ev.find((e) => e.kind === 'closest')!;
const STUCK_LAPS = LAP - verBack.lap; // laps run behind VER since he took the lead back
// the pit-stop window distorts the gap (HAM led while VER stopped, then HAM stopped): mask it
const MASK_FROM = verPit.lap, MASK_TO = verBack.lap + 1; // laps 25..32 off-scale
const isMasked = (l: number) => l >= MASK_FROM && l <= MASK_TO - 1;
const closestGap = gap[closest.lap - 1] as number;
const YMAX = 3;
const MAX_AFTER = Math.max(...gap.slice(close1.lap - 1).map((v) => v as number)); // worst gap since he got close

const W = 1220, H = 600, M = { l: 78, r: 34, t: 88, b: 64 };
const x = d3.scaleLinear([1, LAP], [M.l, W - M.r]);
const y = d3.scaleLinear([0, YMAX], [M.t, H - M.b]);

/** gap value at a fractional lap (null inside the masked window) */
function gapAt(L: number): number | null {
  const a = Math.floor(L), b = Math.min(LAP, a + 1);
  if (isMasked(a) || isMasked(b)) return null;
  const ga = gap[a - 1], gb = gap[b - 1];
  if (ga == null || gb == null) return null;
  return ga + (gb - ga) * (L - a);
}

function segments(L: number) {
  const segs: { lap: number; g: number }[][] = [];
  let cur: { lap: number; g: number }[] = [];
  const push = (lap: number, g: number) => cur.push({ lap, g });
  for (let l = 1; l <= Math.min(LAP, Math.floor(L)); l++) {
    if (isMasked(l)) { if (cur.length) { segs.push(cur); cur = []; } continue; }
    push(l, gap[l - 1] as number);
  }
  const fl = Math.floor(L);
  if (fl < LAP && !isMasked(fl) && !isMasked(fl + 1) && L > fl) { const g = gapAt(L); if (g != null) push(L, g); }
  if (cur.length) segs.push(cur);
  return segs;
}

function towerAt(lap: number): TowerRow[] {
  const rows: { code: string; pos: number; r: TowerRow }[] = [];
  const lc = RACE.leaderCum[lap - 1] as number;
  for (const [code, L] of Object.entries(RACE.laps)) {
    const i = lap - 1;
    const pos = L.pos[i];
    if (pos == null || pos > 5) continue;
    rows.push({
      code, pos,
      r: {
        code, color: code === 'VER' ? 'var(--rbr)' : DRIVER_COLOR[code] ?? TEAM_OF[code] ?? '#888',
        gap: pos === 1 ? 'LEADER' : `+${(L.cum[i] - lc).toFixed(3)}`,
        compound: L.compound[i] ?? undefined, age: L.tyreLife[i] ?? undefined,
        status: L.pitIn[i] ? 'PIT' : null,
        highlight: code === 'HAM' ? 'us' : code === 'VER' ? 'them' : null,
      },
    });
  }
  return rows.sort((a, b) => a.pos - b.pos).map((r) => r.r);
}

function Flag({ lap, g, label, on, dy = 0, anchor = 'start', color = 'var(--text)', sub }: {
  lap: number; g: number; label: string; sub?: string; on: boolean; dy?: number; anchor?: 'start' | 'end'; color?: string;
}) {
  const px = x(lap), py = y(g), top = 22 + dy;
  const tx = anchor === 'start' ? px + 10 : px - 10;
  return (
    <g className="rsf__pop" style={{ opacity: on ? 1 : 0 }}>
      <line x1={px} x2={px} y1={top + 8} y2={py - 8} stroke={color} strokeWidth={1.5} strokeDasharray="3 4" opacity={0.8} />
      <circle cx={px} cy={py} r={9} fill="none" stroke={color} strokeWidth={2.5} />
      <text x={tx} y={top + 6} textAnchor={anchor} fontSize={22} fontWeight={700} style={{ fill: color }}>{label}</text>
      {sub && <text x={tx} y={top + 28} textAnchor={anchor} fontSize={16} style={{ fill: 'var(--text-2)' }}>{sub}</text>}
    </g>
  );
}

function RaceSoFar({ step }: SlideProps) {
  const p = usePlayhead(step >= 1, 9000);
  const curLap = 1 + p * (LAP - 1);
  const lapInt = Math.max(1, Math.min(LAP, Math.floor(curLap + 1e-6)));
  const segs = useMemo(() => segments(curLap), [curLap]);
  const line = d3.line<{ lap: number; g: number }>().x((d) => x(d.lap)).y((d) => y(d.g));
  const area = d3.area<{ lap: number; g: number }>().x((d) => x(d.lap)).y0(y(0)).y1((d) => y(d.g));
  const rows = useMemo(() => towerAt(lapInt), [lapInt]);
  const reached = (l: number) => curLap >= l - 0.01;
  const g = gapAt(lapInt);
  const done = p >= 1;
  const tipSeg = segs[segs.length - 1];
  const tip = tipSeg?.[tipSeg.length - 1];

  return (
    <SlideFrame
      kicker={<Kicker n="01" chapter="The call" role="Chief strategist" />}
      title={<>{STUCK_LAPS} laps behind Verstappen — <em>and no way past</em></>}
      radio={<Radio>Close enough to attack, never close enough to pass: {STUCK_LAPS} laps of staying out have not changed the picture.</Radio>}
      source="Source: race.gapHamVer (HAM minus VER race time at the line) · race.events · race.laps (position, tyre, age). Gaps inside the pit-stop window are hidden: they swing by up to 19 s."
    >
      <Panel variant="timing" label="Gap to Verstappen, lap by lap" meta={`laps 1–${LAP} · seconds behind VER at the line`}
        powerbi={{ page: 'Race Replay & Review', visual: 'Gap HAM to VER by lap' }} style={{ flex: 1 }}>
        <div className="rsf__chart">
          <svg className="chart" viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="xMidYMid meet">
            {/* grid + axes */}
            <g className="grid">{[0, 1, 2, 3].map((v) => <line key={v} x1={M.l} x2={W - M.r} y1={y(v)} y2={y(v)} />)}</g>
            {[1, 2, 3].map((v) => <text key={v} x={M.l - 12} y={y(v) + 5} textAnchor="end">{v} s</text>)}
            <text x={M.l - 12} y={y(0) + 5} textAnchor="end">0</text>
            {[1, 5, 10, 15, 20, 25, 30, 35, 40, 45, 47].map((l) => <text key={l} x={x(l)} y={H - M.b + 28} textAnchor="middle">{l}</text>)}
            <text x={W - M.r} y={H - 8} textAnchor="end">lap</text>
            <text x={M.l - 12} y={M.t - 22} textAnchor="end" style={{ fill: 'var(--rbr)' }}>VER</text>
            {/* the 1 s line */}
            <line x1={M.l} x2={W - M.r} y1={y(1)} y2={y(1)} stroke="var(--amber)" strokeWidth={1.5} strokeDasharray="6 6" opacity={0.7} />
            <text x={M.l + 8} y={y(1) - 9} style={{ fill: 'var(--amber)' }}>1 s: close enough to use DRS (a speed-boost flap)</text>
            {/* VER reference */}
            <line x1={M.l} x2={W - M.r} y1={y(0)} y2={y(0)} stroke="var(--rbr)" strokeWidth={3} />

            {/* pit-stop window mask */}
            <g>
              <rect x={x(MASK_FROM)} y={y(0) + 2} width={x(MASK_TO) - x(MASK_FROM)} height={y(YMAX) - y(0) - 2} fill="url(#rsf-hatch)" opacity={0.9} />
              <defs>
                <pattern id="rsf-hatch" width={10} height={10} patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
                  <rect width={10} height={10} fill="rgba(255,255,255,0.03)" /><line x1={0} y1={0} x2={0} y2={10} stroke="rgba(255,255,255,0.12)" strokeWidth={3} />
                </pattern>
              </defs>
              <text x={(x(MASK_FROM) + x(MASK_TO)) / 2} y={y(1.2)} textAnchor="middle" fontSize={17} style={{ fill: 'var(--text-2)' }}>pit stops:</text>
              <text x={(x(MASK_FROM) + x(MASK_TO)) / 2} y={y(1.2) + 24} textAnchor="middle" fontSize={17} style={{ fill: 'var(--text-2)' }}>gap off-scale</text>
              <g className="rsf__pop" style={{ opacity: reached(verPit.lap) ? 1 : 0 }}>
                <text x={x(verPit.lap) + 8} y={y(2.0)} fontSize={17} fontWeight={700} style={{ fill: 'var(--rbr)' }}>VER pits</text>
                <text x={x(verPit.lap) + 8} y={y(2.0) + 20} fontSize={15}>lap {verPit.lap}</text>
                <line x1={x(verPit.lap)} x2={x(verPit.lap)} y1={y(0)} y2={y(YMAX)} stroke="var(--rbr)" strokeWidth={2} />
              </g>
              <g className="rsf__pop" style={{ opacity: reached(hamPit.lap) ? 1 : 0 }}>
                <text x={x(hamPit.lap) - 8} y={y(2.6)} textAnchor="end" fontSize={17} fontWeight={700} style={{ fill: 'var(--merc)' }}>HAM pits</text>
                <text x={x(hamPit.lap) - 8} y={y(2.6) + 20} textAnchor="end" fontSize={15}>lap {hamPit.lap}</text>
                <line x1={x(hamPit.lap)} x2={x(hamPit.lap)} y1={y(0)} y2={y(YMAX)} stroke="var(--merc)" strokeWidth={2} />
              </g>
            </g>

            {/* step 2: the stuck window */}
            <g className="rsf__pop" style={{ opacity: step >= 2 ? 1 : 0 }}>
              <rect x={x(verBack.lap + 0.5)} y={M.t - 4} width={x(LAP + 0.35) - x(verBack.lap + 0.5)} height={y(YMAX) - M.t + 4} fill="rgba(255,184,28,0.09)" stroke="var(--amber)" strokeWidth={1.5} strokeDasharray="6 5" rx={6} />
              <text x={x(verBack.lap + 0.5) + 78} y={y(2.8)} fontSize={21} fontWeight={700} style={{ fill: 'var(--amber)' }}>STUCK · {STUCK_LAPS} laps · 0 passes</text>
            </g>

            {/* area + line */}
            {segs.map((s, i) => <path key={'a' + i} d={area(s) ?? ''} fill="rgba(0,210,190,0.16)" />)}
            {segs.map((s, i) => <path key={'l' + i} d={line(s) ?? ''} fill="none" stroke="var(--merc)" strokeWidth={4} strokeLinejoin="round" strokeLinecap="round" />)}
            {tip && !done && <circle cx={x(tip.lap)} cy={y(tip.g)} r={7} fill="var(--merc)" stroke="#fff" strokeWidth={2} />}

            {/* annotations at the real events */}
            <Flag lap={close1.lap} g={gap[close1.lap - 1] as number} on={reached(close1.lap)} anchor="end" dy={0}
              label={`Inside 1 s from lap ${close1.lap}`} color="var(--text)" />
            <Flag lap={closest.lap} g={closestGap} on={reached(closest.lap)} dy={0}
              label={`Closest: ${closestGap.toFixed(2)} s`} sub={`end of lap ${closest.lap}, no pass`} color="var(--green)" />
            <g className="rsf__pop" style={{ opacity: done ? 1 : 0 }}>
              <circle cx={x(LAP)} cy={y(gap[LAP - 1] as number)} r={9} fill="var(--merc)" stroke="#fff" strokeWidth={2.5} />
              <text x={x(LAP) - 4} y={y(gap[LAP - 1] as number) - 24} textAnchor="end" fontSize={26} fontWeight={700} style={{ fill: 'var(--text)' }}>lap {LAP}: {(gap[LAP - 1] as number).toFixed(1)} s</text>
            </g>
          </svg>
          <div className="rsf__hint" style={{ opacity: step >= 1 ? 0 : 1 }}>▶ CLICK TO REPLAY LAPS 1–{LAP}</div>
        </div>
      </Panel>

      <div className="rsf__side">
        <div>
          <TimingTower rows={rows} lap={lapInt} total={RACE.meta.laps} width={470} rowH={56} title="Lap" />
          <div className="label" style={{ marginTop: 10, fontSize: 14 }}>gap to leader · tyre · age in laps</div>
        </div>
        <Panel variant="timing" label="HAM behind VER" style={{ padding: '18px 24px' }} bodyStyle={{ flex: 'none' }}>
          <div className="rsf__stat">
            <span className="l">at the line,<br />lap {lapInt}</span>
            <span className="v" style={{ color: g == null ? 'var(--dim)' : g <= 1.05 ? 'var(--green)' : 'var(--text)' }}>
              {g == null ? '—' : <>{g.toFixed(2)}<small>s</small></>}
            </span>
          </div>
        </Panel>
        <p className="rsf__note" style={{ opacity: step >= 2 ? 1 : 0 }}>
          Since lap {close1.lap}: <b>never more than {MAX_AFTER.toFixed(1)} s behind</b>, and still no pass.
        </p>
      </div>
    </SlideFrame>
  );
}

export const slide: SlideDef = {
  id: 'race-so-far', title: 'Laps 1–47 in forty seconds', chapter: 'The call', steps: 2, scene: 'pitwall', lap: 47,
  notes: `SPEAKER: Justin
CLICK 0, the setup [~8s]
This is the race so far, as the pit wall saw it. The line is how far Hamilton is behind Verstappen at the end of every lap; lower means further behind. Click to play it.

CLICK 1, play laps 1 to 47 [~17s]
Talk over the replay. Both drivers stop and the gap swings; the hatched block is the pit stops, so we hide it. When it ends Hamilton is on new hards and right behind: inside one second from lap 34, 0.35 s at the closest on lap 38. That is DRS range, where a car normally gets past. He did not. Key number: 1.0 s at lap 47.

CLICK 2, stuck [~10s]
Fifteen laps behind the same car, no pass. His car is faster by only about 0.14 s a lap, and Hungary punishes anyone following closely. That is the problem to solve. Next slide: the vote.`,
  Component: RaceSoFar,
};

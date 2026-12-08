import * as d3 from 'd3';
import type { SlideDef, SlideProps } from '../deck/types';
import { SlideFrame, Kicker, Radio, Reveal } from '../ui/Chrome';
import { Panel } from '../ui/Panel';
import { RACE, TRAFFIC, TRACK } from '../data/types';
import './dirty-air.css';

const L0 = 33, L1 = 47;
const laps = d3.range(L0, L1 + 1);
const gap = laps.map((l) => RACE.gapHamVer[RACE.gapLaps.indexOf(l)] as number);
const air = TRAFFIC.hamDirtyAir.HAM;
const dirty = laps.map((l) => (air.dirtyAirShare[air.lap.indexOf(l)] ?? 0) > 0);
const FOLLOW = 1.1; // "about a second"
const nWithin = gap.filter((g) => g <= FOLLOW).length;
const closest = d3.least(laps.map((l, i) => ({ l, g: gap[i] })), (a, b) => a.g - b.g)!;
const S = TRAFFIC.summary;
const tele = TRAFFIC.teleCompare.followingHards;
const dist = (d: number) => d * TRACK.lengthM;

const CODE = {
  lang: 'sql' as const,
  caption: 'transform/models/intermediate/int_dirty_air_tax_component.sql: the dirty-air tax is a declared constant, not a measurement',
  text: `--   dirty_air_tax_s = CLAMP(θ_air × dirty_air_share_lag1, 0, 5.0)
--
-- θ_air is the DECLARED var('theta_air_label_value'),
-- 0.331 s/lap, applied as-is. It is no longer fitted in this model.
--   0.3313 [0.293, 0.370], n = 138,679 (singleton stints drop out).

LAG(a.dirty_air_share_lap, 1, 0.0) OVER (
    PARTITION BY g.stint_id
    ORDER BY g.lap_in_stint
) AS dirty_air_share_lag1`,
};

/* ---------------- chart 1: following band ---------------- */
function Band({ step }: { step: number }) {
  const W = 740, H = 410, m = { l: 66, r: 24, t: 40, b: 86 };
  const x = d3.scaleLinear([L0, L1], [m.l + 10, W - m.r - 10]);
  const y = d3.scaleLinear([0, 3], [H - m.b, m.t]);
  const path = d3.line<number>().x((_, i) => x(laps[i])).y((g) => y(g)).curve(d3.curveMonotoneX)(gap)!;
  return (
    <svg viewBox={`0 0 ${W} ${H}`} width="100%" height="100%" className="chart">
      <rect x={m.l} width={W - m.l - m.r} y={y(FOLLOW)} height={y(0) - y(FOLLOW)} fill="var(--green)" opacity={0.13} />
      <text x={W - m.r - 8} y={y(0) - 12} textAnchor="end" style={{ fill: 'var(--green)', fontSize: 16, fontWeight: 700 }}>DRS window: within ~1 s</text>
      {[0, 1, 2, 3].map((t) => (
        <g key={t}><line x1={m.l} x2={W - m.r} y1={y(t)} y2={y(t)} stroke="rgba(255,255,255,0.07)" />
          <text x={m.l - 12} y={y(t) + 5} textAnchor="end" style={{ fontSize: 15 }}>{t}.0</text></g>
      ))}
      <text x={m.l - 56} y={14} style={{ fontSize: 15 }}>seconds behind VER</text>
      {laps.filter((l) => (l - L0) % 2 === 0).map((l) => <text key={l} x={x(l)} y={H - m.b + 26} textAnchor="middle" style={{ fontSize: 15 }}>{l}</text>)}
      <text x={(m.l + W - m.r) / 2} y={H - 30} textAnchor="middle" style={{ fontSize: 15 }}>lap · gap measured at the finish line</text>
      <text x={(m.l + W - m.r) / 2} y={H - 8} textAnchor="middle" style={{ fontSize: 15, fill: 'var(--dim)' }}>filled dot = model flags HAM in dirty air</text>
      <path d={path} fill="none" stroke="var(--merc)" strokeWidth={4} />
      {laps.map((l, i) => (
        <circle key={l} cx={x(l)} cy={y(gap[i])} r={7} fill={dirty[i] ? 'var(--merc)' : 'var(--ink-1)'} stroke="var(--merc)" strokeWidth={3} />
      ))}
      <g style={{ opacity: step >= 0 ? 1 : 0 }}>
        <line x1={x(closest.l)} x2={x(closest.l)} y1={y(closest.g) - 12} y2={y(2.5)} stroke="var(--amber)" strokeWidth={2} />
        <text x={x(closest.l) - 8} y={y(2.5) - 8} textAnchor="middle" style={{ fill: 'var(--amber)', fontSize: 16, fontWeight: 700 }}>closest: {closest.g.toFixed(2)} s (lap {closest.l})</text>
        <text x={x(L1)} y={y(gap[gap.length - 1]) + 34} textAnchor="end" style={{ fill: 'var(--text)', fontSize: 16, fontWeight: 700 }}>{gap[gap.length - 1].toFixed(2)} s · no pass</text>
        <text x={x(L0) + 4} y={y(gap[0]) - 14} style={{ fontSize: 15, fill: 'var(--text-2)' }}>{gap[0].toFixed(1)} s</text>
      </g>
    </svg>
  );
}

/* ---------------- chart 2: speed traces + corner deltas ---------------- */
function Telemetry({ step }: { step: number }) {
  const W = 880, m = { l: 66, r: 12 }, H1 = 300, H2 = 120, top = 50;
  const x = d3.scaleLinear([0, TRACK.lengthM], [m.l, W - m.r]);
  const y = d3.scaleLinear([60, 330], [top + H1, top]);
  const ln = (k: 'HAM' | 'VER') => d3.line<number>().x((_, i) => x(dist(tele.d[i]))).y((v) => y(v)).curve(d3.curveBasis)(tele[k].speed)!;
  // HAM DRS open segments
  const seg: [number, number][] = []; let s: number | null = null;
  tele.HAM.drs.forEach((v, i) => { const on = v >= 10; if (on && s == null) s = i; if ((!on || i === tele.d.length - 1) && s != null) { seg.push([tele.d[s], tele.d[i]]); s = null; } });
  const dY0 = top + H1 + 40, dH = H2;
  const cd = TRAFFIC.teleCompare.followingHards.cornerDeltas;
  const dvals = TRACK.corners.map((c) => ({ c, v: cd.find((q) => q.corner === `${c.n}${c.letter}`)?.vMinDeltaKph ?? null }));
  const worst = [...dvals].filter((q) => q.v != null).sort((a, b) => a.v! - b.v!).slice(0, 3);
  const yd = d3.scaleLinear([-22, 2], [dY0 + dH, dY0]);
  const stag = new Map<string, boolean>(); TRACK.corners.forEach((c, i) => { const prev = TRACK.corners[i - 1]; stag.set(c.n + c.letter, !!prev && x(dist(c.d)) - x(dist(prev.d)) < 30 && !stag.get(prev.n + prev.letter)); });
  return (
    <svg viewBox={`0 0 ${W} ${dY0 + dH + 52}`} width="100%" height="100%" className="chart">
      {[100, 200, 300].map((t) => (<g key={t}><line x1={m.l} x2={W - m.r} y1={y(t)} y2={y(t)} stroke="rgba(255,255,255,0.07)" />
        <text x={m.l - 10} y={y(t) + 5} textAnchor="end" style={{ fontSize: 15 }}>{t}</text></g>))}
      <text x={m.l - 56} y={top - 14} style={{ fontSize: 15 }}>speed, km/h</text>
      {/* DRS open */}
      {seg.map(([a, b], i) => <rect key={i} x={x(dist(a))} width={x(dist(b)) - x(dist(a))} y={top + H1 - 8} height={8} fill="var(--green)" rx={2} />)}
      <text x={x(dist(seg[seg.length - 1]?.[0] ?? 0.2)) + 6} y={top + H1 - 16} style={{ fill: 'var(--green)', fontSize: 15, fontWeight: 700 }}>HAM DRS open</text>
      {/* corner labels */}
      {TRACK.corners.map((c) => (
        <g key={c.n + c.letter}><line x1={x(dist(c.d))} x2={x(dist(c.d))} y1={top - 6} y2={dY0 + dH} stroke="rgba(255,255,255,0.05)" />
          <text x={x(dist(c.d))} y={top - 14 - (stag.get(c.n + c.letter) ? 18 : 0)} textAnchor="middle" style={{ fontSize: 15, fill: 'var(--text-2)' }}>{c.n}{c.letter}</text></g>
      ))}
      <path d={ln('VER')} fill="none" stroke="var(--rbr)" strokeWidth={3.5} />
      <path d={ln('HAM')} fill="none" stroke="var(--merc)" strokeWidth={3.5} />
      <text x={W - m.r} y={dY0 - 10} textAnchor="end" style={{ fontSize: 16, fontWeight: 700 }}><tspan fill="var(--rbr)">VER {tele.lapTime.VER.toFixed(2)} s</tspan><tspan fill="var(--text-2)"> · </tspan><tspan fill="var(--merc)">HAM {tele.lapTime.HAM.toFixed(2)} s</tspan></text>
      {/* corner delta strip */}
      <text x={m.l - 56} y={dY0 - 10} style={{ fontSize: 15 }}>HAM minus VER, corner min speed (km/h)</text>
      <line x1={m.l} x2={W - m.r} y1={yd(0)} y2={yd(0)} stroke="var(--line-2)" />
      <g style={{ opacity: step >= 1 ? 1 : 0, transition: 'opacity .6s' }}>
        {dvals.map(({ c, v }) => v == null ? null : (
          <rect key={c.n + c.letter} x={x(dist(c.d)) - 6} width={12} y={yd(0)} height={Math.max(2, yd(v) - yd(0))} fill="var(--red)" opacity={0.85} rx={2} />
        ))}
        {worst.map(({ c, v }) => (
          <text key={c.n + c.letter} x={x(dist(c.d))} y={yd(v!) + 22} textAnchor="middle" style={{ fill: 'var(--red)', fontSize: 16, fontWeight: 700 }}>{v}</text>
        ))}
      </g>
      {[0, 1000, 2000, 3000, 4000].map((t) => <text key={t} x={x(t)} y={dY0 + dH + 28} textAnchor="middle" style={{ fontSize: 15 }}>{t}</text>)}
      <text x={W - m.r} y={dY0 + dH + 48} textAnchor="end" style={{ fontSize: 15 }}>distance round the lap, metres (start/finish = 0)</text>
    </svg>
  );
}

function DirtyAir({ step }: SlideProps) {
  return (
    <SlideFrame
      kicker={<Kicker n="05" chapter="Know your circuit" role="Trackside analyst" />}
      title={<>Fifteen laps in his wake, and <em>not one pass</em></>}
      subtitle={<><b style={{ color: 'var(--text)' }}>Dirty air</b>: turbulent air behind a car robs the follower of grip.</>}
      radio={<Radio who="Trackside analyst">Following costs HAM corner speed on every bend, so on equal tyres he cannot get close enough to pass.</Radio>}
      source="race.gapHamVer, traffic.hamDirtyAir (int_lap_air_state), traffic.teleCompare.followingHards (lap 39, bronze telemetry + int_corner_metrics). Tax figures are modelled."
    >
      <div className="dirty-air__left">
        <Panel variant="timing" label="HAM's gap to VER" meta="laps 33–47" style={{ flex: 1 }}
          powerbi={{ page: 'Circuit & Traffic', visual: 'Gap ahead and dirty-air laps' }} code={CODE}>
          <Band step={step} />
        </Panel>
        <Reveal at={2} step={step}>
          <Panel variant="model" label="Model estimate (unvalidated)" meta="0.331 s × laps">
            <div className="dirty-air__tax">
              <div className="kpi"><div className="v c-purple">{S.totalTaxS.toFixed(1)}<span className="u">s</span></div></div>
              <p>cumulative tax, laps 32–47, against a 19–22 s stop. Small, and the 0.331 is a constant, not measured.</p>
            </div>
          </Panel>
        </Reveal>
      </div>
      <Reveal at={1} step={step} style={{ flex: 1, display: 'flex' }}>
        <Panel variant="timing" label="Speed trace · lap 39" meta="HAM 0.1 s behind VER" style={{ flex: 1 }}
          powerbi={{ page: 'Circuit & Traffic', visual: 'Telemetry comparison' }}>
          <Telemetry step={step} />
        </Panel>
      </Reveal>
    </SlideFrame>
  );
}

export const slide: SlideDef = {
  id: 'dirty-air', title: 'Stuck in dirty air', chapter: 'Know your circuit', steps: 2, scene: 'circuit', lap: 47, appendix: true,
  notes: `Same trackside analyst role. Why can't Hamilton use his faster car?

CLICK 0 [~25s]: Dirty air: a car's wake is turbulent, so the car behind loses grip and downforce. This chart is Hamilton's gap to Verstappen at the line, lap 33 to 47. The green band is the window where DRS and close following work. He is in or near it for 8 of 15 laps, closest 0.35 seconds on lap 38, and at lap 47 he is 1.02 behind. Never ahead, not one pass.

CLICK 1 [~25s]: What does following cost? This is real telemetry from lap 39, when Hamilton was just 0.1 seconds behind. Same lap, he is 0.8 seconds slower. The red bars show he carries less speed through every corner: 20 kilometres an hour slower at Turn 5, 15 at Turn 4, 13 at Turn 10. One lap, so treat it as an illustration, not a law. The green strip is his DRS opening, which did not get him past.

CLICK 2 [~15s]: Our model prices dirty air at 0.331 seconds a lap, about 3 seconds over these laps. Be clear that this is a model estimate and unvalidated: the 0.331 is a flat constant, not something we measured per lap. The point stands without it: the gap would not close, and that is why the stop decision cannot rest on passing on track.`,
  Component: DirtyAir,
};

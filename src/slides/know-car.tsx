import { useMemo } from 'react';
import * as d3 from 'd3';
import type { SlideDef, SlideProps } from '../deck/types';
import { SlideFrame, Kicker, Radio, Reveal } from '../ui/Chrome';
import { Panel } from '../ui/Panel';
import { Num } from '../ui/atoms';
import { CAR } from '../data/types';
import { Fade, spreadLabels, sgn } from './_b/bits';
import './_b/b.css';

const W = 1150, H = 505, M = { l: 70, r: 150, t: 96, b: 62 };
const MERC = 'Mercedes', RBR = 'Red Bull Racing', FER = 'Ferrari';
const HUN = 12;

const CODE = `-- one row per (race, constructor): median clean-lap pace vs the field
constructor_agg AS (
  SELECT race_year, race_id, constructor_id,
    CASE WHEN COUNT(pace_delta_s) > 10
      THEN PERCENTILE_CONT(0.5) WITHIN GROUP (ORDER BY pace_delta_s)
    END AS median_pace_delta,
    STDDEV_POP(pace_delta_s) AS stddev_pace_delta,
    COUNT(pace_delta_s) AS n_obs
  FROM clean_panel  -- dry, no SC/VSC/outlier laps
  GROUP BY race_year, race_id, constructor_id
  HAVING COUNT(*) > 10
),
-- re-centre on the race average: zero-sum, negative = faster car
SELECT ...,
  ca.median_pace_delta - rm.race_avg_pace_delta
    AS constructor_structural_pace_s,
  (ca.median_pace_delta - rm.race_avg_pace_delta)
    - 1.96 * (ca.stddev_pace_delta / SQRT(ca.n_obs))
    AS constructor_structural_pace_ci_low_s,   -- and + for ci_high`;

export function useCarStats() {
  return useMemo(() => {
    const rounds = [...new Set(CAR.pace2019.map((p) => p.round))].sort((a, b) => a - b);
    let merc = 0, fer = 0, rbr = 0; const gaps: number[] = [];
    for (const r of rounds) {
      const rs = CAR.pace2019.filter((p) => p.round === r);
      const best = rs.reduce((a, b) => (a.paceS < b.paceS ? a : b));
      if (best.team === MERC) merc++; else if (best.team === FER) fer++; else if (best.team === RBR) rbr++;
      const m = rs.find((x) => x.team === MERC), b = rs.find((x) => x.team === RBR);
      if (m && b) gaps.push(b.paceS - m.paceS);
    }
    return { n: rounds.length, merc, fer, rbr, meanGap: d3.mean(gaps)!, hun: CAR.hungary.mercedesVsRedBull.mercedesAdvantageS, rounds };
  }, []);
}

function KnowCar({ step }: SlideProps) {
  const st = useCarStats();
  const rows = CAR.pace2019;
  const x = d3.scaleLinear().domain([1, 21]).range([M.l, W - M.r]);
  // "advantage" = -paceS, so faster is UP
  const adv = (v: number) => -v;
  const y = d3.scaleLinear().domain([-3, 3]).range([H - M.b, M.t]);
  const teams = [...new Set(rows.map((r) => r.team))];
  const series = (t: string) => rows.filter((r) => r.team === t).sort((a, b) => a.round - b.round);
  const line = d3.line<typeof rows[number]>().x((d) => x(d.round)).y((d) => y(adv(d.paceS)));
  const area = d3.area<typeof rows[number]>().x((d) => x(d.round)).y0((d) => y(adv(d.ciHigh))).y1((d) => y(adv(d.ciLow)));
  const others = teams.filter((t) => ![MERC, RBR, FER].includes(t));
  const col = { [MERC]: 'var(--merc)', [RBR]: 'var(--rbr)', [FER]: 'var(--fer)' } as Record<string, string>;
  const last = (t: string) => series(t)[series(t).length - 1];
  const endLabels = [MERC, RBR, FER].map((t) => ({ t, y: y(adv(last(t).paceS)) }));
  const ly = spreadLabels(endLabels.map((e) => e.y), 24);
  const hx = x(HUN);
  const hm = rows.find((r) => r.round === HUN && r.team === MERC)!;
  const hr = rows.find((r) => r.round === HUN && r.team === RBR)!;
  const hf = rows.find((r) => r.round === HUN && r.team === FER)!;
  const otherMeanY = y(d3.mean(others.map((t) => adv(last(t).paceS)))!);

  return (
    <SlideFrame
      kicker={<Kicker n="02" chapter="Know your car" role="Performance engineer" />}
      title={<><em>Mercedes</em> had the fastest car of 2019. In Hungary its lead over <span className="them">Red Bull</span> was small.</>}
      radio={<Radio who="Pit wall">The car helps us, but the Hungarian gap is a fraction of a second per lap. Next: how small?</Radio>}
      source="Source: car.pace2019 (int_constructor_structural_pace), 20 of 21 rounds (round 11 has no estimate); 95% CI = ±1.96 × SE. Season mean gap computed from those rounds."
    >
      <Panel
        label="Structural pace by round · 2019" meta="s/lap vs race field · up = faster"
        powerbi={{ page: 'Season & Car', visual: 'Constructor structural pace by round' }}
        code={{ lang: 'sql', caption: 'transform/models/intermediate/int_constructor_structural_pace.sql', text: CODE }}
        style={{ flex: 1 }}
      >
        <svg className="b-chart" viewBox={`0 0 ${W} ${H}`} width="100%" height="100%" style={{ display: 'block' }}>
          {/* grid + y axis */}
          <g className="tick-grid">
            {[-3, -2, -1, 0, 1, 2, 3].map((v) => (
              <g key={v}>
                <line x1={M.l} x2={W - M.r} y1={y(v)} y2={y(v)} style={v === 0 ? { stroke: 'rgba(255,255,255,0.28)' } : undefined} />
                <text x={M.l - 12} y={y(v) + 5} textAnchor="end">{v > 0 ? `+${v}` : v < 0 ? `−${-v}` : '0'}</text>
              </g>
            ))}
          </g>
          <text x={M.l + 8} y={y(0) - 8} className="lbl">field average</text>
          <text transform={`translate(18 ${(M.t + H - M.b) / 2}) rotate(-90)`} textAnchor="middle" className="lbl">pace advantage, s/lap</text>
          <text x={M.l + 8} y={M.t + 14} style={{ fill: 'var(--green)' }}>↑ faster car</text>
          <text x={M.l + 8} y={H - M.b - 8} style={{ fill: 'var(--red)' }}>↓ slower car</text>
          {/* x axis */}
          {d3.range(1, 22).map((r) => (
            <g key={r}>
              <text x={x(r)} y={H - M.b + 24} textAnchor="middle" style={r === HUN ? { fill: 'var(--amber)', fontWeight: 700 } : undefined}>{r}</text>
            </g>
          ))}
          <text x={(M.l + W - M.r) / 2} y={H - 8} textAnchor="middle" className="lbl">2019 race number (round 11 has no estimate)</text>
          <text x={x(11)} y={y(0) + 38} textAnchor="middle" style={{ fontSize: 13 }}>n/a</text>

          {/* Hungary column */}
          <rect x={hx - 18} y={M.t} width={36} height={H - M.b - M.t} fill="var(--amber)" opacity={step >= 2 ? 0.12 : 0.05} style={{ transition: 'opacity .6s' }} />
          <line x1={hx} x2={hx} y1={M.t} y2={H - M.b} stroke="var(--amber)" strokeWidth={step >= 2 ? 2 : 1} opacity={step >= 2 ? 1 : 0.4} strokeDasharray={step >= 2 ? '0' : '4 4'} />

          {/* muted field */}
          {others.map((t) => (
            <path key={t} d={line(series(t))!} fill="none" stroke="var(--field)" strokeWidth={1.6} opacity={0.55} />
          ))}
          <text x={W - M.r + 14} y={otherMeanY + 5} className="lbl" style={{ fill: 'var(--dim)' }}>7 other teams</text>

          {/* CI bands */}
          <path d={area(series(MERC))!} fill="var(--merc)" opacity={0.14} />
          <Fade on={step >= 1}><path d={area(series(RBR))!} fill="var(--rbr)" opacity={0.16} /></Fade>
          {/* lines */}
          <Fade on={step >= 1}><path d={line(series(FER))!} fill="none" stroke="var(--fer)" strokeWidth={2.5} /></Fade>
          <Fade on={step >= 1}><path d={line(series(RBR))!} fill="none" stroke="var(--rbr)" strokeWidth={3.5} /></Fade>
          <path d={line(series(MERC))!} fill="none" stroke="var(--merc)" strokeWidth={4.5} />
          {series(MERC).map((d) => <circle key={d.round} cx={x(d.round)} cy={y(adv(d.paceS))} r={4.5} fill="var(--merc)" stroke="#0a0e13" strokeWidth={2} />)}

          {/* direct labels */}
          <text x={W - M.r + 14} y={ly[0] + 5} className="strong" style={{ fill: 'var(--merc)', fontSize: 18 }}>Mercedes</text>
          <Fade on={step >= 1}>
            <text x={W - M.r + 14} y={ly[1] + 5} className="strong" style={{ fill: 'var(--rbr)', fontSize: 18 }}>Red Bull</text>
            <text x={W - M.r + 14} y={ly[2] + 5} className="strong" style={{ fill: 'var(--fer)', fontSize: 18 }}>Ferrari</text>
          </Fade>

          {/* Hungary annotation: whiskers + callout */}
          <Fade on={step >= 2}>
            {[[hm, 'var(--merc)', -5], [hr, 'var(--rbr)', 5], [hf, 'var(--fer)', 0]].map(([d, c, dx]: any) => (
              <g key={d.team}>
                <line x1={hx + dx} x2={hx + dx} y1={y(adv(d.ciLow))} y2={y(adv(d.ciHigh))} stroke={c} strokeWidth={3} />
                <line x1={hx + dx - 5} x2={hx + dx + 5} y1={y(adv(d.ciLow))} y2={y(adv(d.ciLow))} stroke={c} strokeWidth={3} />
                <line x1={hx + dx - 5} x2={hx + dx + 5} y1={y(adv(d.ciHigh))} y2={y(adv(d.ciHigh))} stroke={c} strokeWidth={3} />
              </g>
            ))}
            <circle cx={hx} cy={y(adv(hm.paceS))} r={7} fill="var(--merc)" stroke="#fff" strokeWidth={2} />
            <circle cx={hx} cy={y(adv(hr.paceS))} r={7} fill="var(--rbr)" stroke="#fff" strokeWidth={2} />
            <path d={`M${hx} ${y(adv(hm.ciHigh)) - 8} L${hx} ${M.t - 12}`} stroke="var(--amber)" strokeWidth={1.5} fill="none" />
            <g transform={`translate(${hx - 300} ${M.t - 88})`}>
              <rect width={600} height={76} rx={8} fill="#0a0e13" stroke="var(--amber)" strokeWidth={1.5} />
              <text x={300} y={30} textAnchor="middle" className="strong" style={{ fontSize: 20, fill: 'var(--amber)' }}>HUNGARY · ROUND 12</text>
              <text x={300} y={58} textAnchor="middle" className="lbl" style={{ fontSize: 17 }}>Mercedes leads Red Bull by just {st.hun.toFixed(2)} s/lap</text>
            </g>
          </Fade>
        </svg>
      </Panel>

      <div style={{ width: 500, display: 'flex', flexDirection: 'column', gap: 18 }}>
        <Panel label="Season headline" meta="2019" style={{ flex: 1 }} bodyStyle={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-around' }}>
          <div className="kpi">
            <div className="v c-merc"><Num value={st.merc} dp={0} /><span className="u">of {st.n} races</span></div>
            <div className="l">Mercedes had the fastest car</div>
          </div>
          <Reveal at={1} step={step}>
            <div className="kpi">
              <div className="v c-rbr"><Num value={st.meanGap} dp={2} play={step >= 1} prefix="+" /><span className="u">s/lap</span></div>
              <div className="l">Mean Mercedes lead over Red Bull</div>
              <div style={{ fontSize: 20, color: 'var(--text-2)', marginTop: 4 }}>Ferrari won {st.fer} rounds, Red Bull {st.rbr}.</div>
            </div>
          </Reveal>
          <Reveal at={2} step={step}>
            <div className="kpi">
              <div className="v c-amber"><Num value={st.hun} dp={2} play={step >= 2} prefix="+" /><span className="u">s/lap</span></div>
              <div className="l">Mercedes lead at Hungary</div>
              <div style={{ fontSize: 20, color: 'var(--text-2)', marginTop: 4 }}>Below the season mean, with overlapping CIs.</div>
            </div>
          </Reveal>
        </Panel>
      </div>
    </SlideFrame>
  );
}

export const slide: SlideDef = {
  id: 'know-car', title: 'Know your car', chapter: 'Know your car', steps: 2, scene: 'factory', lap: 47, appendix: true,
  notes: `You are the performance engineer. First question: is our car faster than theirs?
[~20s] Each line is one team's "structural pace": how quick the car is once fuel, tyres and driver are stripped out. Up means faster. Mercedes, in teal, was the quickest car in 12 of the 20 races we have estimates for. Grey lines are the seven other teams.
CLICK 1 [~20s] Add Red Bull in blue and Ferrari in red. Over the season Mercedes led Red Bull by about 0.6 s a lap, but Ferrari beat Mercedes in 6 races. Say the number out loud: season mean lead, about 0.6 seconds a lap.
CLICK 2 [~20s] Now Hungary, round 12. Mercedes is still the quickest, but the lead over Red Bull is only 0.14 s a lap, well under the season average, and the error bars overlap. Hold that number. Next slide zooms in.`,
  Component: KnowCar,
};

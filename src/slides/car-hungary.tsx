import * as d3 from 'd3';
import type { SlideDef, SlideProps } from '../deck/types';
import { SlideFrame, Kicker, Radio, Reveal } from '../ui/Chrome';
import { Panel } from '../ui/Panel';
import { CAR } from '../data/types';
import { Fade, sgn } from './_b/bits';
import './_b/b.css';

const W = 1010, H = 500, M = { l: 190, r: 40, t: 40, b: 64 };
const SHORT: Record<string, string> = { 'Red Bull Racing': 'Red Bull', 'Haas F1 Team': 'Haas', 'Alfa Romeo Racing': 'Alfa Romeo' };
const short = (t: string) => SHORT[t] ?? t;

const CODE = `-- same model as the season view, filtered to race 2019_12
SELECT
  ca.race_id, ca.constructor_id,
  ca.median_pace_delta - rm.race_avg_pace_delta
    AS constructor_structural_pace_s,
  COALESCE(
    (ca.median_pace_delta - rm.race_avg_pace_delta)
      - 1.96 * (ca.stddev_pace_delta / SQRT(CAST(ca.n_obs AS DOUBLE))),
    ca.median_pace_delta - rm.race_avg_pace_delta
  ) AS constructor_structural_pace_ci_low_s
FROM constructor_agg AS ca
INNER JOIN race_mean AS rm
  ON ca.race_year = rm.race_year AND ca.race_id = rm.race_id
-- qualifying twin: int_constructor_structural_pace_qualifying.sql
-- (same recentring, best-lap pace per team, only 2-6 laps each)`;

function CarHungary({ step }: SlideProps) {
  const s = [...CAR.hungary.structural].sort((a, b) => a.paceS - b.paceS);
  const adv = (v: number) => -v;
  const x = d3.scaleLinear().domain([-1.8, 1.8]).range([M.l, W - M.r]);
  const rowH = (H - M.t - M.b) / s.length;
  const yi = (i: number) => M.t + rowH * i + rowH / 2;
  const mer = s.find((r) => r.team === 'Mercedes')!, rb = s.find((r) => r.team === 'Red Bull Racing')!;
  const mi = s.indexOf(mer), ri = s.indexOf(rb);
  const ovLo = Math.max(adv(mer.ciHigh), adv(rb.ciHigh)), ovHi = Math.min(adv(mer.ciLow), adv(rb.ciLow));
  const adv0 = CAR.hungary.mercedesVsRedBull.mercedesAdvantageS;
  const qM = CAR.quali.find((q) => q.team === 'Mercedes')!, qR = CAR.quali.find((q) => q.team === 'Red Bull Racing')!;
  const col = (t: string) => (t === 'Mercedes' ? 'var(--merc)' : t === 'Red Bull Racing' ? 'var(--rbr)' : 'var(--field)');

  // quali vs race mini dumbbell
  const QW = 600, qx = d3.scaleLinear().domain([0, 1.8]).range([150, QW - 30]);
  const qRows = [
    { label: 'Race', sub: '', m: mer, r: rb, gap: adv0 },
    { label: 'Qualifying', sub: '', m: qM, r: qR, gap: qR.paceS - qM.paceS },
  ];

  return (
    <SlideFrame
      kicker={<Kicker n="02" chapter="Know your car" role="Performance engineer" />}
      title={<>In Hungary the Mercedes was only <em>0.14 s</em> a lap quicker, and the error bars overlap</>}
      radio={<Radio tone="amber" who="Pit wall">0.14 s a lap will not get HAM past VER on track. The car alone cannot make the pass.</Radio>}
      source="Source: car.hungary.structural, car.quali (int_constructor_structural_pace[_qualifying], 2019_12), 95% CI; pass evidence: strategy.simParams.overtaking (assumption)."
    >
      <Panel
        label="Structural pace · Hungary" meta="right = faster" variant="model"
        powerbi={{ page: 'Season & Car', visual: 'Hungary 2019 constructor pace with 95% CI' }}
        code={{ lang: 'sql', caption: 'transform/models/intermediate/int_constructor_structural_pace.sql', text: CODE }}
        style={{ width: 1060, flex: 'none' }}
      >
        <svg className="b-chart" viewBox={`0 0 ${W} ${H}`} width="100%" height="100%" style={{ display: 'block' }}>
          {[-1.5, -1, -0.5, 0, 0.5, 1, 1.5].map((v) => (
            <g key={v}>
              <line x1={x(v)} x2={x(v)} y1={M.t - 8} y2={H - M.b} stroke={v === 0 ? 'rgba(255,255,255,0.3)' : 'rgba(255,255,255,0.07)'} />
              <text x={x(v)} y={H - M.b + 26} textAnchor="middle">{v > 0 ? `+${v}` : v < 0 ? `−${-v}` : '0'}</text>
            </g>
          ))}
          <text x={(M.l + W - M.r) / 2} y={H - 12} textAnchor="middle" className="lbl">pace advantage vs field average, s/lap (95% CI)</text>
          <text x={x(0) + 8} y={M.t - 14} style={{ fill: 'var(--dim)' }}>field average</text>
          <text x={W - M.r} y={M.t - 14} textAnchor="end" style={{ fill: 'var(--green)' }}>faster car →</text>

          {/* overlap zone */}
          <Fade on={step >= 1}>
            <rect x={x(ovLo)} y={yi(0) - rowH * 0.5} width={x(ovHi) - x(ovLo)} height={rowH * 2} fill="var(--amber)" opacity={0.16} />
            <line x1={x(ovLo)} x2={x(ovLo)} y1={yi(0) - rowH * 0.5} y2={yi(1) + rowH * 0.5} stroke="var(--amber)" strokeDasharray="4 4" />
            <line x1={x(ovHi)} x2={x(ovHi)} y1={yi(0) - rowH * 0.5} y2={yi(1) + rowH * 0.5} stroke="var(--amber)" strokeDasharray="4 4" />
          </Fade>

          {s.map((r, i) => {
            const hi = r.team === 'Mercedes' || r.team === 'Red Bull Racing';
            const c = col(r.team);
            const op = hi ? 1 : 0.9;
            return (
              <g key={r.team}>
                {i % 2 === 0 && <rect x={0} y={yi(i) - rowH / 2} width={W} height={rowH} fill="rgba(255,255,255,0.025)" />}
                <text x={M.l - 18} y={yi(i) + 6} textAnchor="end" className={hi ? 'strong' : 'lbl'} style={{ fontSize: hi ? 19 : 17, fill: hi ? 'var(--text)' : 'var(--text-2)' }}>{short(r.team)}</text>
                <line x1={x(adv(r.ciHigh))} x2={x(adv(r.ciLow))} y1={yi(i)} y2={yi(i)} stroke={c} strokeWidth={hi ? 4 : 2.5} opacity={op} strokeLinecap="round" />
                <circle cx={x(adv(r.paceS))} cy={yi(i)} r={hi ? 9 : 6.5} fill={c} stroke="#0a0e13" strokeWidth={2} />
                {hi && <text x={x(adv(r.ciHigh)) - 14} y={yi(i) + 6} textAnchor="end" className="strong" style={{ fontSize: 18 }}>{sgn(adv(r.paceS), 2)}</text>}
              </g>
            );
          })}
          <text x={M.l - 18} y={M.t - 14} textAnchor="end" style={{ fill: 'var(--dim)' }}>rank 1–10</text>

          {/* callout */}
          <Fade on={step >= 1}>
            <g transform={`translate(${x(0.35)} ${yi(4) - 14})`}>
              <rect width={x(1.8) - x(0.35)} height={190} rx={8} fill="#0f0a18" stroke="var(--amber)" strokeWidth={1.5} />
              <text x={18} y={46} className="strong" style={{ fontSize: 32, fill: 'var(--amber)' }}>{adv0.toFixed(2)} s/lap</text>
              <text x={18} y={78} className="lbl" style={{ fontSize: 16 }}>Mercedes minus Red Bull</text>
              <text x={18} y={118} className="lbl" style={{ fontSize: 16 }}>Shaded: both 95% CIs</text>
              <text x={18} y={142} className="lbl" style={{ fontSize: 16 }}>overlap, so the gap is</text>
              <text x={18} y={166} className="lbl" style={{ fontSize: 16 }}>not clear-cut.</text>
            </g>
            <line x1={x(1.2)} x2={x(1.2)} y1={yi(1) + rowH * 0.5 + 2} y2={yi(4) - 14} stroke="var(--amber)" strokeWidth={1.5} />
          </Fade>
        </svg>
      </Panel>

      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 18, minWidth: 0 }}>
        <Reveal at={2} step={step} style={{ flex: 1.1, display: 'flex', minHeight: 0 }}>
          <Panel label="Race vs qualifying" meta="same model" style={{ flex: 1 }} variant="model">
            <svg className="b-chart" viewBox={`0 0 ${QW} 200`} width="100%" height="100%" style={{ display: 'block' }}>
              {[0, 0.5, 1, 1.5].map((v) => (
                <g key={v}><line x1={qx(v)} x2={qx(v)} y1={14} y2={150} stroke="rgba(255,255,255,0.07)" />
                  <text x={qx(v)} y={176} textAnchor="middle">{v === 0 ? '0' : `+${v}`}</text></g>
              ))}
              <text x={QW - 30} y={196} textAnchor="end" style={{ fontSize: 14 }}>advantage, s/lap</text>
              {qRows.map((q, i) => {
                const yy = 52 + i * 62;
                return (
                  <g key={q.label}>
                    <text x={0} y={yy - 2} className="strong" style={{ fontSize: 18 }}>{q.label}</text>
                    <text x={0} y={yy + 22} style={{ fontSize: 15, fill: 'var(--amber)' }}>gap {q.gap.toFixed(2)} s</text>
                    <line x1={qx(-q.m.ciHigh)} x2={qx(-q.m.ciLow)} y1={yy - 8} y2={yy - 8} stroke="var(--merc)" strokeWidth={3} />
                    <line x1={qx(-q.r.ciHigh)} x2={qx(-q.r.ciLow)} y1={yy + 10} y2={yy + 10} stroke="var(--rbr)" strokeWidth={3} />
                    <circle cx={qx(-q.m.paceS)} cy={yy - 8} r={7} fill="var(--merc)" stroke="#0a0e13" strokeWidth={2} />
                    <circle cx={qx(-q.r.paceS)} cy={yy + 10} r={7} fill="var(--rbr)" stroke="#0a0e13" strokeWidth={2} />
                  </g>
                );
              })}
            </svg>
          </Panel>
        </Reveal>
        <Reveal at={3} step={step} style={{ flex: 1, display: 'flex', minHeight: 0 }}>
          <Panel label="Is that enough to pass?" meta="bridge" variant="timing" style={{ flex: 1 }} bodyStyle={{ display: 'flex', flexDirection: 'column', justifyContent: 'center', gap: 14 }}>
            <div style={{ display: 'flex', alignItems: 'baseline', gap: 16 }}>
              <span className="big c-amber" style={{ fontSize: 76 }}>0.14</span>
              <span style={{ fontSize: 24, color: 'var(--text-2)' }}>s/lap: the Mercedes car edge</span>
            </div>
            <div style={{ fontSize: 24, lineHeight: 1.3, color: 'var(--text-2)' }}>
              HAM sat 0.35–1.3 s behind VER for 13 laps on equal pace and never passed. The real pass needed a pace edge above 2 s a lap <span className="mono" style={{ fontSize: 16, color: 'var(--dim)' }}>(assumption, from this race)</span>.
            </div>
          </Panel>
        </Reveal>
      </div>
    </SlideFrame>
  );
}

export const slide: SlideDef = {
  id: 'car-hungary', title: 'The car at Hungary', chapter: 'Know your car', steps: 3, scene: 'factory', lap: 47,
  notes: `SPEAKER: Devsen
You are the performance engineer. Question: is the Mercedes faster, and by how much?
CLICK 0 [~10s]
Ten teams, fastest at the top. A dot is our best estimate of the car's speed, the line is the 95% range. Mercedes first, Red Bull second, Ferrari a clear third.

CLICK 1 [~9s]
Mercedes minus Red Bull is 0.14 s a lap, and the two ranges overlap (amber). So "probably quicker, by a bit". Key number: 0.14.

CLICK 2 [~7s]
Qualifying tells the same story: 0.31 s over a handful of laps with a wide range. Race pace is what matters at lap 47.

CLICK 3 [~9s]
The bridge. HAM sat within about a second of VER for 13 laps and never passed. A real pass needed a pace edge above 2 s a lap, an assumption from this race. 0.14 is nowhere near it. The car will not do it for us.`,
  Component: CarHungary,
};

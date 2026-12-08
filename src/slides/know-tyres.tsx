import * as d3 from 'd3';
import type { SlideDef, SlideProps } from '../deck/types';
import { SlideFrame, Kicker, Radio, Reveal } from '../ui/Chrome';
import { Panel } from '../ui/Panel';
import { RACE, TYRES, STRATEGY } from '../data/types';
import './know-tyres.css';

/* ---------- data (all read from the data layer) ---------- */
const verH = TYRES.stintPace.VER.find((s) => s.compound === 'H')!;
const hamH = TYRES.stintPace.HAM.find((s) => s.compound === 'H')!;
const pts = (s: typeof verH) => s.lap.map((l, i) => ({ lap: l, age: s.age[i], pace: s.pace[i] as number })).filter((p) => p.lap >= 33 && p.lap <= 47 && p.pace != null);
const verPts = pts(verH), hamPts = pts(hamH);
const trail = (a: typeof verPts, w = 5) => a.map((p, i) => ({ lap: p.lap, v: d3.mean(a.slice(Math.max(0, i - w + 1), i + 1), (q) => q.pace)! }));
const verTrend = trail(verPts).filter((_, i) => i >= 4);
const L0 = d3.mean(verPts.filter((p) => p.lap >= 44), (p) => p.pace)!;
const hardWear = TYRES.compoundParams.find((c) => c.compound === 'H')!.wearGradientSPerLap; // 0.022 class default
const mc = TYRES.freshTyreDelta.modelComponents;
const modelMean = mc.mean50to66!; // 0.366
const verModel = (l: number) => L0 + hardWear * (l - 47);
const hamExp = mc.perLap.filter((p) => p.delta != null && p.lap <= 66).map((p) => ({ lap: p.lap, v: verModel(p.lap) - p.delta! }));
// break-even: net stop loss / laps left (22.0 model, 18.8 HAM's measured stop)
const lapsLeft = RACE.meta.laps - 47;
const beLo = STRATEGY.atLap47.pitLossHamMeasuredS! / lapsLeft, beHi = RACE.meta.pitLaneLossS / lapsLeft;
const BE = Math.round(((beLo + beHi) / 2) * 10) / 10; // ~0.9
const need = hamExp.map((p) => ({ lap: p.lap, v: verModel(p.lap) - BE }));
const gaps = [44, 45, 46, 47].map((l) => ({ lap: l, g: RACE.gapHamVer[RACE.gapLaps.indexOf(l)] as number }));
const gapClose = (gaps[0].g - gaps[3].g) / 3;

// laps run on each compound, all drivers, whole race
const lapsBy: Record<string, number> = { S: 0, M: 0, H: 0 };
Object.values(RACE.laps).forEach((d) => d.compound.forEach((c) => { if (c && c in lapsBy) lapsBy[c]++; }));
const totalLaps = lapsBy.S + lapsBy.M + lapsBy.H;
const donut = (['H', 'M', 'S'] as const).map((c) => ({ c, n: lapsBy[c], pct: lapsBy[c] / totalLaps, name: { H: 'Hard', M: 'Medium', S: 'Soft' }[c], col: { H: 'var(--hard)', M: 'var(--medium)', S: 'var(--soft)' }[c] }));
const arcs = d3.pie<(typeof donut)[number]>().value((d) => d.n).sort(null)(donut);
const arcGen = d3.arc<d3.PieArcDatum<(typeof donut)[number]>>().innerRadius(40).outerRadius(64).padAngle(0.02);

const W = 1070, H = 540, M = { l: 104, r: 120, t: 40, b: 78 };
const x = d3.scaleLinear([32, 67], [M.l, W - M.r]);
const y = d3.scaleLinear([78.0, 81.2], [H - M.b, M.t]);
const line = d3.line<{ lap: number; v: number }>().x((d) => x(d.lap)).y((d) => y(d.v));

const CODE = {
  lang: 'sql' as const,
  caption: 'transform/macros/compound_cliff_wear.sql: how the dbt tyre component charges age (class defaults for Hungary HARD)',
  text: `{% macro compound_cliff_wear_s(wear_gradient, severity, age, laps_past_cliff) -%}
CASE
    WHEN {{ age }} IS NULL OR {{ laps_past_cliff }} IS NULL THEN NULL
    ELSE LEAST(
        COALESCE({{ wear_gradient }}, 0.0)
        * ({{ age }} - GREATEST(
            {{ laps_past_cliff }} - {{ var('compound_wear_hold_after_onset_laps') }},
            0.0))
        + {{ cliff_severity_term(severity, wear_gradient, laps_past_cliff) }},
        {{ var('compound_wear_max_s_per_lap', 10.0) }}
    )
END
{%- endmacro %}

-- Hungary 2019 HARD has 0 fitted stints: wear 0.022 s/lap, cliff onset 50 laps.
-- Inside a 23-lap horizon the model never sees a HARD cliff.`,
};

function KnowTyres({ step }: SlideProps) {
  const ticks = [33, 37, 42, 47, 52, 57, 62, 67];
  return (
    <SlideFrame
      kicker={<Kicker n="04" chapter="Know your tyres" role="Tyre engineer" />}
      title={<>Fresh tyres: our model says <em>{modelMean.toFixed(2)} s</em> a lap. We need <span className="amber">{BE.toFixed(1)}</span>.</>}
      radio={<Radio who="Tyre engineer" tone="purple">Can the data justify the gamble? Only a fading Verstappen bridges {modelMean.toFixed(2)} and {BE.toFixed(1)}.</Radio>}
      source="tyres.stintPace, tyres.freshTyreDelta.modelComponents, strategy.atLap47 (pit loss), race.gapHamVer. Purple and amber lines are estimates."
    >
      <Panel
        label="Pace on hards" meta="what we expect"
        style={{ flex: 1 }}
        powerbi={{ page: 'Tyres & Degradation', visual: 'Stint pace vs tyre age' }}
        code={CODE}
      >
        <svg className="chart know-tyres__svg" viewBox={`0 0 ${W} ${H}`} width="100%" height="100%">
          {y.ticks(6).map((t) => (
            <g key={t} className="grid"><line x1={M.l} x2={W - M.r} y1={y(t)} y2={y(t)} />
              <text x={M.l - 12} y={y(t) + 5} textAnchor="end" style={{ fontSize: 15 }}>{t.toFixed(1)}</text></g>
          ))}
          <text x={M.l - 60} y={16} style={{ fontSize: 16 }}>s / lap, fuel-corrected · dots = single laps · line = 5-lap average</text>
          {ticks.map((t) => (
            <g key={t}>
              <text x={x(t)} y={H - M.b + 26} textAnchor="middle" style={{ fontSize: 15 }}>{t}</text>
              <text x={x(t)} y={H - M.b + 48} textAnchor="middle" style={{ fontSize: 15, fill: 'var(--faint)' }}>{t - 25}</text>
            </g>
          ))}
          <text x={0} y={H - M.b + 26} textAnchor="start" style={{ fontSize: 15 }}>race lap</text>
          <text x={0} y={H - M.b + 48} textAnchor="start" style={{ fontSize: 15, fill: 'var(--faint)' }}>VER age</text>
          <text x={(M.l + W - M.r) / 2} y={H - 6} textAnchor="middle" style={{ fontSize: 15 }}>lap time minus the gain from burning fuel</text>

          {/* future zone */}
          <rect x={x(47)} y={M.t} width={x(67) - x(47)} height={H - M.b - M.t} fill="rgba(255,255,255,0.025)" />
          <line x1={x(47)} x2={x(47)} y1={M.t} y2={H - M.b} stroke="var(--amber)" strokeWidth={2} strokeDasharray="6 6" />
          <text x={x(47) + 10} y={M.t + 18} style={{ fill: 'var(--amber)', fontSize: 16, fontWeight: 700 }}>LAP 47 · NOW</text>
          <text x={x(47) + 10} y={M.t + 40} style={{ fontSize: 15 }}>not yet raced</text>

          {/* VER */}
          {verPts.map((p) => <circle key={p.lap} cx={x(p.lap)} cy={y(p.pace)} r={5} fill="var(--rbr)" opacity={0.55} />)}
          <path d={line(verTrend.map((p) => ({ lap: p.lap, v: p.v })))!} fill="none" stroke="var(--rbr)" strokeWidth={4} />
          <text x={x(33.6)} y={y(81.05)} style={{ fill: 'var(--rbr)', fontSize: 18, fontWeight: 700 }}>VER hards · 22 laps old</text>
          {/* HAM */}
          {hamPts.map((p) => <circle key={p.lap} cx={x(p.lap)} cy={y(p.pace)} r={5} fill="var(--merc)" opacity={0.6} />)}
          <path d={line(trail(hamPts).filter((_, i) => i >= 4))!} fill="none" stroke="var(--merc)" strokeWidth={4} />
          <text x={x(33.6)} y={y(78.12)} style={{ fill: 'var(--merc)', fontSize: 18, fontWeight: 700 }}>HAM hards · 16 laps old</text>

          {/* model */}
          <g style={{ opacity: step >= 1 ? 1 : 0, transition: 'opacity .6s' }}>
            <path d={line(Array.from({ length: 21 }, (_, i) => ({ lap: 47 + i, v: verModel(47 + i) })))!} fill="none" stroke="var(--rbr)" strokeWidth={2.5} strokeDasharray="3 6" />
            <path d={line(hamExp)!} fill="none" stroke="var(--purple)" strokeWidth={5} />
            <text x={x(66.4) + 14} y={y(hamExp[hamExp.length - 1].v) + 6} style={{ fill: 'var(--purple)', fontSize: 18, fontWeight: 700 }}>MODEL</text>
            <text x={x(48.4)} y={y(verModel(48.4)) - 26} style={{ fill: 'var(--rbr)', fontSize: 16 }}>VER if hards wear 0.022 s/lap</text>
          </g>
          {/* break-even */}
          <g style={{ opacity: step >= 2 ? 1 : 0, transition: 'opacity .6s' }}>
            <path d={line(need)!} fill="none" stroke="var(--amber)" strokeWidth={5} strokeDasharray="12 7" />
            <text x={x(50.2)} y={y(need[0].v) + 34} style={{ fill: 'var(--amber)', fontSize: 18, fontWeight: 700 }}>NEEDED: ~{BE.toFixed(1)} s a lap quicker</text>
            {(() => { const a = hamExp[hamExp.length - 1], b = need[need.length - 1];
              return (<g>
                <line x1={x(66.4)} x2={x(66.4)} y1={y(a.v)} y2={y(b.v)} stroke="var(--red)" strokeWidth={3} />
                <text x={x(66.4) + 14} y={y(b.v) + 6} style={{ fill: 'var(--amber)', fontSize: 18, fontWeight: 700 }}>NEEDED</text>
                <text x={x(66)} y={(y(a.v) + y(b.v)) / 2 - 4} textAnchor="end" style={{ fill: 'var(--red)', fontSize: 17, fontWeight: 700 }}>the gap the</text>
                <text x={x(66)} y={(y(a.v) + y(b.v)) / 2 + 18} textAnchor="end" style={{ fill: 'var(--red)', fontSize: 17, fontWeight: 700 }}>model cannot explain</text>
              </g>); })()}
          </g>
        </svg>
      </Panel>

      <div className="know-tyres__col">
        {step >= 3 ? (
          <Panel label="Laps by compound" meta="all cars" style={{ flex: '0 0 auto' }} powerbi={{ page: 'Tyres & Degradation', visual: 'Laps by compound' }}>
            <div className="know-tyres__donut">
              <svg viewBox="-70 -70 140 140" width={128} height={128}>
                {arcs.map((a) => <path key={a.data.c} d={arcGen(a)!} fill={a.data.col} />)}
                <text textAnchor="middle" y={9} style={{ fontSize: 26, fontWeight: 700, fill: 'var(--text)' }}>{Math.round(donut[0].pct * 100)}%</text>
              </svg>
              <div className="know-tyres__leg">
                {donut.map((d) => (<div key={d.c}><i style={{ background: d.col }} /><b>{d.name}</b><span>{Math.round(d.pct * 100)}% · {d.n} laps</span></div>))}
              </div>
            </div>
            <p className="know-tyres__p">Half the race ran on the durable tyre.</p>
          </Panel>
        ) : (
        <Panel variant="timing" label="Pit wall saw" meta="gap to VER" style={{ flex: '0 0 auto' }}>
            <div className="know-tyres__gaps">
              {gaps.map((g, i) => (
                <div key={g.lap}><span className="l">LAP {g.lap}</span><b style={{ color: i === 3 ? 'var(--merc)' : 'var(--text)' }}>{g.g.toFixed(2)}</b></div>
              ))}
            </div>
            <p className="know-tyres__p">HAM gains {gapClose.toFixed(2)} s a lap. VER is not fading yet.</p>
          </Panel>
        )}
        <Reveal at={1} step={step} style={{ flex: '0 0 auto' }}>
          <Panel variant="model" label="Our tyre model" meta="dbt estimate">
            <div className="kpi"><div className="v c-purple">{modelMean.toFixed(2)}<span className="u">s / lap</span></div>
              <div className="l">fresh medium vs old hard, mean laps 50–66</div></div>
            <p className="know-tyres__p">Shrinks {mc.perLap.find((p) => p.lap === 50)!.delta!.toFixed(2)} to {mc.perLap.find((p) => p.lap === 66)!.delta!.toFixed(2)}: no hard-tyre cliff.</p>
          </Panel>
        </Reveal>
        <Reveal at={2} step={step} style={{ flex: '0 0 auto' }}>
          <Panel label="Needed to win" meta="stop loss ÷ laps left">
            <div className="kpi"><div className="v c-amber">{BE.toFixed(1)}<span className="u">s / lap</span></div>
              <div className="l">a {beLo.toFixed(0)}–{(beHi).toFixed(0)} s stop over {lapsLeft} laps</div></div>
          </Panel>
        </Reveal>
      </div>
    </SlideFrame>
  );
}

export const slide: SlideDef = {
  id: 'know-tyres', title: 'Know your tyres', chapter: 'Know your tyres', steps: 3, scene: 'tyres', lap: 47,
  notes: `SPEAKER: Devsen
You are the tyre engineer. Question: what are fresh tyres worth per lap?
CLICK 0 [~15s]
Both cars are on hards: blue is Verstappen's 22-lap-old set, teal Hamilton's 16-lap-old set, fuel-corrected. Verstappen is not visibly fading. Hamilton gains only about 0.04 s a lap.

CLICK 1 [~10s]
Our tyre model says fresh mediums are worth about 0.37 s a lap. It has no hard-tyre history at Hungary, so it falls back on defaults.

CLICK 2 [~10s]
To win we need about 0.9 s a lap: the stop spread over 23 laps. The model gives less than half. Key number: 0.37 against 0.9.

CLICK 3, the donut [~10s]
Laps by compound across the whole race: about half were run on hards (668 of 1,358 laps). The durable tyre carried this race, so the gap between model and need is exactly where the decision sits.`,
  Component: KnowTyres,
};

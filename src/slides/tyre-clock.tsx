import * as d3 from 'd3';
import type { SlideDef, SlideProps } from '../deck/types';
import { SlideFrame, Kicker, Radio, Reveal } from '../ui/Chrome';
import { Panel } from '../ui/Panel';
import { TYRE } from '../ui/atoms';
import { TYRES, RACE } from '../data/types';
import './tyre-clock.css';

const P = TYRES.predictionsAt47;
const LEFT = RACE.meta.laps - 47; // 23
const SCALE = 64; // laps around the full ring
const ang = (laps: number) => (laps / SCALE) * Math.PI * 2;
const arc = (r0: number, r1: number, a0: number, a1: number) =>
  d3.arc()({ innerRadius: r0, outerRadius: r1, startAngle: a0, endAngle: a1 }) as string;
const polar = (r: number, a: number) => [Math.sin(a) * r, -Math.cos(a) * r];

const CODE = {
  lang: 'python' as const,
  caption: 'ml/src/predict.py: p10/p50/p90 quantile regressors, the cliff classifier and the survival (AFT) stint-life model',
  text: `p10 = _load_model(spec["degradation_regressor_p10"], version, mdir).predict(_mat("degradation_regressor_p10"))
p50 = _load_model(spec["degradation_regressor_p50"], version, mdir).predict(_mat("degradation_regressor_p50"))
p90 = _load_model(spec["degradation_regressor_p90"], version, mdir).predict(_mat("degradation_regressor_p90"))

# Quantile crossing guard: row-sort the trio so p10 <= p50 <= p90.
trio = np.sort(np.vstack([p10, p50, p90]).T, axis=1)

clf = _load_model(spec["cliff_classifier"], version, mdir)
proba = clf.predict_proba(_mat("cliff_classifier"))  # [n, 4] in CLIFF_CLASS_LABELS order
# CLIFF_CLASS_LABELS = ("0_to_2", "3_to_5", "6_plus", "none_in_stint")

life_bst = SV.load_booster(life_path)
life_scale = SV.aft_params(life_bst)["scale"]
life_margin = SV.margin(life_bst, _mat("stint_life_regressor"))
life = SV.laps_from_margin(life_margin, life_scale)
life_p10 = SV.laps_from_margin(life_margin, life_scale, S.STINT_LIFE_QUANTILES[0])
life_p90 = SV.laps_from_margin(life_margin, life_scale, S.STINT_LIFE_QUANTILES[2])`,
};

type Who = 'VER' | 'HAM';
const COL: Record<Who, string> = { VER: 'var(--rbr)', HAM: 'var(--merc)' };
const hard = TYRE.H.c;

function Clock({ who, step }: { who: Who; step: number }) {
  const p = P[who]!;
  const age = p.ageBronze, R = 168, w = 30;
  const o = (laps: number) => ang(laps);
  const flag = age + LEFT;
  const tick = (laps: number, r0: number, r1: number) => { const a = o(laps); const [x0, y0] = polar(r0, a), [x1, y1] = polar(r1, a); return { x0, y0, x1, y1 }; };
  const t50 = tick(age + p.remLifeP50!, R - w / 2 - 6, R + w / 2 + 6);
  const tf = tick(flag, R - w / 2 - 10, R + w / 2 + 22);
  const [lx, ly] = polar(R + w / 2 + 58, o(age + p.remLifeP50!));
  const [fx, fy] = polar(R + w / 2 + 54, o(flag));
  return (
    <svg viewBox="-270 -270 540 540" className="tyre-clock__ring">
      {/* the tyre */}
      <circle r={236} fill="#07090c" stroke="#1d242c" strokeWidth={2} />
      <circle r={R + w / 2 + 14} fill="none" stroke="#12171d" strokeWidth={2} />
      {Array.from({ length: 72 }, (_, i) => { const a = (i / 72) * Math.PI * 2; const [x0, y0] = polar(224, a), [x1, y1] = polar(236, a);
        return <line key={i} x1={x0} y1={y0} x2={x1} y2={y1} stroke="#1a2028" strokeWidth={5} />; })}
      <circle r={R} fill="none" stroke="#161c23" strokeWidth={w} />
      {/* laps used */}
      <path d={arc(R - w / 2, R + w / 2, 0, o(age))} fill={hard} opacity={0.92} />
      {/* uncertainty p10..p90 */}
      <g style={{ opacity: step >= 1 ? 1 : 0, transition: 'opacity .7s' }}>
        <path d={arc(R - w / 2, R + w / 2, o(age + p.remLifeP10!), o(Math.min(age + p.remLifeP90!, SCALE - 0.01)))} fill="var(--purple)" opacity={0.38} />
        <path d={arc(R - w / 2, R + w / 2, o(age), o(age + p.remLifeP10!))} fill="var(--purple)" opacity={0.8} />
        <line x1={t50.x0} y1={t50.y0} x2={t50.x1} y2={t50.y1} stroke="#fff" strokeWidth={6} />
        <text x={lx} y={ly + 5} textAnchor="middle" style={{ fill: 'var(--purple)', fontSize: 24, fontWeight: 700 }}>median {p.remLifeP50!.toFixed(0)}</text>
        <line x1={tf.x0} y1={tf.y0} x2={tf.x1} y2={tf.y1} stroke="var(--amber)" strokeWidth={5} />
        <text x={fx} y={fy + 5} textAnchor="middle" style={{ fill: 'var(--amber)', fontSize: 24, fontWeight: 700 }}>flag</text>
      </g>
      {/* centre */}
      <text y={-42} textAnchor="middle" style={{ fill: COL[who], fontSize: 30, fontWeight: 700, letterSpacing: '0.1em' }}>{who}</text>
      <text y={42} textAnchor="middle" className="tyre-clock__big">{age}</text>
      <text y={74} textAnchor="middle" style={{ fill: 'var(--text-2)', fontSize: 24 }}>laps old · hards</text>
    </svg>
  );
}

const CLASSES = [
  { k: 'p0to2', l: '0–2 laps', c: 'rgba(255,70,85,1)' },
  { k: 'p3to5', l: '3–5', c: 'rgba(255,70,85,0.62)' },
  { k: 'p6plus', l: '6+', c: 'rgba(255,70,85,0.3)' },
  { k: 'pNone', l: 'none', c: '#3b4753' },
] as const;

function ProbBar({ who }: { who: Who }) {
  const p = P[who]!;
  let acc = 0;
  return (
    <div className="tyre-clock__prob">
      <div className="tyre-clock__bar">
        {CLASSES.map((c) => { const v = p[c.k] as number; const left = acc; acc += v;
          return (
            <div key={c.k} style={{ left: `${left * 100}%`, width: `calc(${v * 100}% - 3px)`, background: c.c }}>
              {v >= 0.1 && <span>{Math.round(v * 100)}%</span>}
            </div>); })}
      </div>
    </div>
  );
}

/* whisker chart: remaining life with the 23 laps still to run */
function Whiskers({ step }: { step: number }) {
  const W = 520, H = 250, m = { l: 62, r: 16, t: 20, b: 52 };
  const x = d3.scaleLinear([0, 45], [m.l, W - m.r]);
  const rows: { who: Who; y: number }[] = [{ who: 'VER', y: 76 }, { who: 'HAM', y: 150 }];
  return (
    <svg viewBox={`0 0 ${W} ${H}`} width="100%" className="chart">
      {[0, 10, 20, 30, 40].map((t) => (
        <g key={t}><line x1={x(t)} x2={x(t)} y1={m.t} y2={H - m.b} stroke="rgba(255,255,255,0.07)" />
          <text x={x(t)} y={H - m.b + 24} textAnchor="middle" style={{ fontSize: 15 }}>{t}</text></g>
      ))}
      <text x={(m.l + W - m.r) / 2} y={H - 6} textAnchor="middle" style={{ fontSize: 15 }}>laps of life left (model, from lap 47)</text>
      <line x1={x(LEFT)} x2={x(LEFT)} y1={m.t} y2={H - m.b} stroke="var(--amber)" strokeWidth={3} strokeDasharray="7 5" />
      <text x={x(LEFT) + 8} y={m.t + 14} style={{ fill: 'var(--amber)', fontSize: 15, fontWeight: 700 }}>{LEFT} laps to run</text>
      {rows.map(({ who, y }) => { const p = P[who]!; return (
        <g key={who} style={{ opacity: step >= 1 ? 1 : 0, transition: 'opacity .7s' }}>
          <text x={m.l - 10} y={y + 5} textAnchor="end" style={{ fill: COL[who], fontSize: 18, fontWeight: 700 }}>{who}</text>
          <line x1={x(p.remLifeP10!)} x2={x(p.remLifeP90!)} y1={y} y2={y} stroke="var(--purple)" strokeWidth={10} strokeLinecap="round" opacity={0.45} />
          <circle cx={x(p.remLifeP50!)} cy={y} r={11} fill="#fff" stroke="var(--purple)" strokeWidth={4} />
          <text x={x(p.remLifeP10!)} y={y - 18} textAnchor="middle" style={{ fontSize: 15, fill: 'var(--text-2)' }}>{p.remLifeP10!.toFixed(1)}</text>
          <text x={x(p.remLifeP50!)} y={y + 36} textAnchor="middle" style={{ fontSize: 16, fill: '#fff', fontWeight: 700 }}>{p.remLifeP50!.toFixed(1)}</text>
          <text x={x(p.remLifeP90!)} y={y - 18} textAnchor="middle" style={{ fontSize: 15, fill: 'var(--text-2)' }}>{p.remLifeP90!.toFixed(1)}</text>
        </g>); })}
    </svg>
  );
}

function TyreClock({ step }: SlideProps) {
  const v = P.VER!, h = P.HAM!;
  const soonV = v.p0to2! + v.p3to5!;
  return (
    <SlideFrame
      kicker={<Kicker n="04" chapter="Know your tyres" role="Tyre engineer" />}
      title={<>Verstappen's tyre clock: a cliff is <em>likely</em>, its timing is not</>}
      radio={<Radio who="Tyre engineer" tone="purple">The model gives VER's hards a median of {v.remLifeP50!.toFixed(0)} more laps against {LEFT} to run, but its range is {v.remLifeP10!.toFixed(0)} to {v.remLifeP90!.toFixed(0)}. That is a risk, not a date.</Radio>}
      source="tyres.predictions (ml/mart_degradation_predictions, model v14 XGBoost + AFT survival), lap 47. Hungary HARD has no fitted history: priors come from other circuits."
    >
      <Panel variant="model" label="Model at lap 47 · life left" meta="1 ring = 64 laps" style={{ flex: 1 }} code={CODE}>
        <div className="tyre-clock__grid">
          {(['VER', 'HAM'] as Who[]).map((w) => (
            <div key={w} className="tyre-clock__col">
              <Clock who={w} step={step} />
              <Reveal at={2} step={step} style={{ width: '100%' }}>
                <div className="tyre-clock__plabel">chance the cliff starts in…</div>
                <ProbBar who={w} />
                <div className="tyre-clock__cls">{CLASSES.map((c) => <span key={c.k}><i style={{ background: c.c }} />{c.l}</span>)}</div>
              </Reveal>
            </div>
          ))}
        </div>
        <div className="tyre-clock__key"><i className="used" /> laps used <i className="band" /> p10–p90 life left <i className="med" /> median <i className="fl" /> chequered flag (lap 70)</div>
      </Panel>
      <div className="tyre-clock__side">
        <Panel variant="model" label="Life left vs the race" meta="p10 · p50 · p90" style={{ flex: '0 0 auto' }}>
          <Whiskers step={step} />
        </Panel>
        <Reveal at={2} step={step} style={{ flex: 1, display: 'flex' }}>
          <Panel label="Reading it" style={{ flex: 1 }}>
            <div className="kpi"><div className="v c-purple">{Math.round(soonV * 100)}%</div><div className="l">VER cliff within 5 laps</div></div>
            <p className="tyre-clock__p">Only {Math.round(v.pNone! * 100)}% say no cliff at all (HAM {Math.round(h.pNone! * 100)}%). Both hards are old, so a cliff threatens whoever stays out.</p>
            <p className="tyre-clock__p">Hungary's hard tyre has no fitted history, so these odds borrow from other circuits.</p>
          </Panel>
        </Reveal>
      </div>
    </SlideFrame>
  );
}

export const slide: SlideDef = {
  id: 'tyre-clock', title: "Verstappen's tyre clock", chapter: 'Know your tyres', steps: 2, scene: 'tyres', lap: 47, appendix: true,
  notes: `Still the tyre engineer. Last slide's question was how much fresh tyres are worth. This one asks: how long can Verstappen's hards last?

CLICK 0 [~15s]: Two tyres drawn as clocks. The white arc is laps already used: 22 for Verstappen, 16 for Hamilton. Twenty-three laps remain.

CLICK 1 [~25s]: Now the purple arc, from our ML model. The white tick is the median remaining life: about 14 laps for Verstappen, 16 for Hamilton. The amber tick is the chequered flag. Verstappen's median runs out about nine laps before it. But the purple band is wide: 5 to 38 laps. Key number: 13.9 laps median against 23 to run.

CLICK 2 [~20s]: The cliff probabilities: for Verstappen, 16% chance of a cliff within 2 laps and 43% in 3 to 5. Only 8% say no cliff. Be honest about it: Hungary's hard tyre has no fitted history, so these come from other circuits. The model says a cliff is likely, but it cannot say when. That uncertainty is exactly why we stress-test the call later.`,
  Component: TyreClock,
};

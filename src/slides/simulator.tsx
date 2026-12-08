import { useMemo, useState } from 'react';
import * as d3 from 'd3';
import type { SlideDef, SlideProps } from '../deck/types';
import { SlideFrame, Kicker, Radio, Reveal } from '../ui/Chrome';
import { Panel } from '../ui/Panel';
import { Num } from '../ui/atoms';
import { SIM, project, catchLap, breakEven, BREAK_EVEN_FLAT } from './_d/sim';
import './simulator.css';

const MIN = 0.2, MAX = 1.6;
const W = 1220, H = 420, M = { l: 74, r: 232, t: 16, b: 44 };
const FIRST_RACE = 49;                      // out-lap: the gap peaks here, then closes
const OBSERVED_MEAN = 1.109;                // not labelled on the slide; faint tick only (see DATA.md freshTyreDelta.observed)

const CODE = `// deck simulator (TypeScript): src/slides/_d/sim.ts
// gap HAM -> VER at the end of each lap (s, + = HAM behind)
function project(rate, fade = false, pitAfter = 47) {
  let g = gap0;                          // 1.023 s at the end of lap 47
  for (let lap = 47; lap <= 70; lap++) {
    if (lap === pitAfter + 1) g += loss * inShare;          // in-lap
    else if (lap === pitAfter + 2) g += loss * (1 - inShare); // out-lap
    else if (lap > pitAfter + 2)
      g -= Math.max(0, fade ? rate + slope * (lap - mid) : rate);
    out.push({ lap, gap: g });
  }
  return out;
}
// caught = first lap with gap <= 0.4 s   (ASSUMPTION: a pass needs this)
// break-even rate, flat advantage:
//   (gap0 + loss - 0.4) / (70 - 49)      // = 0.92 s per lap`;

function Simulator({ step }: SlideProps) {
  const [rate, setRate] = useState(SIM.modelRate);
  const [fade, setFade] = useState(false);

  const be = useMemo(() => breakEven(fade), [fade]);
  const pts = useMemo(() => project(rate, fade), [rate, fade]);
  const ptsBE = useMemo(() => project(be, fade), [be, fade]);
  const ptsC = useMemo(() => project(rate, fade, 50), [rate, fade]);
  const end = pts[pts.length - 1];
  const gap49 = pts.find((p) => p.lap === FIRST_RACE)!.gap;
  const caught = catchLap(pts);
  const recovered = gap49 - end.gap;
  const net = recovered - SIM.loss;
  const pays = caught !== null;

  /* ---- chart geometry: y = HAM ahead of VER (+) / behind (−) ---- */
  const x = d3.scaleLinear([SIM.startLap, SIM.lastLap], [M.l, W - M.r]);
  const y = d3.scaleLinear([-23, 15], [H - M.b, M.t]);
  const line = d3.line<{ lap: number; gap: number }>().x((p) => x(p.lap)).y((p) => y(-p.gap));
  const lineA = `M${x(SIM.startLap)},${y(-SIM.gap0)}L${x(SIM.lastLap)},${y(-SIM.gap0)}`;
  const catchPt = caught ? pts.find((p) => p.lap === caught)! : null;

  const frac = (v: number) => (v - MIN) / (MAX - MIN);
  const tickLeft = (v: number) => `calc(15px + (100% - 30px) * ${frac(v)})`;

  return (
    <SlideFrame
      kicker={<Kicker n="06" chapter="Make the call again" role="Strategy engineer" />}
      title={<span className="simulator__t">Fresh tyres must be worth <span className="amber nowrap">{BREAK_EVEN_FLAT.toFixed(1)} s a lap</span>. Our model says <span className="purple">{SIM.modelRate.toFixed(2)}</span>.</span>}
      radio={<Radio who="Strategy engineer" tone="purple">The stop only pays above about {BREAK_EVEN_FLAT.toFixed(1)} s a lap. Our tyre model says {SIM.modelRate.toFixed(2)}. So who is right?</Radio>}
      source="strategy.json simParams + atLap47 (gap 1.0 s, stop loss, 0.4 s pass threshold: an assumption) · tyre component from dbt int_pit_strategy_value / fct_lap_residuals · race.json gapHamVer"
      bodyStyle={{ gap: 0 }}
    >
      <Panel
        variant="model"
        label="Pit-stop simulator · HAM after a stop at lap 48"
        meta="projected gap to VER, laps 47–70"
        powerbi={{ page: 'Strategy & Pit Windows', visual: 'Pit window: projected gap' }}
        code={{ lang: 'ts', caption: 'deck simulator (TypeScript) · src/slides/_d/sim.ts · not the dbt model', text: CODE }}
        style={{ flex: 1 }}
        bodyStyle={{ display: 'flex', flexDirection: 'column', gap: 6 }}
      >
        {/* controls */}
        <div className="simulator__ctl">
          <div className="simulator__val">
            <span className="label">Fresh tyre pace advantage</span>
            <span className="simulator__big"><Num value={rate} dp={2} duration={0.3} /><i>s / lap</i></span>
          </div>
          <div className="simulator__slider">
            <input
              type="range" min={MIN} max={MAX} step={0.01} value={rate}
              onChange={(e) => setRate(parseFloat(e.target.value))}
              onPointerUp={(e) => e.currentTarget.blur()}
              aria-label="Fresh tyre pace advantage, seconds per lap"
            />
            <div className="simulator__marks">
              <span className="m model" style={{ left: tickLeft(SIM.modelRate) }}><b /><em>our tyre model {SIM.modelRate.toFixed(2)}</em></span>
              <span className="m obs" style={{ left: tickLeft(OBSERVED_MEAN) }}><b /></span>
              <span className={`m be ${step >= 1 ? 'on' : ''}`} style={{ left: tickLeft(be) }}><b /><em>break-even {be.toFixed(2)}</em></span>
              <span className="m end r" style={{ left: tickLeft(MAX) }}><em>{MAX.toFixed(1)} s</em></span>
            </div>
          </div>
          <div className="simulator__btns">
            <span className="simulator__row">
              <button type="button" onClick={(e) => { setRate(SIM.modelRate); e.currentTarget.blur(); }}>Our model</button>
              <button type="button" className={step >= 1 ? '' : 'hide'} onClick={(e) => { setRate(Math.ceil(be * 100) / 100); e.currentTarget.blur(); }}>Break-even</button>
            </span>
            <label className="simulator__fade">
              <input type="checkbox" checked={fade} onChange={(e) => { setFade(e.target.checked); e.currentTarget.blur(); }} />
              <span>Grows as VER's tyres age</span>
            </label>
          </div>
        </div>

        <div style={{ display: 'flex', gap: 22, flex: 1, minHeight: 0 }}>
          {/* chart */}
          <svg className="chart" viewBox={`0 0 ${W} ${H}`} style={{ width: W, height: H, flex: 'none' }} role="img"
            aria-label="Projected gap between Hamilton and Verstappen after a pit stop on lap 48">
            {/* grid + axis */}
            {[-20, -10, 10].map((v) => (
              <g key={v}><line x1={M.l} x2={W - M.r} y1={y(v)} y2={y(v)} stroke="rgba(255,255,255,0.07)" /><text x={M.l - 12} y={y(v) + 5} textAnchor="end">{v > 0 ? `+${v}` : `−${Math.abs(v)}`}</text></g>
            ))}
            <text x={M.l - 12} y={y(0) + 5} textAnchor="end" fill="var(--rbr)" style={{ fill: 'var(--rbr)' }}>0</text>
            <text x={14} y={y(10)} textAnchor="middle" transform={`rotate(-90 14 ${y(-4)})`} className="lbl" style={{ fontSize: 13 }}>
              <tspan x={14} y={y(-4)}>HAM vs VER (s) · ahead ↑ behind ↓</tspan>
            </text>
            {[47, 50, 55, 60, 65, 70].map((l) => (
              <g key={l}><line x1={x(l)} x2={x(l)} y1={H - M.b} y2={H - M.b + 6} stroke="var(--line-2)" /><text x={x(l)} y={H - M.b + 24} textAnchor="middle">{l}</text></g>
            ))}
            <text x={(M.l + W - M.r) / 2} y={H - 4} textAnchor="middle" className="lbl">lap (end of lap)</text>

            {/* pays-off region */}
            {caught && (
              <g>
                <rect x={x(caught)} y={M.t} width={x(SIM.lastLap) - x(caught)} height={H - M.b - M.t} fill="rgba(34,214,107,0.10)" />
                <text x={x(caught) + 8} y={M.t + 18} style={{ fill: 'var(--green)' }}>PAYS OFF · {SIM.lastLap - caught} laps in range</text>
              </g>
            )}

            {/* VER = level */}
            <line x1={M.l} x2={W - M.r} y1={y(0)} y2={y(0)} stroke="var(--rbr)" strokeWidth={2} />
            <rect x={M.l} y={y(0)} width={W - M.r - M.l} height={y(-SIM.thresh) - y(0)} fill="rgba(58,91,255,0.4)" />
            <text x={W - M.r + 12} y={y(0) - 4} style={{ fill: 'var(--rbr)', fontWeight: 700, fontSize: 15 }}>VER · level</text>
            <text x={M.l + 10} y={y(0) - 8} style={{ fontSize: 13 }}>HAM needs to get within {SIM.thresh} s of VER to pass (assumption)</text>

            {/* plans A and C (step 2) */}
            <g style={{ opacity: step >= 2 ? 1 : 0, transition: 'opacity .6s' }}>
              <path d={lineA} stroke="#8796a5" strokeWidth={2.5} strokeDasharray="7 6" fill="none" />
              <text x={W - M.r + 22} y={y(-SIM.gap0) + 18} style={{ fill: '#a9b6c2', fontWeight: 700, fontSize: 15 }}>Plan A · stay out</text>
              <text x={W - M.r + 22} y={y(-SIM.gap0) + 34} style={{ fontSize: 13 }}>stuck {SIM.gap0.toFixed(1)} s behind</text>
              <path d={line(ptsC) ?? ''} stroke="#8796a5" strokeWidth={2.5} strokeDasharray="2 6" strokeLinecap="round" fill="none" />
              <text x={x(52) + 12} y={y(-10)} style={{ fill: '#a9b6c2', fontWeight: 700, fontSize: 15 }}>Plan C · pit lap 51</text>
              <text x={x(52) + 12} y={y(-10) + 16} style={{ fontSize: 13 }}>same advantage, fewer laps</text>
            </g>

            {/* break-even line (step 1) */}
            <g style={{ opacity: step >= 1 ? 1 : 0, transition: 'opacity .6s' }}>
              <path d={line(ptsBE) ?? ''} stroke="var(--purple)" strokeWidth={2.5} strokeDasharray="9 6" fill="none" opacity={0.75} />
              <circle cx={x(SIM.lastLap)} cy={y(-ptsBE[ptsBE.length - 1].gap)} r={5} fill="none" stroke="var(--purple)" strokeWidth={2} />
              <g transform={`translate(${x(SIM.lastLap) - 10},${y(4.6)})`}>
                <text textAnchor="end" style={{ fill: 'var(--purple)', fontWeight: 700, fontSize: 17 }}>break-even {be.toFixed(2)} s/lap</text>
                <text textAnchor="end" y={18} style={{ fontSize: 13 }}>just reaches VER on lap {SIM.lastLap}</text>
              </g>
            </g>

            {/* the pit stop */}
            <text x={x(49) + 12} y={y(-8)} style={{ fill: 'var(--text-2)', fontSize: 15 }}>
              <tspan x={x(49) + 12}>the stop costs</tspan><tspan x={x(49) + 12} dy={17} style={{ fontWeight: 700 }}>~{SIM.loss.toFixed(0)} s</tspan>
            </text>

            {/* projected line */}
            <path d={line(pts) ?? ''} stroke="var(--purple)" strokeWidth={5} fill="none" strokeLinejoin="round" strokeLinecap="round" style={{ filter: 'drop-shadow(0 0 8px rgba(181,92,255,0.55))' }} />
            <circle cx={x(end.lap)} cy={y(-end.gap)} r={7} fill="var(--purple)" stroke="#120a1c" strokeWidth={2} />
            {!pays && (
              <g>
                <line x1={x(end.lap) + 10} x2={x(end.lap) + 10} y1={y(-end.gap) - 10} y2={y(0) + 6} stroke="var(--red)" strokeWidth={2} />
                <text x={x(end.lap) - 2} y={(y(-end.gap) + y(0)) / 2 + 4} textAnchor="end" style={{ fill: 'var(--red)', fontWeight: 700, fontSize: 18 }}>{end.gap.toFixed(1)} s short</text>
                <text x={x(end.lap) - 2} y={(y(-end.gap) + y(0)) / 2 + 22} textAnchor="end" style={{ fontSize: 14 }}>never catches VER</text>
              </g>
            )}
            {catchPt && (
              <g>
                <line x1={x(catchPt.lap)} x2={x(catchPt.lap)} y1={y(-catchPt.gap)} y2={H - M.b} stroke="var(--green)" strokeDasharray="4 4" />
                <circle cx={x(catchPt.lap)} cy={y(-catchPt.gap)} r={8} fill="var(--green)" stroke="#06140c" strokeWidth={2} />
                <text x={x(catchPt.lap)} y={H - M.b - 10} textAnchor="middle" style={{ fill: 'var(--green)', fontWeight: 700, fontSize: 17 }}>caught · lap {catchPt.lap}</text>
              </g>
            )}
            <text x={W - M.r + 22} y={y(-end.gap) - 2} style={{ fill: 'var(--purple)', fontWeight: 700, fontSize: 15 }}>HAM · pit lap 48</text>
            <text x={W - M.r + 22} y={y(-end.gap) + 14} style={{ fontSize: 13 }}>fresh mediums</text>
          </svg>

          {/* KPIs */}
          <div className="simulator__kpis">
            <div className={`simulator__status ${pays ? 'ok' : 'no'}`}>{pays ? 'Pays off' : 'Does not pay'}</div>
            <div className="kpi"><span className="l">Time recovered, laps 50–70</span><span className="v c-purple"><Num value={recovered} dp={1} duration={0.3} /><span className="u">s</span></span></div>
            <div className="kpi"><span className="l">Catch lap (within {SIM.thresh} s)</span>
              <span className={`v ${pays ? 'c-green' : 'c-red'}`}>{pays ? <Num value={caught!} dp={0} duration={0.3} /> : 'never'}</span></div>
            <div className="kpi"><span className="l">Net vs staying out</span>
              <span className={`v ${net >= 0 ? 'c-green' : 'c-red'}`}><Num value={net} dp={1} signed duration={0.3} /><span className="u">s</span></span>
              <span className="simulator__sub">time recovered − {SIM.loss.toFixed(1)} s stop loss</span></div>
          </div>
        </div>

        <Reveal at={3} step={step} className="simulator__foot">
          Illustrative model. Excludes safety-car risk, tyre warm-up and traffic after the stop. The 0.4 s pass threshold is an assumption.
        </Reveal>
      </Panel>
    </SlideFrame>
  );
}

export const slide: SlideDef = {
  id: 'simulator', title: 'Can fresh tyres win the race?', chapter: 'Make the call again', steps: 3, scene: 'sim', lap: 48,
  notes: `SPEAKER: Nikhil
CLICK 0 [~20s]
"Can fresh tyres win the race?" The slider is how many seconds a lap the fresh mediums beat Verstappen's old hards. The purple line is the gap to Verstappen after we pit: about 19 s to start, closing at the slider's rate. At our model's 0.37 s a lap it never gets there: about 12 s short at the flag. Drag slowly from 0.37. Do not mention 1.11 yet.

CLICK 1 [~12s]
The dashed line is the break-even: about 0.9 s a lap. Below it the stop costs the race, above it we catch Verstappen by lap 70. Say it: nine tenths of a second per lap.

CLICK 2 [~9s]
The grey lines are the other plans. Staying out keeps us 1.0 s behind: safe, but only P2. Waiting has fewer laps to recover.

CLICK 3 [~9s]
Caveat: this is illustrative, with no safety cars, tyre warm-up or traffic. The break-even is far above what our model believes. Is the model right? We ask the room again.`,
  Component: Simulator,
};

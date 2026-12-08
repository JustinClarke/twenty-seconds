import { useEffect, useMemo, useState } from 'react';
import * as d3 from 'd3';
import type { SlideDef, SlideProps } from '../deck/types';
import { SlideFrame, Kicker, Radio, Reveal } from '../ui/Chrome';
import { Panel } from '../ui/Panel';
import { Num, usePlayhead } from '../ui/atoms';
import { voteStore, type Votes } from '../deck/context';
import { STRATEGY, RACE } from '../data/types';
import { SIM, project, breakEven, catchLap } from './_d/sim';
import './verdict.css';

const P = STRATEGY.simParams;
const OBS = P.freshMediumOffset.observedMeanS ?? 1.109;
const MODEL = SIM.modelRate;
const BE = breakEven();
const ACT = P.actual.laps.map((lap, i) => ({ lap, gap: P.actual.gapS[i] }));
const gapAt = (lap: number) => ACT.find((d) => d.lap === lap)!.gap;
const PASS = RACE.events.find((e) => e.code === 'HAM' && e.kind === 'lead' && e.lap > 48)?.lap ?? 67;
const MARGIN = RACE.drivers.find((d) => d.code === 'VER')?.gapToWinnerS ?? 0;
const modelLimitCost = (STRATEGY.pitValue.find((r) => r.code === 'HAM' && r.actualPitLap === 48)?.opportunityCostS ?? 0).toFixed(1);
const STOP_COST = STRATEGY.atLap47.pitLossHamActualGapChangeS;

const W = 1080, H = 540, M = { l: 70, r: 36, t: 34, b: 56 };
const x = d3.scaleLinear().domain([47, 70]).range([M.l, W - M.r]);
const y = d3.scaleLinear().domain([-8, 24]).range([H - M.b, M.t]);
const clampY = (g: number) => y(Math.max(-8, Math.min(24, g)));
const line = d3.line<{ lap: number; gap: number }>().x((d) => x(d.lap)).y((d) => clampY(d.gap));

function useVotes(): { first: Votes; second: Votes } {
  const [, force] = useState(0);
  useEffect(() => { const f = () => force((n) => n + 1); voteStore.listeners.add(f); return () => { voteStore.listeners.delete(f); }; }, []);
  return { first: voteStore.first, second: voteStore.second };
}

function Verdict({ step }: SlideProps) {
  const modelPts = useMemo(() => project(MODEL), []);
  const bePts = useMemo(() => project(BE), []);
  const modelCatch = catchLap(modelPts);
  const actualToPass = ACT.filter((d) => d.lap <= PASS);
  const draw = usePlayhead(step >= 1, 2600);
  const shown = actualToPass.slice(0, Math.max(1, Math.round(draw * actualToPass.length)));
  const { first, second } = useVotes();
  const tot1 = first.A + first.B + first.C, tot2 = second.A + second.B + second.C;
  
  return (
    <SlideFrame
      kicker={<Kicker n="07" chapter="The verdict" role="Team principal" />}
      title={<>Fresh tyres were worth <em>{OBS.toFixed(2)} s</em> a lap. The stop <em>won the race.</em></>}
      radio={<Radio who="Pit wall">The call needed about <b className="c-amber">{BE.toFixed(1)} s</b> a lap. The tyres gave <b className="c-merc">{OBS.toFixed(2)}</b>, and Hamilton passed on lap {PASS}.</Radio>}
      source={<>strategy.simParams.actual · freshMediumOffset (observed laps 50–66 vs dbt tyre component) · deck simulator, stop loss {SIM.loss.toFixed(1)} s, pass within {SIM.thresh} s (assumption).</>}
    >
      <Panel label="Gap to Verstappen after the stop" meta="prediction vs reality" variant="timing"
        powerbi={{ page: 'Race Replay & Review', visual: 'Predicted vs actual gap' }} style={{ flex: '1 1 0' }}>
        <svg className="chart" viewBox={`0 0 ${W} ${H}`} width="100%" height="100%">
          <rect x={M.l} width={W - M.l - M.r} y={y(0)} height={y(-8) - y(0)} fill="rgba(0,210,190,0.07)" />
          {[-5, 0, 5, 10, 15, 20].map((v) => (
            <g key={v} className="grid"><line x1={M.l} x2={W - M.r} y1={y(v)} y2={y(v)} /><text x={M.l - 12} y={y(v)} dy="0.35em" textAnchor="end">{v > 0 ? `+${v}` : v}</text></g>
          ))}
          <line x1={M.l} x2={W - M.r} y1={y(0)} y2={y(0)} stroke="rgba(255,255,255,0.4)" strokeWidth={1.5} />
          <text x={x(50.2)} y={y(-2.2)} style={{ fill: 'var(--merc)' }}>HAM ahead ↓</text>
          <text x={x(50.2)} y={y(2.2)} className="lbl">HAM behind ↑</text>
          {[47, 50, 55, 60, 65, 70].map((l) => <text key={l} x={x(l)} y={H - M.b + 26} textAnchor="middle">{l}</text>)}
          <text x={(M.l + W - M.r) / 2} y={H - 4} textAnchor="middle">lap</text>
          <text x={M.l} y={M.t - 12} className="lbl">seconds behind Verstappen at the line</text>

          {/* what we knew at lap 47 */}
          <path d={line(modelPts) ?? ''} fill="none" stroke="var(--purple)" strokeWidth={3} strokeDasharray="9 7" />
          <text x={x(70) - 4} y={clampY(modelPts[modelPts.length - 1].gap) + 30} textAnchor="end" style={{ fill: 'var(--purple)' }} fontSize={17}>
            our tyre model · {MODEL.toFixed(2)} s/lap · {modelCatch ? `catch lap ${modelCatch}` : 'never catches'}
          </text>
          <path d={line(bePts) ?? ''} fill="none" stroke="var(--amber)" strokeWidth={2.5} strokeDasharray="3 6" />
          <text x={x(70) - 4} y={y(7.5)} textAnchor="end" style={{ fill: 'var(--amber)' }} fontSize={17}>break-even · {BE.toFixed(2)} s/lap</text>

          {/* reality */}
          <path d={line(shown) ?? ''} fill="none" stroke="var(--merc)" strokeWidth={5} strokeLinejoin="round" style={{ filter: 'drop-shadow(0 0 8px rgba(0,210,190,0.6))' }} />
          {step >= 1 && draw > 0.98 && (
            <g>
              <text x={x(49) + 14} y={clampY(gapAt(49)) - 30} style={{ fill: 'var(--merc)' }} fontSize={17}>actual · +{gapAt(49).toFixed(1)} s after the stop</text>
              <circle cx={x(PASS)} cy={clampY(gapAt(PASS))} r={10} fill="var(--merc)" stroke="#fff" strokeWidth={2.5} />
              <text x={x(PASS) - 22} y={clampY(gapAt(PASS)) - 4} textAnchor="end" style={{ fill: 'var(--text)' }} fontSize={20} fontWeight={700}>LAP {PASS} · HAMILTON LEADS</text>
              <text x={x(PASS) - 22} y={clampY(gapAt(PASS)) + 20} textAnchor="end" style={{ fill: 'var(--dim)' }} fontSize={15}>then VER pits for softs</text>
            </g>
          )}
        </svg>
      </Panel>

      <div className="verdict__side">
        <Reveal at={1} step={step} className="verdict__kpis">
          <div className="kpi"><span className="v c-merc"><Num value={OBS} dp={2} play={step >= 1} /><span className="u">s/lap</span></span><span className="l">fresh-tyre advantage · observed laps 50–66</span></div>
          <div className="verdict__vs">
            <span><b className="c-purple">{MODEL.toFixed(2)}</b> what our tyre model said</span>
            <span><b className="c-amber">{BE.toFixed(2)}</b> what we needed to win</span>
          </div>
        </Reveal>
        <Reveal at={2} step={step} className="verdict__row">
          <div className="kpi"><span className="v" style={{ fontSize: 64 }}>{PASS}</span><span className="l">pass lap</span></div>
          <div className="kpi"><span className="v" style={{ fontSize: 64 }}>{STOP_COST.toFixed(1)}<span className="u">s</span></span><span className="l">stop cost</span></div>
          <div className="kpi"><span className="v c-merc" style={{ fontSize: 64 }}>{MARGIN.toFixed(1)}<span className="u">s</span></span><span className="l">winning margin</span></div>
        </Reveal>
        <Reveal at={3} step={step} className="verdict__votes">
          <div className="label">The room's call · grey = first vote · amber = second</div>
          {tot1 + tot2 === 0 ? (
            <div className="verdict__novote">No hands counted on the vote slides. Ask the room: who said <b className="c-amber">pit</b>?</div>
          ) : (
            (['A', 'B', 'C'] as const).map((k) => (
              <div key={k} className={`verdict__vote ${k === 'B' ? 'win' : ''}`}>
                <span className="k">{k}</span>
                <span className="bar"><i style={{ width: `${tot1 ? (first[k] / tot1) * 100 : 0}%` }} className="r1" /><i style={{ width: `${tot2 ? (second[k] / tot2) * 100 : 0}%` }} className="r2" /></span>
                <span className="n">{first[k]} → {second[k]}</span>
              </div>
            ))
          )}
        </Reveal>
      </div>
    </SlideFrame>
  );
}

export const slide: SlideDef = {
  id: 'verdict', title: 'The verdict', chapter: 'The verdict', steps: 3, scene: 'podium', lap: 70,
  notes: `SPEAKER: Justin
CLICK 0, what we knew [~10s]
Two dashed lines are what we knew at lap 47. Purple is our tyre model: fresh mediums worth about ${MODEL.toFixed(2)} s a lap, so Hamilton never catches. Amber is the break-even: about ${BE.toFixed(1)} s a lap.

CLICK 1, what happened [~12s]
The teal line is reality. After the stop he was ${gapAt(49).toFixed(1)} s behind, then took about ${OBS.toFixed(1)} s a lap off Verstappen. Say it: ${OBS.toFixed(2)} seconds a lap, three times what our model said.

CLICK 2, the pass [~10s]
Lap ${PASS}, Hamilton leads. Verstappen then pitted for softs, so the official margin is ${MARGIN.toFixed(1)} s. The stop cost ${STOP_COST.toFixed(1)} s.

CLICK 3, the votes and what the model missed [~18s]
First round against second: whoever said B made the winning call. Be honest about our tool: our pit model scored this stop as "early" with a ${modelLimitCost} s opportunity cost, because it optimises tyre life and not track position, passing difficulty or the free-stop risk. Data informs the call, but you must model the right question.`,
  Component: Verdict,
};

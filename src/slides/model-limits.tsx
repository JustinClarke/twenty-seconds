import type { SlideDef, SlideProps } from '../deck/types';
import { SlideFrame, Kicker, Radio, Reveal } from '../ui/Chrome';
import { Panel } from '../ui/Panel';
import { STRATEGY, TYRES } from '../data/types';
import { SIM, breakEven } from './_d/sim';
import './model-limits.css';

const PV = STRATEGY.pitValue;
const ham = PV.find((r) => r.code === 'HAM' && r.actualPitLap === 48)!;
const ver = PV.find((r) => r.code === 'VER' && r.actualPitLap === 67)!;
const P = STRATEGY.simParams;
const OBS = P.freshMediumOffset.observedMeanS ?? 1.109;
const MODEL = SIM.modelRate;
const hardParams = (TYRES.compoundParams as any[]).find((c) => c.compound === 'H');
const wear: number | null = hardParams?.wearGradientSPerLap ?? null;
const onset: number | null = hardParams?.cliffOnsetLaps ?? null;
const p3 = STRATEGY.atLap47.hamToP3;
const never = (l: number | null) => (l == null || l > 70 ? 'never' : `lap ${l}`);

const CODE = `-- transform/models/.../int_pit_strategy_value.sql (header, trimmed)
-- Pit window opportunity cost.
-- For each driver stint, computes the optimal pit lap and the
-- seconds-cost of the actual pit decision vs the modelled optimum.
--
-- Identification: counterfactual cost calculation, not causal inference.
-- "What would the total time loss have been if pitted at lap L?"
-- and takes the argmin over every lap in the horizon.
--
-- optimal_pit_lap:    argmin_L Total_Cost(L) over the horizon.
-- opportunity_cost_s: Total_Cost(actual) - Total_Cost(optimal).
--   Non-negative by construction; pitting EARLY counts as a cost.
-- strategy_verdict: optimal / overran / undercut_forced / early / unknown.
--
-- Assumptions:
--   1. Cliff model (int_compound_cliff_predicted, via
--      dim_compounds_season) is the correct counterfactual.
--   2. Pit-lane loss is constant per circuit (int_pit_loss_circuit).
--   3. Undercut threat captured by gap_to_ahead (ignores overcut).`;

function ModelLimits({ step }: SlideProps) {
  return (
    <SlideFrame
      kicker={<Kicker n="07" chapter="The verdict" role="Team principal" />}
      title={<>Our own model called the winning stop <span className="purple">“early”</span></>}
      radio={<Radio tone="purple" who="Lesson">Data informs the call. You still have to model the right question: <b>position</b>, not race time.</Radio>}
      source={<>strategy.pitValue (int_pit_strategy_value, two-stint horizon) · freshMediumOffset · dim_compounds_season (Hungary 2019 hard = class default, 0 fitted stints).</>}
    >
      <Panel label="Model record · lap 48" variant="model" style={{ width: 600, flex: 'none' }}
        code={{ lang: 'sql', caption: 'transform/models · int_pit_strategy_value.sql', text: CODE }}>
        <div className="ml__record">
          <div className="ml__rowh"><span>HAM · stint {ham.stint} · {ham.compoundName}</span><span className="ml__stamp">{(ham.verdict ?? '').toUpperCase()}</span></div>
          <dl>
            <dt>actual stop</dt><dd>lap {ham.actualPitLap}</dd>
            <dt>model's best stop</dt><dd className="c-purple">{never(ham.optimalPitLap)}</dd>
            <dt>opportunity cost</dt><dd className="c-red">+{ham.opportunityCostS.toFixed(1)} s</dd>
            <dt>pit-lane loss used</dt><dd>{ham.pitLaneLossS.toFixed(1)} s</dd>
          </dl>
          <div className="ml__out">Outcome: <b className="c-merc">won the race</b></div>
          <div className="ml__ver">
            Same model, Verstappen's lap-{ver.actualPitLap} stop: <b className="c-purple">{ver.verdict}</b>, +{ver.opportunityCostS.toFixed(1)} s.
          </div>
        </div>
      </Panel>

      <div className="ml__cols">
        <Reveal at={1} step={step} className="ml__col model">
          <div className="label c-purple">What the model optimised</div>
          <ul>
            <li><b>Total race time</b> as if Hamilton raced alone.</li>
            <li>Tyres priced only as wear{wear != null ? <>: <b>{Number(wear).toFixed(3)} s/lap</b> on hards</> : null}, with a cliff {onset != null ? <>after <b>{Math.round(onset)} laps</b></> : 'far away'}. Hungary's hard curve is a class default, not fitted.</li>
            <li>Fresh mediums worth <b className="c-purple">{MODEL.toFixed(2)} s/lap</b>, so a {SIM.lossModel.toFixed(0)} s stop never pays back.</li>
          </ul>
        </Reveal>
        <Reveal at={1} step={step} className="ml__col race">
          <div className="label c-merc">What the race rewarded</div>
          <ul>
            <li><b>Position.</b> On equal tyres Hamilton could not pass. A stop was the only way past.</li>
            <li><b>A free stop.</b> {p3.gapS.toFixed(1)} s clear of {p3.code}, so the worst case was still P2.</li>
            <li>Fresh mediums worth <b className="c-merc">{OBS.toFixed(2)} s/lap</b>: {(OBS / MODEL).toFixed(1)}× the model, above the {breakEven().toFixed(2)} needed.</li>
          </ul>
        </Reveal>
        <Reveal at={2} step={step} className="ml__next">
          <div className="label">What we'd add next</div>
          <div className="ml__chips">
            <span><b>1</b> value of track position</span>
            <span><b>2</b> pass-probability model</span>
            <span><b>3</b> safety-car risk in the simulator</span>
            <span><b>4</b> fitted Hungary tyre curves</span>
          </div>
        </Reveal>
      </div>
    </SlideFrame>
  );
}

export const slide: SlideDef = {
  id: 'model-limits', title: 'Our model called it early', chapter: 'The verdict', steps: 2, scene: 'sim', lap: 70, appendix: true,
  notes: `[~90s] Be honest about our own tools; it's the most credible part of the talk.
Click 0: This is what our pit-strategy model wrote down for Hamilton's lap-48 stop: verdict "early", best stop "never", a cost of ${ham.opportunityCostS.toFixed(1)} seconds. The stop that won the race scores as a mistake. It says the same about Verstappen's last stop.
Click 1: Why? It optimises total race time as if Hamilton were alone on track. It prices tyres only as slow wear, and the Hungary hard-tyre curve is a default, not fitted, so it never sees the fade. And it values fresh mediums at ${MODEL.toFixed(2)} s a lap. The race rewarded something else: position. He could not pass on equal tyres, the stop was free because he was ${p3.gapS.toFixed(0)} s clear of third, and the tyres were worth ${OBS.toFixed(2)} s a lap.
Click 2: So the lesson isn't "models are wrong". It's that you have to model the right question. Next we'd add the value of track position, a pass-probability model, safety-car risk, and fitted tyre curves.`,
  Component: ModelLimits,
};

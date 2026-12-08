import type { ReactNode } from 'react';
import type { SlideDef, SlideProps } from '../deck/types';
import { SlideFrame, Kicker, Radio, Todo } from '../ui/Chrome';
import { Panel } from '../ui/Panel';
import { DRIVER, RACE, STRATEGY, TRAFFIC, TYRES } from '../data/types';
import './a3-limits.css';

const SIM = STRATEGY.simParams;
const ham2 = STRATEGY.pitValue.find((p) => p.code === 'HAM' && p.stint === 2)!;
const hard = TYRES.compoundParams.find((c) => c.compound === 'H')!;
const nSeparated = DRIVER.ratings2019.filter((d) => d.rankSeparated).length;

type Impact = 'high' | 'mid' | 'low';
const COL: Record<Impact, string> = { high: 'var(--amber)', mid: 'var(--purple)', low: 'var(--field)' };
interface Item { t: string; d: ReactNode; i: Impact }

const DATA: Item[] = [
  { t: 'FastF1 is unofficial timing data', d: <>Laps, telemetry and positions come from the public live-timing feed. The source has no stationary pit time (<b>stationaryS = null</b>).</>, i: 'mid' },
  { t: 'HAM lap-49 compound had to be fixed', d: <>The pit table says HARD to HARD. Bronze labels the out-lap HARD, age 18. We repaired it to MEDIUM. It is the only out-lap in the race that needed a fix.</>, i: 'high' },
  { t: 'Some laps are missing from the decomposition', d: <>Lap 1 and in/out laps carry no components. HAM has no rows on laps 1, 31, 32, 48, 49.</>, i: 'low' },
  { t: 'The replay map is interpolated', d: <>HAM and VER come from the 4.6 Hz position feed, resampled to 1 s and interpolated; the rest of the field is placed by lap fraction. Accurate to about 1–3 s of road. Cars in the pit lane are placed along the line.</>, i: 'low' },
];
const MODELS: Item[] = [
  { t: 'Dirty-air tax is a calibrated constant', d: <>Flat {TRAFFIC.summary.taxPerDirtyLapS} s x last lap&apos;s dirty-air share, flagged <b>unvalidated</b>. It totals {TRAFFIC.summary.totalTaxS.toFixed(2)} s over laps 32-47.</>, i: 'mid' },
  { t: 'Hard-tyre curve at Hungary 2019 is a class default', d: <>No fitted history (0 stints): wear {hard.wearGradientSPerLap} s/lap, cliff onset {hard.cliffOnsetLaps} laps. Lap-47 life intervals are wide on purpose.</>, i: 'high' },
  { t: 'Tyre-life model ignores track position', d: <>It prices tyres, not the 1 s gap or the pass. It calls the stop &ldquo;{ham2.verdict}&rdquo;, costing {ham2.opportunityCostS.toFixed(1)} s. We show this as the blind spot.</>, i: 'high' },
  { t: 'Driver ratings are not separated', d: <>Teammate-relative gaps only. {nSeparated} of {DRIVER.ratings2019.length} ranks are statistically separated from the next. No cross-team ranking.</>, i: 'mid' },
];
const STORY: Item[] = [
  { t: 'Scenario projections use hindsight', d: <>The simulator&apos;s tyre curves were fitted on the actual race laps, so Plan B looks better than a live strategist could have known.</>, i: 'high' },
  { t: 'The pass threshold is an assumption', d: <>HAM is &ldquo;through&rdquo; at a gap of {SIM.overtaking.passThresholdGapS} s outside pit laps. Evidence: 13 stuck laps at 0.35-1.3 s, then a pass at 0.38 s with a 2 s/lap edge.</>, i: 'high' },
  { t: 'Two pit-loss estimates disagree', d: <>Model {SIM.pitLossModelS.toFixed(1)} s vs HAM&apos;s measured {SIM.pitLossHamMeasuredS?.toFixed(1)} s (field median {RACE.meta.pitLossMeasuredMedianS?.toFixed(1)} s). The simulator runs both.</>, i: 'mid' },
  { t: 'Safety-car risk is outside the simulator', d: <>P(SC or VSC in the last 23 laps) = {(TRAFFIC.scHazard.pAtLeastOneLast23 * 100).toFixed(0)}% is shown, not simulated. None happened.</>, i: 'mid' },
];

function Col({ label, meta, items }: { label: string; meta: string; items: Item[] }) {
  return (
    <Panel label={label} meta={meta}>
      <div className="a3__list">
        {items.map((it) => (
          <div key={it.t} className="a3__item" style={{ ['--c' as never]: COL[it.i] }}>
            <h4>{it.t}</h4>
            <p>{it.d}</p>
          </div>
        ))}
      </div>
    </Panel>
  );
}

function A3Limits(_: SlideProps) {
  return (
    <SlideFrame
      kicker={<Kicker n="A3" chapter="Appendix · Assumptions and limits" />}
      title={<>What we <em>assumed</em>, and where the answer could be wrong</>}
      radio={<Radio who="Analyst" tone="purple">Every limit is named. Four of them are why the model called the stop early and the room should still make the call.</Radio>}
      source="Source: DATA.md caveats 1-8, strategy.simParams, tyres.compoundParams, traffic.summary, ml/model_card.yml limitations."
    >
      <div className="a3">
        <div className="a3__cols">
          <Col label="About the data" meta="4 items" items={DATA} />
          <Col label="About the models" meta="model card v14" items={MODELS} />
          <Col label="About the story" meta="simulator + verdict" items={STORY} />
        </div>
        <div className="a3__key">
          <span><i style={{ background: COL.high }} />bears directly on the lap-47 call</span>
          <span><i style={{ background: COL.mid }} />changes a number</span>
          <span><i style={{ background: COL.low }} />context</span>
        </div>
        <div className="a3__ethics">
          <span className="lbl">Ethics and licence</span>
          <span>
            <Todo note="confirm licence wording"><b>FastF1 is an unofficial library.</b> Formula 1 timing data is © Formula One group, used here for non-commercial education (fair use).</Todo>{' '}
            Only public driver names and lap times. The off-the-pace code is AGPL-3.0.
          </span>
        </div>
      </div>
    </SlideFrame>
  );
}

export const slide: SlideDef = {
  id: 'a3-limits', title: 'A3 · Assumptions and limits', chapter: 'Appendix', steps: 0, scene: 'sim', lap: null, appendix: true,
  notes: `Q&A backup. Three groups. Data: unofficial FastF1, one repaired compound label (HAM lap 49). Models: the dirty-air tax is a constant, the hard-tyre curve at Hungary is a class default, and the tyre-life model cannot see track position. Story: the simulator is fitted on the race it replays, the pass threshold is an assumption, pit loss is 22.0 modelled vs 18.8 measured, and safety cars are not simulated.
If asked about the licence: FastF1 is unofficial, F1 data belongs to Formula One, we use it for education only.`,
  Component: A3Limits,
};

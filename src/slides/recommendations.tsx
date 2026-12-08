import type { SlideDef, SlideProps } from '../deck/types';
import { SlideFrame, Kicker, Radio, Reveal } from '../ui/Chrome';
import { STRATEGY, TRAFFIC } from '../data/types';
import { SIM } from './_d/sim';
import { breakEven } from './_a/shared';
import './recommendations.css';

const A47 = STRATEGY.atLap47;
const P = STRATEGY.simParams;
const OBS = P.freshMediumOffset.observedMeanS ?? 1.109;
const MODEL = SIM.modelRate;
const BE = breakEven();
const hung = TRAFFIC.circuitDifficulty.circuits.find((c) => c.isHungaroring)!;
const ham = STRATEGY.pitValue.find((r) => r.code === 'HAM' && r.actualPitLap === 48)!;
const pSC = Math.round(TRAFFIC.scHazard.pAtLeastOneLast23 * 100);

interface Rec { tag: string; head: string; why: string; num: string; unit: string; color: string }
const RECS: Rec[] = [
  { tag: 'RACE', head: 'Take the free stop when the risk is asymmetric', why: 'Stay out and P2 is near-certain. Pit and P2 is the worst case.',
    num: `${A47.hamToP3.gapS.toFixed(1)} s`, unit: `clear of P3 vs a stop of about ${A47.pitLossHamMeasuredS?.toFixed(0) ?? '19'} s`, color: 'var(--merc)' },
  { tag: 'RACE', head: 'Measure the fresh-tyre gain from live laps, not the model prior', why: 'The tyre model had no fitted hard-tyre history at Hungary.',
    num: `${OBS.toFixed(2)} vs ${MODEL.toFixed(2)}`, unit: 's per lap, observed vs model', color: 'var(--purple)' },
  { tag: 'RACE', head: 'Model track position and passing difficulty, not just tyre life', why: 'Our strategy model scored the winning stop as "early".',
    num: `${hung.overtakeRank}rd of ${TRAFFIC.circuitDifficulty.hungaroring.of}`, unit: `hardest to pass · model's opportunity cost ${ham.opportunityCostS.toFixed(1)} s`, color: 'var(--amber)' },
  { tag: 'RACE', head: 'Decide against a pre-computed break-even on a live dashboard', why: 'Know the number before lap 47, then watch it move.',
    num: `${BE.perLap.toFixed(1)} s / lap`, unit: `break-even · safety car chance ${pSC}%`, color: 'var(--amber)' },
  { tag: 'BUSINESS', head: 'Treat any upfront cost as a payback problem', why: 'Cost ÷ periods left = the return needed. Then model the right question.',
    num: `${BE.gapAfter.toFixed(1)} ÷ ${BE.lapsToCatch}`, unit: `= ${BE.perLap.toFixed(2)} s per lap to break even`, color: 'var(--green)' },
];

function Recommendations({ step }: SlideProps) {
  return (
    <SlideFrame
      kicker={<Kicker n="07" chapter="The verdict" role="Team principal" />}
      title={<>Take the free stop. <em>Measure, don't assume.</em></>}
      radio={<Radio who="Pit wall">Data informs the call, but you have to model the right question.</Radio>}
      source="strategy.atLap47 (gap to P3, stop loss), strategy.simParams.freshMediumOffset (observed laps 50–66), traffic.circuitDifficulty, strategy.pitValue (HAM lap 48), traffic.scHazard, race.gapHamVer."
      bodyStyle={{ flexDirection: 'column', gap: 12, marginTop: 24 }}
    >
      {RECS.map((r, i) => (
        <Reveal key={i} at={i} step={step} className="rec__row" style={{ flex: 1, minHeight: 0 }}>
          <div className="rec__n" style={{ color: r.color }}>{i + 1}</div>
          <div className="rec__t">
            <div className="rec__tag" style={{ color: r.color }}>{r.tag}</div>
            <div className="rec__h">{r.head}</div>
            <div className="rec__w">{r.why}</div>
          </div>
          <div className="rec__e">
            <div className="rec__num" style={{ color: r.color }}>{r.num}</div>
            <div className="rec__u">{r.unit}</div>
          </div>
        </Reveal>
      ))}
    </SlideFrame>
  );
}

export const slide: SlideDef = {
  id: 'recommendations', title: 'Take the free stop. Measure, don\'t assume.', chapter: 'The verdict', steps: 4, scene: 'podium', lap: null,
  notes: `SPEAKER: Justin
CLICK 0, rule 1 [~10s]
Take the free stop when the risk is asymmetric. Hamilton was 38.9 s clear of third and a stop cost about 19, so P2 was safe either way.

CLICK 1, rule 2 [~8s]
Measure the fresh-tyre gain from live laps. Observed 1.11 s a lap, our model said 0.37.

CLICK 2, rule 3 [~8s]
Model track position and passing difficulty, not only tyre life. Third hardest of 32 tracks, and our model scored the winning stop as early.

CLICK 3, rule 4 [~7s]
Decide against a break-even you computed beforehand, on a live dashboard. 0.9 s a lap.

CLICK 4, the business lesson [~7s]
Any invest-now, recover-later decision is a payback problem: cost divided by periods left is the return you need each period. And model the right question.`,
  Component: Recommendations,
};

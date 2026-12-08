import type { SlideDef, SlideProps } from '../deck/types';
import { SlideFrame, Kicker, Radio, Reveal } from '../ui/Chrome';
import { STRATEGY, TRAFFIC } from '../data/types';
import { breakEven } from './_a/shared';
import { Desk, PlanCard, ShareBar } from './_d/desk';
import { SIM } from './_d/sim';
const SC = STRATEGY.simParams.scenarios;
import './the-call.css';

const A47 = STRATEGY.atLap47;
const BE = breakEven();
const P_SC = Math.round(TRAFFIC.scHazard.pAtLeastOneLast23 * 100);

function TheCall({ step }: SlideProps) {
  return (
    <SlideFrame
      kicker={<Kicker n="01" chapter="The call" role="Chief strategist" />}
      title={<>Lap {A47.lap}. <em>Your call.</em></>}
      radio={<Radio who="Pit wall" tone="amber">Make the call, strategist.</Radio>}
      source="race.json (lap times, tyre ages, pits) · strategy.json atLap47 (gaps, laps remaining) · pit stop loss = HAM's measured stop, 2019 Hungarian GP"
      bodyStyle={{ gap: 28 }}
    >
      <Desk />
      <div style={{ position: 'relative', flex: 1, minWidth: 0 }}>
        {/* step 0: the briefing, so the presenter can talk through the numbers first */}
        <div className={`the-call__brief ${step >= 1 ? 'off' : ''}`}>
          <div className="the-call__q">
            Hamilton is <b>{A47.hamVer.gapS.toFixed(1)} s</b> behind Verstappen.<br />
            <b>{A47.lapsRemaining} laps</b> to go. Both on hard tyres.
          </div>
          <div className="the-call__frame">
            <b>A payback decision.</b> Invest ~{BE.gapAfter.toFixed(0)} s now, earn it back every lap: break-even is about <b>{BE.perLap.toFixed(1)} s a lap</b>. We decide under uncertainty: safety car ~{P_SC}%, tyre gain unknown.
          </div>
          <div className="the-call__gloss">
            <p><b>Hards</b> last longer but are slower each lap. <b>Mediums</b> are faster and wear out sooner.</p>
            <p><b>Pit stop loss</b> is the time lost driving through the pit lane and changing tyres.</p>
            <p><b>Gap behind</b> is how far the next car is from Hamilton: the room should spot what that allows.</p>
          </div>
        </div>
        <Reveal at={1} step={step} style={{ position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column', gap: 22 }}>
          <div style={{ display: 'flex', gap: 22, flex: 1, minHeight: 0 }}>
            <PlanCard k="A" round="first" strip={{ pit: null, caption: 'hards to the flag' }} bet="Hamilton can pass him on track." title="Stay out and attack Verstappen" sub="Keep the hards. Try to pass on track." />
            <PlanCard k="B" round="first" strip={{ pit: SC.B.pitLap, caption: 'stop now, then mediums' }} bet="Fresh tyres win back the time lost in the pits." title="Pit now for fresh mediums" sub={<>Give up ~{SIM.loss.toFixed(0)} s in the pits. Get faster tyres.</>} />
            <PlanCard k="C" round="first" strip={{ pit: SC.C.pitLap, caption: 'stop in a few laps' }} bet="Verstappen's old tyres fade before ours do." title="Wait a few laps, then pit" sub="Keep the gap alive. Stop later, with fewer laps left." />
          </div>
          <ShareBar round="first" />
        </Reveal>
      </div>
    </SlideFrame>
  );
}

export const slide: SlideDef = {
  id: 'the-call', title: 'Lap 47. Your call.', chapter: 'The call', steps: 1, scene: 'pitwall', lap: 47,
  notes: `SPEAKER: Justin
CLICK 0, the situation and the framing [~28s]
"Lap 47 of 70. You are the chief strategist. Hamilton is second, 1.0 s behind Verstappen, both on hards, 23 laps to go." Point at the desk: a stop costs about 19 s, and Leclerc is 38.9 s behind. Do not say what that means yet. Then the business framing, one sentence: "This is a payback decision. Invest about 19 seconds now, earn it back a little every lap, and the break-even is about 0.9 seconds a lap. We decide under uncertainty: a safety car is about 42% likely and the tyre gain is unknown. Same logic as any invest-now, recover-later decision." Key numbers: 19 s, 0.9 s per lap, 42%.

CLICK 1, the first vote [~27s]
Reveal the three plans. "A: stay out and attack. B: pit now for fresh mediums. C: wait a few laps, then pit. Raise a hand for one." Click the card once per hand (shift-click or right-click removes one). Read the result aloud: "Hold on to that. We will ask again after the evidence." Key number: the first-vote split.`,
  Component: TheCall,
};

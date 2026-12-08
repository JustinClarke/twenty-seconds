import type { SlideDef, SlideProps } from '../deck/types';
import { SlideFrame, Kicker, Radio, Reveal } from '../ui/Chrome';
import { STRATEGY, CAR, TRAFFIC } from '../data/types';
import { Desk, PlanCard, ShareBar, useVotes } from './_d/desk';
import { BREAK_EVEN_FLAT, SIM } from './_d/sim';
import './call-again.css';

const SC = STRATEGY.simParams.scenarios;
const A47 = STRATEGY.atLap47;
const carGain = CAR.hungary.mercedesVsRedBull.mercedesAdvantageS;
const pass = TRAFFIC.circuitDifficulty.hungaroring;

function CallAgain({ step }: SlideProps) {
  const first = useVotes('first');
  return (
    <SlideFrame
      kicker={<Kicker n="06" chapter="Make the call again" role="Strategy engineer" />}
      title={<>Same lap. <em>Same question.</em> New evidence.</>}
      radio={<Radio who="Pit wall" tone="amber">Make the call again, strategist.</Radio>}
      source={<>strategy.json atLap47 · car.json hungary (structural pace) · traffic.json circuitDifficulty · break-even from the simulator (assumes a pass needs the gap ≤ {SIM.thresh} s)</>}
      bodyStyle={{ gap: 26 }}
    >
      <div style={{ display: 'flex', flexDirection: 'column', gap: 20, width: 500, flex: 'none', minHeight: 0 }}>
        <Desk compact width={500} />
        <Reveal at={1} step={step} className="call-again__risk">
          <div className="call-again__risk-h">The risk is not symmetric</div>
          <div className="call-again__risk-r stay"><b>Stay out</b><span>P2 almost certain.</span></div>
          <div className="call-again__risk-r pit"><b>Pit</b><span>P2 at worst. P1 if the tyres pay.</span></div>
        </Reveal>
      </div>
      <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 18 }}>
        <div style={{ display: 'flex', gap: 20, flex: 1, minHeight: 0 }}>
          <PlanCard compact k="A" round="second" ghost={first} strip={{ pit: null, caption: 'hards' }} title="Stay out and attack"
            lines={[<>Car only <b>{carGain.toFixed(2)} s/lap</b> faster</>, <>{ordinal(pass.rank)} hardest of {pass.of} tracks to pass → <b>stuck in P2</b></>]} />
          <PlanCard compact k="B" round="second" ghost={first} strip={{ pit: SC.B.pitLap, caption: 'mediums' }} title="Pit now for mediums"
            lines={[<>Free stop: <b>{A47.hamToP3.gapS.toFixed(1)} s</b> clear of P3</>, <>Needs more than <b>{BREAK_EVEN_FLAT.toFixed(1)} s/lap</b> from the tyres</>]} />
          <PlanCard compact k="C" round="second" ghost={first} strip={{ pit: SC.C.pitLap, caption: 'mediums' }} title="Wait, then pit"
            lines={[<>Fewer laps left to win the time back</>, <>More wear on VER's hards, now <b>{A47.hamVer.verTyreLife} laps</b> old</>]} />
        </div>
        <ShareBar round="second" ghost={first} />
      </div>
    </SlideFrame>
  );
}

function ordinal(n: number) { return n + (n % 10 === 1 && n !== 11 ? 'st' : n % 10 === 2 && n !== 12 ? 'nd' : n % 10 === 3 && n !== 13 ? 'rd' : 'th'); }

export const slide: SlideDef = {
  id: 'call-again', title: 'Make the call again', chapter: 'Make the call again', steps: 1, scene: 'pitwall', lap: 47,
  notes: `SPEAKER: Nikhil
CLICK 0, the second vote [~25s]
"Same lap, same desk, three new facts. The Mercedes is only 0.14 s a lap faster and the Hungaroring is third hardest to pass, so plan A means staying P2. The stop is nearly free: Leclerc is 38.9 s behind and a stop costs about 19. And plan B pays only if the tyres are worth more than 0.9 s a lap. Our model said 0.37. Raise your hands." Count them. The ghost bars show the first vote.

CLICK 1, the risk [~20s]
Stay out and P2 is almost certain. Pit and the worst case is still P2, but P1 if the tyres pay. Who moved, and why? Then hand over to Justin for the replay.`,
  Component: CallAgain,
};

import type { SlideDef, SlideProps } from '../deck/types';
import { SlideFrame, Kicker, Radio, Reveal } from '../ui/Chrome';
import { Panel } from '../ui/Panel';
import { TyreIcon } from '../ui/atoms';
import { RACE } from '../data/types';
import './f1-primer.css';

const CARS = RACE.drivers.length;
const LAPS = RACE.meta.laps;
const MEAS = RACE.meta.pitLossMeasuredMedianS as number;
const PIT = Math.round(MEAS / 5) * 5; // "about 20 s"
const LAP_S = Math.round(RACE.meta.winnerTotalTimeS / LAPS); // average lap of the winner

function Rule({ n, title, children, step, at }: { n: string; title: string; children: React.ReactNode; step: number; at: number }) {
  return (
    <Reveal at={at} step={step} style={{ flex: 1, minWidth: 0, display: 'flex' }}>
      <Panel label={`Rule ${n}`} meta={title} style={{ flex: 1 }} bodyStyle={{ display: 'flex', flexDirection: 'column' }}>
        {children}
      </Panel>
    </Reveal>
  );
}

function F1Primer({ step }: SlideProps) {
  return (
    <SlideFrame
      kicker={<Kicker n="01" chapter="The call" role="Chief strategist" />}
      title={<>Four rules decide this race</>}
      radio={
        <Reveal at={4} step={step}>
          <Radio tone="amber">Everything today is one question: is a pit stop worth {PIT} seconds?</Radio>
        </Reveal>
      }
      source={`race.json (${CARS} drivers, ${LAPS} laps, winner's average lap ${LAP_S} s, pit stop loss: median of measured green-flag stops ${MEAS.toFixed(1)} s, rounded). Rules: FIA Formula 1 regulations.`}
      bodyStyle={{ gap: 22 }}
    >
      <Rule n="1" title="The race" step={step} at={0}>
        <div className="f1p__big"><b>{CARS}</b> cars</div>
        <div className="f1p__big"><b>{LAPS}</b> laps</div>
        <div className="f1p__grid">{Array.from({ length: CARS }, (_, i) => <i key={i} />)}</div>
        <p className="f1p__p">First car past the flag wins. Nobody gets a reset: you gain or lose time every lap.</p>
      </Rule>
      <Rule n="2" title="The tyres" step={step} at={1}>
        <div className="f1p__big"><b>2</b> dry types</div>
        <div className="f1p__tyres">
          {[['S', 'Soft', 'fast, wears quickly', 0.3], ['M', 'Medium', 'in between', 0.6], ['H', 'Hard', 'slow, lasts', 1]].map(([c, n, d, w]) => (
            <div key={c as string} className="f1p__tyre">
              <TyreIcon c={c as string} size={38} />
              <div className="f1p__tn"><b>{n as string}</b><span>{d as string}</span></div>
              <div className="f1p__life"><i style={{ width: `${(w as number) * 100}%`, background: `var(--${n === 'Soft' ? 'soft' : n === 'Medium' ? 'medium' : 'hard'})` }} /></div>
            </div>
          ))}
          <div className="f1p__cap">bar = how long it lasts (schematic)</div>
        </div>
        <p className="f1p__p">Each driver must use two different dry types in a race.</p>
      </Rule>
      <Rule n="3" title="The pit stop" step={step} at={2}>
        <div className="f1p__big amber"><b>~{PIT}</b> s lost</div>
        <div className="f1p__cmp">
          <div><span className="l">one lap</span><div className="f1p__b" style={{ width: '100%' }}>~{LAP_S} s</div></div>
          <div><span className="l">one pit stop</span><div className="f1p__row"><div className="f1p__b amber" style={{ width: `${(PIT / LAP_S) * 100}%` }} /><span className="f1p__bv">~{PIT} s</span></div></div>
        </div>
        <p className="f1p__p">You lose time now to get fresh tyres. They only pay back over later laps.</p>
      </Rule>
      <Rule n="4" title="Passing" step={step} at={3}>
        <div className="f1p__big"><b>≤1</b> s for DRS</div>
        <svg className="f1p__svg" viewBox="0 0 360 130">
          <path d="M120 60 L240 22 L240 98 Z" fill="rgba(255,255,255,0.07)" />
          <path d="M120 60 L240 22 M120 60 L240 98" stroke="var(--dim)" strokeWidth={2} strokeDasharray="5 6" />
          <rect x="60" y="48" width="60" height="24" rx="8" fill="var(--rbr)" />
          <rect x="250" y="48" width="60" height="24" rx="8" fill="var(--merc)" />
          <text x="90" y="36" textAnchor="middle" fill="var(--rbr)" fontSize="20" fontWeight="700">VER</text>
          <text x="280" y="36" textAnchor="middle" fill="var(--merc)" fontSize="20" fontWeight="700">HAM</text>
          <text x="196" y="116" textAnchor="middle" fill="var(--dim)" fontSize="19">dirty air</text>
        </svg>
        <p className="f1p__p"><b>DRS</b> (a wing flap that adds speed) needs you within 1 s. <b>Dirty air</b> robs the follower of grip.</p>
      </Rule>
    </SlideFrame>
  );
}

export const slide: SlideDef = {
  id: 'f1-primer', title: 'Four rules decide this race', chapter: 'The call', steps: 4, scene: 'pitwall', lap: null,
  notes: `SPEAKER: Justin
CLICK 0, the setup [~6s]
"If you have never watched F1, four rules are enough." Rule 1: 20 cars, 70 laps, first past the flag wins.

CLICK 1, rule 2: tyres [~7s]
Soft is fast but wears out quickly, hard is slow but lasts. Each driver must use two different dry types.

CLICK 2, rule 3: the pit stop [~7s]
Changing tyres costs about 20 seconds in the pit lane. You lose time now to get fresh tyres.

CLICK 3, rule 4: passing [~8s]
Passing is hard. DRS, a flap that adds speed, only works within one second. And following closely costs grip, called dirty air.

CLICK 4, the one question [~7s]
Read the line slowly: "Everything today is one question: is a pit stop worth 20 seconds?" Then move to the race so far.`,
  Component: F1Primer,
};

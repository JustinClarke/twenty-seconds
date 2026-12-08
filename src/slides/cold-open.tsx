import { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import type { SlideDef, SlideProps } from '../deck/types';
import { useDeck } from '../deck/context';
import { TimingTower, DRIVER_COLOR, type TowerRow } from '../ui/atoms';
import { RACE, STRATEGY } from '../data/types';
import { localClockAtLapEnd, TEAM_OF } from './_a/shared';
import './cold-open.css';

const LAP = STRATEGY.atLap47.lap;
const dateStr = new Date(RACE.meta.date + 'T12:00:00Z').toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).toUpperCase();
const DATELINE = `${dateStr} · ${RACE.meta.circuit.toUpperCase()}, ${RACE.meta.location.split(',')[0].toUpperCase()}`;
const CLOCK = `${localClockAtLapEnd(LAP)} LOCAL · END OF LAP ${LAP}`;

/** types `text` one character at a time once `run` is true (instant in capture mode) */
function useTyped(text: string, run: boolean, delayMs: number, cps = 38) {
  const { capture } = useDeck();
  const [n, setN] = useState(capture ? text.length : 0);
  useEffect(() => {
    if (capture) { setN(text.length); return; }
    if (!run) { setN(0); return; }
    let iv = 0;
    const to = window.setTimeout(() => {
      iv = window.setInterval(() => setN((k) => { if (k >= text.length) { window.clearInterval(iv); return k; } return k + 1; }), 1000 / cps);
    }, delayMs);
    return () => { window.clearTimeout(to); window.clearInterval(iv); };
  }, [text, run, delayMs, cps, capture]);
  return n;
}

function Line({ at, run, children }: { at: number; run: boolean; children: React.ReactNode }) {
  const { capture } = useDeck();
  return (
    <motion.p className="cold__line"
      initial={capture ? false : { opacity: 0, y: 26, filter: 'blur(8px)' }}
      animate={run ? { opacity: 1, y: 0, filter: 'blur(0px)' } : { opacity: 0, y: 26, filter: 'blur(8px)' }}
      transition={{ duration: capture ? 0 : 0.9, delay: run && !capture ? at : 0, ease: [0.22, 1, 0.36, 1] }}>
      {children}
    </motion.p>
  );
}

function ColdOpen({ step, active }: SlideProps) {
  const run = active;
  const d1 = useTyped(DATELINE, run, 500);
  const d2 = useTyped(CLOCK, run && d1 >= DATELINE.length, 150);
  const typingDone = d1 >= DATELINE.length && d2 >= CLOCK.length;

  const order = STRATEGY.atLap47.order.slice(0, 8);
  const rows: TowerRow[] = order.map((c) => ({
    code: c.code, color: c.code === 'VER' ? 'var(--rbr)' : DRIVER_COLOR[c.code] ?? TEAM_OF[c.code] ?? '#888',
    gap: c.pos === 1 ? 'LEADER' : `+${c.gapToLeaderS.toFixed(3)}`, compound: c.compound ?? undefined, age: c.tyreLife,
    highlight: c.code === 'HAM' ? 'us' : c.code === 'VER' ? 'them' : null,
  }));
  const gap = STRATEGY.atLap47.hamVer.gapS;
  const toP3 = STRATEGY.atLap47.hamToP3.gapS;
  const dim = step >= 2;

  return (
    <div className="cold">
      <div className={dim ? 'cold__dim' : ''} style={{ position: 'absolute', inset: 0, transition: 'opacity 0.9s var(--ease)' }}>
        <div className="cold__dateline">
          {DATELINE}
          <br />
          <b>{CLOCK.slice(0, d2)}</b>
          <span className={`cold__caret ${typingDone ? 'blink' : ''}`} style={{ opacity: d1 === 0 ? 0 : 1 }} />
        </div>
        <div className="cold__lines">
          <Line at={3.4} run={run}>You're on the <em>Mercedes</em> pit wall.</Line>
          <Line at={4.6} run={run}>Your driver, Lewis Hamilton, is second.</Line>
          <Line at={5.8} run={run}>He has the faster car. He can't get past.</Line>
          <motion.p className="cold__sub"
            initial={false} animate={{ opacity: run ? 1 : 0 }} transition={{ delay: run ? 7 : 0, duration: 0.8 }}>
            <b>HAM</b> is <b>+{gap.toFixed(3)} s</b> behind <i>VER</i> · <b>{toP3.toFixed(1)} s</b> clear of third
          </motion.p>
        </div>
        <div className={`cold__ask reveal ${step >= 1 ? '' : 'off'}`}>
          <b>{STRATEGY.atLap47.lapsRemaining} laps to go.</b> Your driver wants to win.<br />Your team principal wants an answer.
        </div>
        <div className={`cold__tower ${step >= 1 ? '' : 'cold__off'}`}>
          <div className="cold__tower-cap"><span>LIVE TIMING</span><b>● LAP {LAP}</b></div>
          <TimingTower rows={rows} lap={LAP} total={RACE.meta.laps} width={470} rowH={58} />
          <div className="cold__tower-cap" style={{ marginTop: 12, marginBottom: 0, letterSpacing: '0.08em', fontSize: 16 }}>
            <span>GAP TO LEADER · TYRE · AGE (LAPS)</span>
          </div>
        </div>
      </div>
      <div className={`cold__q ${step >= 2 ? '' : 'cold__off'}`}>
        <div>What do you <span>do</span>?<small>LAP {LAP} · {STRATEGY.atLap47.lapsRemaining} TO GO · P2 · +{gap.toFixed(3)} S</small></div>
      </div>
    </div>
  );
}

export const slide: SlideDef = {
  id: 'cold-open', title: "Cold open: you're on the pit wall", chapter: 'The call', steps: 2, scene: 'black', lap: null,
  notes: `SPEAKER: Justin
CLICK 0, lights down [~12s]
Stay quiet while the dateline types in, then read the three lines slowly. The room is on the Mercedes pit wall at the Hungaroring, 4 August 2019, end of lap 47. Hamilton is second, 1.0 seconds behind Verstappen. Key number: +1.023 s. He is also 38.9 s clear of third, which matters later.

CLICK 1, the timing screen [~8s]
This is the screen you would be looking at. Teal is us, blue is them, both on hard tyres: theirs 22 laps old, ours 16. 23 laps to go. Do not suggest an answer yet.

CLICK 2, the question [~5s]
Let the screen dim. "What do you do?" Pause, then move on.`,
  Component: ColdOpen,
};

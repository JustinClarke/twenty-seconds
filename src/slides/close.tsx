import type { SlideDef, SlideProps } from '../deck/types';
import { Reveal, Todo } from '../ui/Chrome';
import { CONFIG } from '../config';
import { RACE } from '../data/types';
import './close.css';

const PASS = RACE.events.find((e) => e.code === 'HAM' && e.kind === 'lead' && e.lap > 48)?.lap ?? 67;
const STOP = RACE.pits.find((p) => p.code === 'HAM' && p.lap > 40)?.lap ?? 48;

function Close({ step }: SlideProps) {
  return (
    <div className="slide close">
      <div className="close__lines">
        <div className="close__line">
          <span className="close__lap">LAP {PASS}</span>
          <span>The driver won the race on lap <em className="c-merc">{PASS}</em>.</span>
        </div>
        <Reveal at={1} step={step} className="close__line">
          <span className="close__lap amber">LAP {STOP}</span>
          <span>The strategy that made it possible was called on lap <em className="c-amber">{STOP}</em>.</span>
        </Reveal>
      </div>

      <Reveal at={2} step={step} className="close__end">
        <div className="close__thanks">Thank you. <span className="c-dim">Questions?</span></div>
        <div className="close__meta">
          <span>App · <b>{CONFIG.appUrl.replace(/^https?:\/\//, '')}</b></span>
          <span>Docs · <b>{CONFIG.docsUrl.replace(/^https?:\/\//, '')}</b></span>
          <span>
            {CONFIG.presenters.length
              ? CONFIG.presenters.map((p) => p.name).join(' · ')
              : <Todo note="presenters in src/config.ts">Presenter names</Todo>}
          </span>
        </div>
      </Reveal>
      <div className={`close__rule ${step >= 1 ? 'on' : ''}`} />
    </div>
  );
}

export const slide: SlideDef = {
  id: 'close', title: 'Lap 67 / lap 48', chapter: 'The verdict', steps: 2, scene: 'black', lap: null,
  notes: `SPEAKER: Justin
Slow down. Let each line land.
CLICK 0 [~5s]
"The driver won the race on lap ${PASS}."

CLICK 1 [~5s]
"The strategy that made it possible was called on lap ${STOP}."

CLICK 2 [~5s]
Let the two laps sit for a beat, then: thank you. Take questions. The appendix (End, or O for the overview) has model validation, limitations, the decomposition and the slides we cut for time.`,
  Component: Close,
};

import type { SlideDef, SlideProps } from '../deck/types';
import { Todo } from '../ui/Chrome';
import { TRACK, carPositionsAt, timeAtLapEnd } from '../world/model';
import { CONFIG } from '../config';
import { RACE } from '../data/types';
import './cover.css';

// The picture the title is about. The background world already draws the track with both cars at the
// end of lap 47 (HAM 1 s behind VER). We lay one thing over it: where HAM rejoins after stopping,
// the real 19.2 s further back along the same track.
const LAP = 47;
const lapTime = RACE.laps.VER.lapTime[LAP - 1] as number;
const VER_D = carPositionsAt(timeAtLapEnd(LAP)).find((c) => c.code === 'VER')!.d;
const AFTER_STOP_LAP = RACE.pits.filter((p) => p.code === 'HAM').map((p) => p.lap).sort((a, b) => b - a)[0] + 1;
const GAP_AFTER = RACE.gapHamVer[AFTER_STOP_LAP - 1] as number;
const GHOST_D = (((VER_D - GAP_AFTER / lapTime) % 1) + 1) % 1;
const VER_P = TRACK.pointAt(VER_D), GHOST_P = TRACK.pointAt(GHOST_D);
const ARC = TRACK.segment(GHOST_D, VER_D);

function Cover(_: SlideProps) {
  return (
    <div className="cover">
      <div className="cover__kicker"><span className="bar" />FORMULA 1 · TRACKSIDE INTELLIGENCE</div>
      <h1 className="cover__title">
        <div>Twenty seconds.</div>
        <div className="t">Twenty-two laps.</div>
        <div><span className="a">One decision.</span></div>
      </h1>
      <p className="cover__sub">How data wins a Formula 1 race.</p>
      <p className="cover__meta">{RACE.meta.circuit} · {new Date(RACE.meta.date).getUTCFullYear()} · Race strategy briefing</p>
      <p className="cover__people">
        {CONFIG.presenters.length === 0
          ? <Todo note="add presenters in src/config.ts">Presenter names + IDs</Todo>
          : CONFIG.presenters.map((p) => (
            <span key={p.name} className="cover__who"><b>{p.name}</b>{p.id && <span className="id">{p.id}</span>}<span className="part">{p.part}</span></span>
          ))}
        <br />
        <span style={{ fontSize: 22, display: 'inline-block', marginTop: 14, color: 'var(--dim)' }}>{CONFIG.course} · {CONFIG.institution} · {CONFIG.date}</span>
      </p>
      <div className="cover__map">
        <svg viewBox={TRACK.vb} preserveAspectRatio="xMidYMid meet">
          <path d={ARC} fill="none" stroke="var(--amber)" strokeWidth={16} strokeLinecap="round" strokeLinejoin="round" opacity={0.95} />
          <circle cx={VER_P.x} cy={VER_P.y} r={13} fill="#3a5bff" stroke="#fff" strokeWidth={3} />
          <circle cx={GHOST_P.x} cy={GHOST_P.y} r={13} fill="#00d2be" stroke="#fff" strokeWidth={3} />
          <text x={GHOST_P.x + 26} y={GHOST_P.y + 11} fontSize={34} fontFamily="var(--f-mono)" fontWeight={700} fill="#00d2be" stroke="#000" strokeWidth={5} paintOrder="stroke">HAM</text>
        </svg>
      </div>
      <div className="cover__gap">
        <div className="n">{GAP_AFTER.toFixed(1)}<span>s</span></div>
        <div className="l"><b>HAM</b> behind <i>VER</i><br />after a stop on lap {AFTER_STOP_LAP - 1}</div>
      </div>
      <div className="cover__credit">Data: FastF1 timing &amp; telemetry 2018–2025 · Off The Pace analytics platform</div>
    </div>
  );
}

export const slide: SlideDef = {
  id: 'cover', title: 'Twenty seconds. Twenty-two laps. One decision.', chapter: 'The call', steps: 0, scene: 'pitwall', lap: null,
  notes: `SPEAKER: Justin
COVER [~15s]
Welcome the room, give names and who covers what. One sentence for the premise: it is the 2019 Hungarian Grand Prix, and you are the Mercedes strategist. The picture on the right is the real track: Verstappen on the line, Hamilton 19.2 seconds behind after a pit stop. That 19.2 s is the "twenty seconds" in the title. Do not explain it yet. Just say: one decision, and we will give you the data to make it.`,
  Component: Cover,
};

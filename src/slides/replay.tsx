import { memo, useEffect, useMemo, useRef, useState } from 'react';
import * as d3 from 'd3';
import type { SlideDef, SlideProps } from '../deck/types';
import { Kicker, Radio, Source } from '../ui/Chrome';
import { TimingTower, type TowerRow } from '../ui/atoms';
import { useDeck } from '../deck/context';
import { TrackMap } from '../world/TrackMap';
import { TRACK, carPositionsAt, pointAt, TEAM_COLOR_OF } from '../world/model';
import {
  CODES, TOTAL, GAP, cumAt, progress, reach, gapHV, lapOf, compoundAt, hiPos, pitLanePath, findPassTime,
} from './_e/replayModel';
import './replay.css';

/* ---------------- timeline: where the race holds at each click ---------------- */
const START = cumAt('HAM', 46) + 1;
/* HAM's pit-lane window on lap 48, from the flagged telemetry seconds */
const [PIT_IN, PIT_OUT] = (() => {
  let a = NaN, b = NaN;
  for (let t = cumAt('HAM', 47); t <= cumAt('HAM', 49); t += 0.25) {
    if (hiPos('HAM', t)?.pit === 1) { if (isNaN(a)) a = t; b = t; }
  }
  return isNaN(a) ? [cumAt('HAM', 48) - 10, cumAt('HAM', 48) + 10] : [a, b];
})();
const DECIDE_T = PIT_IN - 5; // the freeze: HAM a few seconds short of pit entry
// step 0 auto-plays from START as the slide opens and holds at pit entry for the call
// click 1 boxes and runs straight on to lap 66: no hold after the stop
const ENDS = [DECIDE_T, cumAt('HAM', 66), cumAt('HAM', 67), cumAt('VER', 70)];
const SECONDS = [10, 27, 7.5, 5.2]; // wall-clock seconds at 1× (step 0: on slide entry)
const SPEEDS = [0.5, 1, 2, 4];
const T0 = (step: number) => (step === 0 ? START : ENDS[step]); // where a step is shown before it plays
const PASS_T = findPassTime();
/* slow-motion zones: race-time speed drops to `min` of normal around `c` (super-gaussian, so a flat-ish plateau) */
const SLOW_ZONES = [
  { c: PASS_T, w: 6, min: 0.2 },                                          // the overtake
  { c: (PIT_IN + PIT_OUT) / 2, w: (PIT_OUT - PIT_IN) / 2 + 3, min: 0.1 }, // the stop: ~3 s wall-clock in the lane at 1×
];
const slowAt = (t: number) => SLOW_ZONES.reduce((m, z) => Math.min(m, 1 - (1 - z.min) * Math.exp(-(((t - z.c) / z.w) ** 4))), 1);
/* lookup that maps eased progress e∈[0,1] to race time, spending more wall-clock time where slowAt is small */
function warpTable(from: number, to: number, n = 400) {
  const ts: number[] = [], cs: number[] = [0];
  for (let i = 0; i <= n; i++) ts.push(from + ((to - from) * i) / n);
  for (let i = 1; i <= n; i++) cs.push(cs[i - 1] + 1 / slowAt((ts[i - 1] + ts[i]) / 2));
  const C = cs[n];
  return (e: number) => {
    const c = e * C;
    let i = 1; while (i < n && cs[i] < c) i++;
    const f = (c - cs[i - 1]) / (cs[i] - cs[i - 1] || 1);
    return ts[i - 1] + (ts[i] - ts[i - 1]) * f;
  };
}
const HAM_FIN = cumAt('HAM', TOTAL);
const BOX_WINDOW: [number, number] = [cumAt('HAM', 48) - 24, cumAt('HAM', 48) + 24];
const VER_BOX_WINDOW: [number, number] = [cumAt('VER', 67) - 22, cumAt('VER', 67) + 22];
const AVG_CLOSE = (GAP[49] - GAP[66]) / 17; // laps 50-66 average, s/lap
const STOP_COST = GAP[49] - GAP[47];

const MAP_H = 800, VB_W = TRACK.width + 80, VB_H = TRACK.height + 80;
const MAP_W = (MAP_H * VB_W) / VB_H, SC = MAP_H / VB_H;
const toPx = (x: number, y: number) => ({ left: (x + 40) * SC, top: (y + 40) * SC });
const PIT_PATH = pitLanePath();

const fmtClock = (t: number) => {
  const s = Math.max(0, Math.floor(t)); const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), r = s % 60;
  return `${h}:${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
};
const signed = (v: number, dp = 1) => `${v < 0 ? '−' : '+'}${Math.abs(v).toFixed(dp)}`;

/* ---------------- the map: cars are moved imperatively, no React render per frame ---------------- */
type Paint = (t: number) => void;
const FIELD = CODES.filter((c) => c !== 'HAM' && c !== 'VER');

const Cars = memo(function Cars({ paintRef }: { paintRef: React.MutableRefObject<Paint | null> }) {
  const field = useRef<Record<string, SVGGElement | null>>({});
  const ham = useRef<SVGGElement>(null), ver = useRef<SVGGElement>(null);
  const ribbon = useRef<SVGPathElement>(null), gapTxt = useRef<SVGTextElement>(null);
  useEffect(() => {
    paintRef.current = (t) => {
      const all = carPositionsAt(t);
      const seen = new Set<string>();
      for (const c of all) {
        seen.add(c.code);
        if (c.code === 'HAM' || c.code === 'VER') continue;
        field.current[c.code]?.setAttribute('transform', `translate(${c.x.toFixed(1)},${c.y.toFixed(1)})`);
        field.current[c.code]?.setAttribute('opacity', '1');
      }
      for (const code of FIELD) if (!seen.has(code)) field.current[code]?.setAttribute('opacity', '0');
      const h = hiPos('HAM', t), v = hiPos('VER', t);
      const fallback = (code: string) => all.find((c) => c.code === code);
      const hp = h ?? fallback('HAM'), vp = v ?? fallback('VER');
      if (hp) ham.current?.setAttribute('transform', `translate(${hp.x.toFixed(1)},${hp.y.toFixed(1)})`);
      if (vp) ver.current?.setAttribute('transform', `translate(${vp.x.toFixed(1)},${vp.y.toFixed(1)})`);
      // gap ribbon along the track between the two cars
      if (h && v && ribbon.current && gapTxt.current) {
        const g = gapHV(t);
        const ahead = g >= 0 ? v : h, behind = g >= 0 ? h : v;
        const diff = (((ahead.d - behind.d) % 1) + 1) % 1;
        if (diff > 0.004 && diff < 0.42) {
          const dd = behind.d + diff;
          ribbon.current.setAttribute('d', TRACK.segment(behind.d, dd > 1 ? dd - 1 : dd));
          ribbon.current.setAttribute('opacity', '1');
          const m = pointAt(behind.d + diff / 2);
          gapTxt.current.setAttribute('x', m.x.toFixed(1)); gapTxt.current.setAttribute('y', (m.y - 26).toFixed(1));
          gapTxt.current.textContent = `${Math.abs(g).toFixed(1)} s`;
          gapTxt.current.setAttribute('opacity', '1');
        } else { ribbon.current.setAttribute('opacity', '0'); gapTxt.current.setAttribute('opacity', '0'); }
      }
    };
  }, [paintRef]);
  return (
    <svg viewBox={TRACK.vb} preserveAspectRatio="xMidYMid meet">
      <path ref={ribbon} d="" fill="none" stroke="rgba(0,210,190,0.5)" strokeWidth={22} strokeLinecap="round" strokeLinejoin="round" opacity={0} />
      {FIELD.map((c) => (
        <g key={c} ref={(el) => { field.current[c] = el; }} opacity={0}>
          <circle r={6.5} fill="rgba(200,210,220,0.62)" />
        </g>
      ))}
      <g ref={ver}>
        <circle r={25} fill="#3a5bff" opacity={0.25} /><circle r={11.5} fill="#3a5bff" stroke="#fff" strokeWidth={2.5} />
        <text x={-22} y={36} textAnchor="end" fontSize={30} fontFamily="var(--f-mono)" fontWeight={700} fill="#7b93ff" stroke="rgba(0,0,0,0.85)" strokeWidth={6} paintOrder="stroke">VER</text>
      </g>
      <g ref={ham}>
        <circle r={25} fill="#00d2be" opacity={0.28} /><circle r={11.5} fill="#00d2be" stroke="#fff" strokeWidth={2.5} />
        <text x={22} y={-20} fontSize={30} fontFamily="var(--f-mono)" fontWeight={700} fill="#00d2be" stroke="rgba(0,0,0,0.85)" strokeWidth={6} paintOrder="stroke">HAM</text>
      </g>
      <text ref={gapTxt} textAnchor="middle" fontSize={26} fontFamily="var(--f-mono)" fontWeight={700} fill="#fff" stroke="rgba(0,0,0,0.85)" strokeWidth={6} paintOrder="stroke" opacity={0} />
    </svg>
  );
});

/* ---------------- gap chart ---------------- */
const CW = 850, CH = 268, M = { l: 54, r: 26, t: 14, b: 34 };
const X = d3.scaleLinear([44, 70], [M.l, CW - M.r]);
const Y = d3.scaleLinear([-28, 24], [CH - M.b, M.t]);
const LAPS_ALL = Object.keys(GAP).map(Number).filter((l) => l >= 44 && l <= 70).sort((a, b) => a - b);

const GapChart = memo(function GapChart({ t }: { t: number }) {
  const p = Math.min(progress('HAM', t) ?? 0, TOTAL);
  const done = LAPS_ALL.filter((l) => l <= Math.floor(p + 1e-6));
  const pts: [number, number][] = done.map((l) => [X(l), Y(GAP[l])]);
  const g = gapHV(t);
  const tip: [number, number] = [X(Math.max(44, p)), Y(g)];
  const line = d3.line()([...pts, tip]) ?? '';
  const stopped = p >= 49, closed = p >= 66, passed = t >= PASS_T;
  return (
    <svg className="chart" viewBox={`0 0 ${CW} ${CH}`} width="100%" height="100%" style={{ display: 'block' }}>
      <g className="grid">{[-20, 0, 20].map((v) => <line key={v} x1={M.l} x2={CW - M.r} y1={Y(v)} y2={Y(v)} stroke={v === 0 ? 'rgba(255,255,255,0.5)' : undefined} strokeDasharray={v === 0 ? undefined : '3 5'} />)}</g>
      {[-20, 0, 20].map((v) => <text key={v} x={M.l - 10} y={Y(v) + 5} textAnchor="end">{v > 0 ? `+${v}` : v < 0 ? `−${-v}` : '0'}</text>)}
      <text x={M.l + 8} y={Y(20) - 6} style={{ fill: 'var(--rbr)', fontSize: 13, letterSpacing: '0.12em' }}>VER AHEAD</text>
      <text x={M.l + 8} y={Y(-20) + 20} style={{ fill: 'var(--merc)', fontSize: 13, letterSpacing: '0.12em' }}>HAM AHEAD</text>
      {[44, 48, 52, 56, 60, 64, 68, 70].map((l) => <text key={l} x={X(l)} y={CH - 10} textAnchor="middle">{l}</text>)}
      <text x={CW - M.r} y={CH - 10} textAnchor="end" style={{ fontSize: 12 }}> </text>
      {closed && <g>
        <line x1={X(50)} y1={Y(GAP[50]) + 14} x2={X(66)} y2={Y(GAP[66]) + 14} stroke="var(--green)" strokeWidth={2} strokeDasharray="6 5" />
        <text x={X(58) - 8} y={Y((GAP[50] + GAP[66]) / 2) + 44} textAnchor="middle" style={{ fill: 'var(--green)', fontSize: 15, fontWeight: 700 }}>−{AVG_CLOSE.toFixed(2)} s per lap</text>
      </g>}
      <path d={line} fill="none" stroke="var(--merc)" strokeWidth={4} strokeLinejoin="round" strokeLinecap="round" />
      {pts.map(([x, y], i) => <circle key={done[i]} cx={x} cy={y} r={3.5} fill="#06090c" stroke="var(--merc)" strokeWidth={2} />)}
      {stopped && <g>
        <text x={X(49) + 14} y={Y(GAP[49]) - 12} style={{ fill: 'var(--amber)', fontSize: 15, fontWeight: 700 }}>{signed(GAP[49])} s after the stop</text>
      </g>}
      {p > 67.3 && <text x={X(68) - 12} y={Y(GAP[68]) + 4} textAnchor="end" style={{ fill: 'var(--rbr)', fontSize: 14, fontWeight: 700 }}>VER stops for softs</text>}
      {passed && <g>
        <line x1={X(67)} x2={X(67)} y1={Y(GAP[67]) + 8} y2={Y(GAP[67]) + 34} stroke="var(--merc)" strokeWidth={2} />
        <text x={X(67) + 4} y={Y(GAP[67]) + 52} textAnchor="end" style={{ fill: 'var(--merc)', fontSize: 15, fontWeight: 700 }}>PASS · lap 67</text>
      </g>}
      <circle cx={tip[0]} cy={tip[1]} r={7} fill="var(--merc)" stroke="#fff" strokeWidth={2.5} />
    </svg>
  );
});

/* ---------------- the slide ---------------- */
function Replay({ step, active }: SlideProps) {
  const { capture } = useDeck();
  const [ui, setUi] = useState(T0(step));
  const [playing, setPlaying] = useState(false);
  const [flash, setFlash] = useState(0);
  const tRef = useRef(T0(step));
  const wasActive = useRef(false); // false so a slide that mounts already-active still counts as "entering"
  const paintRef = useRef<Paint | null>(null);
  const prevStep = useRef(step);
  const leaderRef = useRef<string>('');
  const raf = useRef(0);
  const [speed, setSpeed] = useState(1);
  const speedRef = useRef(1);
  speedRef.current = speed;
  const cycleSpeed = () => setSpeed((v) => SPEEDS[(SPEEDS.indexOf(v) + 1) % SPEEDS.length]);
  // X cycles the replay speed (the button does the same); it applies mid-run
  useEffect(() => {
    if (!active) return;
    const onKey = (e: KeyboardEvent) => { if ((e.key === 'x' || e.key === 'X') && !e.metaKey && !e.ctrlKey) cycleSpeed(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [active]);

  // run / jump to the step's end time
  useEffect(() => {
    cancelAnimationFrame(raf.current);
    const entering = active && !wasActive.current;
    wasActive.current = active;
    // slide just opened on step 0: start the run-in from lap 47 so it reaches pit entry while the speaker talks
    if (entering && step === 0 && !capture) tRef.current = START;
    const from = tRef.current, to = ENDS[step];
    const forward = (step === prevStep.current + 1 || (entering && step === 0)) && !capture && active;
    prevStep.current = step;
    const commit = (t: number) => { tRef.current = t; paintRef.current?.(t); setUi(t); };
    if (!forward || SECONDS[step] <= 0) { commit(to); setPlaying(false); return () => { wasActive.current = false; }; }
    setPlaying(true);
    const dur = SECONDS[step] * 1000;
    let k = 0, last = performance.now(), lastUi = 0;
    const warp = SLOW_ZONES.some((z) => z.c > from && z.c < to) ? warpTable(from, to) : null;
    const tick = (now: number) => {
      k = Math.min(1, k + ((now - last) / dur) * speedRef.current); last = now;
      const e = k + (k * k * (3 - 2 * k) - k) * 0.35; // gentle ease
      const t = warp ? warp(e) : from + (to - from) * e;
      tRef.current = t; paintRef.current?.(t);
      if (now - lastUi > 85 || k >= 1) { lastUi = now; setUi(t); }
      if (k < 1) raf.current = requestAnimationFrame(tick); else setPlaying(false);
    };
    raf.current = requestAnimationFrame(tick);
    return () => { cancelAnimationFrame(raf.current); wasActive.current = false; };
  }, [step, capture, active]);
  useEffect(() => { paintRef.current?.(tRef.current); }, []);

  const t = ui;
  const pHam = progress('HAM', t) ?? 0;
  const lap = lapOf(Math.max(pHam, 0));

  // tower: order by progress, gaps to the leader at the same point of track
  const { rows, leader } = useMemo(() => {
    const all = CODES.map((c) => ({ c, p: progress(c, t) })).filter((r): r is { c: string; p: number } => r.p != null);
    all.sort((a, b) => b.p - a.p || cumAt(a.c, TOTAL) - cumAt(b.c, TOTAL));
    const L = all[0].c;
    const top: TowerRow[] = all.slice(0, 6).map((r, i) => {
      const lp = lapOf(r.p);
      const { c, age } = compoundAt(r.c, lp);
      const gap = i === 0 ? 'LEADER' : r.p >= TOTAL ? `+${(cumAt(r.c, TOTAL) - cumAt(L, TOTAL)).toFixed(1)}` : `+${(t - reach(L, r.p)).toFixed(1)}`;
      const pit = (r.c === 'HAM' || r.c === 'VER') && hiPos(r.c as 'HAM' | 'VER', t)?.pit === 1;
      return { code: r.c, color: TEAM_COLOR_OF[r.c] ?? '#888', gap, compound: c, age, highlight: r.c === 'HAM' ? 'us' : r.c === 'VER' ? 'them' : null, status: pit ? 'PIT' : null };
    });
    return { rows: top, leader: L };
  }, [t]);

  useEffect(() => {
    if (leader === 'HAM' && leaderRef.current && leaderRef.current !== 'HAM') setFlash((n) => n + 1);
    leaderRef.current = leader;
  }, [leader]);

  const g = gapHV(t);
  const rateOn = pHam >= 51 && pHam <= 66.02;
  const rate = rateOn ? (gapHV(t) - gapHV(t - 2 * 80)) / 2 : null;
  const showBox = step >= 1 && t >= BOX_WINDOW[0] && t <= BOX_WINDOW[1];
  const deciding = step === 0 && !playing && t >= DECIDE_T - 0.5;
  // live cost of the stop: how much the gap has grown since HAM turned into the pit lane
  const lost = Math.max(0, gapHV(Math.min(t, PIT_OUT + 6)) - gapHV(PIT_IN - 2));
  const inLane = t >= PIT_IN && t <= PIT_OUT;
  const showVerBox = step >= 2 && t >= VER_BOX_WINDOW[0] && t <= VER_BOX_WINDOW[1];
  const showLead = step >= 2 && t >= PASS_T && t < cumAt('VER', 67) + 6 && !(step === 3 && t > HAM_FIN - 20);
  const showFlag = step >= 3 && t >= HAM_FIN - 1;
  const pitPx = toPx(pointAt(TRACK.pitEntryD).x, pointAt(TRACK.pitEntryD).y);

  const radio = [
    deciding
      ? { tone: 'amber' as const, who: 'Your call', text: `Box now and lose about ${STOP_COST.toFixed(0)} s, or stay out on old hards? Press → to box.` }
      : { tone: 'merc' as const, who: 'Lap 47', text: `HAM is P2, ${gapHV(START).toFixed(1)} s behind VER on 16-lap-old hards, heading for the pit entry.` },
    t < cumAt('HAM', 50)
      ? { tone: 'amber' as const, who: 'Box, box', text: `HAM pits for fresh mediums. The stop opens the gap by ${STOP_COST.toFixed(1)} s: he rejoins P2, ${GAP[49].toFixed(1)} s behind.` }
      : { tone: 'merc' as const, who: `Lap ${lap}`, text: `On fresh mediums HAM takes ${AVG_CLOSE.toFixed(1)} s a lap out of VER.${playing ? '' : ` Gap at the line: ${GAP[66].toFixed(2)} s.`}` },
    { tone: 'merc' as const, who: 'Lap 67', text: 'HAM is through on track. VER dives into the pits for softs, hunting the fastest lap.' },
    { tone: 'merc' as const, who: 'Chequered flag', text: `Hamilton wins by ${Math.abs(GAP[70]).toFixed(1)} s. The stop that cost ${STOP_COST.toFixed(0)} seconds won the race.` },
  ][step];

  const mapStyle = { width: MAP_W };
  const mapEl = useMemo(() => (
    <TrackMap positions={[]} showField={false} highlight={[]} drs width={17} color="rgba(255,255,255,0.5)" style={{ position: 'absolute', inset: 0, width: '100%', height: '100%' }} className="track-glow">
      <path d={PIT_PATH} fill="none" stroke="rgba(255,184,28,0.55)" strokeWidth={5} strokeDasharray="10 8" strokeLinecap="round" />
    </TrackMap>
  ), []);

  return (
    <div className="replay">
      <div className="replay__kicker"><Kicker n="07" chapter="The verdict · the replay" role="Team principal" /></div>

      <div className="replay__map" style={mapStyle}>
        {mapEl}
        <Cars paintRef={paintRef} />
        {showBox && (
          <>
            <div className="replay__stem" style={{ left: pitPx.left - 1, top: pitPx.top - 78, height: 78 }} />
            <div className="replay__banner" style={{ right: MAP_W - pitPx.left - 6, top: pitPx.top - 78 - 86 }}>
              <div className="replay__box"><b>BOX, BOX</b><span>{t < PIT_IN ? 'HAM · HARD → MEDIUM' : <>{inLane ? 'PIT LANE · ' : 'STOP COST · '}<em>+{lost.toFixed(1)} S</em></>}</span></div>
            </div>
          </>
        )}
        {deciding && (
          <div className="replay__decide">
            <div className="q">LAP 48 · YOUR CALL</div>
            <div className="opts">
              <div className="opt box"><b>BOX NOW</b><span>Lose ~{STOP_COST.toFixed(0)} s in the pits</span><span>{TOTAL - 48} laps on fresh mediums to win it back</span></div>
              <div className="or">or</div>
              <div className="opt stay"><b>STAY OUT</b><span>Keep P2, {gapHV(DECIDE_T).toFixed(1)} s behind</span><span>16-lap-old hards to the flag</span></div>
            </div>
            <div className="key">Press → to box</div>
          </div>
        )}
        {showVerBox && (
          <div className="replay__banner" style={{ right: MAP_W - pitPx.left - 6, top: pitPx.top - 78 - 86 }}>
            <div className="replay__box ver"><b>VER BOXES</b><span>HARD → SOFT · FASTEST-LAP RUN</span></div>
          </div>
        )}
        {showLead && (
          <div className="replay__lead"><i>LAP 67</i><b>HAMILTON LEADS</b><span>P1 · THE PASS</span></div>
        )}
        {showFlag && (
          <div className="replay__flag">
            <div className="chk" />
            <b>HAMILTON <em>WINS</em></b>
            <span>BY {Math.abs(GAP[70]).toFixed(1)} S · VER IN P2 ON SOFTS</span>
          </div>
        )}
      </div>

      <div className="replay__right">
        <div className="replay__head">
          <div className="replay__lap">LAP {lap}<small>/ {TOTAL}</small></div>
          <div className="replay__clock"><span>RACE TIME</span>{fmtClock(t)}</div>
          <button className="replay__speed" title="Replay speed (X)"
            onClick={(e) => { cycleSpeed(); e.currentTarget.blur(); /* keep Space/Enter for the deck */ }}>
            <span>SPEED</span>{speed}×
          </button>
          <div className={`replay__state ${playing ? 'live' : ''}`}>{playing ? <><i />REPLAY</> : step === 0 ? '❚❚ YOUR CALL' : step === 3 ? '❚❚ FINISHED' : '❚❚ HOLD'}</div>
        </div>
        <div className="replay__row">
          <div className="replay__tower">
            <TimingTower rows={rows} width={500} rowH={50} />
            {flash > 0 && <div key={flash} className="replay__flash" />}
          </div>
          <div className="replay__gapcard">
            <div>
              <div className="l">{g >= 0 ? 'HAM behind VER' : 'HAM ahead of VER'}</div>
              <div className="v" style={{ color: g >= 0 ? 'var(--text)' : 'var(--merc)' }}>{signed(Math.abs(g))}<small>s</small></div>
            </div>
            <div>
              <div className="l">Closing rate</div>
              <div className="rate" style={{ color: 'var(--green)' }}>
                {rate != null ? <>{signed(rate)}<small> s/lap</small></> : pHam > 66.02 ? <>{signed(-AVG_CLOSE, 2)}<small> s/lap avg</small></> : <span style={{ color: 'var(--faint)' }}>—</span>}
              </div>
            </div>
          </div>
        </div>
        <div className="panel timing replay__chart" style={{ padding: '16px 20px 8px' }}>
          <div className="panel-head" style={{ marginBottom: 6, minHeight: 24 }}>
            <span className="dot" /><span>Gap HAM → VER · seconds at the line</span><span className="sp" /><span className="meta">laps 44–70</span>
          </div>
          <div className="panel-body"><GapChart t={t} /></div>
        </div>
      </div>

      <div className="replay__radio"><Radio tone={radio.tone} who={radio.who}>{radio.text}</Radio></div>
      <div className="replay__src"><Source>race.json (laps, cum, gapHamVer, pits, stints) · track.json replay (lap-start times; HAM and VER from 1 Hz telemetry positions, pit-lane seconds flagged)</Source></div>
    </div>
  );
}

export const slide: SlideDef = {
  id: 'replay', title: 'Lap 48 to the flag', chapter: 'The verdict', steps: 3, scene: 'race', lap: 48,
  notes: `SPEAKER: Justin
[Say little. Let the race play.]
START, plays by itself from lap 47 and freezes on YOUR CALL at lap 48 pit entry [~10s run-in, talk over it]
"This is the real race, rebuilt from timing and GPS data. Hamilton is P2, one second behind." (it lands on lap 48) "Pit entry is coming. Box now and lose 19 seconds, or stay out on old hards? You're the team principal." Pause a beat.

CLICK 1, box and run to lap 66, no stop [~27s at 1×, talk over it]
"Box, box." Hamilton pits for fresh mediums. Watch the counter: the stop costs him 19.2 s. He rejoins P2 but a long way back.
Then, as the laps tick: the fresh tyres do the work while Verstappen's 22-lap-old hards fade. The gap falls by about 1.1 s a lap. Key numbers: 19.2 s, then 1.1 s per lap, 0.38 s at lap 66.
(Too slow or fast for your words? X, or the SPEED button, cycles 0.5× / 1× / 2× / 4×, even mid-run.)

CLICK 2, lap 67 [~8s]
Hamilton is on his rival's gearbox and goes past. P1. Verstappen pits for softs to chase the fastest lap. Key number: lap 67.

CLICK 3, the flag [~15s]
Hamilton wins by 17.8 s. The stop that cost 19 seconds won the race. Next: how our prediction compared.`,
  Component: Replay,
};

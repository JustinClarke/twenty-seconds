import { useEffect, useState, type ReactNode } from 'react';
import { motion } from 'motion/react';
import { voteStore, type Votes } from '../../deck/context';
import { STRATEGY } from '../../data/types';
import { Num, TyreIcon, TYRE } from '../../ui/atoms';
import { Panel } from '../../ui/Panel';
import { SIM } from './sim';
import './d.css';

export type Round = 'first' | 'second';
export type PlanKey = 'A' | 'B' | 'C';
export const PLANS: PlanKey[] = ['A', 'B', 'C'];
const SHADE: Record<PlanKey, string> = { A: '#ffb81c', B: '#ffd98a', C: '#b8790a' };

/** Subscribe to the shared tallies. */
export function useVotes(round: Round): Votes {
  const [, tick] = useState(0);
  useEffect(() => {
    const f = () => tick((n) => n + 1);
    voteStore.listeners.add(f);
    return () => { voteStore.listeners.delete(f); };
  }, []);
  return voteStore[round];
}
const total = (v: Votes) => v.A + v.B + v.C;
const share = (v: Votes, k: PlanKey) => (total(v) ? v[k] / total(v) : 0);

export function castVote(round: Round, k: PlanKey, delta: number) {
  const cur = voteStore[round];
  voteStore.set(round, { ...cur, [k]: Math.max(0, cur[k] + delta) });
}

/* ------------------------------------------------------------------ the timing-screen desk */
const A47 = STRATEGY.atLap47;
const ver = A47.order.find((c) => c.code === 'VER')!;
const ham = A47.order.find((c) => c.code === 'HAM')!;

function Row({ label, sub, children, tone }: { label: string; sub?: ReactNode; children: ReactNode; tone?: 'us' | 'them' | 'amber' }) {
  return (
    <div className={`d-row ${tone ?? ''}`}>
      <div className="d-row__l"><span>{label}</span>{sub && <em>{sub}</em>}</div>
      <div className="d-row__v">{children}</div>
    </div>
  );
}

/** Lap-47 strategy desk. `compact` drops the sub-labels for the narrower second-round layout. */
export function Desk({ compact = false, width = 600 }: { compact?: boolean; width?: number }) {
  const behind = A47.hamToP3;
  return (
    <Panel variant="timing" label={compact ? 'Strategy desk' : 'Mercedes · Strategy desk'} meta={<span style={{ color: 'var(--amber)' }}>{compact ? 'Paused' : 'Replay paused'}</span>} style={{ width, flex: 'none' }} bodyStyle={{ display: 'flex', flexDirection: 'column' }}>
      <Row label="Race leader" sub={!compact && 'Red Bull · hards, 22 laps old'} tone="them">
        <span className="d-drv" style={{ color: 'var(--rbr)' }}>VER</span><span className="d-pos">P1</span><TyreIcon c={ver.compound ?? 'H'} size={30} age={ver.tyreLife} />
      </Row>
      <Row label="Your driver" sub={!compact && 'Mercedes · hards, 16 laps old'} tone="us">
        <span className="d-drv" style={{ color: 'var(--merc)' }}>HAM</span><span className="d-pos">P2</span><TyreIcon c={ham.compound ?? 'H'} size={30} age={ham.tyreLife} />
      </Row>
      <Row label="Gap to leader" sub={!compact && 'seconds behind VER'}>
        <span className="d-num">{A47.hamVer.gapS.toFixed(1)}</span><span className="d-u">s</span>
      </Row>
      <Row label="Pit stop loss" sub={!compact && <>HAM's measured stop · model {SIM.lossModel.toFixed(0)} s</>}>
        <span className="d-num"><span className="d-tilde">~</span>{SIM.loss.toFixed(0)}</span><span className="d-u">s</span>
      </Row>
      <Row label="Laps remaining" sub={!compact && 'of 70'}>
        <span className="d-num">{A47.lapsRemaining}</span>
      </Row>
      <Row label={`Gap behind · P3 ${behind.code}`} sub={!compact && 'nearest car behind HAM'}>
        <span className="d-num">{behind.gapS.toFixed(1)}</span><span className="d-u">s</span>
      </Row>
    </Panel>
  );
}

/* ------------------------------------------------------------------ plan cards */
export interface PlanCardProps {
  k: PlanKey; title: string; sub?: ReactNode; lines?: ReactNode[];
  round: Round; ghost?: Votes;         // ghost = first-round tallies, shown as an outline for comparison
  height?: number; compact?: boolean;
  /** mini stint strip, laps 47-70: pit = lap of the stop (null = stays out) */
  /** 'you are betting that…' line */
  bet?: string;
  strip?: { pit: number | null; caption: string };
}

export function PlanCard({ k, title, sub, lines, round, ghost, height, compact, strip, bet }: PlanCardProps) {
  const votes = useVotes(round);
  const n = votes[k];
  const [pulse, setPulse] = useState(0);
  const act = (delta: number) => { castVote(round, k, delta); setPulse((p) => p + 1); };
  const sNow = share(votes, k), sGhost = ghost ? share(ghost, k) : 0;
  return (
    <motion.button
      type="button"
      className={`d-card ${n > 0 ? 'has' : ''} ${compact ? 'compact' : ''}`}
      style={{ height, ['--shade' as any]: SHADE[k] }}
      whileTap={{ scale: 0.985 }}
      onClick={(e) => { e.stopPropagation(); act(e.shiftKey ? -1 : 1); e.currentTarget.blur(); }}
      onContextMenu={(e) => { e.preventDefault(); e.stopPropagation(); act(-1); }}
      aria-label={`Plan ${k}: ${title}. ${n} votes`}
    >
      <span className="d-card__top">
        <span className="d-card__badge">PLAN {k}</span>
        <span className="d-card__hint">click +1 · shift −1</span>
      </span>
      <span className="d-card__title">{title}</span>
      {sub && <span className="d-card__sub">{sub}</span>}
      {strip && <Strip {...strip} />}
      {bet && <span className="d-card__bet"><em>You are betting that</em>{bet}</span>}
      {lines && <span className="d-card__lines">{lines.map((l, i) => <span key={i}>{l}</span>)}</span>}
      <span className="d-card__count">
        <motion.span key={pulse} initial={pulse ? { scale: 1.18 } : false} animate={{ scale: 1 }} transition={{ type: 'spring', stiffness: 380, damping: 16 }} style={{ display: 'inline-block' }}>
          <Num value={n} duration={0.45} />
        </motion.span>
        <span className="d-card__pct">{total(votes) ? `${Math.round(sNow * 100)}%` : ''}</span>
      </span>
      {ghost && (
        <span className="d-card__cmp">
          <span className="d-card__cmpl"><span>first vote</span><b>{ghost[k]}</b></span>
          <span className="d-card__track">
            <i className="g" style={{ width: `${sGhost * 100}%` }} />
            <i className="n" style={{ width: `${sNow * 100}%` }} />
          </span>
        </span>
      )}
    </motion.button>
  );
}

function Strip({ pit, caption }: { pit: number | null; caption: string }) {
  const a = SIM.startLap, b = SIM.lastLap, span = b - a;
  const w = pit == null ? 100 : ((pit + 1 - a) / span) * 100; // tyre change happens on the out-lap
  return (
    <span className="d-strip">
      <span className="d-strip__bar">
        <i style={{ width: `${w}%`, background: TYRE.H.c }} />
        {pit != null && <i style={{ width: `${100 - w}%`, background: TYRE.M.c }} />}
        {pit != null && <b style={{ left: `${w}%` }}><em>PIT {pit}</em></b>}
      </span>
      <span className="d-strip__axis"><span>lap {a}</span><span>{caption}</span><span>{b}</span></span>
    </span>
  );
}

/** Live share bar. With `ghost`, a second thin row shows the first vote. */
export function ShareBar({ round, ghost, labels = true }: { round: Round; ghost?: Votes; labels?: boolean }) {
  const v = useVotes(round);
  const t = total(v);
  const Seg = ({ votes, thin }: { votes: Votes; thin?: boolean }) => (
    <div className={`d-share__bar ${thin ? 'thin' : ''} ${total(votes) ? '' : 'empty'}`}>
      {total(votes) === 0 && <span className="d-share__wait">{thin ? 'no first vote recorded' : 'waiting for hands…'}</span>}
      {PLANS.map((k) => (
        <div key={k} className="d-share__seg" style={{ width: `${share(votes, k) * 100}%`, background: SHADE[k], opacity: thin ? 0.55 : 1 }}>
          {!thin && labels && share(votes, k) > 0.08 && <span>{k} · {Math.round(share(votes, k) * 100)}%</span>}
        </div>
      ))}
    </div>
  );
  return (
    <div className="d-share">
      <div className="d-share__head">
        <span>{ghost ? 'Now' : 'The room'}</span>
        <span>{t} {t === 1 ? 'hand' : 'hands'} up</span>
      </div>
      <Seg votes={v} />
      {ghost && (
        <>
          <div className="d-share__head ghost"><span>First vote</span><span>{total(ghost)} hands</span></div>
          <Seg votes={ghost} thin />
        </>
      )}
    </div>
  );
}

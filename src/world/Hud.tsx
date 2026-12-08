import raceJson from '../data/race.json';

const R = raceJson as any;
const TOTAL: number = R.meta.laps;
const PITS: { code: string; lap: number }[] = (R.pits as any[]).filter((p) => p.code === 'HAM' || p.code === 'VER');

/**
 * The race clock (top right). It tells the room where in the race the story is. While we
 * deliberate it reads "LAP 47/70 · PAUSED"; it runs during the replay (the replay slide
 * draws its own, so the HUD hides there).
 */
export function Hud({ lap, slideId }: { lap: number | null; slideId: string; step: number }) {
  const show = lap != null && slideId !== 'replay' && slideId !== 'race-so-far';
  const L = lap ?? 47;
  const w = 520, tick = w / TOTAL;
  return (
    <div style={{
      position: 'absolute', right: 84, top: 50, width: w, zIndex: 5, pointerEvents: 'none',
      opacity: show ? 1 : 0, transform: `translateY(${show ? 0 : -10}px)`, transition: 'opacity .6s, transform .6s',
      fontFamily: 'var(--f-mono)',
    }}>
      <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'flex-end', gap: 14, fontSize: 15, letterSpacing: '0.14em', color: 'var(--dim)' }}>
        <span style={{ whiteSpace: 'nowrap' }}>HUNGARORING · 4 AUG 2019</span>
        <span style={{ color: 'var(--text)', fontSize: 22, letterSpacing: '0.06em' }}><span style={{ whiteSpace: 'nowrap' }}>LAP <b>{L}</b><span style={{ color: 'var(--dim)' }}>/{TOTAL}</span></span></span>
        {L < TOTAL && (
          <span style={{ color: 'var(--amber)', border: '1px solid rgba(255,184,28,0.5)', borderRadius: 4, padding: '1px 7px', fontSize: 13, whiteSpace: 'nowrap' }}>❚❚ PAUSED</span>
        )}
      </div>
      <svg width={w} height={30} style={{ display: 'block', marginTop: 6, overflow: 'visible' }}>
        {Array.from({ length: TOTAL }, (_, i) => {
          const n = i + 1;
          return <rect key={n} x={i * tick + 0.5} y={10} width={tick - 1.5} height={10} rx={1}
            fill={n < L ? 'rgba(0,210,190,0.55)' : n === L ? 'var(--amber)' : 'rgba(255,255,255,0.10)'} />;
        })}
        {PITS.filter((p) => p.lap <= L).map((p) => (
          <path key={p.code + p.lap} d={`M${(p.lap - 0.5) * tick},${p.code === 'HAM' ? 8 : 22} l-5,${p.code === 'HAM' ? -7 : 7} h10 z`}
            fill={p.code === 'HAM' ? 'var(--merc)' : 'var(--rbr)'} />
        ))}
      </svg>
    </div>
  );
}

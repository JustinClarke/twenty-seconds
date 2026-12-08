import { useEffect, useRef, useState } from 'react';
import { motion } from 'motion/react';
import { useDeck } from '../deck/context';

/* ---------------- colours & formatting ---------------- */
export const TEAM: Record<string, string> = {
  Mercedes: '#00d2be', 'Red Bull Racing': '#3a5bff', 'Red Bull': '#3a5bff', Ferrari: '#e8002d', McLaren: '#ff8700',
  Renault: '#fff500', 'Toro Rosso': '#469bff', 'Racing Point': '#f596c8', 'Alfa Romeo Racing': '#9b0000',
  'Haas F1 Team': '#bdbdbd', Williams: '#ffffff',
};
export const DRIVER_COLOR: Record<string, string> = { HAM: '#00d2be', BOT: '#00a99a', VER: '#3a5bff', GAS: '#7f95ff', LEC: '#e8002d', VET: '#ff5a6e' };
export const TYRE: Record<string, { c: string; name: string }> = {
  S: { c: '#ff3b3b', name: 'Soft' }, M: { c: '#ffd23f', name: 'Medium' }, H: { c: '#f1f1ec', name: 'Hard' },
  I: { c: '#43b02a', name: 'Inter' }, W: { c: '#1e8fff', name: 'Wet' },
  SOFT: { c: '#ff3b3b', name: 'Soft' }, MEDIUM: { c: '#ffd23f', name: 'Medium' }, HARD: { c: '#f1f1ec', name: 'Hard' },
};
/** 81.234 -> "1:21.234" */
export const fmtLap = (s: number | null | undefined) => {
  if (s == null || !isFinite(s)) return '—';
  const m = Math.floor(s / 60);
  return `${m}:${(s - m * 60).toFixed(3).padStart(6, '0')}`;
};
/** gap seconds -> "+1.234" */
export const fmtGap = (s: number | null | undefined, dp = 3) => (s == null || !isFinite(s) ? '—' : `${s >= 0 ? '+' : '−'}${Math.abs(s).toFixed(dp)}`);
export const fmtS = (s: number, dp = 1) => `${s < 0 ? '−' : ''}${Math.abs(s).toFixed(dp)}`;

/* ---------------- animated number ---------------- */
/** Tweens to `value` whenever it changes (or when `play` turns true). Instant in capture mode. */
export function Num({ value, dp = 0, duration = 1.1, prefix = '', suffix = '', play = true, signed = false, className, style }: {
  value: number; dp?: number; duration?: number; prefix?: string; suffix?: string; play?: boolean; signed?: boolean;
  className?: string; style?: React.CSSProperties;
}) {
  const { capture } = useDeck();
  const [v, setV] = useState(capture ? value : 0);
  const from = useRef(capture ? value : 0);
  useEffect(() => {
    if (!play) return;
    if (capture) { setV(value); from.current = value; return; }
    const a = from.current, b = value, t0 = performance.now();
    let raf = 0;
    const tick = (t: number) => {
      const k = Math.min(1, (t - t0) / (duration * 1000));
      const e = 1 - Math.pow(1 - k, 3);
      setV(a + (b - a) * e);
      if (k < 1) raf = requestAnimationFrame(tick); else from.current = b;
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [value, play, capture, duration]);
  const sign = signed && v > 0 ? '+' : v < 0 ? '−' : '';
  return <span className={className} style={style}>{prefix}{sign}{Math.abs(v).toFixed(dp)}{suffix}</span>;
}

/* ---------------- tyre icon ---------------- */
export function TyreIcon({ c, size = 30, age }: { c: string; size?: number; age?: number }) {
  const t = TYRE[c] ?? { c: '#888', name: c };
  const letter = (c[0] ?? '?').toUpperCase();
  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
      <span className="tyre" style={{ width: size, height: size, border: `${Math.max(3, size * 0.16)}px solid ${t.c}`, fontSize: size * 0.5, color: t.c }}>{letter}</span>
      {age != null && <span className="mono" style={{ fontSize: size * 0.5, color: 'var(--text-2)' }}>{age}L</span>}
    </span>
  );
}

export function DriverTag({ code, color, size = 22 }: { code: string; color?: string; size?: number }) {
  return <span className="driver-tag" style={{ ['--tc' as any]: color ?? DRIVER_COLOR[code] ?? 'var(--field)', fontSize: size }}>{code}</span>;
}

/* ---------------- timing tower ---------------- */
export interface TowerRow {
  code: string; color: string; gap: string; compound?: string; age?: number;
  highlight?: 'us' | 'them' | null; status?: 'PIT' | 'OUT' | null;
}
/** F1-style live timing tower. Rows animate when their order changes. */
export function TimingTower({ rows, title = 'Lap', lap, total = 70, width = 360, rowH = 44 }: {
  rows: TowerRow[]; title?: string; lap?: number; total?: number; width?: number; rowH?: number;
}) {
  return (
    <div style={{ width, background: 'rgba(3,4,6,0.94)', border: '1px solid #1c252f', borderRadius: 10, overflow: 'hidden', fontFamily: 'var(--f-mono)' }}>
      {lap != null && (
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', padding: '10px 14px', borderBottom: '1px solid #1c252f' }}>
          <span style={{ color: 'var(--dim)', fontSize: 14, letterSpacing: '0.14em' }}>{title.toUpperCase()}</span>
          <span style={{ fontSize: 26 }}><b>{lap}</b><span style={{ color: 'var(--dim)' }}>/{total}</span></span>
        </div>
      )}
      <div style={{ position: 'relative', height: rows.length * rowH }}>
        {rows.map((r, i) => (
          <motion.div
            key={r.code}
            layout
            transition={{ type: 'spring', stiffness: 260, damping: 30 }}
            style={{
              position: 'absolute', left: 0, right: 0, top: i * rowH, height: rowH, display: 'flex', alignItems: 'center', gap: 10, padding: '0 12px',
              background: r.highlight === 'us' ? 'rgba(0,210,190,0.14)' : r.highlight === 'them' ? 'rgba(58,91,255,0.14)' : i % 2 ? 'rgba(255,255,255,0.015)' : 'transparent',
              borderBottom: '1px solid rgba(255,255,255,0.04)',
            }}
          >
            <span style={{ width: 26, textAlign: 'right', color: 'var(--text-2)', fontSize: 18 }}>{i + 1}</span>
            <span style={{ width: 5, height: rowH * 0.56, background: r.color, borderRadius: 2 }} />
            <span style={{ width: 56, fontWeight: 700, fontSize: 19, letterSpacing: '0.04em' }}>{r.code}</span>
            <span style={{ flex: 1, textAlign: 'right', fontSize: 17, color: r.status ? 'var(--amber)' : 'var(--text-2)' }}>{r.status ?? r.gap}</span>
            {r.compound && <TyreIcon c={r.compound} size={24} />}
            {r.age != null && <span style={{ width: 30, color: 'var(--dim)', fontSize: 14 }}>{r.age}</span>}
          </motion.div>
        ))}
      </div>
    </div>
  );
}

/* ---------------- hooks ---------------- */
/** Drives a value 0..1 over `ms` once `play` is true; returns the eased progress. Instant (1) in capture mode. */
export function usePlayhead(play: boolean, ms: number, key?: unknown) {
  const { capture } = useDeck();
  const [p, setP] = useState(capture && play ? 1 : 0);
  useEffect(() => {
    if (!play) { setP(0); return; }
    if (capture) { setP(1); return; }
    const t0 = performance.now(); let raf = 0;
    const tick = (t: number) => { const k = Math.min(1, (t - t0) / ms); setP(k); if (k < 1) raf = requestAnimationFrame(tick); };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [play, ms, capture, key]);
  return p;
}

import { useMemo } from 'react';
import { TRACK, carPositionsAt, timeAtLapEnd, pointAt, type CarPos } from './model';

export interface TrackMapProps {
  /** race time in seconds (from race start). Cars are placed where they were at that moment. */
  time?: number | null;
  /** convenience: place cars at the moment the leader completed this lap */
  lap?: number | null;
  /** codes to emphasise (labelled, glowing). Others are drawn small and muted. */
  highlight?: string[];
  /** show every car (default) or only highlighted ones */
  showField?: boolean;
  /** draw corner numbers */
  corners?: boolean;
  /** draw DRS zones */
  drs?: boolean;
  /** stroke colour of the track ribbon */
  color?: string;
  /** track ribbon width in map units (map is ~1000 units wide) */
  width?: number;
  /** optional precomputed positions (e.g. high-fidelity replay data) */
  positions?: CarPos[];
  labelSize?: number;
  /** corner labels to skip (e.g. when the slide marks that corner itself) */
  hideCorners?: string[];
  dotSize?: number;
  className?: string;
  style?: React.CSSProperties;
  children?: React.ReactNode; // extra SVG in map coordinates
}

/**
 * The Hungaroring, drawn from real telemetry X/Y. Renders an <svg> with viewBox in map units,
 * so it scales to whatever box you put it in (preserveAspectRatio xMidYMid meet).
 */
export function TrackMap({
  time, lap, highlight = ['HAM', 'VER'], showField = true, corners = false, drs = false,
  color = 'rgba(255,255,255,0.85)', width = 14, positions, labelSize = 26, hideCorners = [], dotSize = 9, className, style, children,
}: TrackMapProps) {
  const t = time ?? (lap != null ? timeAtLapEnd(lap) : null);
  const cars = useMemo(() => positions ?? (t != null ? carPositionsAt(t) : []), [positions, t]);
  const { vb, d } = TRACK;
  return (
    <svg className={className} style={style} viewBox={vb} preserveAspectRatio="xMidYMid meet">
      <path d={d} fill="none" stroke="rgba(0,0,0,0.55)" strokeWidth={width + 10} strokeLinejoin="round" strokeLinecap="round" />
      <path d={d} fill="none" stroke={color} strokeWidth={width} strokeLinejoin="round" strokeLinecap="round" />
      {drs && TRACK.drs.map((z, i) => (
        <path key={i} d={TRACK.segment(z.fromD, z.toD)} fill="none" stroke="#22d66b" strokeWidth={width * 0.45} strokeLinecap="round" opacity={0.9} />
      ))}
      {/* start / finish */}
      {(() => { const a = pointAt(0), b = pointAt(0.004); const ang = Math.atan2(b.y - a.y, b.x - a.x) + Math.PI / 2;
        const dx = Math.cos(ang) * width * 1.3, dy = Math.sin(ang) * width * 1.3;
        return <line x1={a.x - dx} y1={a.y - dy} x2={a.x + dx} y2={a.y + dy} stroke="#fff" strokeWidth={4} />; })()}
      {corners && TRACK.corners.filter((c) => !hideCorners.includes(c.label)).map((c) => (
        <g key={c.label} transform={`translate(${c.lx},${c.ly})`}>
          <circle r={15} fill="rgba(5,7,10,0.85)" stroke="rgba(255,255,255,0.35)" />
          <text textAnchor="middle" dy="0.36em" fontSize={15} fontFamily="var(--f-mono)" fill="#cfd6dd">{c.label}</text>
        </g>
      ))}
      {children}
      {cars.filter((c) => showField || highlight.includes(c.code)).sort((a, b) => +highlight.includes(a.code) - +highlight.includes(b.code)).map((c) => {
        const hi = highlight.includes(c.code);
        return (
          <g key={c.code} transform={`translate(${c.x},${c.y})`} style={{ transition: 'transform 0.25s linear' }}>
            {hi && <circle r={dotSize * 2.4} fill={c.color} opacity={0.22} />}
            <circle r={hi ? dotSize * 1.25 : dotSize * 0.75} fill={hi ? c.color : 'rgba(200,210,220,0.55)'} stroke={hi ? '#fff' : 'none'} strokeWidth={2} />
            {hi && (
              <text x={highlight.indexOf(c.code) % 2 ? -dotSize * 2 : dotSize * 2} y={highlight.indexOf(c.code) % 2 ? dotSize * 3.4 : -dotSize * 1.6}
                textAnchor={highlight.indexOf(c.code) % 2 ? 'end' : 'start'} fontSize={labelSize} fontFamily="var(--f-mono)" fontWeight={700} fill={c.color} stroke="rgba(0,0,0,0.8)" strokeWidth={5} paintOrder="stroke">{c.code}</text>
            )}
          </g>
        );
      })}
    </svg>
  );
}

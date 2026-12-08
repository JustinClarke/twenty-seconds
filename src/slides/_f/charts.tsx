import * as d3 from 'd3';
import type { ReactNode } from 'react';

/** Tiny SVG chart kit for the dashboard thumbnails. Pixel-sized, direct labels, no legends. */

export const FIELD = '#5c6a78';

export interface DotItem { label: string; v: number; lo: number; hi: number; color: string; hl?: boolean }

/** Dot + CI whisker per category (vertical). */
export function DotCI({ items, w, h, fs = 13, unit, zeroLabel }: {
  items: DotItem[]; w: number; h: number; fs?: number; unit: string; zeroLabel?: string;
}) {
  const m = { t: 10, r: 8, b: fs + 10, l: fs * 3.6 };
  const lo = Math.min(...items.map((d) => d.lo), 0), hi = Math.max(...items.map((d) => d.hi), 0);
  const y = d3.scaleLinear().domain([lo, hi]).nice().range([h - m.b, m.t]);
  const x = d3.scaleBand().domain(items.map((d) => d.label)).range([m.l, w - m.r]).padding(0.2);
  const ticks = y.ticks(4);
  return (
    <svg className="chart" width={w} height={h} viewBox={`0 0 ${w} ${h}`} style={{ display: 'block' }}>
      {ticks.map((t) => (
        <g key={t}>
          <line x1={m.l} x2={w - m.r} y1={y(t)} y2={y(t)} stroke={t === 0 ? '#4b5865' : 'rgba(255,255,255,0.06)'} strokeDasharray={t === 0 ? '4 3' : undefined} />
          <text x={m.l - 6} y={y(t) + fs * 0.35} textAnchor="end" style={{ fontSize: fs }}>{t.toFixed(1)}</text>
        </g>
      ))}
      {zeroLabel && <text x={m.l + 6} y={y(0) + fs + 3} textAnchor="start" style={{ fontSize: fs - 1, fill: '#7d8a97' }}>{zeroLabel}</text>}
      {items.map((d) => {
        const cx = (x(d.label) ?? 0) + x.bandwidth() / 2;
        return (
          <g key={d.label}>
            <line x1={cx} x2={cx} y1={y(d.lo)} y2={y(d.hi)} stroke={d.color} strokeWidth={d.hl ? 3 : 2} opacity={d.hl ? 1 : 0.6} />
            <line x1={cx - 4} x2={cx + 4} y1={y(d.lo)} y2={y(d.lo)} stroke={d.color} strokeWidth={2} opacity={d.hl ? 1 : 0.6} />
            <line x1={cx - 4} x2={cx + 4} y1={y(d.hi)} y2={y(d.hi)} stroke={d.color} strokeWidth={2} opacity={d.hl ? 1 : 0.6} />
            <circle cx={cx} cy={y(d.v)} r={d.hl ? fs * 0.45 : fs * 0.3} fill={d.color} stroke="#05070a" strokeWidth={1.5} />
            <text x={cx} y={h - 4} textAnchor="middle" style={{ fontSize: fs - 1, fill: d.hl ? d.color : '#7d8a97', fontWeight: d.hl ? 700 : 400 }}>{d.label}</text>
          </g>
        );
      })}
    </svg>
  );
}

export interface LineSeries { id: string; pts: [number, number][]; color: string; width?: number; dash?: string; label?: string; labelDx?: number; labelDy?: number; labelIdx?: number; labelAnchor?: 'start' | 'end'; area?: boolean }

export function Lines({ series, w, h, fs = 13, xDomain, yDomain, xTitle, yTitle, hlines = [], vlines = [], children }: {
  series: LineSeries[]; w: number; h: number; fs?: number; xDomain: [number, number]; yDomain: [number, number];
  xTitle: string; yTitle: string;
  hlines?: { y: number; label?: string; color?: string; dash?: string; left?: boolean }[];
  vlines?: { x: number; label: string; color?: string; dy?: number; anchor?: 'start' | 'end' | 'middle' }[];
  children?: ReactNode;
}) {
  const m = { t: 14, r: 12, b: fs * 2 + 8, l: fs * 3.4 };
  const x = d3.scaleLinear().domain(xDomain).range([m.l, w - m.r]);
  const y = d3.scaleLinear().domain(yDomain).range([h - m.b, m.t]);
  const line = d3.line<[number, number]>().x((p) => x(p[0])).y((p) => y(p[1]));
  const area = d3.area<[number, number]>().x((p) => x(p[0])).y0(y(0)).y1((p) => y(p[1]));
  return (
    <svg className="chart" width={w} height={h} viewBox={`0 0 ${w} ${h}`} style={{ display: 'block' }}>
      {y.ticks(h < 200 ? 3 : 5).map((t) => (
        <g key={t}>
          <line x1={m.l} x2={w - m.r} y1={y(t)} y2={y(t)} stroke="rgba(255,255,255,0.06)" />
          <text x={m.l - 6} y={y(t) + fs * 0.35} textAnchor="end" style={{ fontSize: fs }}>{t}</text>
        </g>
      ))}
      {x.ticks(6).map((t) => (
        <text key={t} x={x(t)} y={h - m.b + fs + 4} textAnchor="middle" style={{ fontSize: fs }}>{t}</text>
      ))}
      <text x={(m.l + w - m.r) / 2} y={h - 2} textAnchor="middle" style={{ fontSize: fs - 1 }}>{xTitle}</text>
      <text transform={`rotate(-90 ${fs - 2} ${(h - m.b + m.t) / 2})`} x={fs - 2} y={(h - m.b + m.t) / 2} textAnchor="middle" style={{ fontSize: fs - 1 }}>{yTitle}</text>
      {hlines.map((l, i) => (
        <g key={i}>
          <line x1={m.l} x2={w - m.r} y1={y(l.y)} y2={y(l.y)} stroke={l.color ?? '#4b5865'} strokeDasharray={l.dash ?? '4 3'} />
          {l.label && <text x={l.left ? m.l + 4 : w - m.r - 2} y={y(l.y) - 4} textAnchor={l.left ? 'start' : 'end'} style={{ fontSize: fs - 1, fill: l.color ?? '#7d8a97' }}>{l.label}</text>}
        </g>
      ))}
      {vlines.map((l, i) => (
        <g key={i}>
          <line x1={x(l.x)} x2={x(l.x)} y1={m.t} y2={h - m.b} stroke={l.color ?? '#b7c2cc'} strokeDasharray="3 3" opacity={0.7} />
          <text x={x(l.x) + (l.anchor === 'end' ? -5 : 5)} y={m.t + 10 + (l.dy ?? 0)} textAnchor={l.anchor === 'end' ? 'end' : 'start'} style={{ fontSize: fs - 1, fill: l.color ?? '#b7c2cc' }}>{l.label}</text>
        </g>
      ))}
      {series.map((s) => (
        <g key={s.id}>
          {s.area && <path d={area(s.pts) ?? ''} fill={s.color} opacity={0.14} />}
          <path d={line(s.pts) ?? ''} fill="none" stroke={s.color} strokeWidth={s.width ?? 2.5} strokeDasharray={s.dash} strokeLinejoin="round" strokeLinecap="round" />
          {s.label && (() => { const p = s.pts[s.labelIdx ?? s.pts.length - 1]; return <text x={x(p[0]) + (s.labelDx ?? -4)} y={y(p[1]) + (s.labelDy ?? -7)} textAnchor={s.labelAnchor ?? 'end'} style={{ fontSize: fs, fill: s.color, fontWeight: 700 }}>{s.label}</text>; })()}
        </g>
      ))}
      {children}
    </svg>
  );
}

export function Bars({ items, w, h, fs = 13, unit, annotate }: {
  items: { label: string; v: number; hl?: boolean }[]; w: number; h: number; fs?: number; unit: string;
  annotate?: { index: number; text: string };
}) {
  const m = { t: 16, r: 8, b: fs + 8, l: fs * 3.4 };
  const y = d3.scaleLinear().domain([0, Math.max(...items.map((d) => d.v))]).nice().range([h - m.b, m.t]);
  const x = d3.scaleBand().domain(items.map((_, i) => String(i))).range([m.l, w - m.r]).padding(0.18);
  return (
    <svg className="chart" width={w} height={h} viewBox={`0 0 ${w} ${h}`} style={{ display: 'block' }}>
      {y.ticks(3).map((t) => (
        <g key={t}>
          <line x1={m.l} x2={w - m.r} y1={y(t)} y2={y(t)} stroke="rgba(255,255,255,0.06)" />
          <text x={m.l - 6} y={y(t) + fs * 0.35} textAnchor="end" style={{ fontSize: fs }}>{t}</text>
        </g>
      ))}
      {items.map((d, i) => (
        <rect key={i} x={x(String(i))} y={y(d.v)} width={x.bandwidth()} height={h - m.b - y(d.v)} rx={1.5} fill={d.hl ? '#00d2be' : FIELD} opacity={d.hl ? 1 : 0.7} />
      ))}
      {annotate && (() => {
        const d = items[annotate.index]; const cx = (x(String(annotate.index)) ?? 0) + x.bandwidth() / 2;
        return (
          <g>
            <line x1={cx} x2={cx} y1={m.t + 4} y2={y(d.v) - 2} stroke="#00d2be" strokeWidth={1.5} />
            <text x={cx + 6} y={m.t + 8} style={{ fontSize: fs, fill: '#00d2be', fontWeight: 700 }}>{annotate.text}</text>
          </g>
        );
      })()}
      <text x={(m.l + w - m.r) / 2} y={h - 2} textAnchor="middle" style={{ fontSize: fs - 1 }}>{unit}</text>
    </svg>
  );
}

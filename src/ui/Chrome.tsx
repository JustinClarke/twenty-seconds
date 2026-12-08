import type { ReactNode } from 'react';

/** Kicker row: chapter chip · chapter name —— "your role" */
export function Kicker({ n, chapter, role }: { n: string; chapter: string; role?: string }) {
  return (
    <div className="kicker">
      <span className="chip"><span>{n}</span></span>
      <span>{chapter}</span>
      {role && (<><span className="rule" /><span className="role">Your role · <b>{role}</b></span></>)}
    </div>
  );
}

export function Title({ children, size }: { children: ReactNode; size?: number }) {
  return <h1 className="title" style={size ? { fontSize: size } : undefined}>{children}</h1>;
}

type Tone = 'merc' | 'amber' | 'purple';
/** The radio bar: the one sentence the audience should leave the slide with. */
export function Radio({ children, who = 'Pit wall', tone = 'merc' }: { children: ReactNode; who?: string; tone?: Tone }) {
  return (
    <div className={`radio ${tone === 'merc' ? '' : tone}`}>
      <span className="who">
        <span className="wave">{[0, 1, 2, 3, 4].map((i) => <i key={i} style={{ animationDelay: `${i * 0.13}s` }} />)}</span>
        {who}
      </span>
      <span>{children}</span>
    </div>
  );
}

export function Source({ children }: { children: ReactNode }) {
  return <div className="src">{children}</div>;
}

/**
 * Standard slide layout. Use it unless the slide is a full-bleed moment.
 *   <SlideFrame kicker={<Kicker .../>} title={<>…</>} radio={<Radio>…</Radio>} source="…">body</SlideFrame>
 * Body area is a flex row (gap 28px) of ~1752 x ~640 px when title is one line.
 */
export function SlideFrame({ kicker, title, subtitle, children, radio, source, bodyStyle }: {
  kicker?: ReactNode; title?: ReactNode; subtitle?: ReactNode; children?: ReactNode;
  radio?: ReactNode; source?: ReactNode; bodyStyle?: React.CSSProperties;
}) {
  return (
    <div className="slide">
      {kicker}
      {title && <Title>{title}</Title>}
      {subtitle && <p className="subtitle">{subtitle}</p>}
      <div className="body" style={bodyStyle}>{children}</div>
      {radio}
      {source ? <Source>{source}</Source> : <div style={{ height: 40 }} />}
      <div style={{ height: 34 }} />
    </div>
  );
}

/** Show children from click-step `at` onwards (fade + rise). */
export function Reveal({ at, step, children, style, className = '' }: {
  at: number; step: number; children: ReactNode; style?: React.CSSProperties; className?: string;
}) {
  return <div className={`reveal ${step >= at ? '' : 'off'} ${className}`} style={style}>{children}</div>;
}

/** Amber dashed outline = something the team still has to supply (H hides it). */
export function Todo({ children, note }: { children: ReactNode; note?: string }) {
  return <span className="todo" title={note}>{children}{note && <span className="todo-note"> ⟵ {note}</span>}</span>;
}

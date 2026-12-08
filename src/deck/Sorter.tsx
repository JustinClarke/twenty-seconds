import { Fragment, memo, useEffect, useMemo, useRef, useState } from 'react';
import { SLIDES } from '../slides';
import { DeckCtx, type DeckState } from './context';

/* Slide sorter (S or O): live thumbnails of every slide at its last click.
   Arrows move, Enter or click jumps, S / O / Esc closes. Thumbnails render in capture mode
   (no animation loops, no auto-play) and only while the sorter is open. */

const COLS = 5, PAD = 40, GAP = 22;

const Thumb = memo(function Thumb({ i, scale, ctx }: { i: number; scale: number; ctx: DeckState }) {
  const s = SLIDES[i];
  const Comp = s.Component;
  return (
    <DeckCtx.Provider value={{ ...ctx, index: i, step: s.steps }}>
      <div className="so-thumb" style={{ width: 1920 * scale, height: 1080 * scale }}>
        <div className="so-stage capture" style={{ transform: `scale(${scale})` }}>
          <Comp step={s.steps} active={false} />
        </div>
      </div>
    </DeckCtx.Provider>
  );
});

export function Sorter({ index, ctx, go, close }: { index: number; ctx: DeckState; go: (i: number) => void; close: () => void }) {
  const [sel, setSel] = useState(index);
  const [w, setW] = useState(window.innerWidth);
  const cards = useRef<(HTMLButtonElement | null)[]>([]);
  const scale = (w - PAD * 2 - GAP * (COLS - 1)) / COLS / 1920;
  const thumbCtx = useMemo(() => ({ ...ctx, capture: true, presenter: false }), [ctx.codeMode, ctx.powerBI, ctx.hideTodo]); // eslint-disable-line react-hooks/exhaustive-deps
  const mainCount = SLIDES.filter((s) => !s.appendix).length;

  useEffect(() => {
    const onResize = () => setW(window.innerWidth);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);
  useEffect(() => { cards.current[sel]?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); }, [sel]);

  // own the keyboard while open (capture phase, so the deck and slides never see these keys)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const n = SLIDES.length;
      let used = true;
      switch (e.key) {
        case 'ArrowRight': setSel((v) => Math.min(n - 1, v + 1)); break;
        case 'ArrowLeft': setSel((v) => Math.max(0, v - 1)); break;
        case 'ArrowDown': setSel((v) => Math.min(n - 1, v + COLS)); break;
        case 'ArrowUp': setSel((v) => Math.max(0, v - COLS)); break;
        case 'Home': setSel(0); break;
        case 'End': setSel(n - 1); break;
        case 'Enter': case ' ': go(sel); close(); break;
        case 's': case 'S': case 'o': case 'O': case 'Escape': close(); break;
        default: used = false;
      }
      if (used) { e.preventDefault(); e.stopImmediatePropagation(); }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [sel, go, close]);

  return (
    <div className="sorter" style={{ padding: PAD, gap: GAP, gridTemplateColumns: `repeat(${COLS}, 1fr)` }}>
      {SLIDES.map((s, i) => (
        <Fragment key={s.id}>
          {i === mainCount && <div className="so-divider">Appendix</div>}
          <button ref={(el) => { cards.current[i] = el; }}
            className={`so-card ${i === sel ? 'sel' : ''} ${i === index ? 'cur' : ''}`}
            onMouseEnter={() => setSel(i)} onClick={() => { go(i); close(); }}>
            <Thumb i={i} scale={scale} ctx={thumbCtx} />
            <div className="so-meta">
              <span className="n">{s.appendix ? 'A' : ''}{String(i + 1).padStart(2, '0')}</span>
              <span className="t">{s.title}</span>
              {i === index && <span className="here">current</span>}
            </div>
          </button>
        </Fragment>
      ))}
    </div>
  );
}

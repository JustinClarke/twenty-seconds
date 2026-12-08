import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { SLIDES } from '../slides';
import { DeckCtx, type DeckState } from './context';
import { World } from '../world/World';
import { Hud } from '../world/Hud';
import { Presenter } from './Presenter';
import { Sorter } from './Sorter';

const params = new URLSearchParams(location.search);
const CAPTURE = params.has('capture');
const IS_PRESENTER = params.has('presenter');

function parseHash(): { index: number; step: number } {
  const m = location.hash.match(/^#\/(\d+)(?:\.(\d+))?/);
  if (!m) return { index: 0, step: 0 };
  const index = Math.min(Math.max(+m[1] - 1, 0), SLIDES.length - 1);
  const step = Math.min(+(m[2] ?? 0), SLIDES[index].steps);
  return { index, step };
}

type Msg = { type: 'state'; index: number; step: number } | { type: 'cmd'; cmd: 'fwd' | 'back' | 'go'; index?: number; step?: number };

export function Deck() {
  const [{ index, step }, setPos] = useState(parseHash);
  const [codeMode, setCode] = useState(false);
  const [powerBI, setPBI] = useState(false);
  const [hideTodo, setHideTodo] = useState(CAPTURE);
  const [notes, setNotes] = useState(false);
  const [overview, setOverview] = useState(false);
  const closeSorter = useCallback(() => setOverview(false), []);
  const [toast, setToast] = useState<string | null>(null);
  const [scale, setScale] = useState(1);
  const presenterWin = useRef<Window | null>(null);
  const toastTimer = useRef<number>(0);

  const flash = (t: string) => {
    setToast(t);
    clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), 1400);
  };

  const go = useCallback((i: number, s = 0) => {
    const index = Math.min(Math.max(i, 0), SLIDES.length - 1);
    setPos({ index, step: Math.min(Math.max(s, 0), SLIDES[index].steps) });
  }, []);
  const fwd = useCallback(() => {
    setPos((p) => {
      if (p.step < SLIDES[p.index].steps) return { index: p.index, step: p.step + 1 };
      if (p.index < SLIDES.length - 1) return { index: p.index + 1, step: 0 };
      return p;
    });
  }, []);
  const back = useCallback(() => {
    setPos((p) => {
      if (p.step > 0) return { index: p.index, step: p.step - 1 };
      if (p.index > 0) return { index: p.index - 1, step: SLIDES[p.index - 1].steps };
      return p;
    });
  }, []);

  // URL hash + presenter sync
  useEffect(() => {
    if (IS_PRESENTER) return;
    const h = `#/${index + 1}${step ? '.' + step : ''}`;
    if (location.hash !== h) history.replaceState(null, '', h);
    presenterWin.current?.postMessage({ type: 'state', index, step } satisfies Msg, '*');
  }, [index, step]);

  useEffect(() => {
    const onMsg = (e: MessageEvent<Msg>) => {
      const m = e.data;
      if (!m || typeof m !== 'object') return;
      if (m.type === 'cmd') {
        if (m.cmd === 'fwd') fwd();
        else if (m.cmd === 'back') back();
        else if (m.cmd === 'go') go(m.index ?? 0, m.step ?? 0);
      }
      if (m.type === 'state' && IS_PRESENTER) setPos({ index: m.index, step: m.step });
    };
    window.addEventListener('message', onMsg);
    if (IS_PRESENTER) window.opener?.postMessage({ type: 'cmd', cmd: 'go', index, step }, '*');
    return () => window.removeEventListener('message', onMsg);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fwd, back, go]);

  // scale stage to window
  useLayoutEffect(() => {
    const fit = () => setScale(Math.min(window.innerWidth / 1920, window.innerHeight / 1080));
    fit();
    window.addEventListener('resize', fit);
    return () => window.removeEventListener('resize', fit);
  }, []);

  // keyboard
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable)) return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const send = (cmd: 'fwd' | 'back') => (IS_PRESENTER ? window.opener?.postMessage({ type: 'cmd', cmd }, '*') : cmd === 'fwd' ? fwd() : back());
      switch (e.key) {
        case 'ArrowRight': case 'ArrowDown': case ' ': case 'PageDown': case 'Enter':
          e.preventDefault(); send('fwd'); break;
        case 'ArrowLeft': case 'ArrowUp': case 'PageUp': case 'Backspace':
          e.preventDefault(); send('back'); break;
        case 'Home': go(0); break;
        case 'End': go(SLIDES.length - 1); break;
        case 'c': case 'C': setCode((v) => { flash(v ? 'Code: off' : 'Code: on (every panel shows its source)'); return !v; }); break;
        case 'b': case 'B': setPBI((v) => { flash(v ? 'Visuals: React' : 'Visuals: Power BI'); return !v; }); break;
        case 'h': case 'H': setHideTodo((v) => { flash(v ? 'Placeholders: shown' : 'Placeholders: hidden'); return !v; }); break;
        case 'n': case 'N': setNotes((v) => !v); break;
        case 's': case 'S': case 'o': case 'O': case 'Escape': setOverview((v) => (e.key === 'Escape' ? false : !v)); break; // slide sorter
        case 'f': case 'F':
          if (document.fullscreenElement) document.exitFullscreen(); else document.documentElement.requestFullscreen?.();
          break;
        case 'p': case 'P':
          if (!IS_PRESENTER) {
            const url = location.href.split('#')[0].split('?')[0] + '?presenter' + location.hash;
            presenterWin.current = window.open(url, 'presenter', 'width=1280,height=800');
            setTimeout(() => presenterWin.current?.postMessage({ type: 'state', index, step }, '*'), 800);
          }
          break;
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [fwd, back, go, index, step]);

  // headless capture API (tools/capture.mjs)
  useEffect(() => {
    (window as any).__deck = {
      count: SLIDES.length,
      go: (n: number) => go(n, 0),
      fwd, back,
      stepsOf: () => SLIDES[(window as any).__deckIndex ?? 0].steps,
      ids: SLIDES.map((s) => s.id),
    };
  }, [go, fwd, back]);
  useEffect(() => { (window as any).__deckIndex = index; }, [index]);

  const state: DeckState = useMemo(
    () => ({ index, step, codeMode, powerBI, hideTodo, capture: CAPTURE, presenter: IS_PRESENTER }),
    [index, step, codeMode, powerBI, hideTodo],
  );

  if (IS_PRESENTER) return <DeckCtx.Provider value={state}><Presenter index={index} step={step} /></DeckCtx.Provider>;

  const slide = SLIDES[index];
  const Comp = slide.Component;
  const mainCount = SLIDES.filter((s) => !s.appendix).length;

  return (
    <DeckCtx.Provider value={state}>
      <div className={`viewport ${CAPTURE ? 'capture' : ''} ${hideTodo ? 'hide-todo' : ''}`}>
        <div className="stage" style={{ transform: `translate(-50%, -50%) scale(${scale})`, transformOrigin: 'center', left: '50%', top: '50%' }}>
          <World scene={slide.scene} lap={slide.lap ?? null} slideId={slide.id} step={step} />
          <AnimatePresence mode="sync">
            <motion.div
              key={slide.id}
              className="slide-layer"
              initial={CAPTURE ? false : { opacity: 0, x: 40 }}
              animate={{ opacity: 1, x: 0, transition: { duration: 0.55, ease: [0.22, 1, 0.36, 1] } }}
              exit={{ opacity: 0, x: -40, transition: { duration: 0.35 } }}
            >
              <Comp step={step} active />
            </motion.div>
          </AnimatePresence>
          <Hud lap={slide.lap ?? null} slideId={slide.id} step={step} />
        </div>
      </div>
      <div className="progress" style={{ width: `${(Math.min(index + 1, mainCount) / mainCount) * 100}%` }} />
      {notes && (
        <div className="notes-pane">
          <h4>{index + 1} / {SLIDES.length} · {slide.title} · click {step}/{slide.steps}</h4>
          <div style={{ whiteSpace: 'pre-wrap' }}>{slide.notes}</div>
        </div>
      )}
      {overview && !IS_PRESENTER && <Sorter index={index} ctx={state} go={go} close={closeSorter} />}
      {toast && <div className="toast">{toast}</div>}
    </DeckCtx.Provider>
  );
}

import { useEffect, useState } from 'react';
import { SLIDES } from '../slides';

/** Presenter window (press P in the deck). Mirrors the main window via postMessage. */
export function Presenter({ index, step }: { index: number; step: number }) {
  const [now, setNow] = useState(() => new Date());
  const [start, setStart] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 500);
    return () => clearInterval(t);
  }, []);
  const cur = SLIDES[index];
  const nxt = SLIDES[index + 1];
  const el = Math.floor((now.getTime() - start) / 1000);
  const send = (cmd: 'fwd' | 'back') => window.opener?.postMessage({ type: 'cmd', cmd }, '*');
  return (
    <div className="presenter">
      <div className="hdr">
        <span className="clock">{now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
        <span className="el">{String(Math.floor(el / 60)).padStart(2, '0')}:{String(el % 60).padStart(2, '0')}</span>
        <span className="c-dim">slide {index + 1}/{SLIDES.length}</span>
        <span className="steps">click {step}/{cur.steps}</span>
      </div>
      <div className="cur" style={{ display: 'flex', flexDirection: 'column', minHeight: 0 }}>
        <div className="label">Now · {cur.chapter}</div>
        <h2>{cur.title}</h2>
        <div className="notes">{cur.notes}</div>
      </div>
      <div className="nxt">
        <div className="label">Next</div>
        <h2>{nxt ? nxt.title : '— end —'}</h2>
        <div className="c-dim" style={{ fontSize: 18 }}>{nxt?.chapter}</div>
        <div className="notes" style={{ fontSize: 17, marginTop: 14, maxHeight: 360 }}>{nxt?.notes.split('\n')[0]}</div>
      </div>
      <div className="ctl">
        <button onClick={() => send('back')}>◀ back</button>
        <button onClick={() => send('fwd')}>next ▶</button>
        <button onClick={() => setStart(Date.now())}>reset timer</button>
        <span className="c-dim mono" style={{ alignSelf: 'center', marginLeft: 12 }}>
          ← → move · C code · B Power BI · H placeholders · N notes · S slide sorter · F fullscreen · X replay speed
        </span>
      </div>
    </div>
  );
}

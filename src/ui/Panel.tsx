import { useState, type ReactNode } from 'react';
import { useDeck } from '../deck/context';
import { POWERBI } from '../config';
import { CodeView } from './CodeView';

export interface PanelProps {
  label: ReactNode;                 // mono uppercase header
  meta?: ReactNode;                 // right-aligned header text
  variant?: 'glass' | 'timing' | 'model' | 'paper';
  /** real source excerpt (SQL/Python) shown when the presenter presses C or clicks </> */
  code?: { lang: 'sql' | 'python' | 'ts'; caption: string; text: string };
  /** dashboard panel: offers a React | Power BI toggle. page must be a key of POWERBI in config.ts */
  powerbi?: { page: keyof typeof POWERBI | string; visual: string };
  style?: React.CSSProperties;
  bodyStyle?: React.CSSProperties;
  className?: string;
  children: ReactNode;
}

export function Panel({ label, meta, variant = 'glass', code, powerbi, style, bodyStyle, className = '', children }: PanelProps) {
  const deck = useDeck();
  const [localCode, setLocalCode] = useState<boolean | null>(null);
  const [localPBI, setLocalPBI] = useState<boolean | null>(null);
  const showCode = !!code && (localCode ?? deck.codeMode);
  const showPBI = !!powerbi && !showCode && (localPBI ?? deck.powerBI);
  const url = powerbi ? POWERBI[powerbi.page] : '';
  return (
    <section className={`panel ${variant === 'glass' ? '' : variant} ${className}`} style={style}>
      <header className="panel-head">
        <span className="dot" />
        <span>{label}</span>
        <span className="sp" />
        {meta && <span className="meta">{meta}</span>}
        {powerbi && (
          <span className="seg" onClick={(e) => e.stopPropagation()}>
            <button className={!showPBI ? 'on' : ''} onClick={() => setLocalPBI(false)}>React</button>
            <button className={showPBI ? 'on pbi' : ''} onClick={() => setLocalPBI(true)}>Power BI</button>
          </span>
        )}
        {code && (
          <button className={`code-btn ${showCode ? 'on' : ''}`} onClick={() => setLocalCode(!showCode)}>&lt;/&gt; code</button>
        )}
      </header>
      <div className="panel-body" style={bodyStyle}>
        {showCode && code ? (
          <CodeView {...code} />
        ) : showPBI && powerbi ? (
          <div className="pbi">
            <div className="pbi-bar">
              <span className="pbi-logo"><i style={{ height: 8 }} /><i style={{ height: 12 }} /><i style={{ height: 16 }} /></span>
              Power BI · {powerbi.page} · <b style={{ color: '#252423' }}>{powerbi.visual}</b>
            </div>
            {url ? (
              <iframe title={`${powerbi.page} – ${powerbi.visual}`} src={url} allowFullScreen />
            ) : (
              <div className="pbi-empty">
                <div>
                  <b>{powerbi.visual}</b>
                  <span>
                    Power BI page “{powerbi.page}”: data in <code>powerbi/</code>, build guide in <code>powerbi/README.md</code>.<br />
                    Paste the embed URL into <code>POWERBI['{powerbi.page}']</code> in <code>src/config.ts</code>.
                  </span>
                </div>
              </div>
            )}
          </div>
        ) : (
          children
        )}
      </div>
    </section>
  );
}

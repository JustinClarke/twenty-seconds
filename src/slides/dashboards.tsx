import { useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import type { SlideDef, SlideProps } from '../deck/types';
import { SlideFrame, Kicker, Radio } from '../ui/Chrome';
import { Panel } from '../ui/Panel';
import { PAGES, type PageDef, type Kpi } from './_f/pages';
import './dashboards.css';

const TONE: Record<string, string> = {
  merc: 'var(--merc)', rbr: 'var(--rbr)', amber: 'var(--amber)', purple: 'var(--purple)', green: 'var(--green)', red: 'var(--red)',
};

function KpiTile({ k, big }: { k: Kpi; big?: boolean }) {
  return (
    <div className={`dash__kpi ${big ? 'dash__kpi--big' : ''}`} style={{ ['--tone' as never]: TONE[k.tone ?? 'merc'] }}>
      <span className="dash__kpi-l">{k.label}</span>
      <span className="dash__kpi-v">{k.value}{k.unit && <small>{k.unit}</small>}</span>
      {k.note && big && <span className="dash__kpi-n">{k.note}</span>}
    </div>
  );
}

function Filters({ p }: { p: PageDef }) {
  return (
    <div className="dash__filters">
      <span className="dash__filter-ico">FILTERS</span>
      {p.filters.map((f) => <span key={f} className="dash__chip">{f}</span>)}
    </div>
  );
}

function Mini({ p }: { p: PageDef }) {
  return (
    <div className="dash dash--sm">
      <Filters p={p} />
      <div className="dash__q">{p.qs}</div>
      <div className="dash__kpis">{p.kpis.map((k) => <KpiTile key={k.label} k={k} />)}</div>
      <div className="dash__chart">{p.chart(520, 118, 12)}</div>
    </div>
  );
}

function Large({ p }: { p: PageDef }) {
  return (
    <div className="dash dash--lg">
      <Filters p={p} />
      <div className="dash__q">{p.question}</div>
      <div className="dash__kpis">{p.kpis.map((k) => <KpiTile key={k.label} k={k} big />)}</div>
      <div className="dash__ctitle">{p.chartTitle}</div>
      <div className="dash__chart">{p.chart(1330, 300, 15)}</div>
      <div className="dash__foot">
        <span><b>Visual</b> {p.visual}</span>
        <span><b>Data</b> {p.csvs.map((c) => `${c}.csv`).join(' · ')}</span>
        <span><b>Mirrors slides</b> {p.slides}</span>
      </div>
    </div>
  );
}

const DEMO = [
  { t: 'Overview: cards and donut', d: 'Raw to clean laps; share of laps by tyre', s: '0:00' },
  { t: 'Slicer: season 2019', d: 'Cards, donut and columns filter together', s: '0:20' },
  { t: 'Circuit & Traffic', d: 'Hover the Hungaroring, then drill through', s: '0:35' },
  { t: 'What-if slider at 0.35', d: 'Our model\'s gain: no payback', s: '1:00' },
  { t: 'Slider to 1.10', d: 'The line crosses the pass line near lap 65', s: '1:15' },
  { t: 'Slider 0.80, then 0.85', d: 'Just under break-even: nothing; just over: lap 70', s: '1:40' },
  { t: 'Safety-car card', d: 'Laps 48–70: how often race control stepped in', s: '1:50' },
];

function Dashboards({ step }: SlideProps) {
  const [sel, setSel] = useState<number | null>(null);
  const [fallback, setFallback] = useState(false);
  const open = sel !== null ? PAGES[sel] : null;
  if (!fallback) {
    return (
      <SlideFrame
        kicker={<Kicker n="07" chapter="The verdict" role="Analyst" />}
        title={<>Now ask the data your own question, <em>live</em></>}
        radio={<Radio who="Pit wall" tone="amber">Nine report pages, one dataset: change a slicer or the what-if slider and the answer moves.</Radio>}
        source="Power BI Desktop, powerbi/*.csv (same marts as src/data/*.json). Offline fallback: the React dashboards below."
        bodyStyle={{ gap: 36 }}
      >
        <div className="dash-cue">
          <div className="dash-cue__k">LIVE DEMO · ~2 MIN</div>
          <div className="dash-cue__big">Switch to <em>Power BI Desktop</em></div>
          <p className="dash-cue__p">Keep this slide as the map. Come back here when the demo ends.</p>
          <button className="dash-cue__fb" onClick={() => setFallback(true)}>Offline fallback: show the React dashboards</button>
        </div>
        <ol className="dash-path">
          {DEMO.map((d, i) => (
            <li key={d.t}>
              <span className="dash-path__n">{i + 1}</span>
              <span className="dash-path__t"><b>{d.t}</b><span>{d.d}</span></span>
              <span className="dash-path__s">{d.s}</span>
            </li>
          ))}
        </ol>
      </SlideFrame>
    );
  }

  return (
    <SlideFrame
      kicker={<Kicker n="07" chapter="The verdict" role="Team principal" />}
      title={<>Six dashboard pages, <em>one</em> story</>}
      radio={<Radio who="Team principal">Six pages, one story: every page answers one question the pit wall had to ask.</Radio>}
      source="Source: src/data/*.json (same marts as powerbi/*.csv). Mini pages are React; press B or use the toggle for the Power BI page."
    >
      <AnimatePresence mode="wait" initial={false}>
        {!open ? (
          <motion.div key="grid" className="dash-grid" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.25 }}>
            {PAGES.map((p, i) => (
              <div key={p.id} className="dash-card" onClick={() => setSel(i)}>
                <Panel label={`P${p.n} · ${p.short}`} powerbi={{ page: p.id, visual: 'Full page' }} bodyStyle={{ overflow: 'hidden' }}>
                  <Mini p={p} />
                </Panel>
              </div>
            ))}
          </motion.div>
        ) : (
          <motion.div key="open" className="dash-open" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.25 }}>
            <Panel label={`Page ${open.n} of 6 · ${open.short}`} meta="Dashboard" powerbi={{ page: open.id, visual: 'Full page' }} style={{ flex: 1 }}>
              <Large p={open} />
            </Panel>
            <div className="dash-rail">
              <button className="dash-rail__back" onClick={() => { setSel(null); }}>All six pages</button>
              <button className="dash-rail__back" onClick={() => { setSel(null); setFallback(false); }}>Back to demo cue</button>
              {PAGES.map((p, i) => (
                <button key={p.id} className={`dash-rail__item ${i === sel ? 'on' : ''}`} onClick={() => setSel(i)}>
                  <span className="dash-rail__n">{p.n}</span>
                  <span className="dash-rail__t">{p.short}</span>
                </button>
              ))}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </SlideFrame>
  );
}

export const slide: SlideDef = {
  id: 'dashboards', title: 'The dashboards behind the story', chapter: 'The verdict', steps: 0, scene: 'sim', lap: null,
  notes: `SPEAKER: Nikhil
LIVE DEMO [~120s total, no clicks]. Script: powerbi/POWERBI_TODO.md section 8. Open Power BI Desktop on the Overview page (bookmark 1).
1. Overview [0:00, ~20s]: "Power BI cleans and analyses, our models forecast." Raw laps to clean laps on the cards, then the donut: hard tyres the biggest share.
2. Season slicer to 2019 [0:20, ~15s] (bookmark 2): everything filters together.
3. Circuit & Traffic [0:35, ~25s] (bookmark 3): hover the Hungaroring bubble, then right-click, drill through to Circuit detail. Third hardest of 32 to pass.
4. Strategy & Pit Windows, slider at 0.35 [1:00, ~15s] (bookmark 4): the tyre model's gain, no payback.
5. Slider to 1.10 [1:15, ~25s] (bookmark 5): line crosses the amber pass line near lap 65. Real pass was lap 67.
6. Slider to 0.80, then 0.85 [1:40, ~10s]: under break-even nothing, over it he passes on the last lap.
7. Safety-car card [1:50, ~10s]: laps 48 to 70, how often race control stepped in.
Stop at 2:00: Power BI cleaned and analysed; the model forecast 0.37, the data said 1.11.
Then switch back. If Power BI will not open: click "Offline fallback" on the slide and talk over the React dashboards for the same two minutes.`,
  Component: Dashboards,
};

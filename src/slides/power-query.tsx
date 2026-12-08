import * as d3 from 'd3';
import type { SlideDef, SlideProps } from '../deck/types';
import { SlideFrame, Kicker, Radio, Reveal } from '../ui/Chrome';
import { Panel } from '../ui/Panel';
import CK from '../../powerbi/raw/cleaning_checkpoints.json';
import './power-query.css';

// One source of truth: powerbi/raw/cleaning_checkpoints.json (made by tools/export_powerbi_raw.py).
const fmt = d3.format(',');
const RAW = CK.source_rows;
const CLEAN = CK.final_rows;
const KEPT = CLEAN / RAW;

/** Reasons are our words; every count is the difference between two rows_after values in the JSON. */
const REASON: Record<number, { name: string; why: string }> = {
  6: { name: 'No lap time', why: 'timing missing, nothing to measure' },
  7: { name: 'Deleted laps', why: 'race control cancelled them (track limits)' },
  8: { name: 'In-laps and out-laps', why: 'pit-lane time is not pace' },
  9: { name: 'SC, VSC, red flag', why: 'cars slowed by race control' },
  10: { name: 'Opening lap', why: 'standing start, grid traffic' },
  11: { name: 'Unknown tyre', why: "we cannot say which compound" },
  12: { name: '107% rule', why: 'slower than 107% of race median' },
};
const DROPS = CK.steps
  .map((s, i) => ({ n: s.n, left: s.rows_after, removed: i > 0 ? CK.steps[i - 1].rows_after - s.rows_after : 0 }))
  .filter((s) => s.removed > 0)
  .map((s) => ({ ...s, ...REASON[s.n] }));
const MAXDROP = Math.max(...DROPS.map((d) => d.removed));

// the warehouse's own rule = rows after step 10; its published count lives only in the notes text
const WH_RULE = CK.steps.find((s) => s.n === 10)!.rows_after;
const WH_NOTE = CK.notes.find((n) => n.startsWith('Warehouse comparison')) ?? '';
const WH_COUNT = Number((WH_NOTE.match(/vs the warehouse's ([\d,]+) decomposed/)?.[1] ?? '0').replace(/,/g, ''));
const WH_PCT = (Math.abs(WH_RULE - WH_COUNT) / WH_COUNT) * 100;

const NO_DROP = [
  { h: 'Nanoseconds to seconds', t: 'lap and sector times ÷ 1,000,000,000' },
  { h: 'Fix data types', t: 'lap, stint, tyre age, position: whole numbers' },
  { h: 'One targeted label fix', t: 'HAM lap 49, Hungary 2019: HARD → MEDIUM' },
  { h: 'Stint lap', t: 'new column: 1 = out-lap, then count up' },
  { h: 'Merge race and results', t: 'circuit, round, full name, grid, finish' },
  { h: 'Unpivot sectors', t: `own table, ${fmt(CK.sectors_long_rows)} rows (3 per lap)` },
];

// real M, from powerbi/POWERBI_TODO.md section 2.3 (long lines wrapped, nothing else changed)
const M_CODE = `let
    Source = laps_staged,
    #"6 Drop laps with no LapTime" =
        Table.SelectRows(Source, each [LapTime] <> null),
    #"7 Drop deleted laps" =
        Table.SelectRows(#"6 Drop laps with no LapTime", each [Deleted] = false),
    #"8 Drop in and out laps" =
        Table.SelectRows(#"7 Drop deleted laps", each [PitInTime] = null and [PitOutTime] = null),
    #"9 Drop SC VSC red flag laps" =
        Table.SelectRows(#"8 Drop in and out laps", each [NeutralisedLap] = false),
    #"10 Drop the opening lap" =
        Table.SelectRows(#"9 Drop SC VSC red flag laps", each [LapNumber] <> 1),
    #"12c 107 percent rule" =
        Table.SelectRows(#"12b Join medians", each [LapTime_s] <= 1.07 * [RaceMedian_s]),
    ...
in
    #"15 Remove used columns"`;

function PowerQuery({ step }: SlideProps) {
  return (
    <SlideFrame
      kicker={<Kicker n="00" chapter="The data" role="Data analyst" />}
      title={<>{fmt(RAW)} raw laps in, <em>{fmt(CLEAN)}</em> clean laps out</>}
      radio={<Radio who="Data desk">Power BI cleans and analyses the laps. Our models forecast from them.</Radio>}
      source="powerbi/raw/cleaning_checkpoints.json (row count after every step) · powerbi/POWERBI_TODO.md section 2 (Power Query M) · raw FastF1 laps 2018–2025, laps_raw_2018_2025.csv."
    >
      <Panel
        label="Rows removed at each Power Query step"
        meta={`${fmt(RAW)} → ${fmt(CLEAN)} · ${(KEPT * 100).toFixed(1)}% kept`}
        code={{ lang: 'ts', caption: 'powerbi/POWERBI_TODO.md · laps_clean (Power Query M)', text: M_CODE }}
        style={{ flex: '1 1 0' }}
      >
        <div className="pq__funnel">
          <div className="pq__row pq__row--end">
            <span className="pq__n">1–5</span>
            <span className="pq__t"><b>Raw laps loaded and prepared</b></span>
            <span className="pq__bar" />
            <span className="pq__left">{fmt(RAW)}</span>
          </div>
          {DROPS.map((d) => (
            <div key={d.n} className="pq__row">
              <span className="pq__n">{d.n}</span>
              <span className="pq__t"><b>{d.name}</b><span>{d.why}</span></span>
              <span className="pq__bar">
                <i style={{ width: `${Math.max(1.5, (d.removed / MAXDROP) * 100)}%` }} />
                <em>−{fmt(d.removed)}</em>
              </span>
              <span className="pq__left">{fmt(d.left)}</span>
            </div>
          ))}
          <div className="pq__row pq__row--end pq__row--final">
            <span className="pq__n" />
            <span className="pq__t"><b>laps_clean</b></span>
            <span className="pq__bar" />
            <span className="pq__left">{fmt(CLEAN)}</span>
          </div>
        </div>
      </Panel>

      <div className="pq__side">
        <Reveal at={1} step={step} className="pq__sidebox">
          <Panel label="Steps that remove no rows" style={{ height: '100%' }}>
            <ul className="pq__list">
              {NO_DROP.map((s) => <li key={s.h}><b>{s.h}</b><span>{s.t}</span></li>)}
            </ul>
          </Panel>
        </Reveal>
        <Reveal at={2} step={step} className="pq__honest">
          <div className="pq__honest-k">HOW CLOSE TO THE WAREHOUSE?</div>
          <p>
            The warehouse's own rule gives <b>{fmt(WH_RULE)}</b> laps here against its <b>{fmt(WH_COUNT)}</b> ({WH_PCT.toFixed(1)}% apart).
            Our two extra Power BI rules (unknown tyre, 107%) take it to <b className="c-merc">{fmt(CLEAN)}</b>.
          </p>
        </Reveal>
      </div>
    </SlideFrame>
  );
}

export const slide: SlideDef = {
  id: 'power-query', title: 'How Power BI cleaned the data', chapter: 'The data', steps: 2, scene: 'sim', lap: null,
  notes: `SPEAKER: Nikhil
CLICK 0, the funnel [~20s]
We loaded ${fmt(RAW)} real, untidy FastF1 laps and cleaned them in Power Query. Seven steps remove rows: no lap time, deleted laps, pit laps, safety-car laps, the opening lap, unknown tyres, and anything slower than 107% of the race median. ${fmt(CLEAN)} laps are left, ${(KEPT * 100).toFixed(1)}% of the start. Every bar is a count Power BI shows after that step.

CLICK 1, steps that remove nothing [~13s]
Six steps change the data without removing rows. Times from nanoseconds to seconds, whole-number types, a stint-lap counter, merges, and the sectors unpivoted into their own ${fmt(CK.sectors_long_rows)}-row table. One targeted fix: the source labelled Hamilton's lap 49 as hard tyres when he had just fitted mediums.

CLICK 2, the honest check [~12s]
Our rules were not tuned. The warehouse's own rule gives ${fmt(WH_RULE)} here, ${WH_PCT.toFixed(1)}% from its ${fmt(WH_COUNT)}. Our two extra rules take it lower. Power BI cleans and analyses, our models forecast.`,
  Component: PowerQuery,
};

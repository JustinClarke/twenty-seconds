import type { SlideDef, SlideProps } from '../deck/types';
import { SlideFrame, Kicker, Radio, Todo } from '../ui/Chrome';
import { Panel } from '../ui/Panel';
import { CAR, DECOMP, DRIVER, RACE, STRATEGY, TRACK, TRAFFIC, TYRES } from '../data/types';
import './a4-checklist.css';

const fmt = (n: number) => n.toLocaleString('en-GB');
const count = (o: Record<string, { lap: unknown[] }>) => Object.values(o).reduce((a, d) => a + d.lap.length, 0);

interface Row { k: string; sub: string; holds: string; rows: string; slides: string }
const DICT: Row[] = [
  { k: 'race', sub: 'race_laps.csv', holds: 'Every lap of every car: lap time, position, tyre, stint, pit flags', rows: fmt(count(RACE.laps)), slides: '3 · 17 · 18' },
  { k: 'race.gapHamVer', sub: 'race_gap_ham_ver.csv', holds: 'HAM behind VER at the line, per lap', rows: fmt(RACE.gapLaps.length), slides: '3 · 15 · 17' },
  { k: 'decomp', sub: 'decomp_laps_long.csv', holds: 'Lap = base + fuel + compound + car + dirty air + skill', rows: fmt(Object.values(DECOMP.drivers).reduce((a, d) => a + d.lap.length, 0)), slides: '6 · 9 · 10' },
  { k: 'car', sub: 'car_structural_pace_2019.csv', holds: 'Structural pace per team and race, with 95% CI', rows: fmt(CAR.pace2019.length), slides: '7 · 8' },
  { k: 'driver', sub: 'driver_ratings_2019.csv', holds: 'Teammate-relative ratings, corner skill, network ratings', rows: fmt(DRIVER.ratings2019.length), slides: '9 · 10' },
  { k: 'tyres', sub: 'tyres_stint_pace.csv', holds: 'Fuel-corrected pace by tyre age, life predictions, fresh-tyre gain', rows: fmt(Object.values(TYRES.stintPace).flat().reduce((a, s) => a + s.lap.length, 0)), slides: '11 · 12' },
  { k: 'traffic', sub: 'traffic_circuit_difficulty.csv', holds: 'Passing difficulty by venue, dirty-air tax, safety-car hazard', rows: fmt(TRAFFIC.circuitDifficulty.circuits.length), slides: '13 · 14' },
  { k: 'strategy', sub: 'strategy_scenarios.csv', holds: 'Order at lap 47, plans A/B/C, pit-value verdicts', rows: fmt(STRATEGY.atLap47.order.length), slides: '4 · 15 · 16 · 19' },
  { k: 'track', sub: 'track_line.csv', holds: 'Hungaroring centreline, corners, 1 s replay positions', rows: fmt(TRACK.line.x.length), slides: '13 · 17' },
];

interface Crit { c: string; how: string; slides: string[]; extra?: string }
const CHECK: Crit[] = [
  { c: 'Data sourcing and cleaning', how: 'FastF1 to Parquet to dbt; compound fix; licence', slides: ['22', '24'] },
  { c: 'Exploratory analysis', how: 'Race so far, car, driver, tyres, circuit', slides: ['3', '7', '9', '11', '13'] },
  { c: 'Visual encoding choices', how: 'Dot + CI, forest, waterfall, step lines', slides: ['8', '10', '12', '14'] },
  { c: 'Interactivity', how: 'Votes, simulator sliders, React | Power BI', slides: ['4', '15', '16', '20'] },
  { c: 'Dashboard design', how: 'Six-page Power BI report, one question each', slides: ['20'], extra: 'powerbi/BUILD_GUIDE.md' },
  { c: 'Storytelling', how: 'Play the strategist: call, evidence, call again', slides: ['1', '4', '16', '18', '21'] },
  { c: 'Insight and recommendation', how: 'Free stop; fresh tyres worth about 0.9 s/lap', slides: ['16', '18', '19'] },
  { c: 'Tool use: Power BI and React', how: 'React deck, Power BI report, dbt, XGBoost', slides: ['20', '22', '23'] },
];

function A4Checklist(_: SlideProps) {
  return (
    <SlideFrame
      kicker={<Kicker n="A4" chapter="Appendix · Data dictionary and brief checklist" />}
      title={<>Where every table, and every marking criterion, <em>lives</em></>}
      radio={<Radio who="Checklist">Nine tables feed the whole deck; every criterion maps to named slides.</Radio>}
      source="Source: src/data/*.json and powerbi/*.csv (same marts). *Rows in the JSON series; long CSVs hold one row per component. A1-A4 = slides 22-25."
    >
      <div className="a4">
        <Panel label="Data dictionary" meta="table · what it holds · rows · slides">
          <table className="a4__tbl">
            <thead><tr><th>Table</th><th>What it holds</th><th style={{ textAlign: 'right' }}>Rows*</th><th>Slides</th></tr></thead>
            <tbody>
              {DICT.map((r) => (
                <tr key={r.k}>
                  <td className="k">{r.k}<small>{r.sub}</small></td>
                  <td>{r.holds}</td>
                  <td className="n">{r.rows}</td>
                  <td className="s">{r.slides}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Panel>
        <Panel label="Brief checklist" meta="criterion → slides">
          <table className="a4__tbl">
            <thead><tr><th>Criterion</th><th>Slides</th></tr></thead>
            <tbody>
              {CHECK.map((r) => (
                <tr key={r.c}>
                  <td className="c">
                    <Todo note="match to the official brief">{r.c}</Todo>
                    <span className="a4__sub">{r.how}</span>
                  </td>
                  <td>
                    <div className="a4__chips">
                      {r.slides.map((s) => <span key={s} className="a4__chip">{s}</span>)}
                      {r.extra && <span className="a4__chip amber">{r.extra}</span>}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Panel>
      </div>
    </SlideFrame>
  );
}

export const slide: SlideDef = {
  id: 'a4-checklist', title: 'A4 · Data dictionary and brief checklist', chapter: 'Appendix', steps: 0, scene: 'sim', lap: null, appendix: true,
  notes: `Q&A backup. Left: the nine tables behind the deck, what each holds, and where it appears. Right: the assessment criteria mapped to slides. The criteria wording is our guess (amber dashed) until we match it to the official brief. If asked where the dashboard is: slide 20, and powerbi/BUILD_GUIDE.md has the full recipe.`,
  Component: A4Checklist,
};

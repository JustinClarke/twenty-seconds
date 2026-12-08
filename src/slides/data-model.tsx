import * as d3 from 'd3';
import type { SlideDef, SlideProps } from '../deck/types';
import { SlideFrame, Kicker, Radio, Reveal } from '../ui/Chrome';
import { Panel } from '../ui/Panel';
import CK from '../../powerbi/raw/cleaning_checkpoints.json';
import MC from '../data/model_counts.json';
import './data-model.css';

// Every count comes from a file: cleaning_checkpoints.json, or model_counts.json (tools/model_counts.mjs).
const fmt = d3.format(',');
const N = {
  clean: CK.final_rows,
  staged: CK.laps_staged_rows,
  sectors: CK.sectors_long_rows,
  race: MC.dim_race,
  driver: MC.dim_driver,
  compound: CK.compound_share.length,
  lap: CK.check_values.max_lap_number_raw, // dim_lap = GENERATESERIES(1, 87, 1): the longest race in the data
  geo: MC.circuits_geo,
  results: MC.results,
  pits: CK.check_values.pit_stops_rows,
  tidy: MC.tidy_tables,
};

type Box = { id: string; x: number; y: number; w: number; h: number; name: string; rows: number; sub: string; kind: 'main' | 'fact' | 'dim' | 'side' };
const B: Record<string, Box> = {
  clean: { id: 'clean', x: 650, y: 215, w: 400, h: 140, name: 'laps_clean', rows: N.clean, sub: 'one row per clean lap', kind: 'main' },
  staged: { id: 'staged', x: 90, y: 235, w: 340, h: 100, name: 'laps_staged', rows: N.staged, sub: 'every raw lap (steps 1–5)', kind: 'fact' },
  sectors: { id: 'sectors', x: 1270, y: 235, w: 340, h: 100, name: 'laps_sectors', rows: N.sectors, sub: 'one row per lap and sector', kind: 'fact' },
  race: { id: 'race', x: 720, y: 10, w: 260, h: 96, name: 'dim_race', rows: N.race, sub: 'one per race', kind: 'dim' },
  driver: { id: 'driver', x: 250, y: 482, w: 260, h: 96, name: 'dim_driver', rows: N.driver, sub: 'one per driver', kind: 'dim' },
  compound: { id: 'compound', x: 720, y: 482, w: 260, h: 96, name: 'dim_compound', rows: N.compound, sub: 'tyre types', kind: 'dim' },
  lap: { id: 'lap', x: 1260, y: 482, w: 260, h: 96, name: 'dim_lap', rows: N.lap, sub: 'lap numbers 1–' + N.lap, kind: 'dim' },
  geo: { id: 'geo', x: 120, y: 10, w: 280, h: 96, name: 'circuits_geo', rows: N.geo, sub: 'one per circuit', kind: 'dim' },
  results: { id: 'results', x: 1250, y: 0, w: 300, h: 64, name: 'results', rows: N.results, sub: '', kind: 'side' },
  pits: { id: 'pits', x: 1250, y: 96, w: 300, h: 64, name: 'pit_stops', rows: N.pits, sub: '', kind: 'side' },
};
const cx = (b: Box) => b.x + b.w / 2;
const cy = (b: Box) => b.y + b.h / 2;

/** group that fades in at a given click-step (capture mode lands on the final state) */
function At({ at, step, children }: { at: number; step: number; children: React.ReactNode }) {
  return <g style={{ opacity: step >= at ? 1 : 0, transition: 'opacity .6s var(--ease)' }}>{children}</g>;
}

function BoxView({ b }: { b: Box }) {
  return (
    <g className={`dm__box dm__box--${b.kind}`} transform={`translate(${b.x},${b.y})`}>
      <rect width={b.w} height={b.h} rx={12} />
      <text x={b.w / 2} y={b.kind === 'main' ? 46 : b.sub ? 30 : 27} textAnchor="middle" className="dm__name" style={b.kind === 'main' ? { fontSize: 32 } : undefined}>{b.name}</text>
      <text x={b.w / 2} y={b.kind === 'main' ? 82 : b.sub ? 58 : 51} textAnchor="middle" className="dm__rows" style={b.kind === 'main' ? { fontSize: 28 } : undefined}>{fmt(b.rows)} rows</text>
      {b.sub && <text x={b.w / 2} y={b.kind === 'main' ? 114 : 84} textAnchor="middle" className="dm__sub" style={b.kind === 'main' ? { fontSize: 21 } : undefined}>{b.sub}</text>}
    </g>
  );
}

/** a relationship: filters flow one -> many (arrow on the many side). Key name on the line. */
function Rel({ x1, y1, x2, y2, label, beside }: { x1: number; y1: number; x2: number; y2: number; label: string; beside?: boolean }) {
  const len = Math.hypot(x2 - x1, y2 - y1);
  const at = (d: number) => ({ x: x1 + ((x2 - x1) * d) / len, y: y1 + ((y2 - y1) * d) / len });
  const one = at(36), many = at(len - 44), mid = at(len / 2);
  const mark = (p: { x: number; y: number }, t: string) => (
    <g transform={`translate(${p.x},${p.y})`}><rect x={-12} y={-15} width={24} height={30} rx={5} className="dm__cardbg" /><text className="dm__card" textAnchor="middle" dy="0.4em">{t}</text></g>
  );
  return (
    <g className="dm__rel">
      <line x1={x1} y1={y1} x2={x2} y2={y2} markerEnd="url(#dm-arrow)" />
      {mark(one, '1')}
      {mark(many, '∗')}
      <g transform={`translate(${mid.x + (beside ? label.length * 6.2 + 28 : 0)},${mid.y})`}>
        <rect x={-(label.length * 6.2 + 12)} y={-15} width={label.length * 12.4 + 24} height={30} rx={6} />
        <text textAnchor="middle" dy="0.35em">{label}</text>
      </g>
    </g>
  );
}

function DataModel({ step }: SlideProps) {
  const { clean, staged, sectors, race, driver, compound, lap, geo, results, pits } = B;
  return (
    <SlideFrame
      kicker={<Kicker n="00" chapter="The data" role="Data analyst" />}
      title={<>Every visual filters through the same <em>{fmt(N.clean)}</em> laps</>}
      radio={<Radio who="Data desk">One fact table means one slicer on season, driver or tyre moves every visual together.</Radio>}
      source={<>powerbi/POWERBI_TODO.md section 3 (tables and relationships) · counts: cleaning_checkpoints.json and src/data/model_counts.json (tools/model_counts.mjs on powerbi/raw/*.csv).</>}
    >
      <Panel label="Power BI model view" meta="1 → ∗ · single direction · filters flow along the arrow" style={{ flex: 1 }}>
        <div className="dm">
          <svg viewBox="0 0 1700 590" width="100%" className="dm__svg">
            <defs>
              <marker id="dm-arrow" viewBox="0 0 12 12" refX="10" refY="6" markerWidth="12" markerHeight="12" orient="auto">
                <path d="M1,1 L11,6 L1,11 z" fill="#8ea0b2" />
              </marker>
            </defs>

            {/* step 0: the facts */}
            <At at={0} step={step}>
              <line className="dm__same" x1={staged.x + staged.w} y1={cy(clean)} x2={clean.x} y2={cy(clean)} />
              <line className="dm__same" x1={clean.x + clean.w} y1={cy(clean)} x2={sectors.x} y2={cy(clean)} />
              <text x={(staged.x + staged.w + clean.x) / 2} y={cy(clean) - 12} textAnchor="middle" className="dm__cap">same keys</text>
              <text x={(clean.x + clean.w + sectors.x) / 2} y={cy(clean) - 12} textAnchor="middle" className="dm__cap">same keys</text>
              <BoxView b={staged} /><BoxView b={clean} /><BoxView b={sectors} />
            </At>

            {/* step 1: the dimensions around the fact */}
            <At at={1} step={step}>
              <Rel x1={cx(race)} y1={race.y + race.h} x2={cx(clean)} y2={clean.y} label="RaceKey" beside />
              <Rel x1={cx(driver)} y1={driver.y} x2={cx(clean) - 80} y2={clean.y + clean.h} label="Driver" />
              <Rel x1={cx(compound)} y1={compound.y} x2={cx(clean)} y2={clean.y + clean.h} label="CompoundClean" beside />
              <Rel x1={cx(lap)} y1={lap.y} x2={cx(clean) + 80} y2={clean.y + clean.h} label="LapNumber" />
              <BoxView b={race} /><BoxView b={driver} /><BoxView b={compound} /><BoxView b={lap} />
              <text x={staged.x + staged.w / 2} y={staged.y + staged.h + 34} textAnchor="middle" className="dm__chip">→ race · driver · lap</text>
              <text x={sectors.x + sectors.w / 2} y={sectors.y + sectors.h + 34} textAnchor="middle" className="dm__chip">→ race · driver · tyre · lap</text>
            </At>

            {/* step 2: the side tables */}
            <At at={2} step={step}>
              <Rel x1={geo.x + geo.w} y1={cy(geo)} x2={race.x} y2={cy(race)} label="circuit_id" />
              <Rel x1={race.x + race.w} y1={cy(race) - 16} x2={results.x} y2={cy(results)} label="RaceKey" />
              <Rel x1={race.x + race.w} y1={cy(race) + 16} x2={pits.x} y2={cy(pits)} label="RaceKey" />
              <BoxView b={geo} /><BoxView b={results} /><BoxView b={pits} />
            </At>
          </svg>
          <Reveal at={2} step={step} className="dm__note">
            <b>{N.tidy} tidy deck tables</b> (the Hungary 2019 views) sit beside the model, unrelated by design. The all-seasons pages use the star schema; the Hungary pages use those tables.
          </Reveal>
        </div>
      </Panel>
    </SlideFrame>
  );
}

export const slide: SlideDef = {
  id: 'data-model', title: 'The Power BI data model', chapter: 'The data', steps: 2, scene: 'sim', lap: null,
  notes: `SPEAKER: Nikhil
CLICK 0, the fact table [~12s]
This is Power BI's model view, redrawn. In the middle is laps_clean: ${fmt(N.clean)} rows, one per clean lap. Either side are two companions with the same keys: laps_staged, all ${fmt(N.staged)} raw laps, and laps_sectors, ${fmt(N.sectors)} rows with one row per sector.

CLICK 1, the dimensions [~16s]
Four small tables describe the laps: ${N.race} races, ${N.driver} drivers, ${N.compound} tyre types and ${N.lap} lap numbers. Each is one-to-many and single direction, so a slicer on a dimension filters the fact table and every visual that sits on it. That is the whole reason for a star schema.

CLICK 2, the side tables [~12s]
Circuits link to races by circuit id, so the map and the overtaking bar filter correctly. Results and pit stops hang off the same race key. Last point: the ${N.tidy} tidy tables for the Hungary 2019 views sit beside the model on purpose, unrelated. Then hand to Justin: "That's the data. Now, the race." (next: the four rules)`,
  Component: DataModel,
};

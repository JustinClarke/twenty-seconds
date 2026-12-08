import type { SlideDef, SlideProps } from '../deck/types';
import { SlideFrame, Kicker, Radio } from '../ui/Chrome';
import { Panel } from '../ui/Panel';
import { PROJECT, RACE } from '../data/types';
import './a1-pipeline.css';

const R = PROJECT.readme;
const nDriverLaps = Object.values(RACE.laps).reduce((a, d) => a + d.lap.length, 0);
const fmt = (n: number) => n.toLocaleString('en-GB');

/* logos (src/assets/logos/<brand>/*.svg): the vector files only, F1 first. Inlined in the single-file build.
   Heights differ because the Globant SVG carries a lot of empty padding round the wordmark. */
const LOGO_FILES = import.meta.glob('../assets/logos/**/*.svg', { eager: true, query: '?url', import: 'default' }) as Record<string, string>;
const logo = (re: RegExp) => Object.entries(LOGO_FILES).find(([p]) => re.test(p))?.[1];
const LOGOS = [
  { name: 'Formula 1', url: logo(/formula|f1/i), h: 34 },
  { name: 'Globant', url: logo(/globant/i), h: 58 },
].filter((l): l is { name: string; url: string; h: number } => !!l.url);

const MACRO = `{% macro assert_additive_identity(model_ref, total_col, component_cols,
                                residual_col, tolerance=0.0001) %}
  {#- total = sum(components) + residual ± tolerance
      Returns the rows where the identity does NOT hold. -#}

  SELECT *
  FROM {{ model_ref }}
  WHERE {{ total_col }} IS NOT NULL
    AND ABS(
        {{ total_col }}
       -({{ component_cols | join(' + ') }})
       -{{ residual_col }}
    ) > {{ tolerance }}
{% endmacro %}

-- transform/tests/assert_lap_7term_identity.sql
{{ assert_additive_identity(ref('int_lap_residual_decomposed'), 'pace_delta_s',
   ['fuel_component_s', 'compound_component_s', 'constructor_component_s', 'dirty_air_tax_s'],
   'driver_skill_residual_s') }}`;

/* ---------------- the six stages, one per click ---------------- */
type Stage = { verb: string; tech: string; big: string; unit: string; lines: string[]; color: string; area: string };
const STAGES: Stage[] = [
  { verb: 'Collect', tech: 'FastF1 · OpenF1', big: '8', unit: 'seasons', color: '#e10600', area: 's0',
    lines: ['official F1 timing, telemetry,', 'position and weather', '+ Jolpica results cross-check'] },
  { verb: 'Store', tech: 'Parquet (bronze)', big: fmt(19505), unit: 'files', color: '#d08a4a', area: 's1',
    lines: ['raw, untouched, Hive-partitioned', '173 races scheduled', '172 with lap data'] },
  { verb: 'Clean & test', tech: 'dbt + DuckDB', big: fmt(R.tests), unit: 'tests', color: '#00d2be', area: 's2',
    lines: [`${R.dbtModels} models: staging → marts`, 'CI: lap time must equal the sum', 'of its parts to 0.0001 s'] },
  { verb: 'Learn', tech: 'XGBoost → ONNX', big: '5', unit: 'models', color: '#b55cff', area: 's3',
    lines: [`${fmt(PROJECT.mlSummary.nTrainingRows)} training rows`, `${PROJECT.mlSummary.featureCount}-39 features each`, 'trained on 2018-2025'] },
  { verb: 'Serve', tech: 'React + DuckDB-Wasm', big: '0', unit: 'servers', color: '#22d66b', area: 's4',
    lines: ['the app runs in your browser', 'ONNX Runtime does the maths', '57 tables from a CDN'] },
  { verb: 'Present', tech: 'tools/export_data.py', big: '1', unit: 'race', color: '#f2c811', area: 's5',
    lines: [`Hungary 2019 · 70 laps · ${fmt(nDriverLaps)} driver-laps`, '→ 9 JSON files → these slides', '→ 38 CSV files → Power BI (next)'] },
];
/* connectors: [to stage, label, grid area] */
const LINKS: [number, string, string][] = [
  [1, `${fmt(R.laps)} laps`, 'a0'],
  [2, '19,505 files', 'a1'],
  [3, 'marts', 'a2'],
  [4, '5 × .onnx', 'a3'],
];

function Card({ s, i, step }: { s: Stage; i: number; step: number }) {
  const state = step < i ? 'off' : step === i ? 'now' : '';
  return (
    <div className={`pl__card ${state} ${s.area === 's5' ? 'wide' : ''}`} style={{ gridArea: s.area, ['--c' as string]: s.color }}>
      <div className="pl__n">{i + 1} · {s.tech}</div>
      <div className="pl__verb">{s.verb}</div>
      <div className="pl__big"><b>{s.big}</b> {s.unit}</div>
      <ul>{s.lines.map((l) => <li key={l}>{l}</li>)}</ul>
    </div>
  );
}

function Link({ to, label, area, step, down }: { to: number; label: string; area: string; step: number; down?: boolean }) {
  return (
    <div className={`pl__link ${down ? 'down' : ''} ${step >= to ? '' : 'off'}`} style={{ gridArea: area, ['--c' as string]: STAGES[to].color }}>
      <i /><span>{label}</span>
    </div>
  );
}

function A1Pipeline({ step }: SlideProps) {
  return (
    <SlideFrame
      kicker={<>
        <Kicker n="00" chapter="The data · where it comes from" />
        {LOGOS.length > 0 && (
          <div className="a1__logos">{LOGOS.map((l) => <img key={l.name} src={l.url} alt={l.name} style={{ height: l.h }} />)}</div>
        )}
      </>}
      title={<>From timing screens to a <em>zero-server</em> app</>}
      radio={<Radio who="Data engineer">Every number today comes from official F1 timing: raw laps in, one tested warehouse, five models, and two ways to read the result: the app and this deck.</Radio>}
      source={<>Source: off-the-pace README and model card v14; {R.dbtModels} models / {fmt(R.tests)} tests = published build (8 Nov 2026). The compiled manifest of 27 Nov 2026 has {PROJECT.live.dbtModelsCompiled} models, {fmt(PROJECT.live.dbtTestsCompiled ?? 0)} tests.</>}
    >
      <Panel
        label="Pipeline · what runs where" meta={`${fmt(R.laps)} laps · ${R.races} races · 2018-2025`} variant="model"
        style={{ flex: 1 }}
        code={{ lang: 'sql', caption: 'transform/macros/assert_additive_identity.sql + tests/assert_lap_7term_identity.sql', text: MACRO }}
      >
        <div className="pl">
          {STAGES.map((s, i) => <Card key={s.verb} s={s} i={i} step={step} />)}
          {LINKS.map(([to, label, area]) => <Link key={area} to={to} label={label} area={area} step={step} />)}
          <Link to={5} label="one race: 2019_12" area="a5" step={step} down />
        </div>
      </Panel>
    </SlideFrame>
  );
}

export const slide: SlideDef = {
  id: 'a1-pipeline', title: 'The data: from timing screens to an app', chapter: 'The data', steps: 5, scene: 'sim', lap: null,
  notes: `[~45s, main talk, right after the cover. One sentence per click; each stage appears as you name it.]
CLICK 0, Collect [~8s]: "Everything you'll see comes from official Formula 1 timing and telemetry: eight seasons of it."
CLICK 1, Store [~6s]: "We keep it raw first: nineteen and a half thousand files, untouched."
CLICK 2, Clean & test [~10s]: "Then one warehouse cleans it, with over fourteen hundred tests. The key one: every lap time must add up from its parts, or the build fails."
CLICK 3, Learn [~6s]: "Five models learn from it."
CLICK 4, Serve [~6s]: "And they run straight in your browser. No servers."
CLICK 5, Present [~9s]: "This deck reads the same warehouse for one race: Hungary 2019. And Power BI gets it as CSV, which is where Nikhil picks up." Hand over to power-query.

Q&A detail: FastF1 and OpenF1 laps land as 19,505 Hive-partitioned Parquet files (8 seasons), then dbt on DuckDB builds 99 models with 1,433 tests (published build; the live manifest now shows 117 and 1,681). Press C on the slide to see the real test macro.`,
  Component: A1Pipeline,
};

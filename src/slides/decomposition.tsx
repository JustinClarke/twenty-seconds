import * as d3 from 'd3';
import type { SlideDef, SlideProps } from '../deck/types';
import { SlideFrame, Kicker, Radio } from '../ui/Chrome';
import { Panel } from '../ui/Panel';
import { TYRE, DRIVER_COLOR } from '../ui/atoms';
import { DECOMP, PROJECT, type Waterfall } from '../data/types';
import './decomposition.css';

const HAM = DECOMP.ham47, VER = DECOMP.ver47, IC = DECOMP.identityCheck;
const LIVE = PROJECT.live;
const MANIFEST_DATE = new Date(LIVE.dbtManifestGeneratedAt ?? '').toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });

const fmt = (v: number, dp = 3) => `${v < 0 ? '−' : v > 0 ? '+' : ''}${Math.abs(v).toFixed(dp)}`;
const LAP_GAP = Math.abs(VER.lapTime - HAM.lapTime);

const TERMS = [
  { key: 'base', label: 'Base track pace', sub: 'the track that day', step: 0 },
  { key: 'fuel', label: 'Fuel load', sub: 'heavy car = slower', step: 1 },
  { key: 'compound', label: 'Tyres', sub: 'compound and wear', step: 2 },
  { key: 'constructor', label: 'Car', sub: 'what the team built', step: 3 },
  { key: 'dirtyAir', label: 'Dirty air', sub: 'wake behind another car', step: 4 },
  { key: 'skill', label: 'Driver', sub: 'what is left over', step: 5 },
] as const;
const COLOR: Record<string, (code: string) => string> = {
  base: () => '#5c6a78', fuel: () => '#8aa0b4', compound: () => TYRE.H.c,
  constructor: (c: string) => DRIVER_COLOR[c] ?? '#00d2be', dirtyAir: () => '#ff4655', skill: () => '#b55cff',
};

const W = 1700, H = 468;
const COLS = { label: 0, ham: [350, 790] as const, hamV: 890, ver: [930, 1370] as const, verV: 1470, dl: 1688 };
const sx = d3.scaleLinear([79.8, 82.3], [0, 440]);
const rowY = (i: number) => 70 + i * 54;

const stepVal = (w: Waterfall, key: string) => w.steps.find((s) => s.key === key)!.value;

function Chart({ w, x0, vx, step }: { w: Waterfall; x0: number; vx: number; step: number }) {
  let cum = 0;
  const bars = TERMS.map((t, i) => {
    const v = stepVal(w, t.key);
    const from = t.key === 'base' ? 79.8 : cum, to = t.key === 'base' ? v : cum + v;
    cum = t.key === 'base' ? v : cum + v;
    return { t, i, v, a: Math.min(from, to), b: Math.max(from, to), end: to };
  });
  const color = (k: string) => COLOR[k](w.code);
  return (
    <g transform={`translate(${x0},0)`}>
      {[80, 81, 82].map((g) => <g key={g}><line x1={sx(g)} x2={sx(g)} y1={58} y2={rowY(6) + 38} stroke="rgba(255,255,255,0.07)" /><text x={sx(g)} y={rowY(6) + 54} textAnchor="middle" fontSize={15} fill="#7d8a97">{g} s</text></g>)}
      {bars.map((b, i) => {
        const on = step >= b.t.step;
        const next = bars[i + 1];
        return (
          <g key={b.t.key} className={`dec__row ${on ? '' : 'off'}`}>
            <rect x={sx(b.a)} y={rowY(i)} width={Math.max(2, sx(b.b) - sx(b.a))} height={34} rx={3} fill={color(b.t.key)} opacity={b.t.key === 'base' ? 0.75 : 1} />
            {next && step >= next.t.step && <line x1={sx(b.end)} x2={sx(b.end)} y1={rowY(i) + 34} y2={rowY(i + 1)} stroke="rgba(255,255,255,0.35)" strokeDasharray="3 3" />}
            <text x={vx - x0} y={rowY(i) + 25} textAnchor="end" fontSize={24} fontWeight={700} fill={b.t.key === 'base' ? '#b7c2cc' : color(b.t.key) === TYRE.H.c ? TYRE.H.c : color(b.t.key)}>
              {b.t.key === 'base' ? b.v.toFixed(3) : fmt(b.v)}
            </text>
          </g>
        );
      })}
      {/* total */}
      <g className={`dec__row ${step >= 5 ? '' : 'off'}`}>
        <line x1={sx(w.lapTime)} x2={sx(w.lapTime)} y1={rowY(5) + 34} y2={rowY(6)} stroke="rgba(255,255,255,0.35)" strokeDasharray="3 3" />
        <rect x={sx(79.8)} y={rowY(6)} width={sx(w.lapTime) - sx(79.8)} height={34} rx={3} fill="#eef2f5" />
        <text x={vx - x0} y={rowY(6) + 26} textAnchor="end" fontSize={26} fontWeight={700} fill="#fff">{w.lapTime.toFixed(3)}</text>
      </g>
    </g>
  );
}

function Decomposition({ step }: SlideProps) {
  const diffs = TERMS.filter((t) => t.key !== 'base').map((t) => ({ t, d: stepVal(HAM, t.key) - stepVal(VER, t.key) }));
  const totalDiff = HAM.lapTime - VER.lapTime;
  const chip = (txt: string, bg: string) => <span className="dec__chip" style={{ background: bg }}>{txt}</span>;
  return (
    <SlideFrame
      kicker={<Kicker n="∑" chapter="How we know" role="Analyst" />}
      title={<>Lap 47: <em>{LAP_GAP.toFixed(2)} s</em> apart — and every hundredth has a name</>}
      radio={<Radio tone="purple" who="Model note">Car gives Hamilton {Math.abs(diffs[2].d).toFixed(2)} s, tyres {Math.abs(diffs[1].d).toFixed(2)} s; dirty air takes {diffs[3].d.toFixed(2)} s back (we estimate).</Radio>}
      source="Source: decomp.ham47 / ver47 ← fct_lap_residuals (base_track_pace_s, fuel / compound / constructor components, dirty_air_tax_s, driver_skill_residual_s) · project.json live counts. Dirty-air tax is a modelled flat 0.331 s; driver is the closure term."
      bodyStyle={{ flexDirection: 'column', gap: 0 }}
    >
      <Panel variant="model" label="Lap 47 · seconds, term by term" meta="Hungarian GP 2019 · lap 47 of 70"
        code={{
          lang: 'sql', caption: 'transform/macros/assert_additive_identity.sql  +  transform/tests/assert_lap_7term_identity.sql (excerpt)',
          text: `{% macro assert_additive_identity(model_ref, total_col, component_cols, residual_col, tolerance=0.0001) %}
  {# returns the rows where the identity does NOT hold #}
  SELECT *
  FROM {{ model_ref }}
  WHERE {{ total_col }} IS NOT NULL
    AND ABS(
        {{ total_col }}
       -({{ component_cols | join(' + ') }})
       -{{ residual_col }}
    ) > {{ tolerance }}
{% endmacro %}

-- tests/assert_lap_7term_identity.sql: the CI gate (build fails if any row comes back)
{{ assert_additive_identity(
     ref('int_lap_residual_decomposed'),
     'pace_delta_s',
     ['fuel_component_s', 'compound_component_s', 'constructor_component_s', 'dirty_air_tax_s'],
     'driver_skill_residual_s',
     tolerance=0.0001
) }}`,
        }}
        style={{ flex: 1 }}>
        <div className="dec__formula">
          <div className="dec__chips">
            lap time = {chip('base', '#5c6a78')} + {chip('fuel', '#8aa0b4')} + {chip('tyres', TYRE.H.c)} + {chip('car', '#00d2be')} + {chip('dirty air', '#ff4655')} + {chip('driver', '#b55cff')}
          </div>
          <div className={`dec__ok ${step >= 6 ? 'on' : ''}`}>
            <b>✓</b> adds up on all {IC.nLaps.toLocaleString('en-GB')} Hungary laps · error &lt; {Number(IC.tolerance).toFixed(4)} s
          </div>
        </div>
        <svg className="dec__svg" viewBox={`0 0 ${W} ${H}`}>
          {/* column heads */}
          <text x={COLS.ham[0]} y={22} fontSize={24} fontWeight={700} fill="var(--merc)">HAM</text>
          <text x={COLS.ham[0] + 62} y={22} fontSize={17} fill="#8a97a4">P{HAM.position} · hards, {HAM.ageInStint} laps old</text>
          <text x={COLS.ver[0]} y={22} fontSize={24} fontWeight={700} fill="var(--rbr)">VER</text>
          <text x={COLS.ver[0] + 62} y={22} fontSize={17} fill="#8a97a4">P{VER.position} · hards, {VER.ageInStint} laps old</text>
          <text x={COLS.dl} y={22} textAnchor="end" fontSize={17} fill="#8a97a4">HAM − VER</text>
          <text x={COLS.dl} y={44} textAnchor="end" fontSize={14} fill="#6b7886">negative = HAM faster</text>
          <line x1={0} x2={W} y1={52} y2={52} stroke="rgba(255,255,255,0.1)" />

          {/* row labels */}
          {TERMS.map((t, i) => (
            <g key={t.key} className={`dec__row ${step >= t.step ? '' : 'off'}`}>
              <circle cx={10} cy={rowY(i) + 18} r={7} fill={COLOR[t.key]('HAM')} />
              <text className="lbl" x={30} y={rowY(i) + 17}>{t.label}</text>
              <text className="sub" x={30} y={rowY(i) + 38}>{t.sub}</text>
            </g>
          ))}
          <g className={`dec__row ${step >= 5 ? '' : 'off'}`}>
            <text className="lbl" x={30} y={rowY(6) + 25} style={{ fontWeight: 700 }}>= Lap time</text>
          </g>

          <Chart w={HAM} x0={COLS.ham[0]} vx={COLS.hamV} step={step} />
          <Chart w={VER} x0={COLS.ver[0]} vx={COLS.verV} step={step} />

          {/* difference column */}
          <g className={`dec__row ${step >= 6 ? '' : 'off'}`}>
            <rect x={1520} y={58} width={W - 1520} height={rowY(6) - 20} rx={8} fill="rgba(181,92,255,0.07)" stroke="rgba(181,92,255,0.35)" />
            {diffs.map(({ t, d }, k) => {
              const i = k + 1;
              return <text key={t.key} x={COLS.dl - 12} y={rowY(i) + 25} textAnchor="end" fontSize={26} fontWeight={700} fill={Math.abs(d) < 0.0005 ? '#7d8a97' : d < 0 ? 'var(--green)' : 'var(--red)'}>{Math.abs(d) < 0.0005 ? '0.000' : fmt(d)}</text>;
            })}
            <text x={COLS.dl - 12} y={rowY(6) + 27} textAnchor="end" fontSize={28} fontWeight={700} fill={totalDiff < 0 ? 'var(--green)' : 'var(--red)'}>{fmt(totalDiff)}</text>
          </g>
        </svg>
      </Panel>

      <div className="dec__strip">
        <div className="dec__cell"><span className="v">{LIVE.lapsDecomposed.toLocaleString('en-GB')}</span><span className="l">laps decomposed</span></div>
        <div className="dec__cell"><span className="v">{LIVE.races}</span><span className="l">races · {LIVE.seasonFrom}–{LIVE.seasonTo}</span></div>
        <div className="dec__cell"><span className="v">{LIVE.dbtModelsCompiled}</span><span className="l">dbt models</span></div>
        <div className="dec__cell"><span className="v">{LIVE.dbtTestsCompiled?.toLocaleString('en-GB')}</span><span className="l">automated tests</span></div>
        <div className="dec__cell"><span className="d">Live dbt manifest, {MANIFEST_DATE}. The README quotes an older build.</span></div>
      </div>
    </SlideFrame>
  );
}

export const slide: SlideDef = {
  id: 'decomposition', title: 'How we know: every lap, split into named causes', chapter: 'How we know', steps: 6, scene: 'sim', lap: 47, appendix: true,
  notes: `CLICK 0, the idea [~10s]
Before the four answers, one idea. Our platform takes every lap in the data and splits the lap time into named causes that add back up exactly. Here is lap 47 for both drivers. Hamilton 80.042, Verstappen 80.071: 0.03 seconds apart. Where did each hundredth go? The grey bar is the base pace of the track that day, 80.7 s, the same for both.

CLICK 1, fuel [~8s]
Fuel: both cars carry the same, 0.94 seconds slower than an empty car. No difference.

CLICK 2, tyres [~10s]
Tyres: both on hards, but Verstappen's are 22 laps old and Hamilton's 16, so Verstappen pays 0.48 and Hamilton 0.35. That is a 0.13 s edge for Hamilton.

CLICK 3, car [~10s]
Car: the Mercedes is worth 1.30 s, the Red Bull 1.16 s. Hamilton's car is 0.14 s per lap faster. Key number: 0.14.

CLICK 4, dirty air [~10s]
Dirty air: the turbulent wake behind another car. We estimate Hamilton pays 0.33 s for sitting behind Verstappen; Verstappen pays nothing. This is a modelled flat value, say "we estimate".

CLICK 5, driver [~10s]
Driver: whatever is left over after the other four. About a second faster than the average for both, and within 0.09 s of each other. It is a leftover, not a measurement, so we do not over-read it. The bars now add up to the real lap time.

CLICK 6, the difference [~15s]
Subtract the columns: the Mercedes gains 0.14 from the car and 0.13 from the tyres, the driver 0.09, then dirty air takes back 0.33. Net 0.03 s. The sum is checked on every lap in the database by an automated test, error below one ten-thousandth of a second. Press C for the real test. Platform numbers along the bottom come from the latest build. Now the four chapters use this machine.`,
  Component: Decomposition,
};

import * as d3 from 'd3';
import type { SlideDef, SlideProps } from '../deck/types';
import { SlideFrame, Kicker, Radio, Reveal } from '../ui/Chrome';
import { Panel } from '../ui/Panel';
import { TrackMap } from '../world/TrackMap';
import { TRACK as TM } from '../world/model';
import { TRAFFIC } from '../data/types';
import { feature } from 'topojson-client';
import landTopo from 'world-atlas/land-110m.json';
import GEO from '../data/circuits_geo.json';
import './know-circuit.css';

/* ---------- world map: 32 circuits, bigger + brighter = harder to pass ---------- */
type Geo = { circuit_name: string; locality: string; lat: number; lon: number; swapsPer100Laps: number; overtakeRank: number; isHungaroring: boolean };
const GEOS = GEO as Geo[];
const MW = 800, MH = 440;
const land = feature(landTopo as any, (landTopo as any).objects.land) as any;
const proj = d3.geoNaturalEarth1().fitExtent([[-50, -22], [MW + 50, 468]], { type: 'Sphere' } as any);
const pathGen = d3.geoPath(proj);
const gMax = d3.max(GEOS, (g) => g.swapsPer100Laps)!;
const rad = d3.scaleSqrt([0, gMax], [13, 4]);
const shade = d3.scaleLinear<string>([0, gMax], ['#e9eef2', '#3c4856']);
const xy = (g: Geo) => proj([g.lon, g.lat]) as [number, number];
const gHun = GEOS.find((g) => g.isHungaroring)!;
const gHard = GEOS.find((g) => g.overtakeRank === 1)!;
const gEasy = GEOS.find((g) => g.overtakeRank === GEOS.length)!;

function OvertakeMap() {
  const hx = xy(gHun), mx = xy(gHard), ex = xy(gEasy);
  return (
    <svg viewBox={`0 0 ${MW} ${MH}`} width="100%" className="chart" style={{ overflow: 'hidden' }}>
      <path d={pathGen(land)!} fill="#1b2430" stroke="#2a3644" strokeWidth={0.6} />
      {[...GEOS].sort((a, b) => b.swapsPer100Laps - a.swapsPer100Laps).filter((g) => !g.isHungaroring).map((g) => {
        const [cx, cy] = xy(g);
        return <circle key={g.circuit_name} cx={cx} cy={cy} r={rad(g.swapsPer100Laps)} fill={shade(g.swapsPer100Laps)} opacity={0.82} stroke="#0b0f14" strokeWidth={1} />;
      })}
      <circle cx={hx[0]} cy={hx[1]} r={rad(gHun.swapsPer100Laps) + 2} fill="var(--amber)" stroke="#fff" strokeWidth={2} />
      {/* labels with leader lines */}
      <g style={{ fontFamily: 'var(--f-mono)', fontSize: 19 }}>
        <path d={`M${hx[0] + 6} ${hx[1] - 10} L${hx[0] + 34} ${hx[1] - 58} L${hx[0] + 56} ${hx[1] - 58}`} stroke="var(--amber)" fill="none" strokeWidth={1.5} />
        <text x={hx[0] + 62} y={hx[1] - 58} fill="var(--amber)" fontWeight={700}>Hungaroring {gHun.swapsPer100Laps.toFixed(1)}</text>
        <text x={hx[0] + 62} y={hx[1] - 34} fill="var(--amber)" fontSize={18}>3rd hardest of {GEOS.length}</text>
        <path d={`M${mx[0] - 4} ${mx[1] + 8} L${mx[0] - 24} ${mx[1] + 70}`} stroke="var(--text-2)" fill="none" strokeWidth={1.5} />
        <text x={mx[0] - 24} y={mx[1] + 92} textAnchor="middle" fill="var(--text)">Monaco {gHard.swapsPer100Laps.toFixed(1)}</text>
        <text x={mx[0] - 24} y={mx[1] + 114} textAnchor="middle" fill="var(--text-2)" fontSize={18}>hardest of {GEOS.length}</text>
        <text x={ex[0] - 70} y={ex[1] - 40} fill="var(--text)">Las Vegas {gEasy.swapsPer100Laps.toFixed(1)}</text>
        <text x={ex[0] - 70} y={ex[1] - 18} fill="var(--text-2)" fontSize={18}>easiest to pass</text>
      </g>
      <g style={{ fontFamily: 'var(--f-mono)', fontSize: 16, fill: 'var(--dim)' }}>
        <text x={4} y={MH - 32}>one dot = one circuit · bigger, brighter = harder to pass</text>
        <text x={4} y={MH - 10}>swaps per 100 laps, 2018–2025, fewer swaps = harder</text>
      </g>
    </svg>
  );
}

const CD = TRAFFIC.circuitDifficulty;
const rows = CD.circuits; // ascending swaps = hardest first
const short = (n: string) => n.replace('Autodromo Internazionale del ', '').replace('Autodromo ', '').replace('Circuit de ', '').replace('Circuit of the ', '').replace('Circuit Gilles Villeneuve', 'Montreal').replace('Circuit ', '').replace(' Street Circuit', '').replace(' Circuit', '').replace(' International', '').replace('Enzo e Dino Ferrari', 'Imola');
const xMax = d3.max(rows, (r) => r.swapsPer100Laps)!;
const hung = rows.find((r) => r.isHungaroring)!;
const pSC = TRAFFIC.scHazard.pAtLeastOneLast23;
const hz = TRAFFIC.scHazard.season2019.anyHazardShrunk;

// map overlays: % of the TrackMap viewBox
const vbW = TM.width + 80, vbH = TM.height + 80;
const pc = (x: number, y: number) => ({ left: `${((x + 40) / vbW) * 100}%`, top: `${((y + 40) / vbH) * 100}%` });
const p1 = TM.pointAt(0.985), p2 = TM.pointAt(0.2), c1 = TM.corners.find((c) => c.label === '1')!;

const CODE = {
  lang: 'sql' as const,
  caption: 'transform/models/intermediate/int_sc_hazard_history.sql: counting SC / VSC onsets per circuit and race',
  text: `onsets AS (
    SELECT
        ts.race_year,
        ts.race_id,
        COUNT(*) FILTER (WHERE ts.status_code = '4') AS n_sc_onsets,
        COUNT(*) FILTER (WHERE ts.status_code = '6') AS n_vsc_onsets
    FROM {{ ref('stg_track_status') }} AS ts
    GROUP BY ts.race_year, ts.race_id
),
exposure AS (
    SELECT race_year, race_id, MAX(lap_number) AS racing_laps
    FROM {{ ref('stg_laps') }}
    GROUP BY race_year, race_id
),
-- hazard = prior onsets / prior racing laps, shrunk to the global rate.
-- Hungary 2019: 0.024 per lap  ->  P(at least one in 23 laps) = 1 - (1 - 0.024)^23 = 0.42`,
};

function KnowCircuit({ step }: SlideProps) {
  const W = 800, rowH = 38, lab = 230, x = d3.scaleLinear([0, xMax], [0, W - lab - 70]);
  return (
    <SlideFrame
      kicker={<Kicker n="05" chapter="Know your circuit" role="Trackside analyst" />}
      title={<>The Hungaroring is the <em>3rd hardest</em> of {CD.hungaroring.of} tracks to pass on</>}
      radio={<Radio who="Trackside analyst">On this track only the first corner offers a real pass. Hamilton will not get by on pace he does not have.</Radio>}
      source="traffic.circuitDifficulty (bronze laps 2018–2025, on-track swaps excl. lap 1, pit laps, SC/VSC), track.drs (telemetry DRS), traffic.scHazard (int_sc_hazard_history)."
    >
      <div className="know-circuit__wrap"><div className="know-circuit__map" style={{ aspectRatio: `${vbW} / ${vbH}` }}>
        <TrackMap corners drs showField={false} highlight={[]} hideCorners={['1']} width={17} style={{ width: '100%', height: '100%', overflow: 'visible' }} />
        <div className="know-circuit__tag green" style={pc(p1.x, p1.y)}><b>DRS 1</b> main straight</div>
        <div className="know-circuit__tag green" style={pc(p2.x, p2.y)}><b>DRS 2</b> after T1</div>
        <div className="know-circuit__ring" style={pc(c1.x, c1.y)}><span>T1</span></div>
      </div>
      <div className="know-circuit__notes">
        <div className="know-circuit__call">
          <b><i />Turn 1</b>
          <span>The one real passing place: late braking at the end of the longest straight.</span>
        </div>
        <div className="know-circuit__call dim">
          <span>Everywhere else: tight and twisty, one racing line.</span>
        </div>
      </div></div>

      <Panel label="Overtaking difficulty" meta="32 circuits"
        style={{ flex: 1 }} powerbi={{ page: 'Circuit & Traffic', visual: 'Overtaking difficulty map' }} code={CODE}>
        <Reveal at={1} step={step} style={{ position: 'absolute', inset: 0 }}>
          <OvertakeMap />
        </Reveal>
        <Reveal at={2} step={step} className="know-circuit__sc">
          <div className="kpi"><div className="v c-amber">{Math.round(pSC * 100)}%</div><div className="l">P(safety car in last 23 laps)</div></div>
          <div className="know-circuit__scx">
            <p><b>Safety car:</b> the whole field slows behind a pace car.</p>
            <p>A stop gets cheaper, or a lead vanishes.</p>
            <p className="s">hazard {hz.toFixed(3)} per lap, from {TRAFFIC.scHazard.season2019.priorAnyOnsets} past events in {TRAFFIC.scHazard.season2019.priorRacingLaps} laps · 0 happened</p>
          </div>
        </Reveal>
      </Panel>
    </SlideFrame>
  );
}

export const slide: SlideDef = {
  id: 'know-circuit', title: 'Know your circuit', chapter: 'Know your circuit', steps: 2, scene: 'circuit', lap: 47,
  notes: `SPEAKER: Nikhil
You are the trackside analyst. Question: can Hamilton simply pass him?
CLICK 0 [~10s]
The Hungaroring, drawn from real telemetry. The green stretches are DRS zones, a rear-wing flap that adds speed within one second of the car ahead. One real passing place, Turn 1. Everywhere else is tight and twisty.

CLICK 1, the map [~23s]
We measured passing at 32 circuits from 2018 to 2025: on-track swaps per 100 laps. Each dot is a circuit, bigger and brighter means harder. Monaco is hardest at 8.7. The Hungaroring is 38.4, third hardest of 32 (amber). Las Vegas is easiest at 112.4. So no, he cannot simply pass.

CLICK 2 [~7s]
One wildcard: a safety car bunches the field and could make a stop cheap. History gives about 42% for at least one in the last 23 laps. None happened. It is a risk in the simulator, not a plan.`,
  Component: KnowCircuit,
};

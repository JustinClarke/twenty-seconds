import type { ReactNode } from 'react';
import { CAR, DRIVER, TRAFFIC, TYRES, STRATEGY, RACE } from '../../data/types';
import { DotCI, Lines, Bars, FIELD, type DotItem } from './charts';
import { fmtGap } from '../../ui/atoms';

export interface Kpi { label: string; value: string; unit?: string; tone?: 'merc' | 'rbr' | 'amber' | 'purple' | 'green' | 'red'; note?: string }
export interface PageDef {
  id: string;           // key of POWERBI in config.ts
  n: number;
  short: string;
  question: string;
  qs: string;           // one-line version for thumbnails
  filters: string[];
  csvs: string[];
  slides: string;
  visual: string;       // Power BI visual type, for the expanded card
  kpis: Kpi[];
  chartTitle: string;
  chart: (w: number, h: number, fs: number) => ReactNode;
}

const ABBR: Record<string, string> = {
  Mercedes: 'MER', 'Red Bull Racing': 'RBR', Ferrari: 'FER', McLaren: 'MCL', 'Toro Rosso': 'STR', Renault: 'REN',
  'Racing Point': 'RPT', 'Haas F1 Team': 'HAA', 'Alfa Romeo Racing': 'ALF', Williams: 'WIL',
};

const ord = (n: number) => (n % 10 === 1 && n !== 11 ? 'st' : n % 10 === 2 && n !== 12 ? 'nd' : n % 10 === 3 && n !== 13 ? 'rd' : 'th');
const SIM = STRATEGY.simParams;
const BE = (SIM.pitLossModelS - STRATEGY.atLap47.hamVer.gapS) / SIM.lapsRemaining;
const verRem = TYRES.predictionsAt47.VER?.remLifeP50 ?? 0;
const hungary = TRAFFIC.circuitDifficulty;
const ver = RACE.drivers.find((d) => d.code === 'VER')!;
const hamR = DRIVER.ratings2019.find((d) => d.code === 'HAM')!;
const verR = DRIVER.ratings2019.find((d) => d.code === 'VER')!;
const hamPV = STRATEGY.pitValue.find((p) => p.code === 'HAM' && p.stint === 2)!;
const passEv = RACE.events.filter((e) => e.kind === 'lead').slice(-1)[0];
const sc = (arr: number[], lap: number[]) => lap.map((l, i) => [l, arr[i]] as [number, number]);

export const PAGES: PageDef[] = [
  {
    id: 'Season & Car', qs: 'Is the Mercedes faster, and by how much?', n: 1, short: 'Season & Car',
    question: 'Is the Mercedes faster than the Red Bull here, and by how much?',
    filters: ['Season 2019', 'Hungarian GP', 'Mercedes vs Red Bull'],
    csvs: ['car_structural_pace_2019', 'car_seasons', 'car_hungary_structural_and_quali'],
    slides: '7-8', visual: 'Error-bar column chart (structural pace ± 95% CI)',
    kpis: [
      { label: 'Mercedes pace', value: fmtGap(CAR.hungary.mercedesVsRedBull.mercedesS), unit: 's/lap', tone: 'merc' },
      { label: 'Red Bull pace', value: fmtGap(CAR.hungary.mercedesVsRedBull.redBullS), unit: 's/lap', tone: 'rbr' },
      { label: 'Mercedes edge', value: CAR.hungary.mercedesVsRedBull.mercedesAdvantageS.toFixed(2), unit: 's/lap', tone: 'merc', note: 'CIs overlap' },
    ],
    chartTitle: 'Structural pace by team, s/lap vs field (negative = faster, bars = 95% CI)',
    chart: (w, h, fs) => {
      const items: DotItem[] = CAR.hungary.structural.map((t) => ({
        label: ABBR[t.team] ?? t.team.slice(0, 3).toUpperCase(), v: t.paceS, lo: t.ciLow, hi: t.ciHigh,
        color: t.team === 'Mercedes' ? '#00d2be' : t.team === 'Red Bull Racing' ? '#3a5bff' : FIELD,
        hl: t.team === 'Mercedes' || t.team === 'Red Bull Racing',
      }));
      return <DotCI items={items} w={w} h={h} fs={fs} unit="s/lap" zeroLabel="field average" />;
    },
  },
  {
    id: 'Driver vs Car', qs: 'Is it the driver or the car?', n: 2, short: 'Driver vs Car',
    question: 'Is it the driver or the car?',
    filters: ['Season 2019', 'Teammate-relative', 'HAM · VER highlighted'],
    csvs: ['driver_ratings_2019', 'driver_hungary_race', 'decomp_waterfall_lap47', 'driver_corner_skill'],
    slides: '6, 9-10', visual: 'Forest plot (rating ± 95% CI) + waterfall',
    kpis: [
      { label: `HAM vs ${hamR.teammate}`, value: fmtGap(hamR.ratingS), unit: 's/lap', tone: 'merc', note: `rank ${hamR.gapRank} of ${hamR.nDrivers}` },
      { label: `VER vs ${verR.teammate}`, value: fmtGap(verR.ratingS), unit: 's/lap', tone: 'rbr', note: `rank ${verR.gapRank} of ${verR.nDrivers}` },
      { label: 'Ranks separated', value: DRIVER.ratings2019.some((d) => d.rankSeparated) ? 'some' : 'none', tone: 'amber', note: 'CIs overlap' },
    ],
    chartTitle: 'Teammate-relative rating, s/lap (negative = faster than teammate)',
    chart: (w, h, fs) => {
      const items: DotItem[] = DRIVER.ratings2019.map((d) => ({
        label: d.code, v: d.ratingS, lo: d.ciLow, hi: d.ciHigh,
        color: d.code === 'HAM' ? '#00d2be' : d.code === 'VER' ? '#3a5bff' : FIELD, hl: d.code === 'HAM' || d.code === 'VER',
      }));
      return <DotCI items={items} w={w} h={h} fs={fs - (w < 700 ? 2 : 0)} unit="s/lap" />;
    },
  },
  {
    id: 'Tyres & Degradation', qs: 'What are fresh tyres worth per lap?', n: 3, short: 'Tyres & Degradation',
    question: 'How much are fresh tyres worth per lap, and how long can VER’s hards last?',
    filters: ['Hungarian GP 2019', 'Laps 50-66', 'HAM vs VER'],
    csvs: ['tyres_fresh_tyre_delta', 'tyres_predictions', 'tyres_envelope', 'tyres_compound_params'],
    slides: '11-12', visual: 'Line chart (series = method) + fan chart',
    kpis: [
      { label: 'Observed gain', value: (TYRES.freshTyreDelta.observed.mean50to66 ?? 0).toFixed(2), unit: 's/lap', tone: 'merc' },
      { label: 'Model said', value: (TYRES.freshTyreDelta.modelComponents.mean50to66 ?? 0).toFixed(2), unit: 's/lap', tone: 'purple' },
      { label: 'VER hards left', value: verRem.toFixed(1), unit: 'laps (median)', tone: 'rbr' },
    ],
    chartTitle: 'HAM fresh mediums vs VER old hards, s/lap faster',
    chart: (w, h, fs) => {
      const obs = TYRES.freshTyreDelta.observed.perLap.filter((p) => p.included && p.delta != null).map((p) => [p.lap, p.delta as number] as [number, number]);
      const mod = TYRES.freshTyreDelta.modelComponents.perLap.filter((p) => p.lap >= 50 && p.lap <= 66 && p.delta != null).map((p) => [p.lap, p.delta as number] as [number, number]);
      return (
        <Lines w={w} h={h} fs={fs} xDomain={[50, 66]} yDomain={[0, 2]} xTitle="lap" yTitle="s/lap faster"
          series={[
            { id: 'obs', pts: obs, color: '#00d2be', label: 'observed', labelIdx: 9, labelAnchor: 'start', labelDx: 0, labelDy: 20 },
            { id: 'mod', pts: mod, color: '#b55cff', width: 2.5, dash: '6 4', label: 'dbt model', labelIdx: 6, labelAnchor: 'start', labelDx: 0, labelDy: -10 },
          ]} />
      );
    },
  },
  {
    id: 'Circuit & Traffic', qs: 'Can HAM pass VER on track?', n: 4, short: 'Circuit & Traffic',
    question: 'Can HAM pass VER on track at the Hungaroring?',
    filters: ['Seasons 2018-2025', '32 venues', 'Hungaroring highlighted'],
    csvs: ['traffic_circuit_difficulty', 'traffic_dirty_air', 'traffic_telemetry_compare', 'track_line'],
    slides: '13-14', visual: 'Ranked column chart + dirty-air line',
    kpis: [
      { label: 'Passing difficulty', value: `${hungary.hungaroring.rank}${ord(hungary.hungaroring.rank)}`, unit: `of ${hungary.hungaroring.of}`, tone: 'merc', note: 'hardest first' },
      { label: 'Swaps / 100 laps', value: hungary.circuits.find((c) => c.isHungaroring)!.swapsPer100Laps.toFixed(1), tone: 'merc' },
      { label: 'Dirty-air tax', value: TRAFFIC.summary.totalTaxS.toFixed(2), unit: 's (modelled)', tone: 'purple' },
    ],
    chartTitle: 'On-track position swaps per 100 laps, by venue (low = hard to pass)',
    chart: (w, h, fs) => {
      const items = hungary.circuits.map((c) => ({ label: c.circuit_name, v: c.swapsPer100Laps, hl: c.isHungaroring }));
      const idx = items.findIndex((i) => i.hl);
      return <Bars items={items} w={w} h={h} fs={fs} unit="32 venues, sorted hardest to easiest" annotate={{ index: idx, text: `Hungaroring ${items[idx].v.toFixed(1)}` }} />;
    },
  },
  {
    id: 'Strategy & Pit Windows', qs: 'Does the stop pay at lap 47?', n: 5, short: 'Strategy & Pit Windows',
    question: 'Does the stop pay, and how many laps of fresh-tyre pace do we need?',
    filters: ['Lap 47 of 70', 'Plans A / B / C', 'Pit loss 22.0 s (model)'],
    csvs: ['strategy_scenarios', 'strategy_order_lap47', 'strategy_free_stop_window', 'strategy_pit_value'],
    slides: '3-4, 15-16', visual: 'Line chart (series = scenario) + KPI cards',
    kpis: [
      { label: 'Gap to P3', value: STRATEGY.atLap47.hamToP3.gapS.toFixed(1), unit: 's', tone: 'green' },
      { label: 'Stop loss, model', value: SIM.pitLossModelS.toFixed(1), unit: 's', tone: 'amber' },
      { label: 'Break-even gain', value: BE.toFixed(2), unit: 's/lap', tone: 'purple' },
    ],
    chartTitle: 'Gap HAM behind VER, s (below zero = HAM ahead). Simulated plans vs the actual race',
    chart: (w, h, fs) => {
      const v = (k: 'A' | 'B' | 'C') => SIM.scenarios[k].variants.modelLoss!;
      return (
        <Lines w={w} h={h} fs={fs} xDomain={[47, 70]} yDomain={[-8, 30]} xTitle="lap" yTitle="gap, s"
          hlines={[{ y: 0, label: 'pass', color: '#22d66b' }]}
          series={[
            { id: 'A', pts: sc(v('A').gapS, v('A').laps), color: FIELD, label: 'A  stay out', labelIdx: 8, labelAnchor: 'start', labelDx: 0, labelDy: -9 },
            { id: 'C', pts: sc(v('C').gapS, v('C').laps), color: '#ffb81c', width: 2, dash: '5 4', label: 'C  pit lap 51', labelIdx: 8, labelAnchor: 'start', labelDx: 4, labelDy: -10 },
            { id: 'B', pts: sc(v('B').gapS, v('B').laps), color: '#ffb81c', label: 'B  pit lap 48', labelIdx: 2, labelAnchor: 'start', labelDx: 4, labelDy: -10 },
            { id: 'act', pts: sc(SIM.actual.gapS, SIM.actual.laps).filter((p) => p[0] <= 67), color: '#00d2be', width: 3.5, label: 'actual', labelDx: -8, labelAnchor: 'end', labelDy: 18 },
          ]} />
      );
    },
  },
  {
    id: 'Race Replay & Review', qs: 'What happened, and what did we miss?', n: 6, short: 'Race Replay & Review',
    question: 'What happened, and what did our model miss?',
    filters: ['Race 2019_12', 'Laps 40-70', 'HAM vs VER'],
    csvs: ['race_gap_ham_ver', 'track_replay_ham_ver', 'strategy_pit_value', 'race_events'],
    slides: '17-19', visual: 'Area chart + play-axis map + pit-value table',
    kpis: [
      { label: 'HAM passes VER', value: `lap ${passEv.lap}`, tone: 'merc' },
      { label: 'Winning margin', value: (ver.gapToWinnerS ?? 0).toFixed(1), unit: 's', tone: 'merc' },
      { label: 'Model: stop cost', value: hamPV.opportunityCostS.toFixed(1), unit: 's cost', tone: 'purple' },
    ],
    chartTitle: 'Gap HAM behind VER at the line, s (below zero = HAM ahead)',
    chart: (w, h, fs) => {
      const pts = RACE.gapLaps.map((l, i) => [l, RACE.gapHamVer[i]] as [number | null, number | null]).filter((p) => p[0]! >= 40 && p[1] != null) as [number, number][];
      return (
        <Lines w={w} h={h} fs={fs} xDomain={[40, 70]} yDomain={[-26, 34]} xTitle="lap" yTitle="gap, s"
          hlines={[{ y: 0, label: 'HAM ahead', color: '#22d66b', left: true }]}
          vlines={[{ x: 48, label: 'HAM stops', color: '#ffb81c' }, { x: 67, label: 'pass lap 67', color: '#00d2be', anchor: 'end' }]}
          series={[{ id: 'g', pts, color: '#00d2be', width: 3, area: true }]} />
      );
    },
  },
];

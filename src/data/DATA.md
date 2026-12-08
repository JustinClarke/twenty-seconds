# Data layer: 2019 Hungarian Grand Prix (race_id `2019_12`)

Everything here is produced by one re-runnable script:

```
python3 tools/export_data.py          # all
python3 tools/export_data.py race tyres   # sections: race track decomp tyres traffic car driver strategy project powerbi
```

Sources are read-only: `off-the-pace/app/public/data/**` (exported dbt/ML parquet marts) and `off-the-pace/data/bronze/**` (raw FastF1). Typed access: `import { RACE, TRACK, DECOMP, TYRES, TRAFFIC, CAR, DRIVER, STRATEGY, PROJECT } from './types'` (interfaces for every file are in `types.ts`).
Power BI CSVs mirror the same numbers (`powerbi/`, see `powerbi/README.md`).

## Conventions (read first)

| Thing | Convention |
|---|---|
| Time | seconds. Floats rounded to 3 dp. |
| Race clock | `cum` / `t` = seconds since lights out (FastF1 session time minus 1969.099 s, the lap-1 `LapStartTime` shared by all cars). `cum` = race time at the END of a lap. Differences of `cum` between cars at the same lap = on-track gap at the line. |
| Gap HAM-VER | `HAM.cum - VER.cum`; **positive = HAM behind VER**, negative = HAM ahead. |
| Compounds | `S` `M` `H` (+ `I` `W`), single letters. Raw bronze/dbt use SOFT/MEDIUM/HARD. |
| Driver codes | 3-letter (HAM, VER, BOT, GAS, LEC, VET, ...). |
| Per-lap series | arrays of columns aligned by index (index 0 = lap 1). Lapped/retired cars have fewer entries. Missing = `null`. |
| Lap numbering of stops | `pitIn` = the lap that ENDS by entering the pit lane (in-lap). At the Hungaroring the pit entry is before the line, so the stop's time shows mostly in the OUT-lap (HAM: lap 48 = 82.452 s, lap 49 = 96.122 s). "HAM pitted on lap 48" = in-lap 48, rejoined during lap 49. |
| Dbt component sign | all lap components are seconds vs base track pace: **positive = slower, negative = faster** (car term negative = fast car). |
| Constructor structural pace (`paceS`) | s/lap vs the race field (zero-sum): **negative = faster car**. |
| Driver `ratingS` (mart_driver_season_summary/mart_race_driver_summary) | shrunk teammate-relative gap, s/lap: **negative = faster than own teammate**. Not a field-wide ranking. |
| Network rating (`ml/driver_network_rating`) and isolation `*_gain_s` | **positive = faster** (opposite to `ratingS`). |
| Corner skill (`mart_corner_skill_driver`) | seconds vs same-car benchmark, **negative = better**; z negative = better. |
| Normalised map space | 0..1000 box, aspect preserved, screen y down. |

## Files

### race.json
- `meta`: name, date, circuit, laps(70), lapLengthKm(4.381), corners(14), `scheduledStartLocal` 15:10, `lightsOutLocal` 15:12:49 (first lap start, LapStartDate UTC+2), `raceStartSessionS` 1969.099, `winnerTotalTimeS` 5703.796 (results Time), `weather` {airMean 25.6, trackMean 43.5, trackMax 46.2, humidityMean, rain false} (bronze weather during the race window), `pitLaneLossS` 22.036 (dbt) and `pitLossMeasuredMedianS` 21.041 (median of this race's green-flag stops, computed here).
- `drivers[20]` ordered by finish: code, number, first, last, team, teamColor(#hex), grid, finish, status, points, `gapToWinnerS` (0 winner; seconds for lead-lap finishers = bronze results Time; null if lapped/retired).
- `laps[code]`: `lap, lapTime, cum, pos, compound, tyreLife, stint, pitIn, pitOut, s1, s2, s3` (see conventions). Lap 1 has no `s1` (null: FastF1 does not publish sector 1 on the standing-start lap).
- `gapHamVer[i]` for lap `gapLaps[i]`; `leaderCum[i]` = earliest `cum` among all cars for that lap (gap to leader = cum - leaderCum).
- `stints[]`: `code, stint, compound, startLap, endLap, laps, fresh, freshFlagBronze, startAge, compoundCorrected`. A stint starts on the OUT-lap. HAM: M laps 1-31 (startAge 3, used), H laps 32-48 (new), M laps 49-70 (new; out lap = tyre life 1).
- `pits[]`: `code, lap(in-lap), laneLossS, stationaryS(null: not in source), laneTimeS, greenFlag, from, to` with corrected compounds. `laneLossS` = in-lap + out-lap time minus 2 x median of up to 6 neighbouring clean green laps (computed here; HAM lap 48 = 18.8 s, lowest of the field).
- `events[]` `{lap, code, kind, label}` kind in `pit | lead | closest | close | fastest`: VER pit 25, HAM pit 31, HAM pit 48, VER pit 67, HAM first at the line on lap 25 (VER stopped) and lap 67 (final pass), VER back in front lap 32, closest gap 0.346 s (end of lap 38), laps within 1 s (34, 35, 37, 38), fastest lap VER 77.103 s lap 69 (softs).
- `raceControl[]`: all non-blue-flag messages with lap (DRS disabled/enabled, green, yellow S15 lap 2, two incident notes "no investigation", chequered). 83 blue-flag messages omitted (`meta.blueFlagMessages`). No SC, VSC, penalties.

### track.json
- `line{x,y,d}`: 500 points, even by path length, closed loop, from VER lap 60 telemetry (X/Y in 1/10 m). Race direction = increasing `d` (0..1, start/finish = 0). `lengthM` 4381.
- `transform`: rotationDeg 40 (FastF1 circuit rotation; CCW) then y flipped for screen, scale to 1000-box. Result: start/finish straight horizontal at the bottom, cars travelling right to left, T1 at bottom left (classic Hungaroring picture). `startFinish {x,y,headingDeg 179.5}`.
- `corners[]`: `n, letter, x, y, angle(raw label angle), lx, ly(label unit vector in screen frame), d, distM` (circuit_info mapped onto the line by nearest point). Corners 8/9 and 12A/13 are close together.
- `drs[]`: zones `{fromD,toD,peakShare}` where telemetry DRS code >= 10 (10/12/14 open; 8 = eligible, 0/1 off) occurred in >5% of laps per distance bin. Zone 1 = main straight `0.965 -> 1.115` (**toD > 1 wraps across the line**), zone 2 = `0.165 -> 0.23` (just after T1). Both are data-derived.
- `pitEntryD` 0.927, `pitExitD` 0.123: derived from the frozen pit-lane placeholder position in telemetry (-7447,-1830); approximate.
- `replay.lapStartCum[code] = {lapStart[], lapTime[]}`: place a car at fraction `(t - lapStart)/lapTime` of `line` (constant-speed approximation; the out-lap of a stopping car includes the pit time).
- `replay.hiRes`: `{t[], HAM{x,y,pit}, VER{x,y,pit}}`, 1.0 s steps, t = 3533..5722 s (end of VER lap 43 to the chequered flag). Built from bronze `pos_data` (4.6 Hz) with `t = SessionTime - raceStartSessionS`, linear interpolation, then the same normalisation as `line`. Verified: at each car's lap-end `cum` the position is within ~1-3 s of road of the start/finish point. While in the pit lane FastF1 freezes the car at a placeholder; those seconds have `pit=1` and the position is interpolated along the line from `pitEntryD` to `pitExitD`.

### decomp.json
- `drivers[HAM|VER|BOT|GAS]`: every lap of `fct_lap_residuals` (laps 1 and in/out laps are absent; 70 laps -> 63-65 rows): `lap, lapTime, base, paceDelta, fuel, compound, rubber, ambient, constructor, dirtyAir, skill, unexplained, wcLapTime, fuelKg, ageInStint, compoundName, position, flags{sc,vsc,outlier,yellow,mlEligible}`.
- Identity (CI-enforced, `tests/assert_lap_7term_identity.sql` via `macros/assert_additive_identity.sql`): `paceDelta = fuel + compound + constructor + dirtyAir + skill`, tolerance 1e-4. `identityCheck.maxAbsError` over all 1265 non-null Hungary laps = 1e-15 (rounds to 0.0). `rubber` and `ambient` are NOT identity terms (track-evolution diagnostics); `lapTime = base + paceDelta`. `skill` is the closure (residual) term: it is what is left, not an independently measured driver rating.
- `ham47`, `ver47`: lap-47 waterfall `base 80.716 -> +fuel -> +compound -> +constructor -> +dirtyAir -> +skill = lapTime`. HAM: 80.716 + 0.943 + 0.352 - 1.304 + 0.331 - 0.996 = 80.042. VER: 80.716 + 0.943 + 0.484 - 1.161 + 0.000 - 0.911 = 80.071. (Both cars share the same base and fuel; the 0.131 s car difference is Mercedes -1.304 vs RBR -1.161; HAM pays 0.331 dirty air, VER 0.)

### tyres.json
- `envelope[era][compound]`: Hungaroring history envelope (`mart_degradation_history_envelope`), eras `pre2022` and `post2022`; `lapInStint, n, p10/p50/p90` = `obs_deg_from_fresh_p*_mono_s` (s, monotone-smoothed), `paceP50` fuel-removed pace. **Caveat**: the MEDIUM p50 is clamped at -1.418 s for ages >= 2 (monotone fit absorbs the fuel/rubber/warm-up trend), so MEDIUM "deg" from this table is not interpretable as wear.
- `compoundParams[]` (dim_compounds_season, hungarian_grand_prix 2019): `gripPeak` (dimensionless class constant), `wearGradientSPerLap` (s per lap of tyre age), `tempLowC/HighC` (optimal track-temp window, class constant), `cliffOnsetLaps` (tyre age in laps at which the cliff starts), `cliffSeverityS` (the STEP in seconds reached 2.5 laps after onset; NOT s/lap; per `macros/compound_cliff_wear.sql`), plus provenance. **HARD** is entirely class defaults ("insufficient data (0 stints)": wear 0.022, onset 50, severity 1.20); MEDIUM onset/gradient are class defaults (33 laps / 0.040); only SOFT onset (19) is fitted.
- `stintPace[HAM|VER][]`: per lap `age` (corrected tyre life, out lap = 1), `ageMart` (dbt `age_in_stint`; HAM stint 3 starts at 1 on lap 50, i.e. one lap lower than `age`), `pace` = `weight_corrected_lap_time = lap_time - fuel_component_s` (chosen because it is the dbt-defined fuel-corrected pace, equals lap time minus the burn-off effect; no other correction), `lapTime`, `clean`.
- `predictions[HAM|VER]`: laps 26-70 where rows exist: remaining stint life p10/p50/p90 (laps), cliff-class probabilities (`p0to2`, `p3to5`, `p6plus`, `pNone` = no cliff in the stint), `jump` = predicted next-lap degradation jump (s) with p10/p90. Model v14 (XGBoost). `predictionsAt47`: **VER (HARD, age 22)**: remaining life p10/p50/p90 = 4.7 / 13.9 / 38.2 laps; P(cliff in 0-2 laps) 0.16, 3-5 laps 0.43, 6+ 0.33, none 0.08; predicted jump +0.93 s (p10..p90 -2.0..5.5). **HAM (HARD, age 16)**: 5.5 / 16.1 / 43.9 laps; 0.22 / 0.40 / 0.17 / none 0.22; jump +0.58 s. Wide intervals: the model sees VER's old hards as riskier, not as certain to fall off.
- `freshTyreDelta` (positive = HAM on fresh MEDIUM faster than VER on old HARD, s/lap):
  - `observed` (recommended; slider default): `VER lapTime - HAM lapTime`, laps 50-66, excluding pit laps and laps flagged not-ml-eligible / outlier for either car (all 17 laps kept): **mean 1.109 s**, median 1.242, growing +0.089 s per lap (linear fit 0.40 @ lap 50 -> 1.29 @ 60 -> 1.82 @ 66). Includes fuel-equal laps (same fuel for both) and HAM's own dirty-air-free running.
  - `modelComponents`: mean of `VER.compound_component_s - HAM.compound_component_s` over laps 50-66 = **0.366 s** (0.51 -> 0.22, shrinking because the dbt model charges MEDIUM 0.040 s/lap and HARD 0.022 s/lap and has no HARD cliff). Underestimates the observed gap by ~0.7 s.
  - `envelope`: wear-only comparison from the history envelope (see caveat above); 2.34 s mean, **not recommended** (clamped MEDIUM series).

### traffic.json
- `hamDirtyAir[HAM|VER]` laps 1-70: `gapAhead` (`int_lap_air_state.min_gap_s`, null when no car ahead within range / first laps), `gapAheadS2Median`, `timeInDirtyAirS`, `dirtyAirShare` (0 or 1), `dirtyAirTax` (fct_lap_residuals; **uses the PREVIOUS lap's share (lag 1)** and a flat theta 0.331 s: `flat_theta_0.331_lag1_share_unvalidated` per `mart_build_provenance`), `cumulativeDirtyAirTax`, `airState` (free_air / dirty_air / drs_train), `towBenefitS`.
- `summary` (laps 32-47): total tax **2.979 s** (9 of 16 laps x 0.331), mean 0.186 s/lap, cumulative race tax at lap 47 = 4.634 s (includes 1.655 s earlier when HAM led laps 25-31 with dirty-air laps), HAM within 1.3 s on average, min gap ahead 0.108 s (lap 39). Laps 31/32/48/49 have no tax (pit laps) and count as 0.
- `circuitDifficulty`: venues (circuit_id; event-name variants merged), 2018-2025, 32 venues. `swapsPer100Laps` = on-track pairwise position swaps per 100 laps from bronze laps, excluding lap 1 and the lap 1->2 transition, any pair involving a car on a pit in/out lap (lap L-1 or L), and any lap where either lap had SC/VSC/red track status (4,5,6,7). `overtakeRank` 1 = fewest passes. **Hungaroring: 38.4 swaps/100 laps, 3rd hardest of 32** (Monaco 8.7, Mugello 36.4, Hungaroring 38.4; Las Vegas 112.4 easiest). `meanTaxAllLapsS` = 0.331 x share of measured laps in dirty air (Hungaroring 0.094 s/lap, rank 24 of 32: traffic is not unusually frequent; passing is what is hard). `meanTaxInTrafficS` is 0.331 everywhere (flat theta) and carries no information. The swap proxy is a proxy: DRS-train shuffles and mistakes count, backmarker moves count.
- `teleCompare.followingHards` (lap 39, HAM's smallest gap ahead 0.108 s on hards) and `.freshMediumVsOldHard` (lap 62: HAM mediums age 14, VER hards age 37, lap times 78.658 vs 80.185): 400 points on the centreline fraction `d`; `speed, throttle, brake, gear, drs, rpm, t`. Aligned by projecting X/Y onto `track.json.line`, so `d` matches the map. `cornerDeltas` HAM minus VER from `int_corner_metrics` (v_min km/h: negative = HAM slower; brake/throttle point metres: positive = HAM later). `fct_telemetry_deltas` only contains teammate pairs (BOT-HAM, GAS-VER), so HAM-VER deltas are computed from `int_corner_metrics`. `cornerDeltaWindows` averages over laps 33-47 and 50-66. Quirk: corners 8/9 and 12A/13 carry identical numbers (shared mapping upstream).
- `scHazard`: `int_sc_hazard_history` rows for the Hungaroring (prior from earlier seasons only; constant per lap). 2019: any-hazard shrunk 0.024/lap (SC 0.010, VSC 0.013) from 2 prior onsets in 70 prior laps. **P(>=1 SC/VSC in the final 23 laps) = 1-(1-0.024)^23 = 0.423** (SC only: 0.21). `perLap.pAtLeastOneFromLap` = same for each remaining-lap count. Actual race: 0 SC / 0 VSC laps.

### car.json
- `pace2019[]`: all teams x all 21 races: `raceId, round, raceName (short, e.g. 'Hungarian'), team, paceS, se, ciLow, ciHigh, nObs`. **Negative = faster** (verified: Mercedes -1.304 equals the `constructor_component_s` of HAM/BOT laps). Zero-sum within a race. CIs are 95%.
- `hungary.structural[]` (rank 1 = fastest), `hungary.interaction[]` (`int_circuit_x_constructor_interaction`: circuit-specific deviation, each from only 1 observed race -> `seS = 0`, treat as unreliable), `hungary.mercedesVsRedBull` (advantage 0.143 s/lap to Mercedes).
- `seasons[]`: mean structural pace per season for Mercedes, Red Bull Racing, Ferrari, McLaren (2018-2025).
- `teamColors` from bronze 2019 results `TeamColor`. `quali[]` = `int_constructor_structural_pace_qualifying` for 2019_12.

### driver.json
- `ratings2019[]` (sorted best teammate-gap first): `ratingS, ciLow, ciHigh, teammate, teammateGapS (== ratingS), gapRank, constructorRank, nRaces, confidence`, mean component fields. See conventions; adjacent ranks overlap (`rankSeparated` is false for every driver: no rank is statistically separated from the next).
- `hungaryRace[]`: `mart_race_driver_summary` (single race, wider CIs), incl. `positionsGained` (= grid - finish) and mean components.
- `cornerSkill[]` HAM, VER, BOT, GAS, LEC, VET (2019): braking/mid/exit seconds + z + `index` (sum of z; negative best). Teammates mirror each other by construction (leave-one-out benchmark): VER -3.31 / GAS +2.22; HAM -1.02 / BOT +1.02.
- `affinity[HAM|VER]`: `int_driver_circuit_affinity`: Hungaroring row (HAM: shrunk -0.253 s/lap vs teammate, 7 races, CI -0.567..+0.061; VER: -0.638, 6 races, CI -0.975..-0.302), `globalMeanS` (the driver's all-circuit mean; HAM -0.162), `top3Circuits` (>= 3 observations).
- `network[]`, `networkHamVer[]`: Massey teammate-network rating, top 15 per era (positive = faster). `sufficient=false` when < 5 races (AIT, 1 race, tops the all-time table: filter on `sufficient`).
- `isolation[]` HAM/VER/BOT/GAS for 2019_12 (`fct_driver_isolation_race`): `pureSkillGainS` (positive = faster than the car baseline implies), `pureTrust` is `suppress` with 0% confidence for all four (the model itself says do not publish), `relPaceGainS` (vs teammate; HAM +1.08, VER +0.83; trust solid for HAM/VER, thin for BOT), `carIsoS` (Mercedes -1.596, Red Bull -0.852).
- `ghost[]`: `fct_ghost_race_finish`: ego driver in each host car; `isSelf` = real car. HAM in the Red Bull: 80.831 s mean lap vs 80.771 s in the Mercedes (+0.06); VER in the Mercedes: 80.879 vs 81.037 in the Red Bull (-0.158). `deltaPos = predPos - actualPos`. `predTotalS` sums only `lapsCounted` (63) laps; it is not a race time. Predicted positions rank mean pace and ignore strategy/race incidents (HAM self-scenario predicts P2 though he won).

### strategy.json
- `atLap47`: full order at the end of lap 47 with `gapToHamS` (positive = behind HAM), compounds and tyre ages; `hamVer.gapS` 1.023; `pitLossModelS` 22.036; `pitLossHamMeasuredS` 18.799 (neighbour-lap method) and `pitLossHamActualGapChangeS` 18.208 (actual change of the HAM-VER gap from end of lap 47 to end of lap 49); `hamToP3` (LEC, 38.949 s ahead of the next car, buffer 16.9 s over the model loss, **free stop: HAM rejoins P2**); `gapsBehind` {LEC 38.9, VET 57.1, SAI 75.4, GAS 76.3, BOT 109.7}; `freeStopWindow` = HAM's gap to the car behind at each lap 40-70 (actual).
- `pitValue[]`: all `int_pit_strategy_value` columns for HAM/VER stints. Explanation below.
- `simParams`: see "Simulator model" below. `ghostPace`: `fct_ghost_car_pace` ego HAM self scenario laps 45-70 (predicted vs actual; the self scenario reproduces the actual lap time exactly, `deltaS = 0`, so it is only useful for its component split).

### project.json
Live counts vs README, ML model table (metric, eval value, baseline), build provenance. See "Project numbers".

## Pit-strategy verdicts and the model limitation

`int_pit_strategy_value` (see `transform/models/intermediate/int_pit_strategy_value.sql` and `int_pit_strategy_cost_curve.sql`):

- For each stint it prices `Total_Cost(L)` = wear of the old tyre for L laps + wear of the NEXT tyre for the remaining horizon laps + compound-offset term + `pit_lane_loss_s x pit_discount(L)`, over the **two-stint window** (this stint's first lap to the next stint's last lap; HAM stint 2: 36 valid laps). `L = H` is the no-stop candidate. `pit_discount(L) = 1 - (1-m)(1-(1-h)^L)`, h = circuit SC/VSC hazard (0.024), m = 0.5 (a stop under SC costs half).
- `optimal_pit_lap` = argmin over L (71 = beyond the 70-lap race = "never stop"). `opportunity_cost_s` = `Total_Cost(actual) - Total_Cost(optimal)` in seconds of race time, floored at 0. `*_race` columns repeat it on the race-remainder horizon ("if they had stopped only once more").
- Verdict: **optimal** = actual stop within +-1 valid lap of the argmin; **overran** = more than 1 lap after; **early** = more than 1 lap before the argmin and not an undercut response; **undercut_forced** = early but within [first undercut-threat lap - 2, +3] (undercut threat = first lap the gap ahead < pit loss + 1 s); **unknown** = no argmin; null = the stint did not end in a stop.
- **HAM stint 2 (HARD, stop on lap 48): optimal 71 (never), cost 15.413 s, verdict `early`** (VER stint 2: optimal 71, stop lap 67, cost 13.453 s, `early`).
- Why: the Hungaroring-2019 HARD tyre has no fitted history (class defaults; cliff onset 50 laps; wear 0.022 s/lap), so inside the horizon a HARD never cliffs, the cheapest plan is not to stop, and any stop is charged the 22.0 s pit loss minus a small SC discount, offset only by the modest wear saving of a fresher tyre. The model books the net (15.4 s) as "opportunity cost". It optimises total race time in isolation; it has no term for track position, the 1.0 s gap to VER that could not be closed on equal pace, the MEDIUM-vs-aged-HARD pace gap (observed 1.1 s/lap), VER's real hard fade (laps 60-66), or the objective of winning rather than minimising time. This is a deliberate **model-limitation talking point**: the tyre-life model cannot see the undercut/overcut position game that the stop was about. It also scores the stop that won the race as a loss of 15 s.

## Simulator model (strategy.json -> simParams)

Transparent, hindsight-calibrated (fits are made on the actual race laps and flagged as such):

- Work in fuel-corrected pace (`wc = lap time - fuel`); both cars share the same fuel term (lap-47 fuel component 0.943 s, burning off 0.039 s/lap), so `gap(L) = gap(L-1) + wc_HAM(L) - wc_VER(L)` (+ pit loss on the stop laps).
- VER old hards: piecewise linear in lap, `wc(L) = 79.393 - 0.004 (L-47)` then `+0.339/lap` after the knee at lap 60 (observed fade; a pure linear fit gives 0.040/lap). dbt model slopes for comparison: H 0.022, M 0.040, S 0.057 s per lap of age.
- HAM fresh MEDIUM: `wc(age) = 77.963 + 0.104 (age-1)` (age counted from the out lap).
- HAM staying on hards = VER's pace (observed offset -0.04 s/lap is noise; the gap held ~1.0 s for 13 laps).
- Pit loss: 22.036 s (dbt, default), alternative 18.799 s (HAM's measured stop). Split 11.5% in-lap / 88.5% out-lap (actual: +2.1 s / +16.1 s).
- Overtaking (`assumption: true`): HAM is "through" once gap <= 0.4 s outside pit laps. Evidence: HAM sat 0.35-1.3 s behind on equal pace for 13 laps and never passed; the real pass came with a >2 s/lap pace advantage at a 0.38 s gap. The Hungaroring is 3rd hardest of 32 circuits to pass on.
- Scenarios (`scenarios.A|B|C.variants.modelLoss|measuredLoss|modelLossModelTyre`): A stay out (gap stays 1.02, no pass), B pit lap 48 (pass lap 70 with model loss, 68 with measured loss; actual 67), C pit lap 51 (pass 69 / 68), all assuming VER stays out on hards to the end and no SC. `modelLossModelTyre` uses the dbt compound-component advantage (0.366 s/lap, conservative) and never catches VER (final gap +15 s). `actual` = the true gap lap 47..70 (includes VER's lap-67 stop).
- Risk: P(SC/VSC in remaining laps) 0.42; a stop under SC costs ~half (dbt var).

## Project numbers (project.json)

Live: 161,040 laps decomposed, 172 races (173 scheduled), 43 drivers, seasons 2018-2025, 32 physical venues (36 event keys, 44 rows in `dim_circuits`), compiled dbt manifest (2026-11-27): 117 models, 1,681 tests, 21 seeds; 112 `.sql` model files. README / app manifest (2026-11-08 build): 99 models, 1,433 tests, 44 circuits, 31 browser features, 5 ML models, 0 servers. **Mismatch**: slides should quote the README figures as "published build" or the live ones with a date, not mix them. ML models (model_card v14, eval fold = 2025, baseline = per-cohort): p10 pinball 0.369 vs 0.531, p50 0.802 vs 0.979, p90 0.434 vs 0.490, cliff classifier macro-F1 0.388 vs 0.196, stint-life AFT neg-log-lik 2.131 vs 2.322 (lower better except F1). 83,424 training rows, 32 model features. Label version v16, dirty-air method `flat_theta_0.331_lag1_share_unvalidated`, data source FastF1 2018-2025 (2026 holdout).

## Sources table (table -> field)

| Output | Source |
|---|---|
| race.meta (weather, start) | bronze `weather`, `laps.LapStartDate`, `session_info.GmtOffset`; circuit: `dim_circuits` (lap_length_km, corner_count); pitLaneLossS: `int_pit_strategy_value.pit_lane_loss_s` |
| race.drivers | bronze `results` (Abbreviation, FullName parts, TeamName, TeamColor, GridPosition, Position, Status, Points, Time) |
| race.laps / gap / leaderCum / stints / pits / events | bronze `laps` (Time, LapTime, LapNumber, Stint, Compound, TyreLife, FreshTyre, Position, PitInTime, PitOutTime, Sector*Time, TrackStatus); compound repair on pit-out laps (see caveats); NOT `stg_pits.compound_out` |
| race.raceControl | bronze `race_control` |
| track.line / corners / drs / pit | bronze `telemetry` (X, Y, distance_m, DRS), `circuit_info`, `circuit_markers.rotation_deg` |
| track.replay | bronze `pos_data` (HAM #44, VER #33; SessionTime, X, Y) + race.laps cum |
| decomp.* | `fct_lap_residuals` (base_track_pace_s, pace_delta_s, fuel/compound/rubber/ambient/constructor_component_s, dirty_air_tax_s, driver_skill_residual_s, track_unexplained_s, flags) |
| tyres.envelope | `mart_degradation_history_envelope` (circuit_id hungaroring) |
| tyres.compoundParams | `dim_compounds_season` |
| tyres.stintPace | `fct_lap_residuals.weight_corrected_lap_time`, tyre life from bronze laps |
| tyres.predictions | `ml/mart_degradation_predictions` join `fct_lap_residuals` on lap_id |
| tyres.freshTyreDelta | `fct_lap_residuals.compound_component_s`; bronze laps; envelope |
| traffic.hamDirtyAir | `int_lap_air_state`, `fct_lap_residuals` |
| traffic.circuitDifficulty | `fct_lap_residuals` + `int_dirty_air_tax_component` + `int_lap_air_state` (tax), bronze `laps` all races (swaps), `race_to_track`, `dim_circuits` |
| traffic.teleCompare | bronze `telemetry`, `int_corner_metrics` |
| traffic.scHazard | `int_sc_hazard_history`, `race_caution_timeline` |
| car.* | `int_constructor_structural_pace`, `int_circuit_x_constructor_interaction`, `int_constructor_structural_pace_qualifying`, bronze `schedule`, bronze `results` |
| driver.* | `mart_driver_season_summary`, `mart_race_driver_summary`, `mart_corner_skill_driver`, `int_driver_circuit_affinity`, `ml/driver_network_rating`, `fct_driver_isolation_race`, `fct_ghost_race_finish` |
| strategy.* | bronze laps, `int_pit_strategy_value`, `fct_lap_residuals`, `fct_ghost_car_pace`, `int_sc_hazard_history` |
| project.* | `fct_lap_residuals`, `race_to_track`, `dim_circuits`, `mart_build_provenance`, `ml/model_card.yml`, `transform/target/manifest.json`, `app/public/data/_manifest.json`, repo README |

## HEADLINE NUMBERS

| Fact | Value | Where |
|---|---|---|
| HAM-VER gap, end of lap 47 | **+1.023 s** (HAM behind; 1.133 / 1.083 / 1.052 / 1.023 over laps 44-47) | race.gapHamVer |
| HAM second stop | in-lap **48**, out-lap 49 (HARD -> MEDIUM, bronze); gap end of lap 48 **3.138 s**, end of lap 49 **19.231 s** (net gap change vs lap 47: +18.2 s) | race.gapHamVer, strategy.atLap47 |
| Pit loss | model **22.036 s** (dbt); HAM's measured stop 18.8 s; field median measured 21.0 s | race.meta, race.pits |
| HAM passed VER | on-track during **lap 67** (0.382 s behind at the end of lap 66; first at the line on lap 67, +5.340 s ahead as VER pitted that lap) | race.events |
| Winning margin | **17.796 s** (HAM 1:35:03.796; VER pitted lap 67 for softs, fastest lap 1:17.103 on lap 69) | race.drivers |
| HAM lap advantage laps 50-66 | observed **+1.109 s/lap** (median 1.242; +0.089 s/lap growth); dbt model components only 0.366 s/lap | tyres.freshTyreDelta |
| VER hard-tyre age at lap 47 | **22 laps** (HAM's hards: 16) | strategy.atLap47, race.laps |
| HAM gap to P3 at lap 47 | **38.949 s to LEC** (VET 57.1, SAI 75.4, GAS 76.3, BOT 109.7); buffer 16.9 s over the 22.0 s stop = free stop, rejoin P2 | strategy.atLap47 |
| HAM dirty-air tax, laps 32-47 | **2.979 s** total (9 laps x 0.331 s; 0.186 s/lap); 4.634 s cumulative in the race by lap 47 | traffic.summary |
| Mercedes vs Red Bull, structural pace, Hungary 2019 | **-1.304 s vs -1.161 s** (negative = faster): Mercedes +0.143 s/lap, 95% CIs overlap (-1.569..-1.039 vs -1.382..-0.940). Qualifying: -0.796 vs -0.482 | car.hungary |
| Driver ratings 2019 (teammate-relative, negative = faster) | **HAM -0.121 s (CI -0.337..+0.094; rank 5 of 20, vs BOT)**; **VER -0.465 s (CI -0.686..-0.245; rank 1, vs GAS)**. Hungary race only: HAM -1.333, VER -1.729 | driver.ratings2019 / hungaryRace |
| Model says HAM's stop was | `early`, opportunity cost **15.413 s**, optimal lap 71 (= never stop) | strategy.pitValue |
| Hungaroring overtaking difficulty | 38.4 swaps/100 laps, **3rd hardest of 32** venues | traffic.circuitDifficulty |
| P(>=1 SC/VSC in last 23 laps) | **0.423** (hazard 0.024/lap); none occurred | traffic.scHazard |
| Weather | air 25.6 C, track 43.5 C (max 46.2), dry | race.meta.weather |
| Race control | lights out 15:12:49 local; no SC/VSC/penalties; 2 incident notes (lap 1 T3 HAM/BOT, T4 BOT/LEC; no action) | race.raceControl |

## Caveats / data surprises

1. **HAM's second-stop compound is wrong in two places.** `stg_pits.compound_out` says HARD -> HARD. Bronze labels HAM's out-lap (lap 49) as HARD/age 18 and restarts MEDIUM tyre life at 1 on lap 50 (and `FreshTyre=false`). Corrected here: lap 49 = MEDIUM, `tyreLife` 1 on lap 49 .. 22 on lap 70, i.e. +1 lap vs bronze/dbt (`age_in_stint` in fct_lap_residuals/stintPace.ageMart is the dbt convention: lap 50 = 1). Only one out-lap in the whole race needed repair.
2. Lap 1 and in/out laps are missing from `fct_lap_residuals` (decomp, stintPace, predictions: HAM no rows on laps 1, 31, 32, 48, 49).
3. Stop time: the pit entry is before the line, so a stop's cost lands on the out-lap (+16 s) with only +2 s on the in-lap; the "pit lap 48" label means in-lap.
4. `dirty_air_tax_s` is a flat modelled constant (0.331 s x lagged binary share), flagged `unvalidated`; the total over laps 32-47 is 2.98 s, small compared with the 18-22 s stop. HAM was within 1.1 s for laps 44-47 but the model charges the whole 0.331 s on each such lap.
5. `int_circuit_x_constructor_interaction` has 1 observation per team (se 0): do not show as a measured effect.
6. dbt tyre model for HARD at Hungary is all class defaults; the stint-life "predictions" rest on cross-circuit priors. Their intervals are wide on purpose.
7. `fct_telemetry_deltas` has no HAM-VER rows (teammates only); corner deltas come from `int_corner_metrics`. Corners 8/9 and 12A/13 share numbers.
8. Driver `ratingS` compares teammates only. HAM -0.121 vs BOT is small partly because BOT had a bad Hungary (started P2, finished P8 after a lap-5 stop). Do not rank HAM vs VER across teams with it; the network rating (positive = faster) is the cross-team view (`networkHamVer`, VER all-time rank 2).
9. Project numbers: README 99 models / 1,433 tests vs live manifest 117 / 1,681; 44 circuits (dim rows) vs 32 distinct venues raced (36 event keys).
10. Race `gapToWinnerS` for VER = 17.796 (results Time) equals the lap-70 `cum` difference exactly; the winner's total from `results` (5703.796 s) is 0.19 s less than `cum` at lap 70 (the finish-line crossing vs the lap-timing stamp).
11. Positions at the end of a lap are timing positions: during the pit-stop laps (VER 67-68) cars move around momentarily; use `cum` differences for on-track gaps.


## Power BI slides (power-query, data-model)

- `power-query` imports `powerbi/raw/cleaning_checkpoints.json` directly (rows after every step, sector rows). The warehouse count (161,040) is read from the JSON's notes text.
- `data-model` uses the same JSON plus `src/data/model_counts.json` (rows of `dim_race`, `results`, `circuits_geo`, distinct drivers, and the number of tidy deck tables). Regenerate with `node tools/model_counts.mjs` (reads `powerbi/raw/*.csv` and `powerbi/circuits_geo.csv`).

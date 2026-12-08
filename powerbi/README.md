# Power BI kit: 2019 Hungarian GP (HAM's second stop)

## Start here: raw data + master guide

- **`POWERBI_TODO.md`**: the step-by-step guide for the Power BI report (import, Power Query cleaning, model, DAX, pages, demo script, checklist). Follow it top to bottom.
- **`raw/`**: real, *uncleaned* FastF1 source data, for the cleaning demo in Power Query. Nothing is injected; the mess is the source's own.

| File | Rows | What |
|---|---|---|
| `raw/laps_raw_2018_2025.csv` | 188,482 | every race lap 2018-2025, durations in int64 nanoseconds, float lap numbers, raw TrackStatus codes |
| `raw/races_raw.csv` | 173 | schedule: season, round, race slug, event, location, country, date, `circuit_id` (links to `circuits_geo.csv`) |
| `raw/results_raw.csv` | 3,438 | race results: grid, finish, status, points as stored |
| `raw/pit_stops_raw.csv` | 5,941 | Jolpica pit stops (`duration_s` as stored) |
| `raw/cleaning_checkpoints.json` | | row count after every cleaning step (pandas reference), compound shares, per-season counts, notes. Use it to check Power BI matches |
| `circuits_geo.csv` | 32 | circuits with lat/lon, `swapsPer100Laps`, `overtakeRank`: feeds the map |

Regenerate: `/Users/justin/github/off-the-pace/.venv/bin/python tools/export_powerbi_raw.py`. `screenshots/` is where report screenshots go.

The tidy CSVs below (and `BUILD_GUIDE.md`) rebuild the deck's six pages exactly. `POWERBI_TODO.md` says which ones you still need.

---

Tidy CSVs, one per topic, long format where it matters. Regenerate with
`/Users/justin/github/off-the-pace/.venv/bin/python tools/export_data.py powerbi` (reads `src/data/*.json`, so run the full script first if the data changed).
Units are seconds unless the column says otherwise. `lap` is 1..70. Gap columns: **positive = HAM behind VER**. Component columns: positive = slower. Conventions and caveats: `src/data/DATA.md`.

Import all CSVs (Get Data > Folder). Suggested relationships: `driver` (race_drivers.code) 1-* `driver` in race_laps / tyres_* / decomp_* / traffic_dirty_air / track_replay; `lap` links lap tables; `race_gap_ham_ver.lap` 1-* `race_laps.lap`. Use a theme with team colours from `race_drivers.team_color`; tyre colours: S red, M yellow, H white.

## Page 1: The race (where it was decided)
| CSV | Visuals |
|---|---|
| `race_laps.csv` | Line chart `race_time_s` minus leader (`gap_to_leader_s`) by `lap`, legend `driver` (invert axis so leader is top). Lap-time scatter with `compound` as colour. Timing tower table for a selected lap slicer (position, driver, `gap_to_leader_s`, compound, `tyre_life`). Stint Gantt: stacked bar from `race_stints` (`startLap`..`endLap`) coloured by compound. |
| `race_gap_ham_ver.csv` | Area chart of `gap_ham_behind_ver_s` by lap with reference lines at 1 s (DRS), annotate laps 48/49 (stop) and 67 (pass). Card: gap at lap 47 (1.023 s). |
| `race_stints.csv`, `race_pits.csv`, `race_events.csv` | Stint Gantt; pit-loss bar per stop (`laneLossS`, HAM lap 48 highlighted); event table / tooltips. |
| `race_drivers.csv` | Results table, grid vs finish slope chart. |

## Page 2: Know your circuit (map and replay)
| CSV | Visuals |
|---|---|
| `track_line.csv` (x, y, d), `track_corners.csv` | Scatter/line with `x` on X, `y` on Y (reverse the Y axis; 0..1000 box), points sorted by `point`; corner labels from `track_corners` (`n`, `letter`). DRS: highlight `d` in 0.965..1.0 + 0..0.115 and 0.165..0.23. |
| `track_replay_ham_ver.csv` | Scatter of HAM/VER positions with a `t_s` play-axis slider (1 s steps, t = 3533..5722 s); `in_pit_lane` = 1 marks interpolated positions. Pair with `race_gap_ham_ver` via `lap`. |
| `traffic_circuit_difficulty.csv` | Bar chart `swapsPer100Laps` by circuit sorted ascending, highlight `isHungaroring`; scatter of overtaking vs `meanTaxAllLapsS`. |
| `traffic_telemetry_compare.csv`, `traffic_corner_deltas.csv` | Line charts speed/throttle/brake vs `d` for HAM vs VER, one slicer on `scenario` (followingHards = lap 39, freshMediumVsOldHard = lap 62); clustered bar of `vMinDeltaKph` by `corner`. |
| `traffic_dirty_air.csv` | Gap-ahead line (HAM) with shaded `dirty_air_share`, cumulative `dirty_air_tax_s` line; card: 2.979 s tax laps 32-47. |
| `traffic_sc_hazard.csv` | Line of `p_at_least_one_sc_vsc_to_flag` by `from_lap` (0.42 from lap 48). |

## Page 3: Know your tyres
| CSV | Visuals |
|---|---|
| `tyres_envelope.csv` | Ribbon (p10-p90, p50 line) of deg-from-fresh by `lap_in_stint`, small multiples by compound, slicer `era`. Note the MEDIUM p50 is clamped (see DATA.md). |
| `tyres_compound_params.csv` | Table / cards: wear gradient, cliff onset, severity per compound; flag class-default values. |
| `tyres_stint_pace.csv` | Scatter of `fuel_corrected_pace_s` vs `tyre_age`, colour = compound, shape = driver; trend lines per stint. |
| `tyres_predictions.csv` | Fan chart of `rem_life_p10/p50/p90` by lap for HAM and VER; stacked column of cliff probabilities; lap-47 card (VER 13.9 laps median). |
| `tyres_fresh_tyre_delta.csv` | Line chart of `delta_s` by lap, series `method` (observed vs model_components; hide envelope_wear_only); What-if parameter slider on the observed mean (1.109 s). |

## Page 4: Know your car
| CSV | Visuals |
|---|---|
| `car_structural_pace_2019.csv` | Bar with error bars (`ci_low_s`..`ci_high_s`) for Hungary (`raceId` = 2019_12) sorted by `pace_s`; line chart by `round` for Mercedes / Red Bull / Ferrari. Remember negative = faster. |
| `car_seasons.csv` | Line chart of `meanPaceS` by `season` per team. |
| `car_hungary_structural_and_quali.csv` | Clustered bar race vs qualifying (`session`). |
| `decomp_laps_long.csv` | Stacked column of components (fuel, compound, constructor, dirtyAir, skill) per lap for a selected driver (filter `component`); line of `paceDelta`. |
| `decomp_waterfall_lap47.csv` | Waterfall (use `order`) HAM vs VER lap 47: base, fuel, compound, constructor, dirty air, skill, lap time. |

## Page 5: Know your driver
| CSV | Visuals |
|---|---|
| `driver_ratings_2019.csv` | Forest plot: `ratingS` with `ciLow`/`ciHigh`, sorted; highlight HAM and VER (negative = faster than teammate). |
| `driver_hungary_race.csv` | Same for the single race plus `positionsGained`. |
| `driver_corner_skill.csv` | Radar / clustered bar of `skill_s` or `z` by `phase` for the six drivers. |
| `driver_affinity.csv` | Table of HAM/VER at Hungaroring vs own mean and top-3 circuits. |
| `driver_network.csv` | Ranked bar (slicer `era`); filter `sufficient` = true. |
| `driver_isolation_hungary.csv` | Table: pure-skill gain with trust label (all `suppress`), relative pace gain, car term. |
| `driver_ghost_hungary.csv` | Matrix host car x ego driver of `predMeanLapS` (or `predPos`); highlight `isSelf`. |

## Page 6: The decision (what would you do at lap 47?)
| CSV | Visuals |
|---|---|
| `strategy_order_lap47.csv` | Table: order at lap 47 with `gapToHamS`, compound, `tyreLife`. Card: gap to P3 = 38.9 s vs stop 22.0 s (free stop). |
| `strategy_free_stop_window.csv` | Line of `gapToCarBehindS` by lap with a constant 22.0 s line (`bufferVsModelLossS` > 0 = free). |
| `strategy_scenarios.csv` | Line chart `gap_ham_behind_ver_s` by `lap`, series `scenario` (A/B/C and ACTUAL); slicer `variant` (modelLoss / measuredLoss / modelLossModelTyre; ACTUAL is variant `actual`); zero line = the pass. |
| `strategy_pit_value.csv` | Table of verdict/opportunity cost per stint; call-out: HAM stint 2 `early`, 15.413 s (model limitation). |
| `strategy_ghost_pace_ham.csv` | Predicted vs actual lap time for HAM laps 45-70 (self scenario). |

## Page 7: How we know
`project_facts.csv` (live vs README counts, group = live / readme) as cards; `project_ml_models.csv` as a table with eval vs baseline (clustered bar; metric direction in `higherIsBetter`).

## CSV column notes
- Long-format `decomp_laps_long.csv`: one row per driver x lap x `component` (base, fuel, compound, constructor, dirtyAir, skill, paceDelta, lapTime, rubber, ambient, unexplained). Identity: `paceDelta = fuel + compound + constructor + dirtyAir + skill`.
- `race_pits.csv`: `compound_from`/`compound_to` are the corrected compounds (HAM lap 48: H -> M).
- `strategy_scenarios.csv`: scenario projections assume VER stays out on hards to the end and no SC; ACTUAL includes VER's lap-67 stop.
- Floats are rounded to 3 dp; booleans are 0/1 or True/False as written by pandas.

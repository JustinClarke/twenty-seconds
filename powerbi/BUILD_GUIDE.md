# Power BI build guide: Twenty Seconds

This guide shows how to rebuild the deck's dashboards as one Power BI report and connect it to the slides.
Each visual in the deck that has a **React | Power BI** toggle (or responds to the **B** key) is listed below under its page.
The visual names match the toggle labels exactly.

- **Order of work:** do `POWERBI_TODO.md` first (raw data, Power Query cleaning, model, DAX, extra pages, demo). This guide covers the six deck-matching pages, the shared deck measures (section 1) and publishing (section 3). Both guides use the same page names and numbers.
- Data: the CSVs in this folder. `README.md` covers the column conventions; `../src/data/DATA.md` covers the caveats.
- Units: seconds unless a column says otherwise.
- Gap sign: **positive = HAM behind VER**.
- Pace sign: **negative = faster**.
- Time: about 3 to 4 hours for one person who knows Power BI Desktop.

---

## 0. Setup (15 min)

1. **Theme.** In Power BI Desktop, go to View → Themes → Browse for themes and pick `twenty-seconds-theme.json`. It sets:
   - a black canvas and Saira / IBM Plex Mono-style text
   - data colours in deck order: Mercedes teal, Red Bull blue, amber, purple, then the field greys

   Keep the deck's colour rule:

   | Colour | Meaning |
   |---|---|
   | teal `#00D2BE` | HAM / Mercedes |
   | blue `#3A5BFF` | VER / Red Bull |
   | amber `#FFB81C` | the decision |
   | purple `#B55CFF` | model output |
   | tyre colours | compounds only: S `#FF3B3B`, M `#FFD23F`, H `#F1F1EC` |

2. **Get data.** Use Get Data → Text/CSV once per file. Don't use the Folder connector, which merges files. You need the files listed in the pages below, not all 38. In Power Query, check these types:
   - `lap`, `round`, `pos`, `stint`, `tyre_age`, `tyre_life`: Whole number
   - every `*_s` / `*S` column: Decimal
   - `isHungaroring`, `isSelf`, `included`, `sufficient`: True/False
   - `clean`: Whole number, where 1 = clean lap
3. **Dimension tables.** Create these with Modeling → New table:
   ```DAX
   Laps    = GENERATESERIES(1, 70, 1)                       -- rename column to lap
   Drivers = DISTINCT(SELECTCOLUMNS(race_drivers, "code", race_drivers[code], "team", race_drivers[team], "team_color", race_drivers[team_color]))
   ```
4. **Relationships.** All are single direction, 1 → *.

   | From | To |
   |---|---|
   | `Laps[lap]` | `race_laps[lap]`, `race_gap_ham_ver[lap]`, `traffic_dirty_air[lap]`, `strategy_scenarios[lap]`, `tyres_stint_pace[lap]` |
   | `Drivers[code]` | `race_laps[driver]`, `traffic_dirty_air[driver]`, `tyres_stint_pace[driver]`, `driver_ratings_2019[code]`, `race_pits[code]`, `race_stints[code]` |

   Leave every other deck table unrelated. Each of them drives a single visual. (`POWERBI_TODO.md` adds a second, separate star schema around `laps_clean`, with its own `dim_*` tables; do not relate the two.)
5. **Sort helpers.** Sort `race_laps[driver]` by `race_drivers[finish]`. Sort `decomp_waterfall_lap47[label]` by `[order]`.

## 1. Shared measures

Create a `_Measures` table: Enter data → one dummy column → hide it. Then add the measures below.

```DAX
Gap HAM to VER (s)   = SUM(race_gap_ham_ver[gap_ham_behind_ver_s])
Gap at lap 47        = CALCULATE([Gap HAM to VER (s)], Laps[lap] = 47)                    -- 1.023
DRS threshold        = 1.0
Pass threshold       = 0.4                                                                 -- deck simulator assumption
Pit loss (model)     = 22.036
Pit loss (measured)  = 18.8
Laps left after 47   = 70 - 47
Break-even s/lap     = ([Pit loss (measured)] + [Gap at lap 47] - [Pass threshold]) / [Laps left after 47]   -- ≈ 0.92 with the deck's fade correction; ≈ 0.84 flat
Fresh tyre observed  = CALCULATE(AVERAGE(tyres_fresh_tyre_delta[delta_s]), tyres_fresh_tyre_delta[method] = "observed", tyres_fresh_tyre_delta[included] = TRUE())   -- 1.109
Fresh tyre model     = 0.366
Model shortfall x    = DIVIDE([Fresh tyre observed], [Fresh tyre model])                  -- ≈ 3.0
Pass lap             = CALCULATE(MIN(race_events[lap]), race_events[code] = "HAM", race_events[kind] = "lead", race_events[lap] > 48)   -- 67
Winning margin (s)   = CALCULATE(MAX(race_drivers[gap_to_winner_s]), race_drivers[code] = "VER")   -- 17.8
Gap to P3 at lap 47  = CALCULATE(MAX(strategy_order_lap47[gapToHamS]), strategy_order_lap47[pos] = 3)   -- 38.9: the free stop
```

Format every seconds measure as `0.00` and the margin as `0.0`.

**Break-even note.** The deck's break-even line (0.92 s/lap) adds VER's hard-tyre fade. The flat formula above gives a slightly lower number. Label the card "≈ 0.9 s/lap needed", or hard-code 0.92 to match the slides.

---

## 2. Pages

Build one report page per key in `src/config.ts → POWERBI`. Use the page name exactly as written.

### Page "Season & Car"
| Visual (toggle name) | Build |
|---|---|
| **Constructor structural pace by round** | Line chart from `car_structural_pace_2019`. X = `round`, Y = Average `pace_s`, Legend = `team`. Add a filter pane rule `team` in {Mercedes, Red Bull Racing, Ferrari}, and set colours per series from `team_color` (Format → Lines → fx → Field value). Y axis: invert ("lower = faster" only when you invert; otherwise add the subtitle "negative = faster"). Add a constant X line at 12 labelled "Hungary". |
| **Hungary 2019 constructor pace with 95% CI** | Clustered bar from `car_structural_pace_2019`, filtered `raceId = "2019_12"`. Y = `team`, X = `pace_s`, sorted ascending. Error bars (Format → Error bars): upper = `ci_high_s`, lower = `ci_low_s`. Card beside it: Mercedes minus Red Bull = **0.143 s/lap**, with the subtitle "CIs overlap: not a clear car advantage". Optional companion: `car_hungary_structural_and_quali`, clustered by `session`. |

### Page "Driver vs Car"
| Visual | Build |
|---|---|
| **Teammate-relative driver rating, 2019** | Bar from `driver_ratings_2019`. Y = `code`, X = `ratingS`, sorted ascending, error bars `ciLow`/`ciHigh`. Conditional colour: HAM teal, VER blue, everyone else `#5C6A78`. Subtitle: "negative = faster than teammate". |
| **Ghost finish: each driver in each car** | Matrix from `driver_ghost_hungary`. Rows = `ego`, Columns = `host`, Values = Min `predPos`. Conditional formatting is a background gradient, low = teal. A rule on `isSelf` = True adds an amber border (or bold font) to the diagonal. Tooltip: `predMeanLapS`, `confidence`. |

### Page "Tyres & Degradation"
| Visual | Build |
|---|---|
| **Stint pace vs tyre age** | Scatter from `tyres_stint_pace`, filtered `clean = 1`. X = `tyre_age`, Y = `fuel_corrected_pace_s`, Legend = `compound` (S/M/H colours), Details = `lap`, small multiples or slicer = `driver`. Turn on the Analytics → Trend line per series. |
| (supporting) fresh-tyre card row | Cards: `[Fresh tyre observed]` (teal), `[Fresh tyre model]` (purple), `[Break-even s/lap]` (amber), `[Model shortfall x]`. |
| (supporting) tyre envelope | Area/line from `tyres_envelope` with `compound` as small multiples: lines for `deg_p10_s`, `deg_p50_s`, `deg_p90_s` by `lap_in_stint`; slicer `era`. |

### Page "Circuit & Traffic"
| Visual | Build |
|---|---|
| **Overtaking difficulty ranking** | Bar from `traffic_circuit_difficulty`. Y = `circuit_name`, X = `swapsPer100Laps`, sorted ascending. Conditional colour `isHungaroring` = True → amber, else grey. Hungaroring is **3rd hardest of 32**. |
| **Gap ahead and dirty-air laps** | Line from `traffic_dirty_air`, filtered `driver = "HAM"`. X = `lap`, Y = `gap_ahead_s`, with a constant Y line at 1.0 (DRS). Add a secondary-axis column for `dirty_air_share`, coloured by `air_state`. Card: max `cumulative_dirty_air_tax_s` for laps 32–47. Caveat in the subtitle: the dirty-air tax is a flat 0.331 s/lap model constant and is not validated. |
| **Telemetry comparison** | Line from `traffic_telemetry_compare`. X = `d` (lap fraction), Y = `speed_kph`, Legend = `driver`. Single-select slicer on `scenario` (`followingHards` = lap 39, `freshMediumVsOldHard` = lap 62). Second chart, same axes, Y = `throttle_pct`. Optional: `traffic_corner_deltas` bar of `vMinDeltaKph` by `corner`. |

### Page "Strategy & Pit Windows"
| Visual | Build |
|---|---|
| **Pit window: projected gap** | Line from `strategy_scenarios`. X = `lap`, Y = `gap_ham_behind_ver_s`, Legend = `scenario_name`. Single-select slicer `variant` (`modelLoss`, `measuredLoss`, `modelLossModelTyre`; ACTUAL always shows under `actual`, so filter `variant` in {selected, "actual"} with a measure flag, or use two visuals). Colours: Plan A grey, Plan B amber, Plan C purple, Actual teal. Constant Y lines: 0 ("the pass") and `[Pass threshold]`. |
| (supporting) free-stop window | Line from `strategy_free_stop_window`: `gapToCarBehindS` by `lap`, constant line at 22.0 ("model pit loss"). Card `[Gap to P3 at lap 47]` = 38.9 s. Table `strategy_order_lap47` (pos, code, gapToHamS, compound, tyreLife). |
| (supporting) model verdict | Table from `strategy_pit_value` (code, stint, compoundName, actualPitLap, optimalPitLap, opportunityCostS, confidence). Highlight HAM stint 2: verdict **early**, +15.4 s. This is a model limitation, not a mistake. |

### Page "Race Replay & Review"
| Visual | Build |
|---|---|
| **Gap HAM to VER by lap** | Area chart, X = `Laps[lap]`, Y = `[Gap HAM to VER (s)]`, constant line at 1.0 (DRS). Add text-box annotations at lap 48 ("stop: HARD → MEDIUM") and lap 67 ("HAM leads"). Card: `[Gap at lap 47]`. |
| **Predicted vs actual gap** | Line from `strategy_scenarios` filtered `scenario` in {"B", "ACTUAL"} and `variant` in {"modelLossModelTyre", "actual"}, laps 47–70. Plan B with the model tyre = purple dashed (it never catches); Actual = teal. Cards: `[Fresh tyre observed]`, `[Pass lap]`, `[Winning margin (s)]`. |
| (optional) track replay | Scatter from `track_line` (x, y) with the Y axis reversed, plus `track_replay_ham_ver` (x, y, Legend = `driver`). Put `t_s` on the Play Axis (needs the Play Axis custom visual from AppSource). |

---

## 3. Publish and connect to the deck

1. Save the report as `twenty-seconds.pbix` and publish it to a workspace: Home → Publish.
2. Get a URL for each page. In the Power BI service, open the report and choose one of these:
   - **Publish to web** (public, no sign-in): File → Embed report → Publish to web. Copy the *link* (not the iframe HTML). Use this only if the data may be public; it is all public F1 data.
   - **Secure embed** (viewers must sign in): File → Embed report → Website or portal. Copy the link.
3. Per-page URLs: open each page, then append `&pageName=<ReportSection id>` to the link. The id is the `ReportSection…` part of the browser URL when that page is open. Add `&navContentPaneEnabled=false` to hide the page tabs and `&filterPaneEnabled=false` to hide filters.
4. Paste the URLs into `src/config.ts`:
   ```ts
   export const POWERBI: Record<string, string> = {
     'Season & Car': 'https://app.powerbi.com/view?r=...&pageName=ReportSection1&navContentPaneEnabled=false',
     ...
   };
   ```
5. Rebuild: `npm run release`. In the deck, press **B** on any dashboard panel, or use the panel's toggle. The React visual swaps to the live Power BI page, and an empty key shows the placeholder.

## 4. Checklist before presenting

- [ ] The numbers on the cards match the slides: 1.023, 0.143, 38.9, 1.109 vs 0.366, ≈0.92, 67, 17.8.
- [ ] The `laps_clean` cross-check `Observed fresh-tyre gain (laps_clean)` also reads 1.109 (see `POWERBI_TODO.md` section 4.2).
- [ ] HAM was within ~1.1 s of VER on **8 of 15** laps before the stop. Do not write "15 laps within a second".
- [ ] Tyre colours are used only for compounds.
- [ ] Every chart with "negative = faster" says so in its subtitle.
- [ ] The embeds load without sign-in on the presentation machine. If you use secure embed, sign in to Power BI in the same browser first.
- [ ] Offline fallback: the React versions need no network. If the venue Wi-Fi fails, press B to switch back.

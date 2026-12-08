# Twenty Seconds: should Mercedes have pitted Hamilton at lap 47?

**Course:** Data Visualization (course code: *TODO*)
**Programme:** MBA Business Analytics, BITS Pilani Dubai Campus
**Date:** December 2026

| Group member | Student ID | Role |
|---|---|---|
| Justin Clarke | 2025H1549071U | Opening, race story, verdict, recommendations; lead on the deck |
| Devsen Sanil | 2025H1549014U | Car, driver and tyre analysis |
| Nikhil Kumar | 2025H1549017U | Circuit analysis, simulator, second vote; Power BI data cleaning, data model and live demo |

> **Note to the group (delete before submitting):** we do not yet have the assignment brief's exact list of required report sections. The sections below follow the usual structure for a data-visualisation project. Check them against the brief and rename or merge sections where the brief differs.
>
> Every Power BI screenshot is a placeholder in this file. The Power BI report has not been built and run yet, so the DAX results below are **expected values** taken from the build guide (`powerbi/POWERBI_TODO.md`) and the pandas reference run (`powerbi/raw/cleaning_checkpoints.json`). Replace them with what Power BI shows.

---

## 1. Executive summary

At lap 47 of the 2019 Hungarian Grand Prix, Lewis Hamilton (Mercedes) was second, 1.0 s behind Max Verstappen (Red Bull). Both were on hard tyres. Mercedes pitted Hamilton on lap 48 for fresh mediums. The stop cost about 19 to 22 s. Hamilton caught Verstappen and passed him on lap 67.

We treat this as a **payback problem**. A stop is an upfront cost. The fresh tyres earn it back, one lap at a time. The question is whether they earn it back before the flag.

- **The break-even is about 0.9 s per lap.** The fresh tyres had to be that much quicker for Hamilton to win the place back.
- **The data had two answers.** Our tyre model predicted 0.37 s per lap, so the stop would not pay. The laps Hamilton actually drove showed **1.11 s per lap**, so it did.
- **The stop was cheap to try.** Hamilton was 38.9 s ahead of third place. Even a 22 s stop could not cost him second. The risk was one-sided.
- **Passing on track was unlikely.** The Hungaroring is the third hardest of 32 circuits to pass on.

We built a Power BI report in two layers. Power Query cleans 188,482 raw laps to 157,818. A star-schema model and DAX measures sit on top. Dashboards, a what-if slider and a drill-through let the audience test the break-even themselves. A separate presentation deck tells the story.

The lesson is general. Any "pay now, recover later" decision (a hire, a machine, a marketing push) has a break-even equal to cost divided by periods left. Data helps only if you model the right question. Our own tyre model scored the winning stop as a mistake, because it did not see track position.

---

## 2. Business problem

### 2.1 The decision

You are the strategist. Lap 47 of 70. Your driver is second and cannot pass the car in front. You can call him in, change tyres, and rejoin about 20 s behind. Or you can stay out.

| Option | What it means |
|---|---|
| A. Stay out | Keep second place. Almost certainly finish second. |
| B. Pit now | Pay about 19 to 22 s. Rejoin second (the stop is "free", see below) on fresh tyres. Win if the tyres pay. |
| C. Wait a few laps | Keep the option open, but fewer laps remain to earn the time back. |

### 2.2 Payback analysis

The stop is an investment. We can write it as a break-even rate:

> **Break-even (s per lap) = (stop loss + current gap − gap needed to attempt a pass) ÷ laps left to earn it back**

With the measured stop loss (18.8 s), the 1.02 s gap, a pass threshold of 0.4 s and the laps left, this gives **about 0.9 s per lap**. The exact figure depends on how many laps you count:

- **0.92 s per lap in the deck:** the gap after the stop (19.2 s at the end of the out-lap, lap 49) divided by the 21 laps left to race.
- **0.84 s per lap in the Power BI guide ("flat" formula):** (18.8 s stop + 1.02 s gap − 0.4 s pass threshold) divided by 23 laps from lap 47.

We quote "about 0.9 s per lap".

### 2.3 Why it is a decision under uncertainty

- We do not know the tyre gain in advance. The model said 0.37 s per lap. The observed value was 1.11 s per lap.
- A safety car could change the race. We estimate a 42% chance of at least one safety car or virtual safety car in the last 23 laps (a hazard model, 0.024 per lap). None happened.
- The downside is capped. Hamilton was 38.9 s clear of third place, so a 22 s stop could not drop him below second.

### 2.4 Why it generalises

Replace "pit stop" with "capital spend" and "tyre gain per lap" with "return per period". The same arithmetic applies: cost ÷ periods left = return you need per period. The what-if slider in the dashboard is a payback calculator.

---

## 3. Data

### 3.1 Sources

| Source | What we used it for | Size |
|---|---|---|
| **FastF1** (official timing data) | Every race lap, 2018 to 2025: lap and sector times, tyre compound and age, track status, pit times | 188,482 laps, 172 races, 43 drivers, 32 circuits (`laps_raw_2018_2025.csv`, about 32 MB) |
| **Jolpica** (Ergast successor) | Race results and pit stops | 3,438 result rows; 5,941 pit stops (`results_raw.csv`, `pit_stops_raw.csv`) |
| Race calendar | Season, round, circuit | 173 scheduled races (`races_raw.csv`) |
| Circuit table | Latitude, longitude, overtaking rate | 32 circuits (`circuits_geo.csv`) |
| Our own models (Off The Pace project) | Tyre, car, driver and strategy estimates for the Hungary 2019 views | 38 tidy CSV files |

2026 is excluded (held back as a test season). The 2018 Italian Grand Prix is missing from the source.

### 3.2 The raw data is real and untidy

Nothing was injected. These are the source's own problems (from `cleaning_checkpoints.json`):

- Times are stored in nanoseconds (for example `87403000000` means 87.403 s).
- 753 laps have no lap time. 1,698 laps were deleted by race control.
- Lap number, stint, tyre age and position are decimals (`47.0`). 646 stints and 1,361 tyre ages are empty.
- Track status is a text code such as `124`. 14,912 laps have two or more digits.
- Compound has `UNKNOWN`, the text `None` and the text `nan`. The 2018 season uses other names for soft tyres (hypersoft, ultrasoft, supersoft).
- 6,155 in-laps and 6,069 out-laps carry pit-lane timestamps.
- The source labels Hamilton's lap 49 at Hungary 2019 as hard tyres, age 18. He had just fitted mediums.

> **[SCREENSHOT: powerbi/screenshots/pq_01_load_and_types.png — Power Query, raw laps loaded]**

### 3.3 The 38 tidy deck tables

These are already clean. They rebuild the Hungary 2019 pages of the deck: race laps and gaps, car structural pace, driver ratings, tyre stint pace, circuit difficulty, dirty air, safety-car hazard, strategy scenarios and the pit-value table. They are loaded as they are and are deliberately **not** related to the star schema (section 5).

### 3.4 Data dictionary: `laps_clean`

157,818 rows, one per clean lap. Columns from the raw file are kept; the rest are derived in Power Query.

| Column | Type | Meaning |
|---|---|---|
| `RaceKey` | text | `season_race`, for example `2019_hungarian_grand_prix`. Key to `dim_race` |
| `season`, `race` | whole number, text | Year and race slug |
| `Driver` | text | Three-letter code (HAM, VER). Key to `dim_driver` |
| `DriverNumber`, `Team` | text | Car number and constructor |
| `LapNumber` | whole number | Lap in the race (1 to 87). Key to `dim_lap` |
| `Stint` | whole number | Run between pit stops (after the HAM correction) |
| `StintLap` | whole number | Lap within the stint (1 = out-lap). Derived |
| `LapTime_s`, `Sector1Time_s` to `Sector3Time_s` | decimal | Seconds. Derived from nanoseconds |
| `Compound` | text | Raw tyre label |
| `CompoundClean` | text | SOFT, MEDIUM, HARD, INTERMEDIATE, WET (2018 soft names grouped). Key to `dim_compound` |
| `TyreLife` | whole number | Laps on this set of tyres |
| `TyreAgeAtStintStart` | whole number | Tyre age when the stint began. Derived |
| `FreshTyre`, `Deleted`, `DeletedReason`, `IsAccurate`, `FastF1Generated` | true/false, text | FastF1 flags |
| `TrackStatus` | **text** | Digit codes: 1 clear, 2 yellow, 4 safety car, 5 red flag, 6 VSC, 7 VSC ending |
| `Position` | whole number | Race position at the line |
| `LapStartDate` | date-time | When the lap began |
| `RaceMedian_s` | decimal | Median clean lap time of that race. Derived |
| `PaceVsMedian_s` | decimal | Lap time minus race median. Derived |
| `round`, `event_name`, `location`, `country`, `date`, `circuit_id` | various | Added from the race table. `circuit_id` links to `circuits_geo` |
| `full_name`, `grid`, `finish_position`, `status`, `points` | various | Added from the results table |

---

## 4. Data cleaning and transformation

All steps are in Power Query (M). We ran the same logic in pandas first and recorded the row count after every step in `powerbi/raw/cleaning_checkpoints.json`. Power BI should match these counts. The M code for every step is in `powerbi/POWERBI_TODO.md`, section 2.

### 4.1 Steps and row counts

| Step | What it does | Rows after | Removed |
|---|---|---|---|
| 1 Load raw CSV | Import all laps | 188,482 | 0 |
| 2 Durations to seconds | Divide times by 1,000,000,000 (`_s` columns) | 188,482 | 0 |
| 3 Fix data types | Lap, stint, tyre life, position to whole numbers; nulls kept | 188,482 | 0 |
| 4 Fix HAM Hungary 2019 lap 49 | Targeted label correction (see 4.2) | 188,482 | 0 |
| 5 Derive stint lap | `StintLap`, `NeutralisedLap` flag, `RaceKey` | 188,482 | 0 |
| 6 Drop laps with no lap time | `LapTime` is null | 187,729 | 753 |
| 7 Drop deleted laps | Cancelled by race control (mostly track limits) | 186,031 | 1,698 |
| 8 Drop in-laps and out-laps | A pit-in or pit-out time is present | 174,645 | 11,386 |
| 9 Drop safety-car, VSC and red-flag laps | `TrackStatus` contains 4, 5, 6 or 7 | 163,858 | 10,787 |
| 10 Drop the opening lap | Standing start, grid traffic | 161,483 | 2,375 |
| 11 Drop unknown compound; group 2018 soft names | Null, UNKNOWN, `None`, `nan` removed; `CompoundClean` added | 160,742 | 741 |
| 12 107% rule | Remove laps slower than 107% of the race median | 157,818 | 2,924 |
| 13 Merge race and results | Left joins add circuit, event, full name, grid, finish | 157,818 | 0 |
| 14 Derived columns | `TyreAgeAtStintStart`, `PaceVsMedian_s` | 157,818 | 0 |
| 15 Remove used columns | Drop the nanosecond columns | 157,818 | 0 |
| `laps_sectors` | Unpivot three sector times into long form | 473,302 (separate table) | 152 null sectors |

Total: 188,482 − 157,818 = 30,664 laps removed (16.3%). 83.7% are kept. The final table covers 171 of 172 races: the 2021 Belgian Grand Prix (rain) has no clean lap left.

> **[SCREENSHOT: powerbi/screenshots/pq_02_ham_fix_before_after.png — Step 4, HAM lap 49 before and after]**
> **[SCREENSHOT: powerbi/screenshots/pq_03_stintlap_column.png — Step 5, StintLap column]**
> **[SCREENSHOT: powerbi/screenshots/pq_04_drop_missing_deleted.png — Steps 6 and 7, 187,729 then 186,031]**
> **[SCREENSHOT: powerbi/screenshots/pq_05_pit_and_neutralised.png — Steps 8 and 9, 174,645 then 163,858]**
> **[SCREENSHOT: powerbi/screenshots/pq_06_opening_compound.png — Steps 10 and 11, 161,483 then 160,742]**
> **[SCREENSHOT: powerbi/screenshots/pq_07_107_rule.png — Step 12, 157,818]**
> **[SCREENSHOT: powerbi/screenshots/pq_08_merge.png — Step 13, merged columns]**
> **[SCREENSHOT: powerbi/screenshots/pq_09_applied_steps_laps_clean.png — whole Applied Steps pane]**
> **[SCREENSHOT: powerbi/screenshots/pq_10_sectors_unpivot.png — laps_sectors, 473,302 rows]**

### 4.2 The Hamilton lap-49 correction

The source labels Hamilton's lap 49 at the 2019 Hungarian Grand Prix as HARD, tyre age 18, stint 2. He had just pitted for new mediums. We changed that one lap to MEDIUM, stint 3, and restarted tyre life, so laps 49 to 70 read 1 to 22. This touches 22 rows and changes one compound label. It is the only manual correction. It matters because the whole analysis is about that stint.

### 4.3 Why each rule

| Rule | Reason |
|---|---|
| No lap time | There is nothing to measure. |
| Deleted laps | Race control cancelled them; the time does not count. |
| In-laps and out-laps | Pit-lane time is not racing pace. |
| Safety car, VSC, red flag | Cars are told to slow down. These laps say nothing about tyres. |
| Opening lap | Standing start and grid traffic. |
| Unknown compound | We cannot say which tyre it was, so the lap cannot be used in a tyre analysis. |
| 107% rule | Removes outliers (spins, damage, traffic). The threshold is the same one F1 uses for qualifying. It is per race, so slow circuits are not penalised. |
| Yellow flags stay | Code 2 (local yellow) does not neutralise the race. |

### 4.4 What Power Query does that is not a filter

Nanoseconds to seconds, type fixes, the stint-lap counter, the compound grouping, two joins, and the sector unpivot. These make the data usable without removing any lap.

### 4.5 How close is this to our data warehouse?

Our data warehouse (the Off The Pace project) decomposed 161,040 laps. `laps_clean` has 157,818 (3,222 fewer, 2.0%). We did not tune the rules to match.

- The warehouse's own valid-lap rule (timed, not an in-lap or out-lap, not deleted, no code 4/5/6/7, lap above 1) gives **161,483** laps on our data. That is within 0.3% of 161,040. The small gap is because the warehouse also requires `IsAccurate` from 2019 and drops a few laps by hand.
- Our two extra Power BI rules (unknown compound: 741 laps; 107%: 2,924 laps) remove 3,665 more laps. That is why the final count is 157,818.

---

## 5. Data model

### 5.1 Star schema

One fact table sits in the middle. Small dimension tables describe it. Every visual filters through the same laps.

| Table | Rows | Role |
|---|---|---|
| `laps_clean` | 157,818 | **Fact.** One row per clean lap |
| `laps_staged` | 188,482 | Companion fact: every raw lap after steps 1 to 5. Needed for the safety-car share, which uses laps that `laps_clean` removes |
| `laps_sectors` | 473,302 | Companion fact: one row per lap and sector |
| `dim_race` | 173 | Dimension: one row per scheduled race |
| `dim_driver` | 43 | Dimension: distinct drivers in `results` |
| `dim_compound` | 5 | Dimension: SOFT, MEDIUM, HARD, INTERMEDIATE, WET, with sort order and colour |
| `dim_lap` | 87 | Dimension: lap numbers 1 to 87 (the longest race in the data) |
| `circuits_geo` | 32 | Dimension, snowflaked off `dim_race` through `circuit_id`. Feeds the map |
| `results` | 3,438 | Side table: grid, finish, points, linked on `RaceKey` |
| `pit_stops` | 5,941 | Side table: pit stops, linked on `RaceKey` |

### 5.2 Relationships

All are one-to-many, single direction (the "one" side filters the "many" side).

| Many side | One side | Key |
|---|---|---|
| `laps_clean`, `laps_staged`, `laps_sectors`, `results`, `pit_stops` | `dim_race` | `RaceKey` |
| `dim_race` | `circuits_geo` | `circuit_id` to `circuit_key` |
| `laps_clean`, `laps_staged`, `laps_sectors`, `results` | `dim_driver` | `Driver` |
| `laps_clean`, `laps_sectors` | `dim_compound` | `CompoundClean` to `Compound` |
| `laps_clean`, `laps_staged`, `laps_sectors` | `dim_lap` | `LapNumber` |

`dim_driver`, `dim_compound` and `dim_lap` are created in Power BI with DAX (`DISTINCT`, `DATATABLE`, `GENERATESERIES`). The other dimensions come from the source files.

### 5.3 The deck tables sit beside the model

The 38 tidy Hungary 2019 tables are not related to the star schema, by design. A slicer on `dim_race` does not filter them, and the other way round. The all-seasons pages use the star schema. The Hungary 2019 pages use the tidy tables. This avoids false filters between two different grains of data.

> **[SCREENSHOT: powerbi/screenshots/model_star_schema.png — Model view, star schema]**

---

## 6. Analysis and DAX

Measures live in a `_Measures` table. Values below are the expected checks from the build guide.

> **[SCREENSHOT: powerbi/screenshots/dax_measures.png — _Measures table and measure list]**

### 6.1 Cleaning and KPI measures

`Raw laps`, `Clean laps`, `Laps removed`, `Kept %`, `Races covered`, `Drivers covered`, `Avg clean lap (s)`, `Compound share %`, `Median pit-lane time (s)`.

With no filters: 188,482 raw, 157,818 clean, 83.7% kept, 171 races, 43 drivers. Median pit-lane time is 23.564 s (the time in the pit lane, not the 22.0 s race-time loss).

### 6.2 Break-even and observed fresh-tyre gain

| Measure | Value | Meaning |
|---|---|---|
| Gap at lap 47 | 1.023 s | Hamilton behind Verstappen |
| Pit loss (measured) | 18.8 s | Hamilton's actual stop |
| Break-even s/lap | about 0.9 (0.84 flat, 0.92 in the deck) | Gain needed to win the place back |
| **Observed fresh-tyre gain** | **1.109 s per lap** | Verstappen's mean lap (80.323 s) minus Hamilton's (79.214 s), laps 50 to 66, all 17 laps clean |
| Model fresh-tyre gain | 0.366 s per lap | Our tyre model's prediction |
| Model shortfall | about 3 times | 1.109 ÷ 0.366 |
| Payback laps (observed) | about 17.5 | (18.8 + 1.023 − 0.4) ÷ 1.109, against 23 laps left |
| Pass lap | 67 | Where Hamilton took the lead |
| Winning margin | 17.8 s | Verstappen pitted for softs on lap 67 |

The `Observed fresh-tyre gain (laps_clean)` measure recomputes 1.109 from the cleaned laps. It matches the figure from the deck data. That is our cross-check that the Power Query cleaning is right.

### 6.3 Safety-car risk: 24.5% versus 42%

We show two numbers. They answer different questions.

| Figure | Definition | Value |
|---|---|---|
| Power BI `Races with SC/VSC/red flag %` | Share of races with at least one neutralised lap. Counts safety car, VSC and red flag. Observed, all circuits | 73.8% over a whole race (127 of 172); **24.5%** for laps 48 to 70 |
| Deck hazard model | Probability of at least one SC or VSC in the last 23 laps at **this** circuit. Model, hazard 0.024 per lap | **42%** |

They differ because the first counts every circuit and includes red flags. The second uses a circuit-specific hazard rate. At the Hungaroring itself, 2 of 8 races (25%) had a neutralised lap in laps 48 to 70. Neither is a forecast of the 2019 race; none happened.

### 6.4 Tyre wear slope (LINEST)

A least-squares slope of fuel-corrected lap time against tyre age (`LINESTX`, or a classic formula if `LINESTX` is missing). Hungary 2019 checks:

| Stint | Laps | Slope, fuel-corrected |
|---|---|---|
| HAM stint 3, MEDIUM | 21 | **+0.104 s per lap** |
| HAM stint 2, HARD | 15 | +0.029 s per lap |
| VER stint 2, HARD | 40 | +0.004 s per lap |

Pooled over all races the slope is negative (about −0.01 to −0.02 s per lap), because fuel burn-off and mixed stints outweigh wear. We say that, and read the slope only for one race, one driver, one stint.

### 6.5 What-if simulator

A parameter `Fresh tyre gain` (0 to 2.0 s per lap, step 0.05, default 1.10) drives a projected gap line from lap 47 to 70: pay the stop on lap 48, then gain the slider value each lap. A pass is a gap of 0.4 s or less.

| Slider | Result |
|---|---|
| 0.35 (model) | No pass. Final gap about 11.8 s |
| 0.80 | No pass (just under break-even) |
| 0.85 | Pass on lap 70 |
| 1.10 (observed) | Pass on lap 65. The real pass was lap 67 because the gain grew as Verstappen's hards aged |

> **[SCREENSHOT: powerbi/screenshots/demo_whatif_slider_low.png — Strategy page, slider at 0.35]**
> **[SCREENSHOT: powerbi/screenshots/demo_whatif_slider_real.png — Strategy page, slider at 1.10]**

---

## 7. Dashboard design

The report has **9 pages**: seven content pages, one drill-through page and one tooltip page. Canvas is 16:9 with the project theme (`twenty-seconds-theme.json`).

### 7.1 Pages and visuals

| # | Page | Main visuals | Question it answers |
|---|---|---|---|
| 1 | Overview | Four KPI cards, **donut** (laps by compound), clustered column (raw vs clean laps by season), line (average clean lap by season), four slicers | How much data, how clean? |
| 2 | Season & Car | Line (constructor pace by round), bar with error bars, **waterfall** (where lap-47 time comes from), stacked column (laps by team) | Is the Mercedes faster? |
| 3 | Driver vs Car | Bar (teammate-relative rating), matrix (ghost finish), table (results) | Driver or car? |
| 4 | Tyres & Degradation | Scatter (stint pace vs tyre age), stacked column (tyre-age bins), card (slope), **gauge** (observed vs needed), **KPI** (observed vs model), line (fresh-tyre delta) | How much are fresh tyres worth? |
| 5 | Circuit & Traffic | **Map** (bubble per circuit), bar (overtaking difficulty), line (dirty air), two cards (safety-car risk), scatter | Can he pass on track? |
| 6 | Strategy & Pit Windows | **What-if** line, verdict card, gauge, free-stop window line and table, model-verdict table | Does the stop pay back? |
| 7 | Race Replay & Review | Area (gap by lap), line (predicted vs actual), table, area (median pit-lane time) | What happened? |
| 8 | Circuit detail (drill-through) | Cards, clustered column, line, donut, table for one circuit | Detail for a selected circuit |
| 9 | Tooltip: Circuit | Cards and a small column chart | Hover detail on the map and bar |

That is 14 visual types: line, area, bar, clustered column, stacked column, donut, map, scatter, matrix, table, card, gauge, KPI and waterfall.

> **[SCREENSHOT: powerbi/screenshots/page_01_overview.png — Page 1, Overview]**
> **[SCREENSHOT: powerbi/screenshots/page_02_season_car.png — Page 2, Season & Car]**
> **[SCREENSHOT: powerbi/screenshots/page_03_driver_car.png — Page 3, Driver vs Car]**
> **[SCREENSHOT: powerbi/screenshots/page_04_tyres.png — Page 4, Tyres & Degradation]**
> **[SCREENSHOT: powerbi/screenshots/page_05_circuit_traffic.png — Page 5, Circuit & Traffic, with map]**
> **[SCREENSHOT: powerbi/screenshots/page_06_strategy.png — Page 6, Strategy & Pit Windows]**
> **[SCREENSHOT: powerbi/screenshots/page_07_race_replay.png — Page 7, Race Replay & Review]**
> **[SCREENSHOT: powerbi/screenshots/page_08_circuit_detail.png — Page 8, drill-through, Hungaroring]**
> **[SCREENSHOT: powerbi/screenshots/page_09_tooltip.png — Page 9, map tooltip showing]**
> *(Only if the map visual is blocked: **[SCREENSHOT: powerbi/screenshots/fallback_map.png — scatter-map fallback]**)*

### 7.2 Interactivity

- **Slicers:** season (dropdown, multi-select), driver (dropdown), lap range (between slider) and compound (tiles). They are synced across pages.
- **Cross-filtering:** selecting a bar or a donut slice filters the other visuals on the page. Edit-interactions stops the season slicer from touching the what-if visuals.
- **Drill-through:** on page 5, right-click a map bubble or a bar and drill through to page 8 (Circuit detail), with an automatic back button.
- **Tooltip page:** hovering a map bubble or overtaking bar shows page 9.
- **What-if slider:** `Fresh tyre gain`, on the Strategy page.
- **Bookmarks:** five: Overview all; Hungary 2019; Circuit map; Slider low (0.35); Slider real (1.10). Page navigator buttons on every page.

### 7.3 Colour rules

| Colour | Meaning |
|---|---|
| Teal `#00D2BE` | Hamilton, Mercedes, "us" |
| Blue `#3A5BFF` | Verstappen, Red Bull |
| Amber `#FFB81C` | A decision (break-even line, the Hungaroring on the map) |
| Purple `#B55CFF` | Model output |
| Green / red | Gain / loss |
| Soft red, medium yellow, hard white, intermediate green, wet blue | **Tyre compounds only** |
| Grey | Everything else |

Every title states what the chart shows. Charts where lower is faster say "negative = faster" in the subtitle.

---

## 8. Findings

1. **At lap 47 Hamilton was second, 1.0 s behind Verstappen** (1.023 s). He had sat on Verstappen's tail since his own stop on lap 31. His closest gap at the line was 0.35 s on lap 38. He was within about 1.1 s on 8 of the 15 laps from lap 33 to 47, and never got past.
2. **The stop was free.** Hamilton was 38.9 s ahead of third place (Leclerc). A stop costs about 19 to 22 s. He could not lose second place. Stay out: second is almost certain. Pit: second at worst, first if the tyres pay.
3. **The decision came down to one number.** The fresh tyres had to be worth about 0.9 s per lap.
4. **The car is faster, but not by enough to pass.** Mercedes structural pace was −1.304 s against −1.161 s for Red Bull. That is 0.14 s per lap, and the 95% intervals overlap.
5. **The driver is not the answer.** On teammate-relative ratings for 2019, Verstappen (−0.465 s, rank 1) rates ahead of Hamilton (−0.121 s, rank 5 of 20). The ratings compare teammates only, so this is not a full ranking.
6. **The circuit blocks passing.** The Hungaroring is the 3rd hardest of 32 circuits to pass on (38.4 position swaps per 100 laps). Following closely costs time ("dirty air": turbulent air behind a car that robs the follower of grip).
7. **Fresh tyres were worth 1.11 s per lap**, observed over laps 50 to 66, growing as Verstappen's 22-lap-old hards faded. Our tyre model predicted 0.37 s. At 0.37 the stop does not pay.
8. **The outcome.** Hamilton pitted on lap 48 and was 19.2 s behind after the stop. He passed Verstappen on lap 67 and won by 17.8 s. Verstappen pitted late for softs to chase the fastest lap.
9. **The model verdict.** Our tyre-life model labelled the stop "early" (opportunity cost 15.4 s) because it optimises tyre life only. It does not see track position, the difficulty of passing or the one-sided risk. Data informs the call, but you have to model the right question.
10. **Safety-car risk.** About 42% (model) of at least one safety car or VSC in the last 23 laps. None happened.

---

## 9. Recommendations

These match the deck's recommendations slide.

| # | Recommendation | Evidence |
|---|---|---|
| 1 | **Take the free stop when the risk is asymmetric.** Stay out and second is near-certain. Pit and second is the worst case. | 38.9 s clear of third, against a stop of about 19 to 22 s |
| 2 | **Measure the fresh-tyre gain from live laps, not the model prior.** The tyre model had no fitted hard-tyre history at Hungary. | Observed 1.11 s per lap against 0.37 s per lap from the model |
| 3 | **Model track position and passing difficulty, not just tyre life.** Our strategy model scored the winning stop as "early". | 3rd hardest of 32 circuits to pass; model opportunity cost 15.4 s |
| 4 | **Decide against a pre-computed break-even on a live dashboard.** Know the number before lap 47, then watch it move. | About 0.9 s per lap; safety-car chance 42% |
| 5 | **Treat any upfront cost as a payback problem.** Cost ÷ periods left = the return needed. Then model the right question. | 19.2 ÷ 21 laps = 0.92 s per lap |

---

## 10. Limitations

- **The model's blind spot.** The tyre model predicted 0.37 s per lap. The observed gain was 1.11 s. We report both and do not hide the gap. The model's hard-tyre parameters at Hungary are class defaults (no fitted history), so its prediction rests on cross-circuit priors with wide intervals.
- **Class-default hard tyre.** For the same reason, the stint-life predictions for Verstappen's hards are not a measured effect.
- **The dirty-air cost is a flat constant.** 0.331 s per lap when following closely, flagged "unvalidated" in the data. Over laps 32 to 47 it totals 2.98 s, which is small beside an 18 to 22 s stop.
- **One race, one decision.** The Hungary 2019 conclusions come from a single race. The cleaning and model cover 171 races, but the 1.11 s per lap is one stint.
- **The pass threshold is an assumption.** We count a pass as a gap of 0.4 s or less. Real passing depends on DRS and tyre state.
- **Flat what-if model.** The slider assumes a constant gain. In the race the gain grew over time, so the slider passes on lap 65 where Hamilton actually passed on lap 67.
- **Safety-car figures are not comparable.** 24.5% (observed, laps 48 to 70, all circuits) and 42% (modelled, this circuit) use different definitions.
- **Power Query and DAX have not been executed yet.** The row counts and measure checks in this report come from the pandas reference run and the build guide. They must be confirmed in Power BI, and the screenshots added.
- **Coverage gaps.** The 2018 Italian Grand Prix is missing from the source. The 2021 Belgian Grand Prix has no clean lap. 21 pit stops do not match a driver in the results table.

---

## 11. Roles and contributions

| Member | Contribution |
|---|---|
| Justin Clarke | Story and race narrative, the verdict and recommendations, the deck build and the data pipeline from the Off The Pace project |
| Devsen Sanil | Car, driver and tyre analysis (structural pace, teammate-relative ratings, tyre wear and fresh-tyre gain) |
| Nikhil Kumar | Circuit analysis, the strategy simulator and second vote; Power BI: Power Query cleaning, star-schema model, live demo |

*Confirm with the group before submitting. Edit this table to reflect who actually did what.*

---

## 12. References

- FastF1 (Python library for Formula 1 timing and telemetry data), https://docs.fastf1.dev/ — lap, sector, tyre and track-status data, 2018 to 2025.
- Jolpica F1 API (successor to the Ergast API), https://github.com/jolpica/jolpica-f1 — race results and pit stops.
- FIA Formula One Sporting Regulations (107% qualifying rule; safety car and VSC procedures).
- Microsoft, Power BI Desktop and Power Query M documentation, https://learn.microsoft.com/power-bi/ and https://learn.microsoft.com/powerquery-m/.
- Microsoft, DAX reference, https://learn.microsoft.com/dax/.
- Kimball, R. and Ross, M., *The Data Warehouse Toolkit*, 3rd ed., Wiley, 2013 — star schema design.
- Off The Pace project (our own data warehouse and models): https://github.com/justinclarke/off-the-pace and documentation at https://offthepace.mintlify.app.
- Project files: `src/data/DATA.md`, `powerbi/POWERBI_TODO.md`, `powerbi/raw/cleaning_checkpoints.json`.

*(Add any course readings or the lecturer's slides that the brief expects.)*

---

## Appendix: our models (not Power BI)

**Rule of the project: Power BI cleans and analyses; our models forecast.** The model figures below are imported as output. They are shown in purple in the deck and are not recomputed in Power BI.

| Model | Predicts | Used for |
|---|---|---|
| Tyre degradation regressor (10th, 50th, 90th percentile) | Pace lost over the next 5 laps | The fresh-tyre gain of 0.37 s per lap (model) |
| Cliff classifier | Laps until the tyre cliff (0 to 2, 3 to 5, 6 or more, none) | Tyre-life risk |
| Stint-life regressor (survival model) | Laps of life left in this stint | Verstappen's remaining hard-tyre life; the "early stop" verdict |
| Lap-time decomposition and ratings (from the warehouse) | Structural pace of each car; teammate-relative driver rating | Mercedes +0.14 s per lap; HAM and VER ratings |
| Safety-car hazard model | Chance of a safety car per lap (0.024) | 42% over the last 23 laps |

All five tyre models were tested on a season they never saw (expanding-window cross-validation, 2021 to 2025 folds; 2026 held out). The 2025 fold is a validation set, not a true hold-out. Full details: deck appendix slides A1 to A4 and `src/data/DATA.md`.

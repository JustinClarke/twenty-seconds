# Power BI master guide: Twenty Seconds

Follow this top to bottom. Tick each box as you go. Plain rule: **Power BI cleans and analyses, our models forecast.**

All row counts below come from `raw/cleaning_checkpoints.json` (made by `tools/export_powerbi_raw.py`, which runs the same cleaning in pandas). If a count in Power BI differs, stop and fix that step before moving on.

---

## 0. What you will end up with

A Power BI report that:

1. Imports **188,482 real, uncleaned FastF1 race laps** (2018-2025), plus race, result, pit-stop and circuit tables.
2. Cleans them in Power Query (14 visible steps, down to **157,818 clean laps**).
3. Builds a star-schema model, DAX measures and a what-if slider.
4. Shows the business problem: **"Spend 20 s now (the pit stop) to earn it back at about 1 s a lap. Does it pay before the flag? Where is the break-even?"**

### Assignment requirements: where each one is met

| Requirement | Where it is satisfied |
|---|---|
| Data cleaning and transformation visible in Power BI | Section 2: 14 Applied Steps on `laps_clean` (ns to seconds, types, null/deleted/pit/SC/opening-lap drops, 107% rule, label fix, merges, unpivot). Screenshots `pq_*.png` |
| Sufficiently large dataset | 188,482 laps (32 MB CSV), 172 races, 43 drivers, 32 circuits; 473,302-row sector table; 5,941 pit stops |
| 5-8+ visuals, varied types, including bar, line, pie/donut and map | 14 types over 9 pages: line, area, bar, clustered column, stacked column, **donut** (Overview), **map** (Circuit & Traffic), scatter, matrix, table, cards, gauge, KPI, waterfall |
| Filters, slicers, interactivity | Season, driver, lap-range, compound slicers (synced); cross-filtering; drill-through to "Circuit detail"; tooltip page; what-if slider; bookmarks |
| Relevant to a business problem | Payback analysis: invest 20 s, earn it back per lap, break-even, decision under uncertainty (safety-car risk) |
| Live demo in class | Section 8: 2-minute script, presented from Power BI Desktop |

---

## 1. Import the files

Power BI Desktop is Windows-only. Copy the whole `powerbi` folder to a local drive on the Windows machine first (do not read it from iCloud). Below, `<local>` means wherever you put it.

- [ ] **1.1 Make a parameter for the folder.** Home > Transform data > (Power Query) Home > Manage Parameters > New Parameter.
  Name `RawFolder`, Type Text, Current Value `C:\...\powerbi\raw\` (**keep the trailing backslash**).
- [ ] **1.2 Raw files (the cleaning demo).** Home > Get data > Text/CSV, one file at a time (not the Folder connector). Pick each, click **Transform Data**, then replace the query with the M in section 2 (Advanced Editor). Names to use:

| File in `raw/` | Query name | Load? |
|---|---|---|
| `laps_raw_2018_2025.csv` | `laps_staged` (steps 1-5) then `laps_clean` (steps 6-15) | both load |
| `races_raw.csv` | `dim_race` | load |
| `results_raw.csv` | `results` | load |
| `pit_stops_raw.csv` | `pit_stops` | load |
| (made from `laps_clean`) | `laps_sectors` | load |

- [ ] **1.3 Map data.** Get data > Text/CSV > `<local>\circuits_geo.csv`. Query name `circuits_geo`. Set types: `lat`, `lon`, `swapsPer100Laps` = Decimal number; `overtakeRank` = Whole number; `isHungaroring` = True/False. Then **select `lat` and `lon` > Column tools > Data category > Latitude / Longitude** (do this in the model view after loading).
- [ ] **1.4 Deck-matching tidy CSVs** (already clean; load as they are with Text/CSV, one by one). They rebuild the deck's six pages exactly. Types are in BUILD_GUIDE.md section 0. You need:
  - `race_gap_ham_ver`, `race_laps`, `race_drivers`, `race_pits`, `race_events`
  - `car_structural_pace_2019`, `car_hungary_structural_and_quali`, `decomp_waterfall_lap47`
  - `driver_ratings_2019`, `driver_ghost_hungary`
  - `tyres_stint_pace`, `tyres_envelope`, `tyres_fresh_tyre_delta`
  - `traffic_circuit_difficulty`, `traffic_dirty_air`, `traffic_telemetry_compare`, `traffic_sc_hazard`
  - `strategy_scenarios`, `strategy_free_stop_window`, `strategy_order_lap47`, `strategy_pit_value`
- [ ] **1.5 Theme.** View > Themes > Browse for themes > `twenty-seconds-theme.json`.
- [ ] **1.6 Show row counts.** In Power Query: View > tick **Column profiling based on entire data set**. The bottom-left status bar then shows the true `ROWS` count. You will use this after every step.

---

## 2. Power Query cleaning

### 2.0 Source quirks you will see (real, nothing injected)

From `cleaning_checkpoints.json` notes:

- Durations are **int64 nanoseconds** (e.g. `87403000000` = 87.403 s).
- 753 laps have no `LapTime`; 1,698 are `Deleted`; 646 have no `Stint`; 1,361 no `TyreLife`.
- `LapNumber`, `Stint`, `TyreLife`, `Position` are decimals (`47.0`).
- `TrackStatus` is a text code: 14,912 laps have two or more digits (e.g. `124`); 1,340 are empty. **It must stay Text**, or Power BI turns `124` into a number and `Text.Contains` fails.
- `Compound` has `UNKNOWN` (60), the text `None` (459), the text `nan` (646), and 2018 names `HYPERSOFT/ULTRASOFT/SUPERSOFT` (10,759 laps).
- 6,155 in-laps and 6,069 out-laps; 998 laps with no `LapStartDate`.
- The source labels Hamilton's lap 49 at Hungary 2019 as HARD, tyre age 18, although he had just fitted MEDIUMs (see step 4).
- 2018 Italian GP is missing from the source; 2021 Belgian GP (rain, 60 laps) ends with no clean lap, so `laps_clean` covers 171 of 172 races.

### 2.1 Queries to create first (they feed `laps_clean`)

Create each with Get data > Text/CSV > Transform Data > Home > **Advanced Editor**, select all, paste, Done. Rename the query as shown.

**`dim_race`** (173 rows, one per scheduled race 2018-2025)

```m
let
    Source = Csv.Document(File.Contents(RawFolder & "races_raw.csv"), [Delimiter = ",", Columns = 9, Encoding = 65001, QuoteStyle = QuoteStyle.Csv]),
    #"Promoted Headers" = Table.PromoteHeaders(Source, [PromoteAllScalars = true]),
    #"Changed Type" = Table.TransformColumnTypes(#"Promoted Headers", {{"season", Int64.Type}, {"round", Int64.Type}, {"race", type text}, {"event_name", type text}, {"official_event_name", type text}, {"location", type text}, {"country", type text}, {"date", type date}, {"circuit_id", type text}}, "en-US"),
    #"Added RaceKey" = Table.AddColumn(#"Changed Type", "RaceKey", each Text.From([season]) & "_" & [race], type text)
in
    #"Added RaceKey"
```

You should see **173 rows** (`races_raw.csv` also lists the 2018 Italian GP, which has no laps). `circuit_id` is the physical circuit and links to `circuits_geo[circuit_key]`.

**`results`** (3,438 rows)

```m
let
    Source = Csv.Document(File.Contents(RawFolder & "results_raw.csv"), [Delimiter = ",", Columns = 15, Encoding = 65001, QuoteStyle = QuoteStyle.Csv]),
    #"Promoted Headers" = Table.PromoteHeaders(Source, [PromoteAllScalars = true]),
    #"Changed Type" = Table.TransformColumnTypes(#"Promoted Headers", {{"season", Int64.Type}, {"race", type text}, {"round", Int64.Type}, {"driver", type text}, {"driver_number", type text}, {"full_name", type text}, {"driver_id", type text}, {"team", type text}, {"grid", type number}, {"finish_position", type number}, {"classified_position", type text}, {"status", type text}, {"points", type number}, {"time_ns", Int64.Type}, {"laps", type number}}, "en-US"),
    #"Added RaceKey" = Table.AddColumn(#"Changed Type", "RaceKey", each Text.From([season]) & "_" & [race], type text)
in
    #"Added RaceKey"
```

`grid` and `finish_position` have 3 nulls each (as stored). `time_ns` is the winner's total time but the **gap to the winner** for everyone else (stored that way; do not use it as a race time).

**`pit_stops`** (5,941 rows; 391 have no duration)

```m
let
    Source = Csv.Document(File.Contents(RawFolder & "pit_stops_raw.csv"), [Delimiter = ",", Columns = 8, Encoding = 65001, QuoteStyle = QuoteStyle.Csv]),
    #"Promoted Headers" = Table.PromoteHeaders(Source, [PromoteAllScalars = true]),
    #"Changed Type" = Table.TransformColumnTypes(#"Promoted Headers", {{"season", Int64.Type}, {"round", Int64.Type}, {"race_name", type text}, {"driver_id", type text}, {"stop", Int64.Type}, {"lap", Int64.Type}, {"time_of_day", type time}, {"duration_s", type number}}, "en-US"),
    #"Merged race" = Table.ExpandTableColumn(Table.NestedJoin(#"Changed Type", {"season", "round"}, dim_race, {"season", "round"}, "rc", JoinKind.LeftOuter), "rc", {"race", "circuit_id", "RaceKey"}),
    #"Merged driver" = Table.ExpandTableColumn(Table.NestedJoin(#"Merged race", {"season", "round", "driver_id"}, results, {"season", "round", "driver_id"}, "rs", JoinKind.LeftOuter), "rs", {"driver", "team"})
in
    #"Merged driver"
```

Still **5,941 rows** (21 stops find no driver in results, so `driver` is null for them). Median `duration_s` is 23.564 s (pit-lane time, not the 22.0 s model loss; keep the two apart).

### 2.2 `laps_staged` (steps 1-5, no rows lost): 188,482 rows

Name this query `laps_staged`. It is loaded too, because the safety-car probability needs the laps that `laps_clean` removes.

```m
let
    Source = Csv.Document(File.Contents(RawFolder & "laps_raw_2018_2025.csv"), [Delimiter = ",", Columns = 23, Encoding = 65001, QuoteStyle = QuoteStyle.Csv]),
    #"Promoted Headers" = Table.PromoteHeaders(Source, [PromoteAllScalars = true]),
    #"1 Load raw CSV" = Table.TransformColumnTypes(#"Promoted Headers", {{"season", Int64.Type}, {"race", type text}, {"Driver", type text}, {"DriverNumber", type text}, {"Team", type text}, {"LapNumber", type number}, {"Stint", type number}, {"LapTime", Int64.Type}, {"PitInTime", Int64.Type}, {"PitOutTime", Int64.Type}, {"Sector1Time", Int64.Type}, {"Sector2Time", Int64.Type}, {"Sector3Time", Int64.Type}, {"Compound", type text}, {"TyreLife", type number}, {"FreshTyre", type logical}, {"TrackStatus", type text}, {"Position", type number}, {"Deleted", type logical}, {"DeletedReason", type text}, {"IsAccurate", type logical}, {"FastF1Generated", type logical}, {"LapStartDate", type datetime}}, "en-US"),
    #"2 Durations to seconds" = List.Accumulate(
        {"LapTime", "PitInTime", "PitOutTime", "Sector1Time", "Sector2Time", "Sector3Time"},
        #"1 Load raw CSV",
        (state, col) => Table.AddColumn(state, col & "_s", each Record.Field(_, col) / 1000000000, type nullable number)
    ),
    #"3 Fix data types" = Table.TransformColumns(#"2 Durations to seconds", {
        {"LapNumber", each if _ = null then null else Int64.From(_), Int64.Type},
        {"Stint", each if _ = null then null else Int64.From(_), Int64.Type},
        {"TyreLife", each if _ = null then null else Int64.From(_), Int64.Type},
        {"Position", each if _ = null then null else Int64.From(_), Int64.Type}
    }),
    #"4a Tag HAM Hungary 2019" = Table.AddColumn(#"3 Fix data types", "IsHamHu", each [season] = 2019 and [race] = "hungarian_grand_prix" and [Driver] = "HAM", type logical),
    #"4b Fix compound" = Table.AddColumn(#"4a Tag HAM Hungary 2019", "Compound_fix", each if [IsHamHu] and [LapNumber] = 49 then "MEDIUM" else [Compound], type text),
    #"4c Fix stint" = Table.AddColumn(#"4b Fix compound", "Stint_fix", each if [IsHamHu] and [LapNumber] = 49 then 3 else [Stint], Int64.Type),
    #"4d Fix tyre life" = Table.AddColumn(#"4c Fix stint", "TyreLife_fix", each if [IsHamHu] and [LapNumber] >= 49 then [LapNumber] - 48 else [TyreLife], Int64.Type),
    #"4e Swap in fixed columns" = Table.RenameColumns(
        Table.RemoveColumns(#"4d Fix tyre life", {"Compound", "Stint", "TyreLife", "IsHamHu"}),
        {{"Compound_fix", "Compound"}, {"Stint_fix", "Stint"}, {"TyreLife_fix", "TyreLife"}}
    ),
    #"5a Group by stint" = Table.Group(
        #"4e Swap in fixed columns", {"season", "race", "Driver", "Stint"},
        {{"data", each let m = List.Min([LapNumber]) in Table.AddColumn(_, "StintLap", (r) => r[LapNumber] - m + 1, Int64.Type), type table}}
    ),
    #"5b Derive stint lap" = Table.Combine(#"5a Group by stint"[data]),
    #"5c Flag neutralised laps" = Table.AddColumn(#"5b Derive stint lap", "NeutralisedLap", each
        let t = if [TrackStatus] = null then "" else [TrackStatus]
        in Text.Contains(t, "4") or Text.Contains(t, "5") or Text.Contains(t, "6") or Text.Contains(t, "7"), type logical),
    #"5d Add RaceKey" = Table.AddColumn(#"5c Flag neutralised laps", "RaceKey", each Text.From([season]) & "_" & [race], type text),
    #"5e Set types" = Table.TransformColumnTypes(#"5d Add RaceKey", {{"Stint", Int64.Type}, {"TyreLife", Int64.Type}, {"StintLap", Int64.Type}, {"Compound", type text}})
in
    #"5e Set types"
```

Step by step, with what to check and what to screenshot:

- [ ] **Step 1: Load raw CSV.** You should see **188,482 rows** and 23 columns. `LapTime` shows values like `87403000000`. Screenshot `pq_01_load_and_types.png` (first rows, ns values, row count).
- [ ] **Step 2: Durations to seconds.** Six new `_s` columns (`LapTime_s` ... `Sector3Time_s`). Still **188,482 rows**; `LapTime_s` has 753 nulls. `87403000000` becomes `87.403`.
- [ ] **Step 3: Fix data types.** `LapNumber`, `Stint`, `TyreLife`, `Position` become whole numbers (`47.0` becomes `47`). Still **188,482 rows**. Nulls stay (646 Stint, 1,361 TyreLife).
- [ ] **Step 4: Fix HAM Hungary 2019 lap 49.** Filter on `season=2019`, `race=hungarian_grand_prix`, `Driver=HAM`, lap 49 to see it: before the step it reads HARD, TyreLife 18, Stint 2. After: MEDIUM, TyreLife 1, Stint 3, and laps 50-70 read tyre age 2-22 (22 rows touched, **188,482 rows**). This is the single targeted correction from `src/data/DATA.md` caveat 1. (Stint 3 is added because every other out-lap takes the new stint number, for example lap 32.) Screenshot `pq_02_ham_fix_before_after.png`: two crops, lap 49 before and after.
- [ ] **Step 5: Derive stint lap.** New `StintLap` (1 = out-lap) = `LapNumber` minus the stint's first lap, plus 1. **188,482 rows.** `TyreAgeAtStintStart` is added at step 14. Also adds `NeutralisedLap` (true if `TrackStatus` contains 4, 5, 6 or 7) and `RaceKey`. Screenshot `pq_03_stintlap_column.png`.

FastF1 TrackStatus codes: 1 clear, 2 yellow, 4 safety car, 5 red flag, 6 VSC deployed, 7 VSC ending. Yellow (2) stays in the data.

### 2.3 `laps_clean` (steps 6-15)

Create a new blank query (Home > New Source > Blank Query), name it `laps_clean`, paste:

```m
let
    Source = laps_staged,
    #"6 Drop laps with no LapTime" = Table.SelectRows(Source, each [LapTime] <> null),
    #"7 Drop deleted laps" = Table.SelectRows(#"6 Drop laps with no LapTime", each [Deleted] = false),
    #"8 Drop in and out laps" = Table.SelectRows(#"7 Drop deleted laps", each [PitInTime] = null and [PitOutTime] = null),
    #"9 Drop SC VSC red flag laps" = Table.SelectRows(#"8 Drop in and out laps", each [NeutralisedLap] = false),
    #"10 Drop the opening lap" = Table.SelectRows(#"9 Drop SC VSC red flag laps", each [LapNumber] <> 1),
    #"11a Drop unknown compound" = Table.SelectRows(#"10 Drop the opening lap", each [Compound] <> null and not List.Contains({"UNKNOWN", "TEST_UNKNOWN", "None", "nan", ""}, [Compound])),
    #"11b Add CompoundClean" = Table.AddColumn(#"11a Drop unknown compound", "CompoundClean", each if List.Contains({"HYPERSOFT", "ULTRASOFT", "SUPERSOFT"}, [Compound]) then "SOFT" else [Compound], type text),
    #"12a Race medians" = Table.Group(#"11b Add CompoundClean", {"season", "race"}, {{"RaceMedian_s", each List.Median([LapTime_s]), type number}}),
    #"12b Join medians" = Table.ExpandTableColumn(Table.NestedJoin(#"11b Add CompoundClean", {"season", "race"}, #"12a Race medians", {"season", "race"}, "med", JoinKind.Inner), "med", {"RaceMedian_s"}),
    #"12c 107 percent rule" = Table.SelectRows(#"12b Join medians", each [LapTime_s] <= 1.07 * [RaceMedian_s]),
    #"13a Merge race table" = Table.ExpandTableColumn(Table.NestedJoin(#"12c 107 percent rule", {"season", "race"}, dim_race, {"season", "race"}, "rc", JoinKind.LeftOuter), "rc", {"round", "event_name", "location", "country", "date", "circuit_id"}),
    #"13b Merge results" = Table.ExpandTableColumn(Table.NestedJoin(#"13a Merge race table", {"season", "race", "Driver"}, results, {"season", "race", "driver"}, "rs", JoinKind.LeftOuter), "rs", {"full_name", "grid", "finish_position", "status", "points"}),
    #"14a Add TyreAgeAtStintStart" = Table.AddColumn(#"13b Merge results", "TyreAgeAtStintStart", each if [TyreLife] = null then null else [TyreLife] - [StintLap] + 1, Int64.Type),
    #"14b Add PaceVsMedian_s" = Table.AddColumn(#"14a Add TyreAgeAtStintStart", "PaceVsMedian_s", each [LapTime_s] - [RaceMedian_s], type number),
    #"15 Remove used columns" = Table.RemoveColumns(#"14b Add PaceVsMedian_s", {"LapTime", "PitInTime", "PitOutTime", "Sector1Time", "Sector2Time", "Sector3Time", "PitInTime_s", "PitOutTime_s", "NeutralisedLap"})
in
    #"15 Remove used columns"
```

(Step 14 here is "derived columns". The separate `laps_sectors` table in 2.4 is the unpivot.)

| Step | You should see | What it does | Screenshot |
|---|---|---|---|
| 6 Drop laps with no LapTime | **187,729 rows** (753 removed) | `LapTime` null = timing missing | `pq_04_drop_missing_deleted.png` (covers 6 and 7) |
| 7 Drop deleted laps | **186,031 rows** (1,698 removed) | Race control deleted them (mostly "TRACK LIMITS AT TURN n") | same |
| 8 Drop in and out laps | **174,645 rows** (11,386 removed) | `PitInTime` or `PitOutTime` not null: pit-lane time is not pace | `pq_05_pit_and_neutralised.png` (covers 8 and 9) |
| 9 Drop SC / VSC / red flag | **163,858 rows** (10,787 removed) | `TrackStatus` contains 4, 5, 6 or 7 | same |
| 10 Drop the opening lap | **161,483 rows** (2,375 removed) | Standing start, grid congestion | `pq_06_opening_compound.png` (covers 10 and 11) |
| 11 Drop unknown compound, group 2018 names | **160,742 rows** (741 removed) | Null / UNKNOWN / TEST_UNKNOWN / `None` / `nan` out; `CompoundClean` maps HYPERSOFT/ULTRASOFT/SUPERSOFT to SOFT (9,351 laps, all 2018) | same |
| 12 107% rule | **157,818 rows** (2,924 removed) | Drop laps slower than 107% of that race's median clean lap (median taken over the 160,742 rows, per season+race) | `pq_07_107_rule.png` |
| 13 Merge race and driver tables | **157,818 rows** (unchanged) | Left joins add round, event, country, circuit id, full name, grid, finish. Both keys are unique, so no rows multiply | `pq_08_merge.png` |
| 14 Derived columns | **157,818 rows** | `TyreAgeAtStintStart`, `PaceVsMedian_s` | (in the Applied Steps shot) |
| 15 Remove used columns | **157,818 rows** | Drops the nanosecond columns | `pq_09_applied_steps_laps_clean.png`: the whole Applied Steps pane |

- [ ] **After step 12**, `RaceMedian_s` for Hungary 2019 is a useful talking point; screenshot a few rows.
- [ ] **Check on `laps_clean`**: **157,818 rows**; `CompoundClean` counts (Column distribution > Value distribution): SOFT 36,666, MEDIUM 54,986, HARD 60,762, INTERMEDIATE 5,383, WET 21.
- [ ] Filter HAM, 2019, Hungary, laps 50-70: `TyreLife` = 2 to 22 (lap 49 is gone as an out-lap, but the fix keeps the later laps right).

**Per season (raw / clean)** to check against `by_season`:

| Season | Raw | Clean |
|---|---|---|
| 2018 | 21,410 | 18,444 |
| 2019 | 23,676 | 20,661 |
| 2020 | 18,350 | 14,888 |
| 2021 | 23,756 | 20,103 |
| 2022 | 23,577 | 18,457 |
| 2023 | 24,420 | 20,167 |
| 2024 | 26,604 | 22,859 |
| 2025 | 26,689 | 22,239 |

**How close to the warehouse?** The data warehouse (`off-the-pace`) decomposed 161,040 laps. `laps_clean` has 157,818 (3,222 fewer, 2.0%). We did not tune the rules. The warehouse's own valid-lap rule (timed, not in/out, not deleted, no 4/5/6/7, lap above 1) gives **161,483** here, within 0.28% of 161,040 (the warehouse also needs `IsAccurate` from 2019 and drops a few hand-listed laps). The two extra rules we added for Power BI (unknown compound: 741 laps; 107%: 2,924 laps) take the count lower. Say that on the slide.

### 2.4 `laps_sectors` (long table, step 14 in the checkpoints): 473,302 rows

Blank query, name `laps_sectors`:

```m
let
    Source = laps_clean,
    #"Keep sector columns" = Table.SelectColumns(Source, {"RaceKey", "season", "race", "Driver", "LapNumber", "CompoundClean", "Sector1Time_s", "Sector2Time_s", "Sector3Time_s"}),
    #"Unpivoted" = Table.UnpivotOtherColumns(#"Keep sector columns", {"RaceKey", "season", "race", "Driver", "LapNumber", "CompoundClean"}, "Sector", "Seconds"),
    #"Drop null seconds" = Table.SelectRows(#"Unpivoted", each [Seconds] <> null),
    #"Clean sector names" = Table.TransformColumns(#"Drop null seconds", {{"Sector", each Text.Replace(Text.Replace(_, "Time_s", ""), "Sector", "S"), type text}})
in
    #"Clean sector names"
```

You should see **473,302 rows** (157,818 x 3 minus 152 null sector times) and `Sector` = S1, S2, S3.
- [ ] Screenshot `pq_10_sectors_unpivot.png`.

### 2.5 Finish

- [ ] Right-click `dim_race`, `results`, `pit_stops`: leave **Enable load** on. `RawFolder` is a parameter, so it does not load.
- [ ] Home > **Close & Apply**. Loading 188k + 158k rows takes a minute.
- [ ] If a step errors on a column name, the Applied Step name shows a yellow triangle; compare the column names in the previous step to the code.

---

## 3. Data model (star schema)

- [ ] Create these tables (Modeling > New table):

```DAX
dim_driver =
ADDCOLUMNS(
    DISTINCT(SELECTCOLUMNS(results, "Driver", results[driver])),
    "Name", CALCULATE(MAX(results[full_name]))
)

dim_compound =
DATATABLE(
    "Compound", STRING, "Order", INTEGER, "Colour", STRING,
    {
        {"SOFT", 1, "#FF3B3B"},
        {"MEDIUM", 2, "#FFD23F"},
        {"HARD", 3, "#F1F1EC"},
        {"INTERMEDIATE", 4, "#43B02A"},
        {"WET", 5, "#0067AD"}
    }
)

dim_lap = SELECTCOLUMNS(GENERATESERIES(1, 87, 1), "LapNumber", [Value])
```

87 is the longest lap count in the data. Set `dim_compound[Compound]` Sort by column > `Order`.

- [ ] Model view relationships (all single direction, many to one):

| Many side | One side |
|---|---|
| `laps_clean[RaceKey]`, `laps_staged[RaceKey]`, `laps_sectors[RaceKey]`, `results[RaceKey]`, `pit_stops[RaceKey]` | `dim_race[RaceKey]` |
| `dim_race[circuit_id]` | `circuits_geo[circuit_key]` |
| `laps_clean[Driver]`, `laps_staged[Driver]`, `laps_sectors[Driver]`, `results[driver]` | `dim_driver[Driver]` |
| `laps_clean[CompoundClean]`, `laps_sectors[CompoundClean]` | `dim_compound[Compound]` |
| `laps_clean[LapNumber]`, `laps_staged[LapNumber]`, `laps_sectors[LapNumber]` | `dim_lap[LapNumber]` |

- [ ] The deck-matching tables keep the relationships in **BUILD_GUIDE.md section 0** (`Laps[lap]`, `Drivers[code]`). Create `Laps` and `Drivers` exactly as written there. Leave them unrelated to the big model: slicers on `dim_*` do not filter the deck tables, and the other way round. The Hungary 2019 pages use the deck tables; the all-seasons pages use the big model.
- [ ] Hide key columns (`RaceKey`, etc.) from report view. Screenshot `model_star_schema.png`.

---

## 4. DAX

Create a `_Measures` table (Enter data, one dummy column, hide the column). Create the **BUILD_GUIDE.md section 1 measures first** (`Gap HAM to VER (s)`, `Gap at lap 47`, `Pass threshold`, `Pit loss (measured)`, `Laps left after 47`, `Break-even s/lap`, `Fresh tyre observed`, `Fresh tyre model`, `Model shortfall x`, `Pass lap`, `Winning margin (s)`, `Gap to P3 at lap 47`). Their checks stay: **1.023, 0.143, 38.9, 1.109 vs 0.366, about 0.92 (deck, with VER fade; the flat formula gives 0.84), 67, 17.8**.

### 4.1 Cleaning and KPI measures

```DAX
Raw laps          = COUNTROWS(laps_staged)
Clean laps        = COUNTROWS(laps_clean)
Laps removed      = [Raw laps] - [Clean laps]
Kept %            = DIVIDE([Clean laps], [Raw laps])
Races covered     = DISTINCTCOUNT(laps_clean[RaceKey])
Drivers covered   = DISTINCTCOUNT(laps_clean[Driver])
Avg clean lap (s) = AVERAGE(laps_clean[LapTime_s])
Compound share %  = DIVIDE(COUNTROWS(laps_clean), CALCULATE(COUNTROWS(laps_clean), ALL(laps_clean[CompoundClean])))
Median pit-lane time (s) = MEDIAN(pit_stops[duration_s])
```

With no filters: Raw laps 188,482; Clean laps 157,818; Kept % 83.7%; Races covered 171; Drivers covered 43. Median pit-lane time is 23.564 s.

### 4.2 Gap, payback and break-even (the 20-second investment)

```DAX
Observed fresh-tyre gain (laps_clean) =
VAR ver = CALCULATE(AVERAGE(laps_clean[LapTime_s]),
    REMOVEFILTERS(dim_race), REMOVEFILTERS(dim_driver), REMOVEFILTERS(dim_lap), REMOVEFILTERS(dim_compound),
    laps_clean[RaceKey] = "2019_hungarian_grand_prix", laps_clean[Driver] = "VER",
    laps_clean[LapNumber] >= 50, laps_clean[LapNumber] <= 66)
VAR ham = CALCULATE(AVERAGE(laps_clean[LapTime_s]),
    REMOVEFILTERS(dim_race), REMOVEFILTERS(dim_driver), REMOVEFILTERS(dim_lap), REMOVEFILTERS(dim_compound),
    laps_clean[RaceKey] = "2019_hungarian_grand_prix", laps_clean[Driver] = "HAM",
    laps_clean[LapNumber] >= 50, laps_clean[LapNumber] <= 66)
RETURN ver - ham

Payback laps (observed) = DIVIDE([Pit loss (measured)] + [Gap at lap 47] - [Pass threshold], [Fresh tyre observed])
```

- `Observed fresh-tyre gain (laps_clean)` must show **1.109** (HAM averages 79.214 s, VER 80.323 s over laps 50-66; all 17 laps are in both cars' clean data). This matches `Fresh tyre observed` from the deck data: a good cross-check that your cleaning is right.
- `Payback laps (observed)` = (18.8 + 1.023 - 0.4) / 1.109, about **17.5 laps**, against 23 left. At 0.366 it is about 53 laps, which is more than the race.
- `Break-even s/lap` from BUILD_GUIDE = **0.84** (flat) or about 0.92 (deck). Label the card "about 0.9 s/lap needed".

### 4.3 Safety-car probability (decision under uncertainty)

```DAX
Races with SC/VSC/red flag % =
VAR races = VALUES(laps_staged[RaceKey])
VAR hit = FILTER(races, CALCULATE(COUNTROWS(laps_staged), laps_staged[NeutralisedLap] = TRUE()) > 0)
RETURN DIVIDE(COUNTROWS(hit), COUNTROWS(races))
```

`laps_staged[NeutralisedLap]` must be in the model (it is, from step 5). Checks:
- No slicers: **73.8%** (127 of 172 races had at least one neutralised lap).
- Lap slicer 48-70, all circuits: **24.5%**.
- Same slicer plus circuit = Hungaroring: **2 of 8 races** (25%).
- The deck's 0.42 (`traffic_sc_hazard`) is a hazard-model figure for "at least one SC/VSC in the remaining 23 laps", which is not the same definition. Show both and say why they differ (we count all red-flag laps and the whole field of circuits; the model uses a circuit hazard of 0.024 a lap).

### 4.4 Tyre degradation slope per lap (LINEST)

```DAX
Fuel burn s per lap = 0.039   -- Hungary 2019 value from DATA.md; only valid for Hungary 2019 stints

Tyre slope (s per lap of age) =
VAR t = FILTER(laps_clean, NOT ISBLANK(laps_clean[TyreLife]))
VAR r = LINESTX(t, laps_clean[LapTime_s] + [Fuel burn s per lap] * laps_clean[LapNumber], laps_clean[TyreLife])
RETURN MAXX(r, [Slope1])
```

If your Power BI version has no `LINESTX`, use the classic least-squares version instead:

```DAX
Tyre slope (s per lap of age) =
VAR t = ADDCOLUMNS(FILTER(laps_clean, NOT ISBLANK(laps_clean[TyreLife])),
        "@x", laps_clean[TyreLife], "@y", laps_clean[LapTime_s] + [Fuel burn s per lap] * laps_clean[LapNumber])
VAR n  = COUNTROWS(t)
VAR sx = SUMX(t, [@x])
VAR sy = SUMX(t, [@y])
VAR sxy = SUMX(t, [@x] * [@y])
VAR sxx = SUMX(t, [@x] * [@x])
RETURN DIVIDE(n * sxy - sx * sy, n * sxx - sx * sx)
```

Only read this for **one race, one driver, one stint** (slicers: Season 2019, race Hungary, driver, compound). Checks (2019 Hungary, fuel corrected): **HAM stint 3 MEDIUM +0.104 s per lap** (21 laps), HAM stint 2 HARD +0.029 (15 laps), VER stint 2 HARD +0.004 (40 laps). The deck uses 0.104 for fresh mediums, so it should match.
Warning: pooled over all races the slope is negative (about -0.01 to -0.02 s per lap, because fuel burn-off and mixed stints beat wear). That is a data lesson: say it, do not show it as "tyres get faster".

### 4.5 What-if: fresh-tyre gain (s per lap)

- [ ] Modeling > **New parameter** > Numeric range. Name `Fresh tyre gain`, data type Decimal number, Minimum **0**, Maximum **2.0**, Increment **0.05**, Default **1.10**, tick **Add slicer to this page**. Power BI creates a table `Fresh tyre gain` and the measure `Fresh tyre gain Value`.
- [ ] Create the lap axis and measures:

```DAX
SimLaps = SELECTCOLUMNS(GENERATESERIES(47, 70, 1), "Lap", [Value])

Sim gap HAM to VER (s) =
VAR L = SELECTEDVALUE(SimLaps[Lap])
RETURN
    IF(ISBLANK(L), BLANK(),
        IF(L = 47, [Gap at lap 47],
           [Gap at lap 47] + [Pit loss (measured)] - [Fresh tyre gain Value] * (L - 47)))

Stay-out gap (s) = IF(ISBLANK(SELECTEDVALUE(SimLaps[Lap])), BLANK(), [Gap at lap 47])

Sim pass lap = MINX(FILTER(SimLaps, [Sim gap HAM to VER (s)] <= [Pass threshold]), SimLaps[Lap])

Sim verdict = IF(ISBLANK([Sim pass lap]), "No pass: the stop does not pay back", "Pass on lap " & [Sim pass lap])
```

This is a flat model: pay the 18.8 s stop at lap 48, then gain the slider value every lap to lap 70 (23 laps from lap 47). It is the same arithmetic as `Break-even s/lap`, so the line crosses the 0.4 s pass line exactly at the break-even gain. Checks:
- Slider **0.80**: no pass. **0.85**: pass on lap 70 (the first step above break-even 0.84).
- Slider **1.10**: pass on lap **65** (real race: lap 67; the gain was smaller early and grew as VER's hards aged, which a flat slider cannot show).
- Slider **0.35** (the dbt model's 0.366): no pass, final gap about +11.8 s.

Format all gap measures `0.00`.

---

## 5. Pages and visuals

General: canvas 16:9, theme loaded. Colours: HAM teal `#00D2BE`, VER blue `#3A5BFF`, decision amber `#FFB81C`, model purple `#B55CFF`. **Compound colours only for compounds**: S `#FF3B3B`, M `#FFD23F`, H `#F1F1EC`, I `#43B02A`, W `#0067AD` (set per-category colours on the donut via the `dim_compound[Colour]` field: Format > Slices > Colors > fx > Field value).
Every title says what it shows; every "negative = faster" chart says so in the subtitle.

### Page 1: "Overview" (new; shows the cleaning outcome)
| Visual | Type | Build |
|---|---|---|
| KPI cards x4 | **Card** | `[Raw laps]`, `[Clean laps]`, `[Kept %]`, `[Races covered]` |
| Laps by compound | **Donut** | Legend `dim_compound[Compound]` (sorted), Values `[Clean laps]`. Detail labels: category + percent. Expect HARD 38.5%, MEDIUM 34.8%, SOFT 23.2%, INTERMEDIATE 3.4%, WET 0.0% (21 laps) |
| Raw vs clean laps by season | **Clustered column** | Axis `dim_race[season]`, Values `[Raw laps]`, `[Clean laps]` (matches the by-season table in 2.3) |
| Average clean lap by season | **Line** | Axis `dim_race[season]`, Values `[Avg clean lap (s)]`; subtitle "all circuits mixed, trend only" |
| Slicers | **Slicer** x4 | `dim_race[season]` (dropdown, multi), `dim_driver[Driver]` (dropdown), `dim_lap[LapNumber]` (**Between**, slider), `dim_compound[Compound]` (tiles). Sync them to all pages: View > Sync slicers |

### Page 2: "Season & Car"
Build per BUILD_GUIDE.md ("Constructor structural pace by round" line, "Hungary 2019 constructor pace with 95% CI" bar). Add:
| Visual | Type | Build |
|---|---|---|
| Where the lap-47 time comes from | **Waterfall** | `decomp_waterfall_lap47`: Category `label`, Y `value_s`, filter `order` <= 5 (removes the `lapTime` row, which the waterfall's own **Total** replaces; turn Total on), slicer `driver` (HAM / VER). Sort by `order` |
| Laps by team and season | **Stacked column** | Axis `dim_race[season]`, Legend `laps_clean[Team]` (Top N 6 by `[Clean laps]`), Values `[Clean laps]` |

### Page 3: "Driver vs Car"
Per BUILD_GUIDE.md ("Teammate-relative driver rating, 2019" bar, "Ghost finish" matrix). Add a small **Table** of `results` for the selected season (driver, `team`, `grid`, `finish_position`, `points`).

### Page 4: "Tyres & Degradation"
Per BUILD_GUIDE.md ("Stint pace vs tyre age" scatter). Add:
| Visual | Type | Build |
|---|---|---|
| How long each compound runs | **Stacked column** | Axis `laps_clean[TyreLife]` (bins of 5), Legend `CompoundClean` with compound colours, Values `[Clean laps]` |
| Slope card | **Card** | `[Tyre slope (s per lap of age)]`; page filters Season 2019, race Hungary, driver HAM, `Stint` = 3 (expect 0.104) |
| Observed vs needed | **Gauge** | Value `[Fresh tyre observed]` (1.109), Target `[Break-even s/lap]` (0.84; or use 0.92 to match the deck), Min 0, Max 2 |
| Observed vs model | **KPI** | Indicator `[Fresh tyre observed]`, Target `[Fresh tyre model]` (0.366), trend axis `Laps[lap]` |
| Fresh-tyre delta by lap | **Line** | `tyres_fresh_tyre_delta` per BUILD_GUIDE |

### Page 5: "Circuit & Traffic" (the map page)
| Visual | Type | Build |
|---|---|---|
| **Circuit map** | **Map** (or Azure Map) | Latitude `circuits_geo[lat]`, Longitude `circuits_geo[lon]`, Location/Tooltips `circuit_name`, Size `swapsPer100Laps`, Legend `isHungaroring` (True = amber `#FFB81C`, False = grey `#5C6A78`). Azure Map: Bubble layer, Size = `swapsPer100Laps`, Color > fx rules on `isHungaroring` |
| Overtaking difficulty | **Bar** | Y `circuits_geo[circuit_name]`, X `swapsPer100Laps` ascending, Hungaroring amber (rule on `isHungaroring`). Hungaroring is 3rd hardest of 32 (38.4 swaps per 100 laps) |
| Gap ahead and dirty air | **Line** | `traffic_dirty_air` per BUILD_GUIDE |
| Safety-car risk | **Card** x2 | `[Races with SC/VSC/red flag %]` (with the lap slicer 48-70: 24.5%) and the deck figure 0.42 from `traffic_sc_hazard` |
| Overtaking vs dirty-air tax | **Scatter** | `traffic_circuit_difficulty`: X `swapsPer100Laps`, Y `meanTaxAllLapsS`, Details `circuit_name` |

**If the map visual is blocked** (some university tenants disable it, or it shows "visual disabled"): 
1. File > Options > Security > Map and filled map visuals (tick); or ask your admin.
2. Fallback A, **Shape map**: Options > Preview features > Shape map; load a world map; Location `country`.
3. Fallback B, always works: a **Scatter** with X `lon`, Y `lat`, Size `swapsPer100Laps`, Legend `isHungaroring`, with a world-map image as the page/visual background (Format > General > Properties > Background > Image, set to Fit; turn off the axis titles). Screenshot the real map once (when it works) as `fallback_map.png` too.

**Drill-through** (to page 8): see 5.8. **Tooltip**: set on the map, see 5.9.

### Page 6: "Strategy & Pit Windows" (the payback page, the demo's centrepiece)
| Visual | Type | Build |
|---|---|---|
| Pit window: projected gap | **Line** | `strategy_scenarios` per BUILD_GUIDE |
| **What-if simulator** | **Line** | Axis `SimLaps[Lap]`, Values `[Sim gap HAM to VER (s)]` (teal), `[Stay-out gap (s)]` (grey), `[Pass threshold]` as a constant line at 0.4 (amber). Slicer: the `Fresh tyre gain` slider. Title "Does the stop pay back? Move the slider" |
| Verdict | **Card** | `[Sim verdict]`; also `[Payback laps (observed)]` |
| Gauge | **Gauge** | Value `[Fresh tyre gain Value]`, Target `[Break-even s/lap]` |
| Free-stop window | **Line + table** | `strategy_free_stop_window`, `strategy_order_lap47`, card `[Gap to P3 at lap 47]` (38.9) |
| Model verdict | **Table** | `strategy_pit_value`; HAM stint 2 "early", 15.413 s (a limit of the model, not a mistake) |

### Page 7: "Race Replay & Review"
Per BUILD_GUIDE.md ("Gap HAM to VER by lap" area chart, "Predicted vs actual gap" line). Add a **Table** `race_laps` (HAM and VER only) and an **Area** of `[Median pit-lane time (s)]` by `dim_race[season]` if there is room.

### 5.8 Page 8: "Circuit detail" (drill-through target, new)
- [ ] New page. In Visualizations > Drill through, drag `circuits_geo[circuit_name]` into **Add drill-through fields here**. Keep "Keep all filters" on.
- [ ] Add: card `circuit_name`; cards `swapsPer100Laps` and `overtakeRank`; **Clustered column** `[Clean laps]` by `dim_race[season]`; **Line** `[Avg clean lap (s)]` by `dim_race[season]`; **Donut** by `dim_compound[Compound]`; **Table** of `dim_race` (`season`, `event_name`, `date`).
- [ ] Test: on page 5 right-click a map bubble or a bar > Drill through > Circuit detail. A back button is added automatically.
- Screenshot `page_08_circuit_detail.png` with the Hungaroring selected.

### 5.9 Page 9: "Tooltip: Circuit" (new)
- [ ] New page. Format page > Canvas settings > Type **Tooltip**. Page information > **Allow use as tooltip** on.
- [ ] Add: card `circuit_name`, card `swapsPer100Laps`, a small column chart `[Clean laps]` by `dim_race[season]`.
- [ ] On the map and the overtaking bar: Format > General > Tooltips > Type **Report page** > page `Tooltip: Circuit`.

### 5.10 Interactions and bookmarks
- [ ] Format > Edit interactions: stop the season slicer filtering the `Fresh tyre gain` visuals and the deck tables (they are unrelated anyway).
- [ ] View > **Bookmarks** pane, **Selection** pane. Create these bookmarks (turn off "Data" if you want only the page; keep on to capture slicers):
  1. `1 Overview all`: Overview page, no slicers.
  2. `2 Hungary 2019`: Overview page, season 2019, driver HAM.
  3. `3 Circuit map`: Circuit & Traffic, Hungaroring selected.
  4. `4 Slider low`: Strategy page, slider **0.35**.
  5. `5 Slider real`: Strategy page, slider **1.10**.
- [ ] Add a **button** (Insert > Buttons > Navigator > Page navigator) to each page, and a bookmark navigator on the Strategy page for 4 and 5.

---

## 6. Screenshots for the written report

Create `powerbi/screenshots/` (it is already there with a `.gitkeep`). Save PNGs with these exact names:

| File | What |
|---|---|
| `pq_01_load_and_types.png` | Step 1-3: raw ns values and decimals, 188,482 rows |
| `pq_02_ham_fix_before_after.png` | Step 4: lap 49 before and after |
| `pq_03_stintlap_column.png` | Step 5: `StintLap` |
| `pq_04_drop_missing_deleted.png` | Steps 6-7: 187,729 then 186,031 |
| `pq_05_pit_and_neutralised.png` | Steps 8-9: 174,645 then 163,858 |
| `pq_06_opening_compound.png` | Steps 10-11: 161,483 then 160,742 |
| `pq_07_107_rule.png` | Step 12: 157,818 |
| `pq_08_merge.png` | Step 13: merged columns, 157,818 |
| `pq_09_applied_steps_laps_clean.png` | Whole Applied Steps pane |
| `pq_10_sectors_unpivot.png` | `laps_sectors`: 473,302 |
| `model_star_schema.png` | Model view |
| `dax_measures.png` | `_Measures` table with the measure list |
| `page_01_overview.png` ... `page_07_race_replay.png` | one per page, in order (names: overview, season_car, driver_car, tyres, circuit_traffic, strategy, race_replay) |
| `page_08_circuit_detail.png` | Drill-through, Hungaroring |
| `page_09_tooltip.png` | A map tooltip showing |
| `demo_whatif_slider_low.png`, `demo_whatif_slider_real.png` | Strategy page at 0.35 and 1.10 |
| `fallback_map.png` | Only if the map visual was blocked |

---

## 7. Publish and embed

- Follow **BUILD_GUIDE.md section 3** to publish and put the page URLs into `src/config.ts`.
- **"Publish to web" is often blocked on university accounts.** If it is, do not fight it. Present from **Power BI Desktop live** on your laptop; the deck's **B** key is then only a backup.
- Backup: File > Export > **PDF** (all pages) and keep it with the `.pbix` in the shared drive. Also save the `.pbix` as `twenty-seconds.pbix` next to this guide.

---

## 8. Two-minute live demo script

Open Power BI Desktop on the **Overview** page (bookmark 1). Close other windows.

| Time | Click path | Say |
|---|---|---|
| 0:00 | Overview page. Point at the cards, then the donut | "Power BI cleans and analyses, our models forecast. We started from 188,482 raw FastF1 laps. After 14 cleaning steps, 157,818 remain. Hard tyres are 38.5% of laps, mediums 35%, softs 23%." |
| 0:20 | Slicer: season to 2019 (bookmark 2). The column chart and donut update | "Everything filters together. Here is 2019, the season of our race." |
| 0:35 | Page "Circuit & Traffic" (bookmark 3). Hover the Hungaroring bubble (tooltip). Right-click > Drill through > Circuit detail | "The Hungaroring is the third hardest of 32 circuits to pass on. So you cannot rely on overtaking. That is why the 20-second stop is a gamble." |
| 1:00 | Page "Strategy & Pit Windows", slider at 0.35 (bookmark 4) | "A stop costs about 20 seconds. The tyre model gave a gain of 0.37 s a lap. At that, the line never reaches the pass line. No payback." |
| 1:15 | Drag the slider to 1.10 (bookmark 5). The line crosses the amber line near lap 65. Point at the card "Pass on lap 65" | "Observed, Hamilton was 1.11 s a lap faster. The break-even is about 0.9. So the stop pays back with room to spare. The real pass was lap 67." |
| 1:40 | Slider to 0.80, then 0.85 | "Just under break-even, nothing. Just over, he passes on the last lap. That is the decision under uncertainty." |
| 1:50 | Point at the safety-car card (24.5% for laps 48-70) | "In our data about one race in four had a safety car, VSC or red flag in laps 48 to 70. The model assumes a stop under a safety car costs about half." |
| 2:00 | Stop | "Power BI cleaned and analysed; the model forecast 0.37, the data said 1.11." |

(The "half cost under a safety car" is a model assumption from the deck, not a measured fact. Keep saying "the model assumes".)

---

## 9. Final checklist

- [ ] Row counts match: 188,482 / 187,729 / 186,031 / 174,645 / 163,858 / 161,483 / 160,742 / 157,818 / 473,302 (sectors).
- [ ] Compound counts match: SOFT 36,666, MEDIUM 54,986, HARD 60,762, INTERMEDIATE 5,383, WET 21.
- [ ] Cards: 1.023, 0.143, 38.9, 1.109 vs 0.366, about 0.92 (deck) or 0.84 (flat), 67, 17.8.
- [ ] `Observed fresh-tyre gain (laps_clean)` = 1.109.
- [ ] Visual types present: line, area, bar, clustered column, stacked column, donut, map, scatter, matrix, table, card, gauge, KPI, waterfall.
- [ ] Slicers: season, driver, lap range, compound; synced.
- [ ] Drill-through (Circuit detail) and tooltip page work.
- [ ] What-if slider works; bookmarks 1-5 work; page navigator on every page.
- [ ] Screenshots saved with the names in section 6.
- [ ] `.pbix` saved; PDF export saved; demo rehearsed to under 2 minutes.
- [ ] Tyre colours only used for compounds; "negative = faster" on the right subtitles; HAM was within about 1.1 s on 8 of 15 laps (never "15 laps within a second").

#!/usr/bin/env python
"""Export UNCLEANED FastF1 source data for the Power BI cleaning demo, plus a pandas
reference implementation of the Power Query cleaning (checkpoint row counts).

Usage:
    /Users/justin/github/off-the-pace/.venv/bin/python tools/export_powerbi_raw.py

Reads (read-only): <REPO>/data/bronze (laps, schedule, results, reference/jolpica/pit_stops)
Writes: powerbi/raw/*.csv and powerbi/raw/cleaning_checkpoints.json

Nothing is injected or fabricated. The raw CSVs are the bronze tables as they are:
nanosecond integers, nulls, deleted laps, multi-digit TrackStatus codes, float LapNumber.
The only additions are lookup columns on races_raw (slug, circuit_id) and `round` on results_raw
so the tables can be joined.
"""
import json, os, re, warnings, datetime as dt
warnings.filterwarnings("ignore")
from pathlib import Path
import numpy as np
import pandas as pd
import duckdb

REPO = Path(os.environ.get("OTP_REPO", "/Users/justin/github/off-the-pace"))
ROOT = Path(__file__).resolve().parent.parent
RAW = ROOT / "powerbi" / "raw"
RAW.mkdir(parents=True, exist_ok=True)
BR = REPO / "data" / "bronze"
SEASONS = (2018, 2025)  # 2026 is a holdout
con = duckdb.connect()

LAP_COLS = ["season", "race", "Driver", "DriverNumber", "Team", "LapNumber", "Stint", "LapTime",
            "PitInTime", "PitOutTime", "Sector1Time", "Sector2Time", "Sector3Time", "Compound",
            "TyreLife", "FreshTyre", "TrackStatus", "Position", "Deleted", "DeletedReason",
            "IsAccurate", "FastF1Generated", "LapStartDate"]
INT_NS = ["LapTime", "PitInTime", "PitOutTime", "Sector1Time", "Sector2Time", "Sector3Time"]


def to_csv(df, name):
    p = RAW / name
    df.to_csv(p, index=False, encoding="utf-8")
    print(f"{name}: {len(df):,} rows, {p.stat().st_size/1e6:.1f} MB")
    return p


def nullable_ints(df, cols):
    for c in cols:
        df[c] = df[c].astype("Int64")  # keeps nanoseconds exact, blank for null
    return df


def slugify(s):
    return re.sub(r"[^\w]+", "_", s.lower().strip()).strip("_")


# ------------------------------------------------------------------ 1. laps
# race-level file only: session=Q (qualifying) sits in a sub-folder and is excluded by the glob
laps = con.sql(f"""
    select * from read_parquet('{BR}/laps/season=*/race=*/*_laps.parquet', union_by_name=true)
    where season between {SEASONS[0]} and {SEASONS[1]}
    order by season, race, Driver, LapNumber
""").df()
raw = laps[LAP_COLS].copy()
nullable_ints(raw, INT_NS)
raw["LapStartDate"] = raw["LapStartDate"].dt.strftime("%Y-%m-%d %H:%M:%S.%f")
to_csv(raw, "laps_raw_2018_2025.csv")
SOURCE_ROWS = len(raw)

# ------------------------------------------------------------------ 2. races
sched = con.sql(f"""
    select season, RoundNumber as round, EventName as event_name, OfficialEventName as official_event_name,
           Location as location, Country as country, EventDate as date
    from read_parquet('{BR}/schedule/season=*/*.parquet', union_by_name=true)
    where season between {SEASONS[0]} and {SEASONS[1]} and RoundNumber > 0 order by season, RoundNumber
""").df()
sched.insert(2, "race", sched["event_name"].map(slugify))
r2t = pd.read_parquet(REPO / "app/public/data/dimensions/race_to_track.parquet")
dimc = pd.read_parquet(REPO / "app/public/data/dimensions/dim_circuits.parquet")[["circuit_key", "circuit_id"]]
r2t["season"] = r2t.race_id.str[:4].astype(int)
r2t["round"] = r2t.race_id.str[5:].astype(int)
r2t = r2t.merge(dimc, left_on="track_id", right_on="circuit_key", how="left")[["season", "round", "circuit_id"]]
races = sched.merge(r2t, on=["season", "round"], how="left")
races["date"] = pd.to_datetime(races["date"]).dt.strftime("%Y-%m-%d")
to_csv(races, "races_raw.csv")
missing_slug = set(zip(raw.season, raw.race)) - set(zip(races.season, races.race))
print("lap races without schedule match:", missing_slug)
print("schedule rows without circuit_id:", races.circuit_id.isna().sum())

# ------------------------------------------------------------------ 3. results
res = con.sql(f"""
    select season, race, Abbreviation as driver, DriverNumber as driver_number, FullName as full_name,
           DriverId as driver_id, TeamName as team, GridPosition as grid, Position as finish_position,
           ClassifiedPosition as classified_position, Status as status, Points as points, Time as time_ns, Laps as laps
    from read_parquet('{BR}/results/season=*/race=*/*.parquet', union_by_name=true)
    where season between {SEASONS[0]} and {SEASONS[1]} order by season, race, finish_position
""").df()
res = res.merge(races[["season", "race", "round"]], on=["season", "race"], how="left")
res.insert(2, "round", res.pop("round"))
nullable_ints(res, ["time_ns"])
to_csv(res, "results_raw.csv")

# ------------------------------------------------------------------ 4. pit stops
pit = con.sql(f"""
    select season, round, race_name, driver_id, stop, lap, time_of_day, duration_s
    from read_parquet('{BR}/reference/jolpica/pit_stops/season=*/**/*.parquet', union_by_name=true)
    where season between {SEASONS[0]} and {SEASONS[1]} order by season, round, stop, driver_id
""").df()
to_csv(pit, "pit_stops_raw.csv")

# ================================================================== reference cleaning
# Mirrors the Power Query steps in powerbi/POWERBI_TODO.md line by line.
df = laps[LAP_COLS].copy()
steps, notes = [], []


def step(name, detail):
    steps.append({"n": len(steps) + 1, "name": name, "rows_after": int(len(df)), "detail": detail})


step("Load raw CSV", f"Imported {len(df):,} race laps (2018-2025, {df.race.nunique()} distinct race slugs, "
     f"{df.groupby(['season','race']).ngroups} races).")

# 2. durations ns -> seconds
for c in INT_NS:
    df[c + "_s"] = df[c] / 1e9
step("Durations to seconds", "Divided LapTime, PitInTime, PitOutTime and the three sector times by 1,000,000,000 "
     f"(nanoseconds to seconds); {int(df.LapTime.isna().sum()):,} LapTime values are null.")

# 3. types
n_floatlap = int((df.LapNumber % 1 != 0).sum())
df["LapNumber"] = df["LapNumber"].astype("Int64")
df["Stint"] = df["Stint"].astype("Int64")
df["TyreLife"] = df["TyreLife"].round().astype("Int64")
df["Position"] = df["Position"].round().astype("Int64")
step("Fix data types", f"LapNumber, Stint, TyreLife and Position changed from decimal (e.g. 47.0) to whole numbers; "
     f"nulls kept (Stint {int(df.Stint.isna().sum())}, TyreLife {int(df.TyreLife.isna().sum()):,}).")

# 4. HAM Hungary 2019 lap 49 label
m_ham = (df.season == 2019) & (df.race == "hungarian_grand_prix") & (df.Driver == "HAM")
before = df.loc[m_ham & (df.LapNumber == 49), ["Compound", "TyreLife", "Stint"]].iloc[0].tolist()
df.loc[m_ham & (df.LapNumber == 49), ["Compound", "Stint"]] = ["MEDIUM", 3]
df.loc[m_ham & (df.LapNumber >= 49), "TyreLife"] = df.loc[m_ham & (df.LapNumber >= 49), "LapNumber"] - 48
n_tl_changed = int(m_ham.sum())
step("Fix HAM Hungary 2019 lap-49 label",
     f"Hamilton's out-lap (lap 49) was labelled HARD/age {before[1]}/stint {before[2]}; set to MEDIUM, stint 3, and tyre life "
     f"restarted so laps 49-70 read 1-22 (22 rows touched; 1 compound change).")

# 5. stint lap (derived, before any drops)
grp = df.groupby(["season", "race", "Driver", "Stint"], dropna=False)["LapNumber"]
df["StintLap"] = (df["LapNumber"] - grp.transform("min") + 1).astype("Int64")
step("Derive stint lap", "Added StintLap = LapNumber minus the first lap of that driver's stint, plus 1 "
     "(1 = out-lap). Rows unchanged.")

# 5b. flag neutralised laps (kept in laps_staged so safety-car probability can be measured; dropped in laps_clean)
df["NeutralisedLap"] = df.TrackStatus.fillna("").str.contains("[4567]", regex=True)
n_staged = len(df)
staged = df.copy()

# 6. drop no lap time
n = int(df.LapTime.isna().sum())
df = df[df.LapTime.notna()]
step("Drop laps with no LapTime", f"Removed {n:,} laps where LapTime is null (timing missing).")

# 7. drop deleted
n = int(df.Deleted.sum())
df = df[~df.Deleted]
step("Drop deleted laps", f"Removed {n:,} laps deleted by race control (track limits, mostly) that still had a time.")

# 8. in/out laps
inout = df.PitInTime.notna() | df.PitOutTime.notna()
n = int(inout.sum())
df = df[~inout]
step("Drop in-laps and out-laps", f"Removed {n:,} laps with a PitInTime or PitOutTime (pit-lane time distorts pace).")

# 9. non-green track status
nongreen = df.NeutralisedLap
n = int(nongreen.sum())
df = df[~nongreen]
step("Drop SC / VSC / red-flag laps", f"Removed {n:,} laps whose TrackStatus contains 4 (safety car), 5 (red flag), "
     "6 (VSC deployed) or 7 (VSC ending). Yellow (2) and 1 (clear) stay.")

# 10. opening lap
n = int((df.LapNumber == 1).sum())
df = df[df.LapNumber != 1]
step("Drop the opening lap", f"Removed {n:,} lap-1 rows (standing start, grid congestion).")

# 11. compound
legacy = {"HYPERSOFT": "SOFT", "ULTRASOFT": "SOFT", "SUPERSOFT": "SOFT"}
bad = df.Compound.isna() | df.Compound.isin(["UNKNOWN", "TEST_UNKNOWN", "None", "nan", ""])
n = int(bad.sum())
df = df[~bad].copy()
n_legacy = int(df.Compound.isin(legacy).sum())
df["CompoundClean"] = df.Compound.replace(legacy)
step("Drop unknown compound, group 2018 soft names",
     f"Removed {n:,} laps with a null/UNKNOWN/TEST_UNKNOWN compound; added CompoundClean, mapping "
     f"HYPERSOFT/ULTRASOFT/SUPERSOFT to SOFT ({n_legacy:,} laps, all 2018).")

# 12. 107% rule
df["RaceMedian_s"] = df.groupby(["season", "race"])["LapTime_s"].transform("median")
slow = df.LapTime_s > 1.07 * df.RaceMedian_s
n = int(slow.sum())
before107 = df.copy()
df = df[~slow]
step("107% rule", f"Removed {n:,} laps slower than 107% of that race's median (median of the {len(before107):,} remaining laps, "
     "per race).")

# 13. merge race + results (left joins; must not change rows)
rows_before = len(df)
rk = races[["season", "race", "round", "event_name", "location", "country", "date", "circuit_id"]]
assert not rk.duplicated(["season", "race"]).any()
df = df.merge(rk, on=["season", "race"], how="left")
rs = res[["season", "race", "driver", "full_name", "grid", "finish_position", "status", "points"]]
rs_dups = int(rs.duplicated(["season", "race", "driver"]).sum())
rs = rs.drop_duplicates(["season", "race", "driver"])
df = df.merge(rs, left_on=["season", "race", "Driver"], right_on=["season", "race", "driver"], how="left")
assert len(df) == rows_before, "merge changed row count"
unmatched_results = int(df.full_name.isna().sum())
step("Merge race and driver tables", f"Left-joined races (round, event, country, circuit) and results (full name, grid, finish) "
     f"onto each lap. Rows unchanged; {unmatched_results} laps found no results row.")

df["TyreAgeAtStintStart"] = df.TyreLife - df.StintLap + 1
df["PaceVsMedian_s"] = df.LapTime_s - df.RaceMedian_s
FINAL = len(df)
geo = pd.read_csv(ROOT / "powerbi" / "circuits_geo.csv")
miss_circ = sorted(set(df.circuit_id.dropna()) - set(geo.circuit_key))
assert not miss_circ, miss_circ

# sector long table
sec = df[["season", "race", "Driver", "LapNumber", "Sector1Time_s", "Sector2Time_s", "Sector3Time_s"]].melt(
    id_vars=["season", "race", "Driver", "LapNumber"], var_name="Sector", value_name="Seconds").dropna(subset=["Seconds"])
sec_rows = len(sec)
steps.append({"n": len(steps) + 1, "name": "Unpivot sector times (laps_sectors table)", "rows_after": int(FINAL),
              "detail": f"Separate table: Sector1-3 seconds unpivoted into long form, {sec_rows:,} rows "
                        f"({FINAL*3 - sec_rows:,} null sector times dropped). laps_clean itself stays at {FINAL:,} rows."})

# ------------------------------------------------------------------ summaries
shares = df.CompoundClean.value_counts()
order = ["SOFT", "MEDIUM", "HARD", "INTERMEDIATE", "WET"]
compound_share = [{"compound": c, "laps": int(shares.get(c, 0)), "share": round(float(shares.get(c, 0)) / FINAL, 4)}
                  for c in order]
assert sum(shares.values) == FINAL and set(shares.index) <= set(order), shares

raw_by = raw.groupby("season").size()
cl_by = df.groupby("season").size()
by_season = [{"season": int(s), "raw": int(raw_by[s]), "clean": int(cl_by.get(s, 0))} for s in sorted(raw_by.index)]

# ham check
h = df[(df.season == 2019) & (df.race == "hungarian_grand_prix") & (df.Driver == "HAM") & (df.LapNumber.between(50, 70))]
ham_ok = bool((h.TyreLife == h.LapNumber - 48).all())

# quirks (counted on the raw table)
r = laps
notes += [
    f"Durations are int64 nanoseconds in the source: {int(r.LapTime.notna().sum()):,} LapTime values; divide by 1e9 for seconds.",
    f"LapTime is null on {int(r.LapTime.isna().sum()):,} laps ({r.LapTime.isna().mean():.2%}).",
    f"LapNumber, Stint, TyreLife and Position are floats in the source (e.g. 47.0); {int(r.Stint.isna().sum())} Stint and "
    f"{int(r.TyreLife.isna().sum()):,} TyreLife values are null.",
    f"{int(r.Deleted.sum()):,} laps are flagged Deleted (lap time kept but cancelled by race control).",
    f"TrackStatus is a string of digit codes: {int((r.TrackStatus.str.len()>1).sum()):,} laps have 2+ digits (e.g. '124'), "
    f"{int((r.TrackStatus=='').sum()):,} are an empty string. Only the codes 4/5/6/7 mark SC/red/VSC.",
    f"Compound labels: {int((r.Compound=='UNKNOWN').sum())} UNKNOWN, {int((r.Compound=='None').sum()):,} the text 'None' and {int((r.Compound=='nan').sum()):,} the text 'nan' (no tyre data); "
    f"2018 uses HYPERSOFT/ULTRASOFT/SUPERSOFT ({int(r.Compound.isin(list(legacy)).sum()):,} laps); INTERMEDIATE {int((r.Compound=='INTERMEDIATE').sum()):,} and WET {int((r.Compound=='WET').sum())} laps in the raw table.",
    f"Source has no TEST_UNKNOWN label in 2018-2025; the Power Query step still treats it as unknown for safety.",
    f"{int(r.PitInTime.notna().sum()):,} in-laps and {int(r.PitOutTime.notna().sum()):,} out-laps carry pit timestamps.",
    f"{int(r.LapStartDate.isna().sum())} laps have no LapStartDate; {int((~r.IsAccurate).sum()):,} laps are IsAccurate = False (not used as a filter).",
    f"{int(r.FastF1Generated.sum())} laps are FastF1Generated (interpolated by FastF1).",
    f"Race coverage: {raw.groupby(['season','race']).ngroups} races in 2018-2025 (the 2018 Italian GP is missing from the source).",
    "Known label error fixed in step 4: HAM, 2019 Hungarian GP, lap 49 labelled HARD with tyre life 18 although he had just fitted new MEDIUMs.",
    f"After the fix HAM 2019 Hungary laps 50-70 have TyreLife = LapNumber - 48: {ham_ok}.",
    f"2021 Belgian GP (rain, 60 laps in the source) has no clean lap left, so laps_clean covers {df.groupby(['season','race']).ngroups} of the 172 races.",
    "A pooled tyre-age slope over all races is negative (fuel burn-off and mixed stints outweigh wear); use the slope per race/driver/stint, with fuel correction.",
    f"{rs_dups} duplicate (season, race, driver) rows in results (kept first).",
    f"Merged laps: {unmatched_results} laps with no matching result row.",
]
# pit-stop join check
pj = pit.merge(res[["season", "round", "driver_id"]].drop_duplicates(), on=["season", "round", "driver_id"], how="left", indicator=True)
notes.append(f"pit_stops_raw: {len(pit):,} stops; {int((pj._merge=='left_only').sum())} stops do not match a driver_id in results_raw "
             f"(join on season + round + driver_id). duration_s is stored as a decimal number, with {int((pit.duration_s>60).sum())} stops above 60 s.")
after_core = next(s["rows_after"] for s in steps if s["name"] == "Drop the opening lap")
notes.append(f"Warehouse comparison: laps_clean has {FINAL:,} rows vs the warehouse's 161,040 decomposed laps "
             f"({FINAL-161040:+,}, {(FINAL-161040)/161040:+.2%}). Rules were not tuned. The warehouse's own valid-lap rule "
             f"(timed, not in/out, not deleted, no 4/5/6/7 in TrackStatus, lap > 1) gives {after_core:,} here, within "
             f"{abs(after_core-161040)/161040:.2%} of 161,040 (the warehouse also requires IsAccurate from 2019 and drops a few hand-listed laps). "
             f"The two extra Power BI rules (unknown compound, 107%) then remove {after_core-FINAL:,} more laps, which is why the final count is lower.")

# check values for the Power BI measures
ev = staged.groupby(["season", "race"]).NeutralisedLap.any()
w = staged[staged.LapNumber.between(48, 70)].groupby(["season", "race"]).NeutralisedLap.any()
hu = df[(df.season == 2019) & (df.race == "hungarian_grand_prix") & df.LapNumber.between(50, 66)]
hp = hu.pivot(index="LapNumber", columns="Driver", values="LapTime_s")[["HAM", "VER"]].dropna()
slopes = {}
for c in ["SOFT", "MEDIUM", "HARD"]:
    d = df[(df.CompoundClean == c) & df.TyreLife.notna()]
    slopes[c] = round(float(np.polyfit(d.TyreLife.astype(float), d.PaceVsMedian_s, 1)[0]), 4)
hslope = {}
for drv, stint in [("HAM", 2), ("VER", 2), ("HAM", 3)]:
    d = df[(df.season == 2019) & (df.race == "hungarian_grand_prix") & (df.Driver == drv) & (df.Stint == stint)]
    x = d.TyreLife.astype(float).values
    y_raw = d.LapTime_s.values
    y_fc = (d.LapTime_s + 0.039 * d.LapNumber.astype(float)).values  # 0.039 s/lap fuel burn-off, DATA.md (Hungary 2019)
    hslope[f"{drv}_stint{stint}_{d.CompoundClean.iloc[0]}"] = {
        "laps": int(len(d)), "slope_raw_s_per_lap": round(float(np.polyfit(x, y_raw, 1)[0]), 4),
        "slope_fuel_corrected_s_per_lap": round(float(np.polyfit(x, y_fc, 1)[0]), 4)}
hu_races = races[races.circuit_id == "hungaroring"][["season", "race"]]
hs = staged.merge(hu_races, on=["season", "race"])
hev = hs.groupby(["season", "race"]).NeutralisedLap.any()
hw = hs[hs.LapNumber.between(48, 70)].groupby(["season", "race"]).NeutralisedLap.any()
check_values = {
    "pit_stops_rows": int(len(pit)),
    "pit_stops_null_duration": int(pit.duration_s.isna().sum()),
    "pit_stops_median_duration_s": round(float(pit.duration_s.median()), 3),
    "pit_stops_races_covered": int(pit.groupby(["season", "round"]).ngroups),
    "hungaroring_races_in_data": int(len(hev)),
    "hungaroring_races_with_neutralised_lap": int(hev.sum()),
    "hungaroring_races_with_neutralised_lap_in_laps_48_70": int(hw.sum()),
    "max_lap_number_raw": int(staged.LapNumber.max()),
    "hungary2019_tyre_slope_by_stint": hslope,
    "races_in_laps_staged": int(len(ev)),
    "races_with_neutralised_lap": int(ev.sum()),
    "share_races_with_neutralised_lap": round(float(ev.mean()), 4),
    "share_races_with_neutralised_lap_in_laps_48_70": round(float(w.mean()), 4),
    "laps_staged_rows": int(n_staged),
    "distinct_drivers_clean": int(df.Driver.nunique()),
    "distinct_races_clean": int(df.groupby(["season", "race"]).ngroups),
    "distinct_circuits_clean": int(df.circuit_id.nunique()),
    "hungary2019_laps_50_66_both_cars_clean": int(len(hp)),
    "hungary2019_mean_lap_s_HAM_50_66": round(float(hp.HAM.mean()), 3),
    "hungary2019_mean_lap_s_VER_50_66": round(float(hp.VER.mean()), 3),
    "hungary2019_VER_minus_HAM_s_per_lap_50_66": round(float((hp.VER - hp.HAM).mean()), 3),
    "pooled_slope_PaceVsMedian_s_per_lap_of_tyre_age": slopes,
    "max_lap_number_clean": int(df.LapNumber.max()),
    "median_LapTime_s_clean": round(float(df.LapTime_s.median()), 3),
}

doc = {
    "generated": dt.date.today().isoformat(),
    "source": "FastF1 bronze laps, season=2018-2025 race sessions (off-the-pace data/bronze). 2026 excluded (holdout).",
    "source_rows": int(SOURCE_ROWS),
    "steps": steps,
    "final_rows": int(FINAL),
    "sectors_long_rows": int(sec_rows),
    "laps_staged_rows": int(n_staged),
    "check_values": check_values,
    "compound_share": compound_share,
    "by_season": by_season,
    "notes": notes,
}
(RAW / "cleaning_checkpoints.json").write_text(json.dumps(doc, indent=2, ensure_ascii=False))
print(json.dumps({k: doc[k] for k in ("source_rows", "final_rows", "sectors_long_rows")}))
for s in steps:
    print(s["n"], s["name"], s["rows_after"], "|", s["detail"])
print(compound_share); print(check_values)
for t in notes:
    print("-", t)

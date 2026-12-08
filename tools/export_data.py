#!/usr/bin/env python
"""Export the 2019 Hungarian GP data layer for the presentation deck.

Re-runnable. Usage:
    python3 tools/export_data.py [section ...]
Sections: race track decomp tyres traffic car driver strategy project powerbi  (default: all)

Sources (read-only): <REPO>/app/public/data (parquet marts) and <REPO>/data/bronze (FastF1).
Writes: src/data/*.json and powerbi/*.csv relative to the deck root (parent of tools/).
"""
import json, math, os, sys, glob, re, warnings
warnings.filterwarnings("ignore")
from pathlib import Path
import numpy as np
import pandas as pd
import duckdb

REPO = Path(os.environ.get("OTP_REPO", str(Path(__file__).resolve().parents[2] / "off-the-pace")))
ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "src" / "data"
PBI = ROOT / "powerbi"
OUT.mkdir(parents=True, exist_ok=True)
PBI.mkdir(parents=True, exist_ok=True)
PUB = REPO / "app" / "public" / "data"
BR = REPO / "data" / "bronze"
RACE_ID = "2019_12"
SLUG = "hungarian_grand_prix"
S19 = f"season=2019/race={SLUG}"
con = duckdb.connect()


# ---------------------------------------------------------------- helpers
def mart(rel):
    """Parquet reader expression for a mart, e.g. mart('facts/fct_lap_residuals')."""
    p = PUB / rel
    if p.is_dir():
        return f"read_parquet('{p}/**/*.parquet', hive_partitioning=true, union_by_name=true)"
    return f"read_parquet('{p}.parquet')"


def bronze(ds, name=None, session=None):
    d = BR / ds / S19
    if session:
        d = d / f"session={session}"
    return f"read_parquet('{d}/{name or ds}.parquet')"


def sql(s):
    return con.sql(s).df()


def clean(o, nd=3):
    """Recursively make JSON-safe: numpy->py, NaN/NaT/NA->None, floats rounded."""
    if o is None:
        return None
    if isinstance(o, dict):
        return {str(k): clean(v, nd) for k, v in o.items()}
    if isinstance(o, (list, tuple)):
        return [clean(v, nd) for v in o]
    if isinstance(o, np.ndarray):
        return [clean(v, nd) for v in o.tolist()]
    if isinstance(o, (np.bool_, bool)):
        return bool(o)
    if isinstance(o, (np.integer,)):
        return int(o)
    if isinstance(o, (float, np.floating)):
        if not math.isfinite(o):
            return None
        return round(float(o), nd)
    if isinstance(o, (pd.Timestamp,)):
        return None if pd.isna(o) else o.isoformat()
    if o is pd.NA or o is pd.NaT:
        return None
    if hasattr(o, "isoformat"):
        return o.isoformat()
    return o


def write_json(name, obj):
    p = OUT / name
    p.write_text(json.dumps(clean(obj), separators=(",", ":"), ensure_ascii=False))
    print(f"  wrote {p.relative_to(ROOT)}  {p.stat().st_size/1024:.1f} KB")


def write_csv(name, df):
    p = PBI / name
    df = df.copy()
    for c in df.columns:
        if df[c].dtype.kind == "f":
            df[c] = df[c].round(3)
    df.to_csv(p, index=False)
    print(f"  wrote {p.relative_to(ROOT)}  {p.stat().st_size/1024:.1f} KB  ({len(df)} rows)")


def df_records(df, cols=None, rename=None):
    """DataFrame -> list of dicts with cleaned values."""
    if cols:
        df = df[cols]
    if rename:
        df = df.rename(columns=rename)
    return clean(df.astype(object).where(df.notna(), None).to_dict("records"))


CMP = {"SOFT": "S", "MEDIUM": "M", "HARD": "H", "INTERMEDIATE": "I", "WET": "W"}
T0 = None  # race start in session seconds (lap-1 LapStartTime, identical for all cars)
CACHE = {}


def laps_df():
    """Bronze race laps with corrections. Returns DataFrame, one row per driver-lap."""
    if "laps" in CACHE:
        return CACHE["laps"]
    global T0
    d = sql(f"select * from {bronze('laps', '2019_hungarian_grand_prix_laps')}")
    d["LapNumber"] = d["LapNumber"].astype(int)
    T0 = float(d.loc[d.LapNumber == 1, "LapStartTime"].min()) / 1e9
    d["cum"] = d["Time"] / 1e9 - T0
    d["ltime"] = d["LapTime"] / 1e9
    d["pitIn"] = d["PitInTime"].notna()
    d["pitOut"] = d["PitOutTime"].notna()
    d["comp"] = d["Compound"]
    d["life"] = d["TyreLife"]
    d["stint"] = d["Stint"]
    d["corrected"] = False
    d = d.sort_values(["Driver", "LapNumber"]).reset_index(drop=True)
    n_fix = 0
    for drv, g in d.groupby("Driver"):
        idx = list(g.index)
        for k in range(len(idx) - 1):
            i, j = idx[k], idx[k + 1]
            if d.at[i, "pitOut"] and d.at[i, "LapNumber"] > 1:
                if d.at[i, "comp"] != d.at[j, "comp"] or d.at[i, "stint"] != d.at[j, "stint"]:
                    # FastF1 leaves the OUT lap labelled with the OLD set (HAM lap 49: HARD -> truth MEDIUM)
                    d.at[i, "comp"] = d.at[j, "comp"]
                    d.at[i, "stint"] = d.at[j, "stint"]
                    nl = d.at[j, "life"]
                    d.at[i, "corrected"] = True
                    n_fix += 1
                    if nl == 1:
                        # next lap restarts at 1 => the out lap was not counted: shift whole stint by +1
                        d.at[i, "life"] = 1
                        sel = (d.Driver == drv) & (d.stint == d.at[i, "stint"]) & (d.LapNumber > d.at[i, "LapNumber"])
                        d.loc[sel, "life"] = d.loc[sel, "life"] + 1
                    else:
                        d.at[i, "life"] = nl - 1
    print(f"  bronze laps: {len(d)} rows, T0={T0:.3f}s, out-lap compound corrections: {n_fix}")
    CACHE["laps"] = d
    return d


def results_df():
    if "results" in CACHE:
        return CACHE["results"]
    r = sql(f"select * from {bronze('results')}").sort_values("Position").reset_index(drop=True)
    CACHE["results"] = r
    return r


# ================================================================ 1. race.json
def build_race():
    print("race.json")
    d = laps_df()
    res = results_df()
    wx = sql(f"select * from {bronze('weather')}")
    wx = wx[(wx.session_time_s >= T0) & (wx.session_time_s <= d.Time.max() / 1e9)]
    circ = sql(f"select * from {mart('dimensions/dim_circuits')} where circuit_key='{SLUG}'").iloc[0]
    pit_loss = float(sql(f"select median(pit_lane_loss_s) v from {mart('intermediates/int_pit_strategy_value')} where race_id='{RACE_ID}'").v[0])
    sinfo = sql(f"select * from {bronze('session_info')}").iloc[0]
    first_lap_date = pd.Timestamp(d.loc[d.LapNumber == 1, "LapStartDate"].min())
    gmt = int(sinfo["GmtOffset"]) / 3.6e12
    local_start = first_lap_date + pd.Timedelta(hours=int(round(gmt)))

    # ---- drivers
    win_time = float(res.loc[0, "Time"]) / 1e9
    drivers = []
    for _, r in res.iterrows():
        gap = None
        if r.Position == 1:
            gap = 0.0
        elif pd.notna(r.Time) and r.Status == "Finished":
            gap = float(r.Time) / 1e9
        drivers.append(dict(code=r.Abbreviation, number=int(r.DriverNumber), first=r.FirstName, last=r.LastName,
                            team=r.TeamName, teamColor="#" + str(r.TeamColor), grid=int(r.GridPosition),
                            finish=int(r.Position), status=r.Status, points=float(r.Points), gapToWinnerS=gap))
    codes = [x["code"] for x in drivers]

    # ---- laps (arrays of columns per driver)
    laps = {}
    for c in codes:
        g = d[d.Driver == c].sort_values("LapNumber")
        laps[c] = dict(
            lap=g.LapNumber.tolist(),
            lapTime=g.ltime.tolist(),
            cum=g.cum.tolist(),
            pos=[None if pd.isna(x) else int(x) for x in g.Position],
            compound=[CMP.get(x) for x in g.comp],
            tyreLife=[None if pd.isna(x) else int(x) for x in g.life],
            stint=[None if pd.isna(x) else int(x) for x in g.stint],
            pitIn=g.pitIn.tolist(), pitOut=g.pitOut.tolist(),
            s1=(g.Sector1Time / 1e9).tolist(), s2=(g.Sector2Time / 1e9).tolist(), s3=(g.Sector3Time / 1e9).tolist(),
        )
    cum = d.pivot(index="LapNumber", columns="Driver", values="cum")
    leader_cum = cum.min(axis=1)
    gap_hv = (cum["HAM"] - cum["VER"])

    # ---- stints (corrected)
    stints = []
    for c in codes:
        g = d[d.Driver == c].sort_values("LapNumber")
        for sn, s in g.groupby("stint"):
            first = s.iloc[0]
            stints.append(dict(code=c, stint=int(sn), compound=CMP.get(first.comp), startLap=int(s.LapNumber.min()),
                               endLap=int(s.LapNumber.max()), laps=int(len(s)), fresh=bool(first.life == 1),
                               freshFlagBronze=bool(s.FreshTyre.iloc[-1]), startAge=int(first.life) - 1,
                               compoundCorrected=bool(s.corrected.any())))

    # ---- pits: lane loss = (in-lap + out-lap) - 2 * median(neighbouring clean laps)
    pits = []
    for c in codes:
        g = d[d.Driver == c].sort_values("LapNumber").reset_index(drop=True)
        for i, r in g.iterrows():
            if not r.pitIn:
                continue
            nxt = g.iloc[i + 1] if i + 1 < len(g) else None
            loss = None
            lane = None
            green = False
            if nxt is not None and nxt.pitOut:
                lane = (nxt.PitOutTime - r.PitInTime) / 1e9
                nb = g[(g.LapNumber.between(r.LapNumber - 3, r.LapNumber - 1)) | (g.LapNumber.between(nxt.LapNumber + 1, nxt.LapNumber + 3))]
                nb = nb[(~nb.pitIn) & (~nb.pitOut) & (nb.TrackStatus == "1") & (nb.LapNumber > 1)]
                green = (r.TrackStatus == "1") and (nxt.TrackStatus == "1")
                if len(nb) >= 2:
                    loss = r.ltime + nxt.ltime - 2 * nb.ltime.median()
            pits.append(dict(code=c, lap=int(r.LapNumber), laneLossS=loss, stationaryS=None, laneTimeS=lane,
                             greenFlag=bool(green), **{"from": CMP.get(r.comp), "to": CMP.get(nxt.comp) if nxt is not None else None}))
    gl = [p["laneLossS"] for p in pits if p["laneLossS"] is not None and p["greenFlag"]]
    measured_median = float(np.median(gl)) if gl else None

    # ---- events
    ev = []
    hl = laps["HAM"]
    pit = {(p["code"], p["lap"]): p for p in pits}
    ev.append(dict(lap=25, code="VER", kind="pit", label="VER stops (lap 25): MEDIUM -> HARD; HAM inherits the lead"))
    ev.append(dict(lap=31, code="HAM", kind="pit", label="HAM stops (lap 31): MEDIUM -> HARD; rejoins P2 behind VER"))
    ev.append(dict(lap=48, code="HAM", kind="pit", label="HAM second stop (lap 48): HARD -> fresh MEDIUM; ~19 s behind VER on rejoin"))
    ev.append(dict(lap=67, code="VER", kind="pit", label="VER stops (lap 67): HARD -> SOFT (fastest-lap attempt) after losing the lead"))
    pos_h = cum.index[(d[d.Driver == "HAM"].set_index("LapNumber").Position == 1).reindex(cum.index).fillna(False)].tolist()
    last_take = None
    ph = d[d.Driver == "HAM"].set_index("LapNumber").Position
    for L in range(2, 71):
        if ph.get(L) == 1 and ph.get(L - 1) != 1:
            last_take = L
            ev.append(dict(lap=L, code="HAM", kind="lead", label=f"HAM first at the line on lap {L}" + (" (VER stopped)" if L == 25 else " (on-track pass of VER during lap 67)" if L == 67 else "")))
    for L in range(2, 71):
        if ph.get(L) != 1 and ph.get(L - 1) == 1:
            ev.append(dict(lap=L, code="VER", kind="lead", label=f"VER back in front at the line on lap {L} (HAM in the pits)"))
    close = gap_hv.loc[32:47]
    under1 = [int(L) for L, v in close.items() if 0 < v < 1.0]
    mn = int(close.idxmin())
    ev.append(dict(lap=mn, code="HAM", kind="closest", label=f"Closest gap behind VER while on hards: {close.min():.3f} s at end of lap {mn}"))
    if under1:
        ev.append(dict(lap=under1[0], code="HAM", kind="close", label=f"HAM within 1 s of VER at the line (laps {','.join(map(str, under1))}); never inside 1 s at lap 47 ({gap_hv.loc[47]:.3f} s)"))
    fl = d.loc[d.ltime.idxmin()]
    ev.append(dict(lap=int(fl.LapNumber), code=fl.Driver, kind="fastest", label=f"Fastest lap of the race: {fl.Driver} {fl.ltime:.3f} s (lap {int(fl.LapNumber)}, {fl.Compound})"))
    ev.sort(key=lambda e: (e["lap"], e["code"]))

    # ---- race control (drop blue flags, summarise count)
    rc = sql(f"select * from {bronze('race_control')} where Lap is not null order by index")
    keep = rc[~rc.message.str.contains("BLUE FLAG", na=False)]
    race_control = [dict(lap=int(r.Lap), time=str(r.Time)[11:19], category=r.category, flag=r.Flag, message=r.message)
                    for _, r in keep.iterrows()]
    n_blue = int(rc.message.str.contains("BLUE FLAG", na=False).sum())

    race = dict(
        meta=dict(name="Hungarian Grand Prix 2019", raceId=RACE_ID, date="2019-08-04", circuit=circ.circuit_name,
                  location="Budapest, Hungary", laps=70, lapLengthKm=float(circ.lap_length_km), corners=int(circ.corner_count),
                  scheduledStartLocal="15:10", lightsOutLocal=local_start.strftime("%H:%M:%S"),
                  raceStartSessionS=T0, winnerTotalTimeS=win_time,
                  weather=dict(airMean=float(wx.ambient_temp_c.mean()), trackMean=float(wx.track_temp_c.mean()),
                               trackMax=float(wx.track_temp_c.max()), humidityMean=float(wx.humidity_pct.mean()), rain=bool(wx.rainfall_flag.any())),
                  pitLaneLossS=pit_loss, pitLossMeasuredMedianS=measured_median, blueFlagMessages=n_blue),
        drivers=drivers, laps=laps,
        gapHamVer=gap_hv.tolist(), leaderCum=leader_cum.tolist(), gapLaps=cum.index.tolist(),
        stints=stints, pits=pits, events=ev, raceControl=race_control)
    write_json("race.json", race)
    CACHE["race"] = race
    CACHE["cum"] = cum
    return race


# ================================================================ 2. track.json
PIT_XY = (-7447.0, -1830.0)  # FastF1 placeholder position while a car is in the pit lane


def tel_df():
    if "tel" not in CACHE:
        CACHE["tel"] = sql(f"select driver_id, lap_number, SessionTime/1e9 as t, X, Y, distance_m, speed_kph, throttle_pct, brake, nGear, DRS, RPM from {bronze('telemetry')} order by driver_id, lap_number, SessionTime")
    return CACHE["tel"]


class TrackGeom:
    """Centreline resampled evenly by path length + the raw->normalised transform."""

    def __init__(self, n=500, box=1000.0):
        tel = tel_df()
        g = tel[(tel.driver_id == "VER") & (tel.lap_number == 60)]
        P = g[["X", "Y"]].values
        seg = np.r_[0, np.cumsum(np.hypot(*np.diff(P, axis=0).T))]
        # close the loop
        P = np.vstack([P, P[0]])
        seg = np.r_[seg, seg[-1] + np.hypot(*(P[-1] - P[-2]))]
        self.raw_len_m = float(seg[-1] / 10.0)
        grid = np.linspace(0, seg[-1], n, endpoint=False)
        self.raw = np.c_[np.interp(grid, seg, P[:, 0]), np.interp(grid, seg, P[:, 1])]
        self.n = n
        mk = sql(f"select distinct rotation_deg from {bronze('circuit_markers')}")
        self.rot = float(mk.rotation_deg.iloc[0])  # FastF1 suggested rotation (deg, CCW)
        th = math.radians(self.rot)
        self.c, self.s = math.cos(th), math.sin(th)
        rx, ry = self._rot(self.raw[:, 0], self.raw[:, 1])
        self.minx, self.miny = rx.min(), ry.min()
        w, h = rx.max() - rx.min(), ry.max() - ry.min()
        self.scale = box / max(w, h)
        self.width, self.height = w * self.scale, h * self.scale
        self.line = np.c_[self.tx(self.raw[:, 0], self.raw[:, 1])]  # placeholder, replaced below
        x, y = self.tx(self.raw[:, 0], self.raw[:, 1])
        self.line = np.c_[x, y]

    def _rot(self, X, Y):
        X = np.asarray(X, float)
        Y = np.asarray(Y, float)
        return X * self.c - Y * self.s, -(X * self.s + Y * self.c)  # CCW rotate, then flip y for screen

    def tx(self, X, Y):
        rx, ry = self._rot(X, Y)
        return (rx - self.minx) * self.scale, (ry - self.miny_scr()) * self.scale

    def miny_scr(self):
        if not hasattr(self, "_miny"):
            rx, ry = self._rot(self.raw[:, 0], self.raw[:, 1])
            self._miny = ry.min()
        return self._miny

    def nearest(self, X, Y):
        """index of nearest centreline vertex (raw coords)"""
        q = np.c_[np.asarray(X, float), np.asarray(Y, float)]
        dd = ((q[:, None, :] - self.raw[None, :, :]) ** 2).sum(2)
        return dd.argmin(1), np.sqrt(dd.min(1)) / 10.0


def build_track():
    print("track.json")
    d = laps_df()
    race = CACHE.get("race") or build_race()
    tel = tel_df()
    tg = TrackGeom()
    length_m = float(race["meta"]["lapLengthKm"]) * 1000
    # raw-frame vs screen-frame sanity
    line = tg.line
    dvals = np.arange(tg.n) / tg.n

    # heading of the start/finish straight in screen frame (direction of travel at d=0)
    hv = line[8] - line[0]
    sf_heading = math.degrees(math.atan2(hv[1], hv[0]))

    # ---- corners
    ci = sql(f"select * from {bronze('circuit_info')} order by Distance")
    idx, _ = tg.nearest(ci.X.values, ci.Y.values)
    cx, cy = tg.tx(ci.X.values, ci.Y.values)
    corners = []
    for k, (_, r) in enumerate(ci.iterrows()):
        a = math.radians(float(r.Angle))
        ux, uy = math.cos(a), math.sin(a)  # label direction in raw frame (math axes)
        rux, ruy = tg._rot(ux, uy)
        corners.append(dict(n=int(r.Number), letter=(r.Letter or ""), x=cx[k], y=cy[k], angle=float(r.Angle),
                            lx=float(rux), ly=float(ruy), d=idx[k] / tg.n, distM=float(r.Distance)))

    # ---- DRS zones from DRS>=10 (open) pooled across all cars/laps, per distance bin
    t = tel.copy()
    t["lapmax"] = t.groupby(["driver_id", "lap_number"]).distance_m.transform("max")
    t = t[(t.lapmax > 4000) & (t.lap_number > 1)]
    t["bin"] = np.clip((t.distance_m / t.lapmax * 200).astype(int), 0, 199)
    lapbin = t.groupby(["driver_id", "lap_number", "bin"]).DRS.max().reset_index()
    prof = (lapbin.assign(o=lapbin.DRS >= 10).groupby("bin").o.mean()).reindex(range(200)).fillna(0).values
    thr = 0.05
    zones = []
    inz = False
    for b in range(200):
        if prof[b] > thr and not inz:
            start, inz = b, True
        if (prof[b] <= thr or b == 199) and inz:
            end = b if prof[b] <= thr else 200
            zones.append(dict(fromD=start / 200, toD=end / 200, peakShare=float(prof[start:end].max())))
            inz = False
    # merge zones separated by <=2 bins; wrap-around merge
    merged = []
    for z in zones:
        if merged and z["fromD"] - merged[-1]["toD"] <= 0.011:
            merged[-1]["toD"] = z["toD"]
            merged[-1]["peakShare"] = max(merged[-1]["peakShare"], z["peakShare"])
        else:
            merged.append(z)
    if len(merged) > 1 and merged[0]["fromD"] == 0 and merged[-1]["toD"] == 1.0:
        merged[-1]["toD"] = merged[0]["toD"] + 1.0  # >1 means it wraps past the line
        merged = merged[1:]
    drs = merged

    # ---- pit lane (positions are a frozen placeholder while in the pit lane)
    ent, ext = [], []
    stuck = (np.abs(tel.X - PIT_XY[0]) < 2) & (np.abs(tel.Y - PIT_XY[1]) < 2)
    for (drv, ln), g in tel[stuck].groupby(["driver_id", "lap_number"]):
        gall = tel[(tel.driver_id == drv) & (tel.lap_number == ln)]
        if g.distance_m.min() > 3000:  # in-lap: pit entry = first frozen sample
            ent.append(g.distance_m.min() / length_m)
        elif g.distance_m.max() < 1500:  # out-lap: pit exit = first live sample after the last frozen one
            after = gall[gall.t > g.t.max()]
            if len(after):
                ext.append(after.distance_m.iloc[0] / length_m)
    pit_entry = float(np.median(ent)) if ent else None
    pit_exit = float(np.median(ext)) if ext else None

    track = dict(
        lengthM=length_m, nPoints=tg.n,
        line=dict(x=line[:, 0], y=line[:, 1], d=dvals),
        transform=dict(rotationDeg=tg.rot, mirrorY=True, scale=tg.scale, unitsPerMeter=10, box=1000,
                       width=tg.width, height=tg.height,
                       note="x'=(X*cos(r)-Y*sin(r)-minx)*scale ; y'=(-(X*sin(r)+Y*cos(r))-miny)*scale (screen y down). r=FastF1 circuit rotation."),
        startFinish=dict(x=line[0, 0], y=line[0, 1], headingDeg=sf_heading),
        corners=corners, drs=drs, drsProfile=dict(bins=200, share=prof),
        pitEntryD=pit_entry, pitExitD=pit_exit, pitSamples=dict(entries=len(ent), exits=len(ext)),
        referenceLap=dict(code="VER", lap=60, pathLenM=tg.raw_len_m),
    )

    # ---- replay
    cum = CACHE["cum"]
    lt = d.pivot(index="LapNumber", columns="Driver", values="ltime")
    rep_d = {}
    for c in race["laps"]:
        cc = cum[c].dropna()
        starts = [0.0] + cc.iloc[:-1].tolist()
        rep_d[c] = dict(lapStart=starts, lapTime=lt[c].dropna().tolist())
    t_start = math.floor(float(cum["VER"].loc[43]))
    t_end = math.ceil(float(max(cum["HAM"].loc[70], cum["VER"].loc[70])))
    tgrid = np.arange(t_start, t_end + 1, 1.0)
    hi = dict(t=tgrid)
    for code, num in (("HAM", 44), ("VER", 33)):
        pp = sql(f"select SessionTime/1e9 - {T0} as t, X, Y from read_parquet('{BR}/pos_data/{S19}/driver={num}/pos_data.parquet') order by 1")
        pp = pp.drop_duplicates("t")
        isst = ((pp.X - PIT_XY[0]).abs() < 2) & ((pp.Y - PIT_XY[1]).abs() < 2)
        good = pp[~isst]
        X = np.interp(tgrid, good.t.values, good.X.values)
        Y = np.interp(tgrid, good.t.values, good.Y.values)
        # flag grid seconds inside a stuck (pit-lane) interval; fill along the line from entry to exit
        pit = np.zeros(len(tgrid), bool)
        st = pp[isst].t.values
        if len(st):
            brk = np.where(np.diff(st) > 5)[0]
            starts_i = np.r_[0, brk + 1]
            ends_i = np.r_[brk, len(st) - 1]
            for a, b in zip(starts_i, ends_i):
                t0_, t1_ = st[a], st[b]
                m = (tgrid >= t0_) & (tgrid <= t1_)
                pit |= m
                if m.any() and pit_entry is not None and pit_exit is not None:
                    frac = (tgrid[m] - t0_) / max(t1_ - t0_, 1e-6)
                    dd = (pit_entry + frac * ((pit_exit + 1) - pit_entry)) % 1.0
                    ii = (dd * tg.n).astype(int) % tg.n
                    X[m] = tg.raw[ii, 0]
                    Y[m] = tg.raw[ii, 1]
        nx, ny = tg.tx(X, Y)
        hi[code] = dict(x=nx, y=ny, pit=pit.astype(int))
    track["replay"] = dict(
        lapStartCum=rep_d,
        hiRes=hi,
        note=("Race time t = SessionTime - raceStartSessionS (race.meta). hiRes sampled every 1.0 s for t in [%d,%d]; "
              "x,y in the same normalised frame as line. While a car is in the pit lane FastF1 positions are frozen at a "
              "placeholder; hiRes.<code>.pit=1 marks those seconds and the position is interpolated along the line between pitEntryD and pitExitD." % (t_start, t_end)))
    write_json("track.json", track)
    CACHE["track"] = track
    CACHE["tg"] = tg
    return track


# ================================================================ 3. decomp.json
def lap_res(drivers=None, where=""):
    w = f"race_id='{RACE_ID}'"
    if drivers:
        w += " and driver_id in (%s)" % ",".join(f"'{x}'" for x in drivers)
    return sql(f"select * from {mart('facts/fct_lap_residuals')} where {w} {where} order by driver_id, lap_number")


def build_decomp():
    print("decomp.json")
    allr = lap_res()
    terms = ["fuel_component_s", "compound_component_s", "constructor_component_s", "dirty_air_tax_s"]
    ok = allr[allr.pace_delta_s.notna()].copy()
    ok["resid"] = (ok.pace_delta_s - ok[terms].sum(axis=1) - ok.driver_skill_residual_s).abs()
    ident = dict(
        maxAbsError=float(ok.resid.max()), maxAbsErrorSci="%.2e" % float(ok.resid.max()), nLaps=int(len(ok)), nLapsAll=int(len(allr)), tolerance="1e-4",
        passes=bool(ok.resid.max() <= 1e-4),
        formula="pace_delta_s = fuel_component_s + compound_component_s + constructor_component_s + dirty_air_tax_s + driver_skill_residual_s",
        source="transform/macros/assert_additive_identity.sql, tests/assert_lap_7term_identity.sql (CI gate, tolerance 1e-4 s)",
        note="rubber_component_s, ambient_component_s are track-evolution diagnostics folded into driver_skill_residual_s / unexplained; they are NOT identity terms. total_explained_s (6 terms) differs from the identity sum by up to %.3f s." % float((ok.total_explained_s - ok[terms].sum(axis=1)).abs().max()))
    cols = dict(lap="lap_number", lapTime="lap_time_s", base="base_track_pace_s", paceDelta="pace_delta_s", fuel="fuel_component_s",
                compound="compound_component_s", rubber="rubber_component_s", ambient="ambient_component_s",
                constructor="constructor_component_s", dirtyAir="dirty_air_tax_s", skill="driver_skill_residual_s",
                unexplained="track_unexplained_s", wcLapTime="weight_corrected_lap_time", fuelKg="fuel_mass_kg", ageInStint="age_in_stint")
    drivers = {}
    for c in ["HAM", "VER", "BOT", "GAS"]:
        g = allr[allr.driver_id == c]
        o = {k: g[v].tolist() for k, v in cols.items()}
        o["compoundName"] = [CMP.get(x) for x in g.compound]
        o["position"] = g.position.tolist()
        o["flags"] = dict(sc=g.is_safety_car_lap.tolist(), vsc=g.is_vsc_lap.tolist(), outlier=g.is_major_outlier_lap.tolist(),
                          yellow=g.is_local_yellow_lap.tolist(), mlEligible=g.ml_eligible.tolist())
        drivers[c] = o

    def wf(c, lap):
        r = allr[(allr.driver_id == c) & (allr.lap_number == lap)].iloc[0]
        steps = [("base", "Base track pace", r.base_track_pace_s), ("fuel", "Fuel load", r.fuel_component_s),
                 ("compound", "Tyre compound/wear", r.compound_component_s), ("constructor", "Car (constructor)", r.constructor_component_s),
                 ("dirtyAir", "Dirty air", r.dirty_air_tax_s), ("skill", "Driver skill (closure)", r.driver_skill_residual_s)]
        return dict(code=c, lap=lap, lapTime=r.lap_time_s, base=r.base_track_pace_s, paceDelta=r.pace_delta_s,
                    steps=[dict(key=k, label=l, value=v) for k, l, v in steps],
                    sumCheck=float(r.base_track_pace_s + r.fuel_component_s + r.compound_component_s + r.constructor_component_s + r.dirty_air_tax_s + r.driver_skill_residual_s),
                    compound=CMP.get(r.compound), ageInStint=int(r.age_in_stint), position=int(r.position),
                    rubber=r.rubber_component_s, ambient=r.ambient_component_s, unexplained=r.track_unexplained_s)

    out = dict(identityCheck=ident, drivers=drivers, ham47=wf("HAM", 47), ver47=wf("VER", 47),
               signNote="All components are seconds relative to the base track pace; positive = slower, negative = faster.")
    write_json("decomp.json", out)
    CACHE["decomp"] = out
    return out


# ================================================================ 4. tyres.json
def build_tyres():
    print("tyres.json")
    d = laps_df()
    env = sql(f"select * from {mart('marts/mart_degradation_history_envelope')} where circuit_id='hungaroring' and compound in ('SOFT','MEDIUM','HARD') order by era, compound, lap_in_stint")
    envelope = {}
    for (era, cmpd), g in env.groupby(["era", "compound"]):
        envelope.setdefault(era, {})[CMP[cmpd]] = dict(
            lapInStint=g.lap_in_stint.tolist(), n=g.n_observations.tolist(),
            p10=g.obs_deg_from_fresh_p10_mono_s.tolist(), p50=g.obs_deg_from_fresh_p50_mono_s.tolist(), p90=g.obs_deg_from_fresh_p90_mono_s.tolist(),
            paceP50=g.obs_fuel_removed_pace_p50_s.tolist(), refGreenPace=g.ref_green_pace_s.tolist(),
            dirtyAirDegMult=float(g.dirty_air_deg_mult.iloc[0]) if g.dirty_air_deg_mult.notna().any() else None)
    cp = sql(f"select * from {mart('dimensions/dim_compounds_season')} where circuit_key='{SLUG}' and season=2019 order by compound_code")
    comp_params = [dict(compound=CMP[r.compound_code], gripPeak=r.compound_grip_peak, wearGradientSPerLap=r.compound_wear_gradient,
                        tempLowC=r.compound_optimal_temp_low, tempHighC=r.compound_optimal_temp_high,
                        cliffOnsetLaps=r.compound_cliff_onset_laps, cliffSeverityS=r.compound_cliff_severity,
                        fitSource=r.fit_source, onsetSource=r.onset_source, gradientSource=r.gradient_source, severitySource=r.severity_source,
                        notes=r.notes) for r in cp.itertuples()]

    lr = lap_res(["HAM", "VER"])
    lr["lapkey"] = lr.driver_id + "_" + lr.lap_number.astype(str)
    dd = d.set_index(["Driver", "LapNumber"])
    stint_pace = {}
    for c in ["HAM", "VER"]:
        g = lr[lr.driver_id == c]
        out = []
        for sid, s in g.groupby("stint_id"):
            out.append(dict(stint=int(sid.split("_")[-1]), compound=CMP.get(s.compound.iloc[0]),
                            lap=s.lap_number.tolist(), age=[int(dd.loc[(c, L), "life"]) for L in s.lap_number],
                            ageMart=s.age_in_stint.tolist(), pace=s.weight_corrected_lap_time.tolist(), lapTime=s.lap_time_s.tolist(),
                            clean=(s.ml_eligible & ~s.is_major_outlier_lap).tolist()))
        stint_pace[c] = out

    # ---- ML predictions
    pr = sql(f"select * from {mart('ml/mart_degradation_predictions')} where race_year=2019 and lap_id like '2019_2019_12_%'")
    j = lr.merge(pr, on="lap_id", how="inner", suffixes=("", "_p"))
    j = j[(j.lap_number >= 26)]
    predictions = {}
    for c in ["HAM", "VER"]:
        g = j[j.driver_id == c].sort_values("lap_number")
        predictions[c] = dict(
            lap=g.lap_number.tolist(), age=[int(dd.loc[(c, L), "life"]) for L in g.lap_number], compound=[CMP.get(x) for x in g.compound],
            remLifeP10=g.predicted_remaining_stint_life_p10_laps.tolist(), remLifeP50=g.predicted_remaining_stint_life_laps.tolist(),
            remLifeP90=g.predicted_remaining_stint_life_p90_laps.tolist(),
            pNone=g.prob_none_in_stint.tolist(), p0to2=g.prob_0_to_2.tolist(), p3to5=g.prob_3_to_5.tolist(), p6plus=g.prob_6_plus.tolist(),
            cliffClass=g.predicted_cliff_class.tolist(),
            jump=g.predicted_degradation_jump_s.tolist(), jumpP10=g.predicted_degradation_jump_p10_s.tolist(), jumpP90=g.predicted_degradation_jump_p90_s.tolist(),
            inEnvelope=g.is_in_envelope.tolist(), isHoldout=g.is_holdout.tolist())
    at47 = {}
    for c in ["HAM", "VER"]:
        r = j[(j.driver_id == c) & (j.lap_number == 47)]
        if len(r):
            r = r.iloc[0]
            at47[c] = dict(lap=47, compound=CMP.get(r.compound), ageBronze=int(dd.loc[(c, 47), "life"]), ageInStintMart=int(r.age_in_stint),
                           remLifeP10=r.predicted_remaining_stint_life_p10_laps, remLifeP50=r.predicted_remaining_stint_life_laps,
                           remLifeP90=r.predicted_remaining_stint_life_p90_laps, pNone=r.prob_none_in_stint, p0to2=r.prob_0_to_2,
                           p3to5=r.prob_3_to_5, p6plus=r.prob_6_plus, cliffClass=r.predicted_cliff_class,
                           jump=r.predicted_degradation_jump_s, jumpP10=r.predicted_degradation_jump_p10_s, jumpP90=r.predicted_degradation_jump_p90_s,
                           modelModelVersion=r.model_version)
    model_ver = pr.model_version.dropna().unique().tolist()

    # ---- fresh tyre delta over laps 49-70 (HAM on fresh MEDIUM vs VER on old HARD)
    ham = lr[lr.driver_id == "HAM"].set_index("lap_number")
    ver = lr[lr.driver_id == "VER"].set_index("lap_number")
    laps_rng = [L for L in range(49, 71)]
    bl = d.pivot(index="LapNumber", columns="Driver", values="ltime")
    pitlap = {c: set(d[(d.Driver == c) & (d.pitIn | d.pitOut)].LapNumber) for c in ("HAM", "VER")}

    # (a1) model components: compound_component_s (+wear) difference
    a1 = []
    for L in laps_rng:
        if L in ham.index and L in ver.index:
            a1.append(dict(lap=L, ham=ham.loc[L, "compound_component_s"], ver=ver.loc[L, "compound_component_s"],
                           delta=ver.loc[L, "compound_component_s"] - ham.loc[L, "compound_component_s"]))
    # (a2) envelope: pace on MEDIUM at HAM's tyre age vs HARD at VER's age (fuel-removed pace, p50, pre2022 era)
    e = envelope.get("pre2022", {})
    def env_get(cn, a, key):
        v = e.get(cn)
        if not v or a not in v["lapInStint"]:
            return None
        return v[key][v["lapInStint"].index(a)]
    a2 = []
    for L in laps_rng:
        ha = int(dd.loc[("HAM", L), "life"]) if ("HAM", L) in dd.index else None
        va = int(dd.loc[("VER", L), "life"]) if ("VER", L) in dd.index else None
        dm, dh = (env_get("M", ha, "p50") if ha else None), (env_get("H", va, "p50") if va else None)
        a2.append(dict(lap=L, hamAge=ha, verAge=va, medDeg=dm, hardDeg=dh, delta=(dh - dm) if (dm is not None and dh is not None) else None))
    # (b) observed
    obs = []
    for L in range(50, 67):
        ok = (L in ham.index and L in ver.index and bool(ham.loc[L, "ml_eligible"]) and bool(ver.loc[L, "ml_eligible"])
              and not ham.loc[L, "is_major_outlier_lap"] and not ver.loc[L, "is_major_outlier_lap"] and L not in pitlap["HAM"] and L not in pitlap["VER"])
        obs.append(dict(lap=L, ham=bl.loc[L, "HAM"], ver=bl.loc[L, "VER"], delta=bl.loc[L, "VER"] - bl.loc[L, "HAM"], included=bool(ok)))
    inc = [o for o in obs if o["included"]]
    dl = np.array([o["delta"] for o in inc]); ll = np.array([o["lap"] for o in inc])
    slope = float(np.polyfit(ll, dl, 1)[0]) if len(inc) > 2 else None
    fit_at = {str(L): float(np.polyval(np.polyfit(ll, dl, 1), L)) for L in (50, 60, 66)} if len(inc) > 2 else {}
    def mean_ok(lst, key):
        v = [x[key] for x in lst if x.get(key) is not None]
        return float(np.mean(v)) if v else None
    fresh = dict(
        sign="positive = HAM (fresh MEDIUM) faster than VER (old HARD), seconds per lap",
        modelComponents=dict(desc="mean over laps 50-66 of VER.compound_component_s - HAM.compound_component_s (fct_lap_residuals); includes compound pace offset + wear + cliff terms of the dbt tyre model", perLap=a1,
                             mean50to66=mean_ok([x for x in a1 if 50 <= x["lap"] <= 66], "delta")),
        envelope=dict(desc="WEAR-ONLY view. Hungaroring pre2022 history envelope p50 deg-from-fresh (mono) of HARD at VER tyre age minus MEDIUM at HAM tyre age (mart_degradation_history_envelope.obs_deg_from_fresh_p50_mono_s). Excludes the MEDIUM-vs-HARD compound pace offset (the envelope is relative to each compound own fresh lap), so it is not a full pace delta; ages beyond the observed range are null.", perLap=a2,
                      mean50to66=mean_ok([x for x in a2 if 50 <= x["lap"] <= 66], "delta")),
        observed=dict(desc="VER lapTime - HAM lapTime, laps 50-66, excluding pit laps and laps where either car is flagged ml_eligible=false or a major outlier (traffic/mistakes)",
                      perLap=obs, nIncluded=len(inc), mean50to66=float(dl.mean()) if len(inc) else None, median50to66=float(np.median(dl)) if len(inc) else None,
                      slopePerLap=slope, linearFit=fit_at,
                      meanAllLaps50to66=float(np.mean([o["delta"] for o in obs]))),
        recommendedSliderRange=None)
    m_obs, m_mod = fresh["observed"]["mean50to66"], fresh["modelComponents"]["mean50to66"]
    fresh["recommendedSliderRange"] = dict(lo=0.0, hi=max(x for x in [m_obs, m_mod, 0.0] if x is not None) * 1.5 if m_obs is not None else 2.0,
                                          default=m_obs, note="slider default = observed mean delta; hi = 1.5 x max(model, observed)")

    out = dict(envelope=envelope, envelopeNote="era keys: pre2022 / post2022. p10/p50/p90 = deg from fresh in seconds, monotone-smoothed (_mono_s). paceP50 = fuel-removed pace (s) at that tyre age. n = observations.",
               compoundParams=comp_params, stintPace=stint_pace,
               stintPaceNote="pace = weight_corrected_lap_time = lap_time_s - fuel_component_s (fuel-corrected). Laps 1 and in/out laps are absent in fct_lap_residuals. age = corrected bronze tyre life (out lap = 1); ageMart = dbt age_in_stint.",
               predictions=predictions, predictionsAt47=at47, predictionModelVersion=model_ver, freshTyreDelta=fresh)
    write_json("tyres.json", out)
    CACHE["tyres"] = out
    return out


# ================================================================ 5. traffic.json
def air_state(drivers):
    ids = ",".join(f"'{x}'" for x in drivers)
    return sql(f"""
      select a.driver_id, a.lap_number, a.dirty_air_share_lap::double as share, a.min_gap_s, a.s2_gap_median_s, a.time_in_dirty_air_s,
             a.air_state_dominant, a.tow_benefit_lap_s::double as tow, a.s2_drs_active,
             r.dirty_air_tax_s, r.cumulative_dirty_air_tax_race_s
      from {mart('intermediates/int_lap_air_state')} a
      left join {mart('facts/fct_lap_residuals')} r on r.lap_id = a.lap_id
      where a.race_id='{RACE_ID}' and a.driver_id in ({ids}) order by 1,2""")


def trace(code, lap, tg, ngrid=400):
    """Telemetry for one lap resampled on an even grid of centreline fraction d (0..1)."""
    tel = tel_df()
    g = tel[(tel.driver_id == code) & (tel.lap_number == lap)].sort_values("t")
    idx, _ = tg.nearest(g.X.values, g.Y.values)
    idx = idx.astype(float)
    n = len(idx)
    early = np.arange(n) < n * 0.08
    idx[early & (idx > tg.n * 0.8)] -= tg.n
    idx = np.maximum.accumulate(idx)
    dpos = idx / tg.n
    grid = np.linspace(0, 1, ngrid, endpoint=False)
    def f(col):
        return np.interp(grid, dpos, g[col].values.astype(float))
    t0 = g.t.min()
    return dict(speed=f("speed_kph"), throttle=f("throttle_pct"), brake=f("brake"), gear=f("nGear"), drs=f("DRS"), rpm=f("RPM"),
                t=np.interp(grid, dpos, g.t.values - t0)), grid


def corner_cmp(laps_a, a="HAM", b="VER"):
    cm = sql(f"select driver_id, lap_number, corner_name, braking_point_m, v_min_kph, throttle_point_m from {mart('intermediates/int_corner_metrics')} where race_id='{RACE_ID}' and driver_id in ('{a}','{b}')")
    cm = cm[cm.lap_number.isin(laps_a)]
    pa = cm.pivot_table(index=["lap_number", "corner_name"], columns="driver_id", values=["braking_point_m", "v_min_kph", "throttle_point_m"])
    out = []
    for cn, g in pa.groupby(level="corner_name"):
        row = dict(corner=cn.replace("Turn_", ""))
        for m, nm in (("v_min_kph", "vMinDeltaKph"), ("braking_point_m", "brakePointDeltaM"), ("throttle_point_m", "throttlePointDeltaM")):
            dlt = (g[(m, a)] - g[(m, b)]).dropna()
            row[nm] = float(dlt.mean()) if len(dlt) else None
            row["n_" + nm] = int(len(dlt))
        out.append(row)
    key = lambda r: (int(re.sub(r"\D", "", r["corner"])), r["corner"])
    return sorted(out, key=key)


def overtaking_by_circuit():
    """On-track position swaps per race (all seasons) from bronze laps, excluding lap 1, pit laps and SC/VSC laps."""
    files = sorted(glob.glob(str(BR / "laps" / "season=*" / "race=*" / "*_laps.parquet")))
    r2t = sql(f"select race_id, track_id from {mart('dimensions/race_to_track')}").set_index("race_id").track_id.to_dict()
    rows = []
    for f in files:
        try:
            d = sql(f"select Driver, LapNumber, Position, PitInTime is not null as pin, PitOutTime is not null as pout, TrackStatus, race_id from read_parquet('{f}')")
        except Exception as ex:  # noqa
            continue
        if d.empty:
            continue
        rid = d.race_id.iloc[0]
        d["LapNumber"] = d.LapNumber.astype(int)
        P = d.pivot(index="LapNumber", columns="Driver", values="Position")
        pit = d.assign(p=d.pin | d.pout).pivot(index="LapNumber", columns="Driver", values="p").reindex_like(P).fillna(False).astype(bool)
        neu = d.groupby("LapNumber").TrackStatus.apply(lambda s: any(any(ch in "4567" for ch in str(x)) for x in s))
        laps = P.index.tolist()
        swaps = 0
        n_valid = 0
        for L in laps:
            if L <= 2 or (L - 1) not in P.index:
                continue
            if neu.get(L, False) or neu.get(L - 1, False):
                continue
            a, b = P.loc[L - 1].values, P.loc[L].values
            bad = (pit.loc[L].values | pit.loc[L - 1].values) | np.isnan(a) | np.isnan(b)
            ok = ~bad
            if ok.sum() < 2:
                continue
            a, b = a[ok], b[ok]
            # pairs whose order flipped
            da = np.sign(a[:, None] - a[None, :])
            db = np.sign(b[:, None] - b[None, :])
            swaps += int(((da * db) < 0).sum() // 2)
            n_valid += 1
        rows.append(dict(race_id=rid, circuit_key=r2t.get(rid), swaps=swaps, validLaps=n_valid, nLaps=len(laps)))
    return pd.DataFrame(rows)


def build_traffic():
    print("traffic.json")
    d = laps_df()
    tg = CACHE.get("tg") or TrackGeom()
    air = air_state(["HAM", "VER"])
    hd = {}
    for c in ["HAM", "VER"]:
        g = air[air.driver_id == c].set_index("lap_number").reindex(range(1, 71))
        hd[c] = dict(lap=list(range(1, 71)), gapAhead=g.min_gap_s.tolist(), gapAheadS2Median=g.s2_gap_median_s.tolist(),
                     timeInDirtyAirS=g.time_in_dirty_air_s.tolist(), dirtyAirShare=g.share.tolist(), dirtyAirTax=g.dirty_air_tax_s.tolist(),
                     cumulativeDirtyAirTax=g.cumulative_dirty_air_tax_race_s.tolist(), airState=g.air_state_dominant.tolist(),
                     towBenefitS=g.tow.tolist(), drsActiveS2=[None if pd.isna(x) else bool(x) for x in g.s2_drs_active])
    h = air[(air.driver_id == "HAM") & air.lap_number.between(32, 47)]
    tax = h.dirty_air_tax_s.fillna(0)
    summary = dict(
        window="laps 32-47 (HAM stuck behind VER on hards)", totalTaxS=float(tax.sum()), meanPerLapS=float(tax.mean()), lapsWithTax=int((tax > 0).sum()),
        lapsInWindow=int(len(h)), taxPerDirtyLapS=float(tax[tax > 0].mean()) if (tax > 0).any() else None,
        cumulativeTaxAtLap47=float(air[(air.driver_id == "HAM") & (air.lap_number == 47)].cumulative_dirty_air_tax_race_s.iloc[0]),
        timeInDirtyAirS=float(h.time_in_dirty_air_s.sum()), meanGapAheadS=float(h.min_gap_s.mean()), minGapAheadS=float(h.min_gap_s.min()),
        lapOfMinGap=int(h.loc[h.min_gap_s.idxmin(), "lap_number"]),
        note="dirty_air_tax_s = flat theta 0.331 s x (lag-1 dirty-air share of the previous lap) per mart_build_provenance.dirty_air_method (flat_theta_0.331_lag1_share_unvalidated): a modelled, not measured, penalty. Laps 31, 32, 48, 49 have no tax value (pit laps); treated as 0 in the sum.")

    # ---- circuit difficulty (all circuits 2018-2025)
    lr = sql(f"""select r.race_id, r.race_year, r.ml_eligible, r.dirty_air_tax_s, t.dirty_air_tax_s as measured, a.dirty_air_share_lap::double as share
                 from {mart('facts/fct_lap_residuals')} r
                 left join {mart('intermediates/int_dirty_air_tax_component')} t on t.lap_id = r.lap_id
                 left join {mart('intermediates/int_lap_air_state')} a on a.lap_id = r.lap_id
                 where r.ml_eligible""")
    dcs = sql(f"select circuit_key, circuit_id, circuit_name from {mart('dimensions/dim_circuits')}")
    r2t = sql(f"select race_id, track_id as circuit_key from {mart('dimensions/race_to_track')}").merge(dcs, on="circuit_key")
    lr = lr.merge(r2t, on="race_id")
    meas = lr[lr.measured.notna()]
    agg = meas.groupby("circuit_id").agg(measuredLaps=("measured", "size"), meanTaxAllLapsS=("dirty_air_tax_s", "mean"),
                                         trafficLapShare=("dirty_air_tax_s", lambda x: float((x > 0).mean())),
                                         raceCount=("race_id", "nunique")).reset_index()
    tr = meas[meas.dirty_air_tax_s > 0].groupby("circuit_id").dirty_air_tax_s.mean().rename("meanTaxInTrafficS").reset_index()
    agg = agg.merge(tr, on="circuit_id", how="left")
    ot = overtaking_by_circuit().merge(dcs[["circuit_key", "circuit_id"]], on="circuit_key", how="left")
    ota = ot[ot.validLaps > 0].groupby("circuit_id").agg(swapsPerRace=("swaps", "mean"), races=("race_id", "nunique"), totalSwaps=("swaps", "sum"), validLaps=("validLaps", "sum")).reset_index()
    ota["swapsPer100Laps"] = ota.totalSwaps / ota.validLaps * 100
    names = dcs.drop_duplicates("circuit_id").set_index("circuit_id").circuit_name
    cd = agg.merge(ota, on="circuit_id", how="outer")
    cd["circuit_name"] = cd.circuit_id.map(names).fillna(cd.circuit_id)
    cd["circuit_key"] = cd.circuit_id
    cd = cd[cd.swapsPer100Laps.notna()].copy()
    cd["overtakeRank"] = cd.swapsPer100Laps.rank(ascending=True, method="min").astype(int)  # 1 = hardest to overtake
    cd["trafficRank"] = cd.meanTaxAllLapsS.rank(ascending=False, method="min").astype(int)  # 1 = most dirty-air tax per lap
    cd = cd.sort_values("swapsPer100Laps")
    circuit_difficulty = dict(
        metric="Venues (circuit_id; event-name variants merged) 2018-2025. swapsPer100Laps = on-track pairwise position swaps per 100 racing laps (lap 1 and the lap-1->2 transition, pit in/out laps of either car, and SC/VSC laps excluded); overtakeRank 1 = fewest passes = hardest to overtake. meanTaxAllLapsS = mean dirty_air_tax_s per measured lap (=0.331 s x share of laps spent in dirty air; theta is a flat constant so meanTaxInTrafficS is 0.331 everywhere); trafficRank 1 = highest.",
        hungaroring=dict(rank=int(cd.loc[cd.circuit_id == "hungaroring", "overtakeRank"].iloc[0]), of=int(len(cd)),
                         trafficRank=int(cd.loc[cd.circuit_id == "hungaroring", "trafficRank"].iloc[0])),
        circuits=df_records(cd, ["circuit_key", "circuit_name", "raceCount", "races", "swapsPerRace", "swapsPer100Laps", "validLaps", "overtakeRank", "meanTaxInTrafficS", "meanTaxAllLapsS", "trafficLapShare", "trafficRank"]))
    for c in circuit_difficulty["circuits"]:
        c["isHungaroring"] = c["circuit_key"] == "hungaroring"
    CACHE["circuitDifficulty"] = cd

    # ---- telemetry comparisons
    ml = air[(air.driver_id == "HAM") & air.lap_number.between(33, 47)]
    lapA = int(ml.loc[ml.min_gap_s.idxmin(), "lap_number"])
    lapB = 62
    comp = {}
    for key, L, desc in (("followingHards", lapA, "HAM closest behind VER on hards (min gap-ahead of laps 33-47)"),
                         ("freshMediumVsOldHard", lapB, "HAM on fresh MEDIUM (age %d) vs VER on old HARD (age %d)" % (int(d[(d.Driver == "HAM") & (d.LapNumber == lapB)].life.iloc[0]), int(d[(d.Driver == "VER") & (d.LapNumber == lapB)].life.iloc[0])))):
        th, grid = trace("HAM", L, tg)
        tv, _ = trace("VER", L, tg)
        lt = d.pivot(index="LapNumber", columns="Driver", values="ltime")
        cmpn = corner_cmp([L] if key == "followingHards" else [L])
        comp[key] = dict(lap=L, desc=desc, lapTime=dict(HAM=lt.loc[L, "HAM"], VER=lt.loc[L, "VER"]),
                         d=grid, HAM=th, VER=tv, cornerDeltas=cmpn)
    comp["cornerDeltaWindows"] = dict(
        following=dict(desc="mean HAM-VER per corner over laps 33-47 (HAM on hards, behind VER)", rows=corner_cmp(list(range(33, 48)))),
        fresh=dict(desc="mean HAM-VER per corner over laps 50-66 (HAM fresh mediums vs VER old hards)", rows=corner_cmp(list(range(50, 67)))))
    comp["note"] = ("Traces are resampled to 400 points on the centreline fraction d (0..1, S/F=0, same d as track.json) by projecting X/Y onto the track line; speed km/h, throttle %, brake 0..1, gear, DRS code (>=10 open), rpm, t = seconds since lap start. "
                    "cornerDeltas: HAM minus VER from int_corner_metrics (v_min_kph: negative = HAM slower mid-corner; brake/throttle point in metres along the lap: positive = later). fct_telemetry_deltas has teammate pairs only (BOT-HAM, GAS-VER), so no HAM-VER rows exist there.")

    # ---- SC hazard
    hz = sql(f"select * from {mart('intermediates/int_sc_hazard_history')} where circuit_slug='{SLUG}' order by season")
    sc = dict(
        rows=df_records(hz, ["season", "season_races_n", "prior_seasons_n", "prior_races_n", "prior_sc_onsets", "prior_vsc_onsets", "prior_any_onsets", "prior_racing_laps",
                              "sc_hazard_per_lap", "vsc_hazard_per_lap", "any_hazard_per_lap", "sc_hazard_per_lap_shrunk", "vsc_hazard_per_lap_shrunk", "any_hazard_per_lap_shrunk"]))
    h19 = hz[hz.season == 2019].iloc[0]
    sc["season2019"] = dict(anyHazardShrunk=float(h19.any_hazard_per_lap_shrunk), scHazardShrunk=float(h19.sc_hazard_per_lap_shrunk), vscHazardShrunk=float(h19.vsc_hazard_per_lap_shrunk),
                           anyHazardRaw=h19.any_hazard_per_lap, priorRacingLaps=float(h19.prior_racing_laps), priorAnyOnsets=float(h19.prior_any_onsets))
    sc["pAtLeastOneLast23"] = 1 - (1 - float(h19.any_hazard_per_lap_shrunk)) ** 23
    sc["pAtLeastOneLast23Sc"] = 1 - (1 - float(h19.sc_hazard_per_lap_shrunk)) ** 23
    sc["perLap"] = dict(lap=list(range(48, 71)), hazard=[float(h19.any_hazard_per_lap_shrunk)] * 23,
                        pAtLeastOneFromLap=[1 - (1 - float(h19.any_hazard_per_lap_shrunk)) ** (71 - L) for L in range(48, 71)])
    sc["note"] = "int_sc_hazard_history is per circuit x season (a prior from EARLIER seasons only), constant across laps; P(>=1 SC/VSC in the final 23 laps) = 1-(1-h)^23 using any_hazard_per_lap_shrunk. Actual 2019 race: no SC/VSC (race_caution_timeline)."
    cau = sql(f"select count(*) n, sum(is_safety_car_lap::int) sc, sum(is_vsc_lap::int) vsc from {mart('marts/race_caution_timeline')} where race_id='{RACE_ID}'").iloc[0]
    sc["actualRace"] = dict(laps=int(cau.n), scLaps=int(cau.sc), vscLaps=int(cau.vsc))

    out = dict(hamDirtyAir=hd, summary=summary, circuitDifficulty=circuit_difficulty, teleCompare=comp, scHazard=sc)
    write_json("traffic.json", out)
    CACHE["traffic"] = out
    return out


# ================================================================ 6. car.json
def build_car():
    print("car.json")
    sched = sql(f"select RoundNumber, EventName, Location from read_parquet('{BR}/schedule/season=2019/schedule.parquet')")
    names = {int(r.RoundNumber): r.EventName for r in sched.itertuples()}
    sp = sql(f"select * from {mart('intermediates/int_constructor_structural_pace')} where race_year=2019 order by race_id, constructor_pace")  if False else \
        sql(f"select * from {mart('intermediates/int_constructor_structural_pace')} where race_year=2019")
    sp["round"] = sp.race_id.str.split("_").str[1].astype(int)
    sp["raceName"] = sp["round"].map(names).str.replace(" Grand Prix", "", regex=False)
    sp = sp.sort_values(["round", "constructor_structural_pace_s"])
    def rec(df):
        return [dict(raceId=r.race_id, round=int(r.round), raceName=r.raceName, team=r.constructor_id, paceS=r.constructor_structural_pace_s,
                     se=r.constructor_structural_pace_se_s, ciLow=r.constructor_structural_pace_ci_low_s, ciHigh=r.constructor_structural_pace_ci_high_s,
                     nObs=int(r.panel_observations_n)) for r in df.itertuples()]
    pace2019 = rec(sp)
    hung_sp = sp[sp.race_id == RACE_ID]
    inter = sql(f"select constructor_id, circuit_constructor_interaction_s, interaction_obs_n, interaction_se_s from {mart('intermediates/int_circuit_x_constructor_interaction')} where race_id='{RACE_ID}'")
    q = sql(f"select * from {mart('intermediates/int_constructor_structural_pace_qualifying')} where race_id='{RACE_ID}' order by constructor_structural_pace_s")
    ssn = sql(f"""select race_year as season, constructor_id as team, avg(constructor_structural_pace_s) as meanPaceS, count(*) as races
                  from {mart('intermediates/int_constructor_structural_pace')}
                  where constructor_id in ('Mercedes','Red Bull Racing','Ferrari','McLaren') group by 1,2 order by 2,1""")
    colors = sql(f"""select TeamName, TeamColor, count(*) n from read_parquet('{BR}/results/season=2019/race=*/results.parquet') group by 1,2 order by 3 desc""")
    tc = {}
    for r in colors.itertuples():
        tc.setdefault(r.TeamName, "#" + r.TeamColor)
    hung = dict(
        structural=[dict(team=r.constructor_id, paceS=r.constructor_structural_pace_s, se=r.constructor_structural_pace_se_s, ciLow=r.constructor_structural_pace_ci_low_s,
                         ciHigh=r.constructor_structural_pace_ci_high_s, nObs=int(r.panel_observations_n), rank=i + 1) for i, r in enumerate(hung_sp.itertuples())],
        interaction=df_records(inter, ["constructor_id", "circuit_constructor_interaction_s", "interaction_obs_n", "interaction_se_s"], {"constructor_id": "team", "circuit_constructor_interaction_s": "interactionS", "interaction_obs_n": "nObs", "interaction_se_s": "seS"}))
    mer = hung_sp[hung_sp.constructor_id == "Mercedes"].iloc[0]
    rbr = hung_sp[hung_sp.constructor_id == "Red Bull Racing"].iloc[0]
    hung["mercedesVsRedBull"] = dict(mercedesS=mer.constructor_structural_pace_s, redBullS=rbr.constructor_structural_pace_s,
                                    mercedesAdvantageS=rbr.constructor_structural_pace_s - mer.constructor_structural_pace_s,
                                    note="negative paceS = faster; advantage = RBR - Mercedes (positive = Mercedes faster per lap)")
    out = dict(pace2019=pace2019,
               paceNote="constructor_structural_pace_s: seconds per lap relative to the race field (zero-sum across teams per race); NEGATIVE = FASTER car. Source int_constructor_structural_pace (race-centred median pace delta of clean laps, panel of teammate pairs). se/ci are 95% intervals.",
               hungary=hung, seasons=df_records(ssn, ["season", "team", "meanPaceS", "races"]),
               teamColors=tc, quali=df_records(q, ["constructor_id", "constructor_structural_pace_s", "constructor_structural_pace_se_s", "constructor_structural_pace_ci_low_s", "constructor_structural_pace_ci_high_s", "panel_observations_n"],
                                               {"constructor_id": "team", "constructor_structural_pace_s": "paceS", "constructor_structural_pace_se_s": "se", "constructor_structural_pace_ci_low_s": "ciLow", "constructor_structural_pace_ci_high_s": "ciHigh", "panel_observations_n": "nObs"}))
    write_json("car.json", out)
    CACHE["car"] = out
    return out


# ================================================================ 7. driver.json
def build_driver():
    print("driver.json")
    rs = sql(f"select * from {mart('marts/mart_driver_season_summary')} where race_year=2019 order by rating_s")
    ratings = df_records(rs, ["driver_id", "constructor_id", "rating_s", "ci_low", "ci_high", "rating_se_s", "teammate_id", "teammate_gap_s", "teammate_gap_rank", "n_drivers",
                              "teammate_gap_percentile", "constructor_rank", "n_races", "rating_confidence", "total_clean_laps_n", "mean_fuel_component_s", "mean_compound_component_s",
                              "mean_constructor_component_s", "mean_dirty_air_tax_s", "rank_separated_from_next"],
                         {"driver_id": "code", "constructor_id": "team", "rating_s": "ratingS", "ci_low": "ciLow", "ci_high": "ciHigh", "rating_se_s": "seS", "teammate_id": "teammate",
                          "teammate_gap_s": "teammateGapS", "teammate_gap_rank": "gapRank", "n_drivers": "nDrivers", "teammate_gap_percentile": "gapPercentile", "constructor_rank": "constructorRank",
                          "n_races": "nRaces", "rating_confidence": "confidence", "total_clean_laps_n": "cleanLaps", "mean_fuel_component_s": "meanFuelS", "mean_compound_component_s": "meanCompoundS",
                          "mean_constructor_component_s": "meanConstructorS", "mean_dirty_air_tax_s": "meanDirtyAirS", "rank_separated_from_next": "rankSeparated"})
    rr = sql(f"select * from {mart('marts/mart_race_driver_summary')} where race_id='{RACE_ID}' order by rating_s")
    hungary = df_records(rr, ["driver_id", "constructor_id", "rating_s", "ci_low", "ci_high", "teammate_id", "teammate_gap_s", "positions_gained", "avg_lap_time_s", "laps_completed", "n_clean_laps",
                              "mean_fuel_component_s", "mean_compound_component_s", "mean_constructor_component_s", "mean_dirty_air_tax_s", "constructor_rank", "rating_trust_label", "has_dnf"],
                         {"driver_id": "code", "constructor_id": "team", "rating_s": "ratingS", "ci_low": "ciLow", "ci_high": "ciHigh", "teammate_id": "teammate", "teammate_gap_s": "teammateGapS",
                          "positions_gained": "positionsGained", "avg_lap_time_s": "avgLapS", "laps_completed": "laps", "n_clean_laps": "cleanLaps", "mean_fuel_component_s": "meanFuelS",
                          "mean_compound_component_s": "meanCompoundS", "mean_constructor_component_s": "meanConstructorS", "mean_dirty_air_tax_s": "meanDirtyAirS", "constructor_rank": "constructorRank",
                          "rating_trust_label": "trust", "has_dnf": "dnf"})
    cs = sql(f"select * from {mart('marts/mart_corner_skill_driver')} where race_year=2019 and driver_id in ('HAM','VER','BOT','GAS','LEC','VET') order by corner_skill_index")
    corner = df_records(cs, ["driver_id", "constructor_id", "braking_skill_s", "mid_corner_skill_s", "exit_skill_s", "braking_skill_se_s", "mid_corner_skill_se_s", "exit_skill_se_s",
                             "braking_skill_z", "mid_corner_skill_z", "exit_skill_z", "corner_skill_index", "mapped_corners"],
                        {"driver_id": "code", "constructor_id": "team", "braking_skill_s": "brakingS", "mid_corner_skill_s": "midS", "exit_skill_s": "exitS", "braking_skill_se_s": "brakingSe",
                         "mid_corner_skill_se_s": "midSe", "exit_skill_se_s": "exitSe", "braking_skill_z": "brakingZ", "mid_corner_skill_z": "midZ", "exit_skill_z": "exitZ", "corner_skill_index": "index", "mapped_corners": "mappedCorners"})
    af = sql(f"select * from {mart('intermediates/int_driver_circuit_affinity')} where driver_id in ('HAM','VER')")
    aff = {}
    for c in ("HAM", "VER"):
        g = af[af.driver_id == c]
        h = g[g.circuit_id == "hungaroring"]
        top = g[g.n_obs >= 3].sort_values("shrunk_affinity_s").head(3)  # require >=3 observations
        cols = ["circuit_id", "circuit_name", "n_obs", "seasons_observed_n", "raw_affinity_s", "shrunk_affinity_s", "affinity_vs_driver_mean_s", "shrunk_affinity_ci_low_s", "shrunk_affinity_ci_high_s", "affinity_confidence"]
        ren = {"circuit_id": "circuitId", "circuit_name": "circuit", "n_obs": "nObs", "seasons_observed_n": "seasons", "raw_affinity_s": "rawS", "shrunk_affinity_s": "shrunkS",
               "affinity_vs_driver_mean_s": "vsOwnMeanS", "shrunk_affinity_ci_low_s": "ciLow", "shrunk_affinity_ci_high_s": "ciHigh", "affinity_confidence": "confidence"}
        aff[c] = dict(globalMeanS=float(g.global_driver_mean_s.iloc[0]),
                      hungaroring=df_records(h, cols, ren)[0] if len(h) else None,
                      top3Circuits=df_records(top, cols, ren), nCircuits=int(len(g)),
                      hungaroringRankOfN=int((g.shrunk_affinity_s < h.shrunk_affinity_s.iloc[0]).sum() + 1) if len(h) else None)
    nr = sql(f"select * from {mart('ml/driver_network_rating')} order by era, rank")
    network = df_records(nr[nr["rank"] <= 15], ["driver_id", "rating", "rank", "era", "n_races", "sufficient_sample"], {"driver_id": "code", "n_races": "nRaces", "sufficient_sample": "sufficient"})
    network_hv = df_records(nr[nr.driver_id.isin(["HAM", "VER"])], ["driver_id", "rating", "rank", "era", "n_races", "sufficient_sample"], {"driver_id": "code", "n_races": "nRaces", "sufficient_sample": "sufficient"})
    iso = sql(f"select * from {mart('facts/fct_driver_isolation_race')} where race_id='{RACE_ID}' and driver_id in ('HAM','VER','BOT','GAS')")
    isolation = df_records(iso, ["driver_id", "constructor_id", "era", "car_iso_s", "car_term_source", "n_laps", "n_pure_laps", "pure_skill_gain_s", "pure_skill_se_s", "pure_skill_shrunk_gain_s",
                                 "pure_skill_confidence_pct", "pure_skill_trust_label", "relative_pace_gain_s", "relative_pace_shrunk_gain_s", "relative_pace_se_s", "relative_pace_confidence_pct",
                                 "relative_pace_trust_label", "pace_isolated_gain_s", "tyre_offset_vs_field_s", "dirty_air_lap_share"],
                            {"driver_id": "code", "constructor_id": "team", "car_iso_s": "carIsoS", "car_term_source": "carSource", "n_laps": "nLaps", "n_pure_laps": "nPureLaps",
                             "pure_skill_gain_s": "pureSkillGainS", "pure_skill_se_s": "pureSkillSe", "pure_skill_shrunk_gain_s": "pureSkillShrunkS", "pure_skill_confidence_pct": "pureConfidencePct",
                             "pure_skill_trust_label": "pureTrust", "relative_pace_gain_s": "relPaceGainS", "relative_pace_shrunk_gain_s": "relPaceShrunkS", "relative_pace_se_s": "relPaceSe",
                             "relative_pace_confidence_pct": "relConfidencePct", "relative_pace_trust_label": "relTrust", "pace_isolated_gain_s": "paceIsolatedGainS",
                             "tyre_offset_vs_field_s": "tyreOffsetS", "dirty_air_lap_share": "dirtyAirShare"})
    gh = sql(f"select * from {mart('facts/fct_ghost_race_finish')} where race_id='{RACE_ID}' and ego_driver_id in ('HAM','VER') order by ego_driver_id, is_self_scenario desc, predicted_mean_lap_s")
    ghost = df_records(gh, ["ego_driver_id", "host_constructor_id", "is_self_scenario", "predicted_finish_position", "actual_finish_position", "delta_vs_actual_position", "predicted_mean_lap_s", "actual_mean_lap_s",
                            "predicted_total_race_time_s", "actual_total_race_time_s", "laps_counted", "race_distance_laps", "p_beats_next", "finish_pos_se", "avg_recombination_confidence"],
                       {"ego_driver_id": "ego", "host_constructor_id": "host", "is_self_scenario": "isSelf", "predicted_finish_position": "predPos", "actual_finish_position": "actualPos",
                        "delta_vs_actual_position": "deltaPos", "predicted_mean_lap_s": "predMeanLapS", "actual_mean_lap_s": "actualMeanLapS", "predicted_total_race_time_s": "predTotalS",
                        "actual_total_race_time_s": "actualTotalS", "laps_counted": "lapsCounted", "race_distance_laps": "raceLaps", "p_beats_next": "pBeatsNext", "finish_pos_se": "posSe",
                        "avg_recombination_confidence": "confidence"})
    out = dict(ratings2019=ratings,
               ratingsNote="ratingS (mart_driver_season_summary.rating_s = era_adjusted_rating): shrunk teammate-relative pace gap in seconds per lap, NEGATIVE = FASTER than own teammate(s). It is NOT a field-wide speed ranking (a driver in a slow car vs a weak teammate can be negative) and teammateGapS == ratingS. gapRank 1 = furthest ahead of teammate. ciLow/ciHigh = 95% interval; adjacent ranks overlap.",
               hungaryRace=hungary, hungaryNote="mart_race_driver_summary, same sign convention (negative = faster than teammate) but single-race and unshrunk (wider). meanFuel/Compound/Constructor/DirtyAir = mean lap components (s, positive = slower) over ml_eligible laps. positionsGained = grid - finish.",
               cornerSkill=corner, cornerNote="mart_corner_skill_driver 2019: seconds per corner phase vs the same-car (leave-one-out) benchmark, NEGATIVE = FASTER/better; *Z are z-scores vs the 2019 field (negative = better); index = sum of the three z (negative = better). Teammates mirror each other by construction.",
               affinity=aff, affinityNote="int_driver_circuit_affinity: shrunkS = driver's shrunk mean gap to his teammate at that circuit (seconds/lap, NEGATIVE = faster than teammate); globalMeanS = same over all circuits (the prior). vsOwnMeanS = shrunkS - globalMeanS (negative = better than own norm). top3Circuits = three most negative shrunkS among circuits with >=3 observations.",
               network=network, networkHamVer=network_hv, networkNote="ml/driver_network_rating (Massey chain of all teammate pairs, sum of ratings = 0). POSITIVE = FASTER (opposite sign to ratingS). era: all_time (2018-2024 pooled), pre2022, post2022. Top 15 ranks per era listed; sufficient=false means <5 races.",
               isolation=isolation, isolationNote="fct_driver_isolation_race: every *_gain_s is seconds per lap, POSITIVE = FASTER/better (opposite sign to ratingS). carIsoS is the car term (negative = faster car). pure_skill trust label 'suppress' = model says do not publish as a rating (confidence 0 %); relative pace labels solid/thin.",
               ghost=ghost, ghostNote="fct_ghost_race_finish for ego driver placed in every host car (isSelf = actual car). predMeanLapS in the host car; predTotalS only counts lapsCounted (63) laps so is not a race time. deltaPos = predPos - actualPos (positive = model predicts a worse finish than actual).")
    write_json("driver.json", out)
    CACHE["driver"] = out
    return out


# ================================================================ 8. strategy.json
def ols(x, y):
    x, y = np.asarray(x, float), np.asarray(y, float)
    b, a = np.polyfit(x, y, 1)
    return float(a), float(b)


def build_strategy():
    print("strategy.json")
    d = laps_df()
    race = CACHE.get("race") or build_race()
    cum = CACHE["cum"]
    pit_loss = race["meta"]["pitLaneLossS"]
    team = {x["code"]: x["team"] for x in race["drivers"]}
    row47 = d[d.LapNumber == 47].set_index("Driver")
    lead = cum.loc[47].min()
    order = []
    prev = None
    for c in row47.sort_values("Position").index:
        r = row47.loc[c]
        order.append(dict(pos=int(r.Position), code=c, team=team[c], cum=cum.loc[47, c], gapToLeaderS=cum.loc[47, c] - lead,
                          gapToHamS=cum.loc[47, c] - cum.loc[47, "HAM"], intervalAheadS=None if prev is None else cum.loc[47, c] - prev,
                          compound=CMP.get(r.comp), tyreLife=int(r.life), pitIn=bool(r.pitIn)))
        prev = cum.loc[47, c]
    ham_cum = cum.loc[47, "HAM"]
    p3 = row47.sort_values("Position").index[2]
    gap_p3 = cum.loc[47, p3] - ham_cum
    measured_ham = [p for p in race["pits"] if p["code"] == "HAM" and p["lap"] == 48][0]["laneLossS"]
    # actual change in the HAM-VER gap across the stop (laps 47 -> 49), net of pace difference on a normal lap
    actual_stop_cost = float(CACHE["cum"]["HAM"].loc[49] - CACHE["cum"]["VER"].loc[49] - (cum.loc[47, "HAM"] - cum.loc[47, "VER"]))
    def rejoin(loss):
        t = ham_cum + loss
        return int(1 + (cum.loc[47] < t).sum() - (1 if cum.loc[47, "HAM"] < t else 0))
    # free-stop buffer through the race: HAM gap to the car in P3 at each lap (actual)
    free = []
    for L in range(40, 71):
        order_l = d[d.LapNumber == L].sort_values("Position")
        if len(order_l) < 3:
            continue
        h = order_l[order_l.Driver == "HAM"]
        p3c = order_l.iloc[2].Driver if order_l.iloc[0].Driver == "HAM" or order_l.iloc[1].Driver == "HAM" else None
        # car directly behind HAM
        hp = int(h.Position.iloc[0])
        behind = order_l[order_l.Position == hp + 1]
        if len(behind):
            free.append(dict(lap=L, behind=behind.Driver.iloc[0], gapToCarBehindS=cum.loc[L, behind.Driver.iloc[0]] - cum.loc[L, "HAM"], bufferVsModelLossS=cum.loc[L, behind.Driver.iloc[0]] - cum.loc[L, "HAM"] - pit_loss))
    at47 = dict(
        lap=47, lapsRemaining=70 - 47, order=order,
        hamVer=dict(gapS=cum.loc[47, "HAM"] - cum.loc[47, "VER"], hamCompound="H", hamTyreLife=int(row47.loc["HAM", "life"]), verCompound="H", verTyreLife=int(row47.loc["VER", "life"])),
        pitLossModelS=pit_loss, pitLossHamMeasuredS=measured_ham, pitLossHamActualGapChangeS=actual_stop_cost,
        hamToP3=dict(code=p3, gapS=gap_p3, bufferVsModelLossS=gap_p3 - pit_loss, bufferVsMeasuredLossS=gap_p3 - measured_ham, freeStop=bool(gap_p3 > pit_loss),
                     rejoinPositionIfPitModelLoss=rejoin(pit_loss), rejoinPositionIfPitMeasured=rejoin(measured_ham)),
        gapsBehind={c: cum.loc[47, c] - ham_cum for c in ("LEC", "VET", "BOT", "SAI", "GAS")},
        freeStopWindow=free,
        note="gap values are race-time differences at the end of lap 47 from lap Time stamps (positive = behind HAM). A stop is 'free' when HAM still rejoins P2: gapToP3 > pit loss. On lap 47 HAM has %.1f s over LEC vs a %.1f s modelled stop." % (gap_p3, pit_loss))

    pv = sql(f"select * from {mart('intermediates/int_pit_strategy_value')} where race_id='{RACE_ID}' and driver_id in ('HAM','VER') order by driver_id, stint_id")
    pv["stint"] = pv.stint_id.str.split("_").str[-1].astype(int)
    pitvalue = df_records(pv, ["driver_id", "stint", "compound", "cliff_onset_lap_in_stint", "stint_length_laps", "optimal_pit_lap_in_stint", "optimal_pit_lap", "actual_pit_lap", "end_lap_number", "overrun_laps",
                               "opportunity_cost_s", "optimal_pit_lap_confidence", "undercut_threat_lap", "pit_lane_loss_s", "pit_loss_source", "pit_loss_imputed_flag", "horizon_source", "horizon_laps",
                               "optimal_pit_lap_race_in_stint", "optimal_pit_lap_race", "opportunity_cost_race_s", "strategy_verdict"],
                          {"driver_id": "code", "compound": "compoundName", "cliff_onset_lap_in_stint": "cliffOnsetLapInStint", "stint_length_laps": "stintLengthLaps", "optimal_pit_lap_in_stint": "optimalPitLapInStint",
                           "optimal_pit_lap": "optimalPitLap", "actual_pit_lap": "actualPitLap", "end_lap_number": "endLap", "overrun_laps": "overrunLaps", "opportunity_cost_s": "opportunityCostS",
                           "optimal_pit_lap_confidence": "confidence", "undercut_threat_lap": "undercutThreatLap", "pit_lane_loss_s": "pitLaneLossS", "pit_loss_source": "pitLossSource",
                           "pit_loss_imputed_flag": "pitLossImputed", "horizon_source": "horizonSource", "horizon_laps": "horizonLaps", "optimal_pit_lap_race_in_stint": "optimalPitLapRaceInStint",
                           "optimal_pit_lap_race": "optimalPitLapRace", "opportunity_cost_race_s": "opportunityCostRaceS", "strategy_verdict": "verdict"})
    hp = [x for x in pitvalue if x["code"] == "HAM" and x["stint"] == 2][0]
    pv_note = dict(
        verdicts="optimal: actual stop within +-1 valid lap of the argmin of Total_Cost(L); overran: stopped more than 1 lap AFTER the argmin; early: stopped more than 1 lap BEFORE the argmin (and not as an undercut response); undercut_forced: early but landed within [first_undercut_threat_lap-2, +3]; unknown: no argmin; null: stint did not end in a stop.",
        opportunityCost="opportunity_cost_s = Total_Cost(actual pit lap) - Total_Cost(optimal), seconds of RACE TIME, >= 0 by construction, over a two-stint horizon (this stint's first lap through the next stint's last lap). *_race variants use the race-remainder horizon (single extra stop).",
        hamStint2="HAM stint 2 (HARD, laps 32-48): optimal_pit_lap=%s (> 70 laps = 'never stop'), actual=%s, verdict=%s, opportunity cost %.1f s." % (hp["optimalPitLap"], hp["actualPitLap"], hp["verdict"], hp["opportunityCostS"]),
        whyEarly=("The cost model prices tyres only as wear in seconds. The Hungaroring 2019 HARD curve is a compound-class default (dim_compounds_season: '0 stints'; wear 0.022 s/lap, cliff onset 50 laps, beyond any stint), "
                  "so a HARD never reaches a cliff inside the 36-lap horizon and the argmin is L=H, the no-stop candidate. Any stop then pays the %.1f s pit-lane loss (reduced only by a small safety-car discount: hazard %.3f/lap, pit_sc_loss_multiplier 0.5) "
                  "while buying only a few seconds of lower wear, so the model books roughly the difference (%.1f s) as 'opportunity cost' and calls the stop 'early'. "
                  "What it does not model: (1) track position / the 1.0 s gap to VER (a stop is the only way to get past a car you cannot overtake), (2) the compound pace offset of fresh MEDIUM vs aged HARD (observed ~1.1 s/lap), "
                  "(3) the real HARD fade seen in VER's laps 60-66, (4) that the objective is to WIN, not to minimise total race time. The same model labels VER's lap-67 stop 'early' with %.1f s cost." % (pit_loss, 0.024, hp["opportunityCostS"], [x for x in pitvalue if x["code"] == "VER" and x["stint"] == 2][0]["opportunityCostS"])),
        talkingPoint="Model limitation: the tyre-life model optimises time-in-isolation and has no concept of a position-for-position trade-off, so it cannot see why Mercedes stopped.")

    # ---- simulator parameters (transparent, hindsight-calibrated where marked)
    lr = lap_res(["HAM", "VER"])
    lr["age"] = [int(d.set_index(["Driver", "LapNumber"]).loc[(c, L), "life"]) for c, L in zip(lr.driver_id, lr.lap_number)]
    ok = lr[lr.ml_eligible & ~lr.is_major_outlier_lap]
    ver_h = ok[(ok.driver_id == "VER") & ok.lap_number.between(38, 66)]
    ham_h = ok[(ok.driver_id == "HAM") & ok.lap_number.between(38, 47)]
    ham_m = ok[(ok.driver_id == "HAM") & (ok.lap_number >= 50)]
    xv, yv = (ver_h.lap_number - 47).values.astype(float), ver_h.weight_corrected_lap_time.values
    best = None
    for k in range(-5, 17):  # hinge knot (laps after 47) searched by SSE
        A = np.c_[np.ones_like(xv), xv, np.maximum(0, xv - k)]
        co, *_ = np.linalg.lstsq(A, yv, rcond=None)
        sse = float(((A @ co - yv) ** 2).sum())
        if best is None or sse < best[0]:
            best = (sse, k, co)
    _, kV, (aV, bV, b2V) = best
    aV, bV, b2V = float(aV), float(bV), float(b2V)
    _, slope_lin = ols(xv, yv)
    aM, bM = ols(ham_m.age - 1, ham_m.weight_corrected_lap_time)
    ham_hard_off = float((ok[(ok.driver_id == "HAM") & ok.lap_number.between(45, 47)].set_index("lap_number").weight_corrected_lap_time
                          - ok[(ok.driver_id == "VER") & ok.lap_number.between(45, 47)].set_index("lap_number").weight_corrected_lap_time).mean())
    fuel_slope = float((lr[(lr.driver_id == "HAM") & (lr.lap_number == 47)].fuel_component_s.iloc[0] - lr[(lr.driver_id == "HAM") & (lr.lap_number == 70)].fuel_component_s.iloc[0]) / 23)
    fuel47 = float(lr[(lr.driver_id == "HAM") & (lr.lap_number == 47)].fuel_component_s.iloc[0])
    bl = d.pivot(index="LapNumber", columns="Driver", values="ltime")
    base = dict(HAM=float(bl.loc[44:47, "HAM"].mean()), VER=float(bl.loc[44:47, "VER"].mean()))
    cp = {x["compound"]: x for x in CACHE.get("tyres", {}).get("compoundParams", [])} or {}
    obs = CACHE.get("tyres", {}).get("freshTyreDelta", {}).get("observed", {})
    gap47 = float(cum.loc[47, "HAM"] - cum.loc[47, "VER"])
    pit_split_in = 0.115  # share of the stop's time loss that lands on the in-lap (actual HAM lap 48: +2.1 s of 18.2 s)
    PASS = 0.4
    MODEL_ADV = float(CACHE.get("tyres", {}).get("freshTyreDelta", {}).get("modelComponents", {}).get("mean50to66") or 0.0)

    def project(pit_lap, loss, med_model="observed"):
        """Gap HAM-VER (positive = HAM behind) at the end of each lap 47..70 if HAM pits at the end of lap `pit_lap` (None = stay out)."""
        gaps = {47: gap47}
        g = gap47
        passed = None
        for L in range(48, 71):
            ver_wc = aV + bV * (L - 47) + b2V * max(0.0, (L - 47) - kV)
            if pit_lap is None or L <= pit_lap:
                ham_wc = ver_wc  # equal pace on hards (observed offset is inside noise; dirty air blocks the pass)
            else:
                age = L - pit_lap  # out lap = 1
                ham_wc = aM + bM * (age - 1) if med_model == "observed" else ver_wc - MODEL_ADV
            fuel = fuel47 - fuel_slope * (L - 47)
            dlt = (ham_wc + fuel) - (ver_wc + fuel)
            if pit_lap is not None:
                if L == pit_lap:
                    dlt += loss * pit_split_in
                elif L == pit_lap + 1:
                    dlt += loss * (1 - pit_split_in)
            g = g + dlt
            if passed is None and g <= PASS and not (pit_lap is not None and L in (pit_lap, pit_lap + 1)):
                passed = L
            gaps[L] = g
        return gaps, passed
    scen = {}
    for key, name, pit_lap in (("A", "Plan A: stay out, attack on hards", None), ("B", "Plan B: pit lap 48 for MEDIUM", 48), ("C", "Plan C: pit lap 51 for MEDIUM", 51)):
        for variant, loss, mm in (("modelLoss", pit_loss, "observed"), ("measuredLoss", measured_ham, "observed"), ("modelLossModelTyre", pit_loss, "model")):
            if pit_lap is None and variant != "modelLoss":
                continue
            gaps, passed = project(pit_lap, loss, mm)
            scen.setdefault(key, dict(name=name, pitLap=pit_lap, variants={}))["variants"][variant] = dict(
                pitLossS=loss if pit_lap else 0, tyreModel=mm, laps=list(gaps.keys()), gapS=list(gaps.values()), passLap=passed,
                finalGapS=gaps[70], minGapS=min(gaps.values()))
    actual = dict(laps=list(range(47, 71)), gapS=[float(cum.loc[L, "HAM"] - cum.loc[L, "VER"]) for L in range(47, 71)],
                  note="actual HAM cum - VER cum at the end of each lap; lap 67-68 include VER's stop; final value is the winning margin (negative = HAM ahead)")
    sim = dict(
        lap=47, lapsRemaining=23, pitLossModelS=pit_loss, pitLossHamMeasuredS=measured_ham, pitLossInLapShare=pit_split_in,
        baselinePaceS=base, baselinePaceNote="mean actual lap time, laps 44-47 (fuel included)",
        fuelComponentAtLap47S=fuel47, fuelBurnGainSPerLap=fuel_slope,
        degSlopesSPerLap=dict(
            model=dict(H=cp.get("H", {}).get("wearGradientSPerLap"), M=cp.get("M", {}).get("wearGradientSPerLap"), S=cp.get("S", {}).get("wearGradientSPerLap"),
                       note="dim_compounds_season.compound_wear_gradient (s per lap of tyre age); HARD and part of MEDIUM are class defaults, only SOFT onset is fitted"),
            observedFuelCorrected=dict(H_ver_linear=slope_lin, H_ver_early=bV, H_ver_late=bV + b2V, H_ver_kneeLap=47 + kV, M_ham=bM, note="fuel-corrected (weight_corrected_lap_time) slopes, s per lap: VER HARD vs lap over laps 38-66 (clean) as linear and as hinge (early slope, late slope after the knee lap); HAM fresh MEDIUM vs tyre age laps 50-66. Hindsight-calibrated on the actual race.")),
        fits=dict(verHardWcAtLap47S=aV, verHardSlopeSPerLap=bV, verHardSlopeAfterKneeSPerLap=bV + b2V, verHardKneeLap=47 + kV, hamMediumWcAtAge1S=aM, hamMediumSlopeSPerLap=bM, hamHardOffsetVsVerS=ham_hard_off,
                  formula="VER_wc(L)=a_V+b_V*(L-47)+b2_V*max(0,L-47-knot); HAM_hard_wc(L)=VER_wc(L) (equal pace); HAM_med_wc(age)=a_M+b_M*(age-1); lap time = wc + fuel(L); fuel(L)=fuel47-burn*(L-47)"),
        freshMediumOffset=dict(observedMeanS=obs.get("mean50to66"), observedSlopePerLapS=obs.get("slopePerLap"), modelComponentsMeanS=CACHE.get("tyres", {}).get("freshTyreDelta", {}).get("modelComponents", {}).get("mean50to66"),
                               note="positive = HAM fresh MEDIUM faster than VER old HARD, s/lap, laps 50-66"),
        overtaking=dict(passThresholdGapS=PASS, assumption=True,
                        note="ASSUMPTION calibrated on this race: HAM sat 0.35-1.3 s behind VER on equal pace for 13 laps (34-47) and never passed; the real pass came with a >2 s/lap pace advantage at 0.38 s gap (end of lap 66). Projection marks HAM 'through' when gap <= 0.4 s outside pit laps."),
        scRisk=dict(pAtLeastOneRemaining=CACHE.get("traffic", {}).get("scHazard", {}).get("pAtLeastOneLast23"), pitSavingUnderScMultiplier=0.5,
                    note="dbt var pit_sc_loss_multiplier = 0.5: a stop under SC/VSC costs ~half; hazard from int_sc_hazard_history"),
        scenarios=scen, actual=actual,
        scenarioNote=("Transparent model: gap(L)=gap(L-1)+[HAM lap - VER lap]. Both cars use the SAME fuel term so only fuel-corrected pace matters. VER stays out (hards) to the end, no VER stop and no SC. "
                      "Pit-loss lands 11.5%% on the in-lap and 88.5%% on the out-lap. Tyre variants: 'observed' uses hindsight OLS fits from the real race (Plan B therefore reproduces it, assumption: hindsight); "
                      "'modelTyre' uses the dbt model's mean compound-component advantage (%.2f s/lap, constant, conservative). Plan C ages are counted from the out lap. passLap = first lap with gap <= %.1f s (assumption)." % (CACHE.get("tyres", {}).get("freshTyreDelta", {}).get("modelComponents", {}).get("mean50to66") or 0.0, PASS)))

    gp = sql(f"select * from {mart('facts/fct_ghost_car_pace')} where race_id='{RACE_ID}' and ego_driver_id='HAM' and host_constructor_id=ego_constructor_id and lap_number between 45 and 70 order by lap_number")
    ghost_pace = dict(
        lap=gp.lap_number.tolist(), predictedLapS=gp.predicted_lap_time_s.tolist(), actualLapS=gp.actual_lap_time_s.tolist(), deltaS=gp.delta_vs_actual_lap_s.tolist(),
        predictedResidualS=gp.predicted_residual_pace_s.tolist(), actualResidualS=gp.actual_residual_pace_s.tolist(), basePaceS=gp.base_track_pace_s.tolist(), fuelS=gp.fuel_component_s.tolist(),
        skillS=gp.driver_skill_residual_s.tolist(), hostConstructorS=gp.host_constructor_pace_s.tolist(), dirtyAirS=gp.dirty_air_tax_s.tolist(), compoundS=gp.compound_component_s.tolist(),
        degInteractionS=gp.deg_interaction_s.tolist(), cliffInteractionS=gp.cliff_interaction_s.tolist(), ageInStint=gp.age_in_stint.tolist(),
        note="fct_ghost_car_pace, ego HAM in his own car (host == ego, 'self' scenario). deltaS = predicted - actual lap time (s).")
    out = dict(atLap47=at47, pitValue=pitvalue, pitValueNote=pv_note, simParams=sim, ghostPace=ghost_pace)
    write_json("strategy.json", out)
    CACHE["strategy"] = out
    return out


# ================================================================ 9. project.json
def build_project():
    print("project.json")
    import yaml
    n_laps = int(sql(f"select count(*) n from {mart('facts/fct_lap_residuals')}").n[0])
    live = sql(f"""select count(distinct r.race_id) races, count(distinct r.driver_id) drivers, count(distinct r.race_year) seasons, min(r.race_year) y0, max(r.race_year) y1,
                          count(distinct d.circuit_id) venues, count(distinct t.track_id) events
                   from {mart('facts/fct_lap_residuals')} r
                   left join {mart('dimensions/race_to_track')} t on t.race_id = r.race_id
                   left join {mart('dimensions/dim_circuits')} d on d.circuit_key = t.track_id""").iloc[0]
    n_circ_dim = int(sql(f"select count(*) n from {mart('dimensions/dim_circuits')}").n[0])
    man = json.loads((REPO / "transform" / "target" / "manifest.json").read_text())
    kinds = {}
    for v in man["nodes"].values():
        kinds[v["resource_type"]] = kinds.get(v["resource_type"], 0) + 1
    n_sql = len(list((REPO / "transform" / "models").rglob("*.sql")))
    appman = json.loads((PUB / "_manifest.json").read_text())
    card = yaml.safe_load((REPO / "ml" / "model_card.yml").read_text())["model_card"]
    ml = []
    for m in card["models"]:
        ml.append(dict(name=m["name"], family=m["family"], kind=m["kind"], metric=m["headline_metric"], higherIsBetter=bool(m["higher_is_better"]),
                       cv=m["cv_headline"], eval=m["eval_headline"], baseline=m["baseline_headline"], beatsBaseline=bool(m["beats_baseline"]),
                       significant=bool(m.get("beats_baseline_significant")), nTrain=m.get("n_train_rows")))
    prov = sql(f"select * from {mart('marts/mart_build_provenance')}").iloc[0]
    prov = {k: (str(v) if k in ("built_at", "label_sealed_on") else v) for k, v in prov.to_dict().items()}
    readme = dict(laps=161040, races=172, drivers=43, circuits=44, dbtModels=99, tests=1433, mlModels=5, browserFeatures=31, servers=0)
    out = dict(
        source="FastF1 (timing, telemetry, position data) 2018-2025 + Jolpica results reference; 2026 reserved as holdout",
        live=dict(lapsDecomposed=n_laps, races=int(live.races), drivers=int(live.drivers), seasons=int(live.seasons), seasonFrom=int(live.y0), seasonTo=int(live.y1),
                  circuitsVenues=int(live.venues), circuitEventKeys=int(live.events), dimCircuitsRows=n_circ_dim,
                  dbtModelsCompiled=kinds.get("model"), dbtTestsCompiled=kinds.get("test"), dbtSeeds=kinds.get("seed"), modelSqlFiles=n_sql,
                  dbtManifestGeneratedAt=man["metadata"].get("generated_at"), dbtVersion=man["metadata"].get("dbt_version")),
        readme=readme,
        appManifest=dict(stats=appman.get("stats"), tables=len(appman.get("tables", []))),
        mismatches=["README/app manifest quote 99 dbt models and 1433 tests; the compiled transform/target/manifest.json (2026-11-27) has %s models, %s tests and %s seeds, and transform/models has %s .sql files. The 99/1433 figures are the published (2026-11-08 app build) numbers." % (kinds.get("model"), kinds.get("test"), kinds.get("seed"), n_sql),
                    "README says 44 circuits: dim_circuits has %d rows (event keys incl. renamed events); %d distinct physical venues appear in raced data; app _manifest.json says %s." % (n_circ_dim, int(live.venues), appman.get("stats", {}).get("total_circuits")),
                    "README '31 browser features' vs ML model_card feature_count %s (training features): different things." % card["data"]["feature_count"],
                    "races: 172 raced of 173 scheduled (n_races_scheduled in mart_build_provenance)."],
        mlModels=ml, mlSummary=dict(name=card["name"], version=card["version"], trainingSeasons=card["data"]["training_seasons"], nTrainingRows=card["data"]["n_training_rows"],
                                      featureCount=card["data"]["feature_count"], evaluation=card["data"]["evaluation_mode"], evaluationSeason=card["data"]["evaluation_season"],
                                      note="eval = final TimeSeriesSplit fold (2025); baseline = per-cohort baseline. pinball/nloglik: lower is better; macro_f1: higher is better."),
        provenance=prov,
        servers=0,
        pipelineSteps=["FastF1 ingest -> Bronze parquet", "dbt + DuckDB: staging -> intermediate -> marts (additive identity enforced in CI)", "XGBoost models (5) -> ONNX", "Browser app (DuckDB-Wasm + ONNX Runtime), zero servers"])
    write_json("project.json", out)
    CACHE["project"] = out
    return out


# ================================================================ 10. powerbi CSVs
def load_json(name):
    return json.loads((OUT / name).read_text())


def build_powerbi():
    print("powerbi csv")
    race, track, dec, ty, tr, car, drv, st, pr = (load_json(f"{n}.json") for n in ("race", "track", "decomp", "tyres", "traffic", "car", "driver", "strategy", "project"))
    # ---- race
    rows = []
    for c, L in race["laps"].items():
        for i, lap in enumerate(L["lap"]):
            rows.append(dict(driver=c, lap=lap, lap_time_s=L["lapTime"][i], race_time_s=L["cum"][i], position=L["pos"][i], compound=L["compound"][i], tyre_life=L["tyreLife"][i],
                             stint=L["stint"][i], pit_in=int(L["pitIn"][i]), pit_out=int(L["pitOut"][i]), s1_s=L["s1"][i], s2_s=L["s2"][i], s3_s=L["s3"][i]))
    laps = pd.DataFrame(rows)
    lead = laps.groupby("lap").race_time_s.transform("min")
    laps["gap_to_leader_s"] = laps.race_time_s - lead
    team = {x["code"]: x["team"] for x in race["drivers"]}
    laps["team"] = laps.driver.map(team)
    write_csv("race_laps.csv", laps)
    write_csv("race_gap_ham_ver.csv", pd.DataFrame(dict(lap=race["gapLaps"], gap_ham_behind_ver_s=race["gapHamVer"], leader_race_time_s=race["leaderCum"])))
    write_csv("race_drivers.csv", pd.DataFrame(race["drivers"]).rename(columns={"teamColor": "team_color", "gapToWinnerS": "gap_to_winner_s"}))
    write_csv("race_stints.csv", pd.DataFrame(race["stints"]))
    write_csv("race_pits.csv", pd.DataFrame(race["pits"]).rename(columns={"from": "compound_from", "to": "compound_to"}))
    write_csv("race_events.csv", pd.DataFrame(race["events"]))
    # ---- track
    write_csv("track_line.csv", pd.DataFrame(dict(point=range(track["nPoints"]), d=track["line"]["d"], x=track["line"]["x"], y=track["line"]["y"])))
    write_csv("track_corners.csv", pd.DataFrame(track["corners"]))
    h = track["replay"]["hiRes"]
    rep = pd.concat([pd.DataFrame(dict(t_s=h["t"], driver=c, x=h[c]["x"], y=h[c]["y"], in_pit_lane=h[c]["pit"])) for c in ("HAM", "VER")])
    write_csv("track_replay_ham_ver.csv", rep)
    # ---- decomposition (long)
    rows = []
    comps = ["base", "fuel", "compound", "constructor", "dirtyAir", "skill", "paceDelta", "lapTime", "rubber", "ambient", "unexplained"]
    for c, o in dec["drivers"].items():
        for i, lap in enumerate(o["lap"]):
            for k in comps:
                rows.append(dict(driver=c, lap=lap, component=k, value_s=o[k][i], ml_eligible=o["flags"]["mlEligible"][i], outlier=o["flags"]["outlier"][i]))
    write_csv("decomp_laps_long.csv", pd.DataFrame(rows))
    wf = []
    for key in ("ham47", "ver47"):
        w = dec[key]
        for j, stp in enumerate(w["steps"]):
            wf.append(dict(driver=w["code"], lap=w["lap"], order=j, component=stp["key"], label=stp["label"], value_s=stp["value"]))
        wf.append(dict(driver=w["code"], lap=w["lap"], order=len(w["steps"]), component="lapTime", label="Lap time", value_s=w["lapTime"]))
    write_csv("decomp_waterfall_lap47.csv", pd.DataFrame(wf))
    # ---- tyres
    rows = []
    for era, v in ty["envelope"].items():
        for cn, e in v.items():
            for i, a in enumerate(e["lapInStint"]):
                rows.append(dict(era=era, compound=cn, lap_in_stint=a, n=e["n"][i], deg_p10_s=e["p10"][i], deg_p50_s=e["p50"][i], deg_p90_s=e["p90"][i]))
    write_csv("tyres_envelope.csv", pd.DataFrame(rows))
    write_csv("tyres_compound_params.csv", pd.DataFrame(ty["compoundParams"]))
    rows = []
    for c, ss in ty["stintPace"].items():
        for s_ in ss:
            for i, L in enumerate(s_["lap"]):
                rows.append(dict(driver=c, stint=s_["stint"], compound=s_["compound"], lap=L, tyre_age=s_["age"][i], fuel_corrected_pace_s=s_["pace"][i], lap_time_s=s_["lapTime"][i], clean=int(s_["clean"][i])))
    write_csv("tyres_stint_pace.csv", pd.DataFrame(rows))
    rows = []
    for c, p_ in ty["predictions"].items():
        for i, L in enumerate(p_["lap"]):
            rows.append(dict(driver=c, lap=L, tyre_age=p_["age"][i], compound=p_["compound"][i], rem_life_p10=p_["remLifeP10"][i], rem_life_p50=p_["remLifeP50"][i], rem_life_p90=p_["remLifeP90"][i],
                             p_cliff_0_2=p_["p0to2"][i], p_cliff_3_5=p_["p3to5"][i], p_cliff_6plus=p_["p6plus"][i], p_none=p_["pNone"][i], cliff_class=p_["cliffClass"][i], next_lap_jump_s=p_["jump"][i]))
    write_csv("tyres_predictions.csv", pd.DataFrame(rows))
    f = ty["freshTyreDelta"]
    rows = []
    for m, key in (("observed", "observed"), ("model_components", "modelComponents"), ("envelope_wear_only", "envelope")):
        for x in f[key]["perLap"]:
            rows.append(dict(method=m, lap=x["lap"], delta_s=x.get("delta"), included=x.get("included", True)))
    write_csv("tyres_fresh_tyre_delta.csv", pd.DataFrame(rows))
    # ---- traffic
    rows = []
    for c, o in tr["hamDirtyAir"].items():
        for i, L in enumerate(o["lap"]):
            rows.append(dict(driver=c, lap=L, gap_ahead_s=o["gapAhead"][i], gap_ahead_s2_median_s=o["gapAheadS2Median"][i], time_in_dirty_air_s=o["timeInDirtyAirS"][i], dirty_air_share=o["dirtyAirShare"][i],
                             dirty_air_tax_s=o["dirtyAirTax"][i], cumulative_dirty_air_tax_s=o["cumulativeDirtyAirTax"][i], air_state=o["airState"][i]))
    write_csv("traffic_dirty_air.csv", pd.DataFrame(rows))
    write_csv("traffic_circuit_difficulty.csv", pd.DataFrame(tr["circuitDifficulty"]["circuits"]))
    rows = []
    for sc, o in tr["teleCompare"].items():
        if not isinstance(o, dict) or "HAM" not in o:
            continue
        for c in ("HAM", "VER"):
            for i, dd in enumerate(o["d"]):
                rows.append(dict(scenario=sc, lap=o["lap"], driver=c, d=dd, speed_kph=o[c]["speed"][i], throttle_pct=o[c]["throttle"][i], brake=o[c]["brake"][i], gear=o[c]["gear"][i], drs=o[c]["drs"][i], t_in_lap_s=o[c]["t"][i]))
    write_csv("traffic_telemetry_compare.csv", pd.DataFrame(rows))
    rows = []
    for sc in ("followingHards", "freshMediumVsOldHard"):
        for r in tr["teleCompare"][sc]["cornerDeltas"]:
            rows.append(dict(scenario=sc, **{k: v for k, v in r.items() if not k.startswith("n_")}))
    write_csv("traffic_corner_deltas.csv", pd.DataFrame(rows))
    write_csv("traffic_sc_hazard.csv", pd.DataFrame(dict(from_lap=tr["scHazard"]["perLap"]["lap"], hazard_per_lap=tr["scHazard"]["perLap"]["hazard"], p_at_least_one_sc_vsc_to_flag=tr["scHazard"]["perLap"]["pAtLeastOneFromLap"])))
    # ---- car
    write_csv("car_structural_pace_2019.csv", pd.DataFrame(car["pace2019"]).assign(team_color=lambda d: d.team.map(car["teamColors"])).rename(columns={"paceS": "pace_s", "ciLow": "ci_low_s", "ciHigh": "ci_high_s", "se": "se_s"}))
    write_csv("car_seasons.csv", pd.DataFrame(car["seasons"]))
    write_csv("car_hungary_structural_and_quali.csv", pd.concat([pd.DataFrame(car["hungary"]["structural"]).assign(session="race"), pd.DataFrame(car["quali"]).assign(session="qualifying")]))
    # ---- driver
    write_csv("driver_ratings_2019.csv", pd.DataFrame(drv["ratings2019"]))
    write_csv("driver_hungary_race.csv", pd.DataFrame(drv["hungaryRace"]))
    rows = []
    for r in drv["cornerSkill"]:
        for ph in ("braking", "mid", "exit"):
            rows.append(dict(driver=r["code"], team=r["team"], phase=ph, skill_s=r[ph + "S"], z=r[ph + "Z"], corner_skill_index=r["index"]))
    write_csv("driver_corner_skill.csv", pd.DataFrame(rows))
    rows = []
    for c, a_ in drv["affinity"].items():
        rows.append(dict(driver=c, kind="hungaroring", **{k: v for k, v in a_["hungaroring"].items()}))
        for t_ in a_["top3Circuits"]:
            rows.append(dict(driver=c, kind="top3", **t_))
        rows.append(dict(driver=c, kind="driver_mean", circuit="ALL", shrunkS=a_["globalMeanS"]))
    write_csv("driver_affinity.csv", pd.DataFrame(rows))
    write_csv("driver_network.csv", pd.DataFrame(drv["network"]))
    write_csv("driver_isolation_hungary.csv", pd.DataFrame(drv["isolation"]))
    write_csv("driver_ghost_hungary.csv", pd.DataFrame(drv["ghost"]))
    # ---- strategy
    a47 = st["atLap47"]
    write_csv("strategy_order_lap47.csv", pd.DataFrame(a47["order"]))
    write_csv("strategy_free_stop_window.csv", pd.DataFrame(a47["freeStopWindow"]))
    write_csv("strategy_pit_value.csv", pd.DataFrame(st["pitValue"]))
    rows = []
    for key, sc in st["simParams"]["scenarios"].items():
        for vk, v in sc["variants"].items():
            for L, g in zip(v["laps"], v["gapS"]):
                rows.append(dict(scenario=key, scenario_name=sc["name"], variant=vk, lap=L, gap_ham_behind_ver_s=g, pit_loss_s=v["pitLossS"], pass_lap=v["passLap"]))
    act = st["simParams"]["actual"]
    for L, g in zip(act["laps"], act["gapS"]):
        rows.append(dict(scenario="ACTUAL", scenario_name="Actual race", variant="actual", lap=L, gap_ham_behind_ver_s=g, pit_loss_s=None, pass_lap=67))
    write_csv("strategy_scenarios.csv", pd.DataFrame(rows))
    g = st["ghostPace"]
    write_csv("strategy_ghost_pace_ham.csv", pd.DataFrame({k: g[k] for k in g if isinstance(g[k], list)}))
    # ---- project
    rows = [dict(group="live", key=k, value=v) for k, v in pr["live"].items()] + [dict(group="readme", key=k, value=v) for k, v in pr["readme"].items()]
    write_csv("project_facts.csv", pd.DataFrame(rows))
    write_csv("project_ml_models.csv", pd.DataFrame(pr["mlModels"]))


if __name__ == "__main__":
    ALL = ["race", "track", "decomp", "tyres", "traffic", "car", "driver", "strategy", "project", "powerbi"]
    want = sys.argv[1:] or ALL
    build_race()
    if "track" in want:
        build_track()
    for k in ("decomp", "tyres", "traffic", "car", "driver", "strategy", "project", "powerbi"):
        if k in want:
            globals()["build_" + k]()
    print("done")

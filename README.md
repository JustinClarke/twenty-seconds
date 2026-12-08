# Twenty Seconds: Hungary 2019 strategy briefing

The data-visualisation deck. The room plays the Mercedes pit wall at lap 47 of the 2019 Hungarian Grand Prix and decides whether to pit Hamilton. Then we use our own data (FastF1, plus the Off The Pace models) to work out the call properly, and replay the race.

## Presenting

Open **`exports/Twenty Seconds.html`** in Chrome or Brave. It's one self-contained file, works offline, and needs no install.

| Key | Does |
|---|---|
| → / Space / Enter, ← | next click or slide, back |
| **C** | flip every panel to the real SQL/Python behind it |
| **B** | swap the React visuals for the Power BI versions (each panel also has its own toggle) |
| N | speaker notes on/off |
| P | presenter window: notes, timer and next slide (keep it on your laptop screen) |
| O | overview of every slide (Esc closes) |
| H | hide the amber "still to do" outlines |
| F | fullscreen |

On the vote slides, click a plan to add a hand. Shift-click or right-click takes one away. On the simulator, drag the slider.

## Building

```bash
npm install            # once (node_modules is excluded from iCloud sync)
npm run dev            # live editing at http://localhost:5190
npm run single         # builds dist-single/index.html (one file)
npm run release     # builds and copies to exports/Twenty Seconds.html
node tools/capture.mjs # PNG of every slide in "exports/slides/"
```

Data is regenerated from the Off The Pace repo with `npm run data` (writes `src/data/*.json` and `powerbi/*.csv`).

## Things to fill in

- `src/config.ts`: presenters, course code, and Power BI embed URLs (one per dashboard page).
- Amber dashed outlines in the deck mark placeholders. Press **H** to preview without them.

## Files

| Path | What |
|---|---|
| `docs/SCRIPT.md` | who says what, slide by slide, with timings |
| `docs/SPEC.md` | the design rules and narrative spine (read before changing slides) |
| `src/slides/*.tsx` | one file per slide, in order in `src/slides/index.ts` |
| `src/world/` | the background: the real Hungaroring from telemetry, with cars where they were |
| `src/ui/` | shared slide parts: panels, radio bar, timing tower, tyre icons |
| `src/deck/` | navigation, presenter window, keyboard |
| `src/data/` | every number in the deck (`DATA.md` explains each field and its source table) |
| `powerbi/` | the same data as tidy CSVs, plus the Power BI build guide |
| `powerbi/POWERBI_TODO.md` | the master Power BI guide: import, Power Query cleaning, model, DAX, pages, 2-minute demo script, screenshot list |
| `powerbi/raw/` | real, uncleaned FastF1 CSVs for the cleaning demo, and `cleaning_checkpoints.json` (row count after every step) |
| `docs/REPORT.md` | the written report (Markdown; convert to Word at the end) |
| `docs/HANDOFF.md` | who presents what, timings, rebuild commands, and the group's TODO checklist |
| `tools/model_counts.mjs` | one-off: table counts for the data-model slide (writes `src/data/model_counts.json`) |
| `tools/export_data.py` | regenerates the data from the Off The Pace warehouse |
| `tools/capture.mjs` | headless screenshots |

# Handoff: Twenty Seconds (for Justin, Devsen and Nikhil)

Three things exist: the **deck**, the **Power BI kit** and the **written report**. The deck and the report draft are done. The Power BI report still has to be built by hand (Windows only), then screenshotted into the report.

## What exists

| Thing | Where | State |
|---|---|---|
| Presentation deck | `exports/Twenty Seconds.html` (one file, works offline). Source in `src/`. 19 main slides + 10 appendix slides | Done |
| PDF of the deck | `exports/Twenty Seconds.pdf`: 30 pages, one per slide in its final state, plus the payback briefing that "Lap 47. Your call." shows before its first click; the appendix is at the end | Re-export if slides change: `npm run release`, `node tools/capture.mjs`, then join `Slides (PNG)/*.png` into one PDF (any tool; the lead used Python PIL) |
| Power BI kit | `powerbi/` : `POWERBI_TODO.md` (master guide), `BUILD_GUIDE.md`, `README.md`, `raw/` (real uncleaned CSVs + `cleaning_checkpoints.json`), 39 tidy CSVs, theme | Guide and data ready. **Report not built** |
| Written report | `docs/REPORT.md` (Markdown, convert to Word later) | Draft. Screenshots and a few placeholders missing |
| Slide PNGs | `exports/slides/` | Regenerate with `node tools/capture.mjs` |

## How to present

Open `exports/Twenty Seconds.html` in Chrome or Brave. Presenter laptop on the projector, everything offline.

| Key | Does |
|---|---|
| → / Space / Enter, ← | next click or slide, back |
| **P** | presenter window: notes, timer, next slide (keep it on your laptop screen) |
| N | speaker notes on/off |
| O | overview of every slide (Esc closes) |
| C | flip panels to the real SQL / Python / Power Query code |
| B | swap React visuals for Power BI (only works once URLs are in `src/config.ts`; otherwise present Power BI Desktop live) |
| H | hide amber "still to do" outlines |
| F | fullscreen |

Vote slides: click a plan to add a hand; shift-click or right-click removes one. Simulator: drag the slider.
The live demo slide ("Switch to Power BI Desktop") has an **Offline fallback** button that shows the React dashboards if Power BI will not open.

### Who presents what, and timing

See [SCRIPT.md](SCRIPT.md): every slide, the speaker, the time and what to explain. Budget is 14:00; the current main talk is 12:20 (19 slides). Slides 20 to 28 are appendix: do not present, use for questions.

## How to rebuild

```bash
npm install            # once (node_modules is not synced by iCloud)
npm run dev            # live editing at http://localhost:5190
npx tsc --noEmit -p tsconfig.json   # type check, must show no errors
npm run single         # builds dist-single/index.html
npm run release        # build + copy to exports/
node tools/capture.mjs # PNG of every slide into "exports/slides/" (needs Brave or Chrome)
node tools/model_counts.mjs   # refresh src/data/model_counts.json (table counts for the data-model slide)
```

Data comes from the Off The Pace repo: `npm run data` (set `OTP_REPO` to your Off The Pace checkout, and `OTP_PYTHON` to its venv python). Only Justin needs that.
Edit the team details in `src/config.ts`. Slide design rules are in `docs/SPEC.md`; data caveats in `src/data/DATA.md`.

## TODO checklist

- [ ] **Course code** in `src/config.ts` and `docs/REPORT.md`.
- [ ] **Check the assignment brief's required report sections** against `docs/REPORT.md` and rename, merge or add sections. (The note at the top of `docs/REPORT.md` says so.)
- [ ] **Build the Power BI report** (Nikhil, on a Windows machine with Power BI Desktop). Copy the whole `powerbi/` folder to a local drive first (do not run it from iCloud). Follow `powerbi/POWERBI_TODO.md` top to bottom; tick each box. After each Power Query step the row count must match `raw/cleaning_checkpoints.json` (188,482, 187,729, 186,031, 174,645, 163,858, 161,483, 160,742, 157,818; sectors 473,302).
- [ ] **Check the DAX values** against the guide's checks (1.023, 38.9, 1.109 vs 0.366, 0.84 flat or 0.92 deck, pass lap 65 at slider 1.10, safety-car 24.5% for laps 48 to 70). If a value differs, fix the report text, not just the screenshot.
- [ ] **Take screenshots** with the exact filenames in `POWERBI_TODO.md` section 6 into `powerbi/screenshots/`.
- [ ] **Paste screenshots into `docs/REPORT.md`** where the `[SCREENSHOT: ...]` placeholders are, then delete the placeholder lines.
- [ ] **Save** `twenty-seconds.pbix` and a PDF export of the report next to the guide (backup for the live demo).
- [ ] **Convert the report to Word** (for example Pandoc: `pandoc docs/REPORT.md -o Report.docx`), then fix tables and images by hand.
- [ ] **Read the report once as a group.** Check the roles table says what each of you really did.
- [ ] **Rehearse to 14:00 or less** with the presenter window (P). The live demo is 2:00; practise the offline fallback too.
- [ ] **Re-export `exports/Twenty Seconds.pdf`** if any slide changes.
- [ ] Optional: "Publish to web" the Power BI pages and paste URLs into `src/config.ts` (often blocked on university accounts; if so, present live).

## Data caveats (short)

- **Power Query and DAX have not been executed.** The numbers on the two data slides and in `docs/REPORT.md` section 4 come from a pandas run of the same rules. They should match Power BI; if not, Power BI is the one to fix.
- **Hamilton's lap 49 at Hungary 2019 is mislabelled in the source** (HARD, age 18; really MEDIUM, age 1). We correct that one lap. The analysis depends on it.
- **Two break-even numbers:** 0.92 s per lap (deck: gap after the stop ÷ 21 laps) and 0.84 (Power BI flat formula over 23 laps). Both say "about 0.9". Say that.
- **Two safety-car numbers:** 42% (model, this circuit, last 23 laps) and 24.5% (observed, laps 48 to 70, all circuits, includes red flags). Different questions. Do not mix them up.
- **The tyre model said 0.37 s per lap; reality was 1.11.** It is the honest blind spot of the project. Say it, do not hide it.
- **laps_clean has 157,818 rows, the warehouse has 161,040.** The warehouse's own rule gives 161,483 on our data (0.3% away). Our two extra rules explain the rest.
- 2018 Italian GP is missing from the source. 2021 Belgian GP has no clean lap left (so 171 of 172 races).
- Never say "15 laps within a second". Hamilton was within about 1.1 s on 8 of 15 laps.
- Dirty-air cost (0.331 s per lap) is a flat, unvalidated constant.

# TWENTY SECONDS: deck spec (read all of this before writing a slide)

A data-visualisation presentation built as a React app (Vite + TS). One story: the **2019 Hungarian Grand Prix** (race_id `2019_12`, 4 Aug 2019, Hungaroring, 70 laps).

The room **plays the Mercedes strategist**. At the end of lap 47 Hamilton (HAM) is P2, stuck about 1 s behind Verstappen (VER), and both cars are on hard tyres. Mercedes pitted HAM on lap 48 for fresh mediums and gave up about 20 s. HAM then caught and passed VER on **lap 67** and won by 17.8 s (VER pitted late for softs to chase the fastest lap).

The bar is two earlier decks by the same team: *Bad News, Good Rates* (NLP) and *Beyond the Seat* (Emirates). They are cinematic and interactive, every number is sourced, and every slide has one clear takeaway. Reference PNGs:
The tone reference was a previous deck exported as PNGs (not included in this repo). Look at the finished slides in `exports/slides/` instead.
Our deck has its **own identity**. Match their quality, don't copy their look.

The audience is MBA Business Analytics classmates and a professor. Some have never watched F1, so explain every F1 term in about 8 words the first time it appears. F1 fans should still respect the engineering.

---

## 1. Narrative spine (do not change)

| # | Chapter | The room's role | What it decides |
|---|---|---|---|
| 1 | The call | Chief strategist | First vote at lap 47: A stay out and attack · B pit now for fresh mediums · C wait a few laps |
| 2 | Know your car | Performance engineer | Is the Mercedes faster than the Red Bull here? By how much? |
| 3 | Know your driver | Driver performance analyst | Is it the driver or the car? |
| 4 | Know your tyres | Tyre engineer | How much are fresh tyres worth per lap? How long can VER's hards last? |
| 5 | Know your circuit | Trackside analyst | Can HAM pass on track? (No: dirty air, Hungaroring) |
| 6 | Make the call again | Strategy engineer | The simulator, then the second vote |
| 7 | The verdict | Team principal | The replay, then the prediction against the outcome, and what the model missed |

Every visual answers a question that brings the room closer to the decision. If a chart doesn't, cut it.

## 2. Design rules

- **TIMING** (`Panel variant="timing"`): black glass, IBM Plex Mono digits. Use it for what the pit wall saw live (lap times, gaps, positions).
- **MODEL** (`Panel variant="model"`): purple edge and blueprint grid. Use it for what *our* models computed (decomposition, predictions, simulator). Purple is "overall fastest" in F1 timing, so purple means our best estimate.
- **GLASS** (default `Panel`): everything else.
- **TRACK**: the background world is the real Hungaroring, drawn from telemetry. The lead owns it (`src/world`). Slides sit on top of it, so leave some breathing room. Don't paint opaque full-slide backgrounds unless the slide is a full-bleed moment.
- Colour means something, and only these things:
  - teal `--merc` = Mercedes / HAM / us
  - blue `--rbr` = Red Bull / VER / them
  - `--amber` = a decision the room makes
  - `--purple` = model output
  - `--green` = gain, `--red` = loss
  - tyre colours (`--soft --medium --hard`) only for tyre compounds
  - other teams use `--field` grey unless the chart is about them
- Type:
  - titles: `.title` (Saira Condensed, slanted, 76px). One line is ideal, two lines at most. The title is a **claim**, not a topic: "The Mercedes is two tenths faster — not enough to pass", not "Constructor pace".
  - body: Saira. Minimum 20px on a slide, 24–29px for sentences.
  - numbers, labels and axes: IBM Plex Mono (`var(--f-mono)`).
- Every content slide ends with `<Radio>`, the one-sentence takeaway (tone `merc` = insight, `amber` = decision, `purple` = model caveat), and `<Source>`, which names the tables or data used. The source line must be true.
- The stage is fixed at 1920×1080. Side margins are 84px (`--pad-x`). Nothing may overflow or clip. Check your screenshots.
- Animation is purposeful: click-steps build the argument. Use 1–5 `steps` per slide, each revealing the next idea (`<Reveal at={n} step={step}>`). Use `motion/react` for motion. Respect `useDeck().capture` (headless capture must land on the final state, with no infinite loops that matter).
- Charts are hand-built SVG with d3 scales and shapes (`import * as d3 from 'd3'`), or plain HTML/CSS. No chart libraries. Read the **dataviz skill** guidance if you have it. Every chart needs:
  - direct labels instead of legends where possible
  - a highlighted series for the story, with the rest muted
  - an annotation that marks the moment that matters
  - units on axes
  - no chartjunk

## 3. What exists (use it, don't fork it)

- `src/deck/types.ts`: `SlideDef`, `SlideProps { step, active }`, `SceneId`.
- `src/deck/context.tsx`:
  - `useDeck()` returns `{ index, step, codeMode, powerBI, hideTodo, capture, presenter }`.
  - `voteStore` holds the shared tallies for the two vote slides.
- `src/ui/Chrome.tsx`: `SlideFrame` (the standard layout), `Kicker`, `Title`, `Radio`, `Source`, `Reveal`, `Todo`.
- `src/ui/Panel.tsx`, `<Panel label meta variant code powerbi>`:
  - `code={{lang:'sql'|'python'|'ts', caption, text}}` shows **real** code when the presenter presses **C** or clicks `</> code`. Excerpts must come from the actual repo `/Users/justin/github/off-the-pace` (`transform/models/**/*.sql`, `ml/src/**/*.py`, `transform/macros/*.sql`). Trim to 14–20 lines, keep them faithful, and put the file path in `caption`.
  - `powerbi={{page, visual}}` adds a **React | Power BI** toggle (global key **B**). `page` must be one of the keys in `src/config.ts` `POWERBI`: 'Season & Car', 'Driver vs Car', 'Tyres & Degradation', 'Circuit & Traffic', 'Strategy & Pit Windows', 'Race Replay & Review'. Put it on the main chart of every analytical slide; that chart is the "dashboard visual".
- `src/ui/atoms.tsx`:
  - `TEAM`, `DRIVER_COLOR`, `TYRE` colour maps
  - `fmtLap`, `fmtGap`, `fmtS`
  - `<Num value dp prefix suffix play signed/>` (animated counter)
  - `<TyreIcon c="M" age={12}/>`, `<DriverTag code="HAM"/>`
  - `<TimingTower rows lap total/>` (rows animate on reorder)
  - `usePlayhead(play, ms)` (0→1 driver for scripted animations)
- `src/world/*` is owned by the lead. `TrackMap` will be exported from `src/world/TrackMap.tsx` for slides that need a foreground map; see the file once it exists.
- `src/config.ts` holds course, presenters and Power BI URLs (the lead owns it).
- CSS classes in `src/styles/deck.css` (`.kpi`, `.label`, `.big`, `.mono`, `.c-merc`…).
- **Data**: `src/data/*.json` with types in `src/data/types.ts` and docs in `src/data/DATA.md`. **Read DATA.md first**, including its HEADLINE NUMBERS and caveats. Import typed data from `../data/types`. Never hard-code a number that exists in the data. If a number you need is missing, compute it in the slide from the data, or ask the lead. Never invent one.

## 4. Rules for parallel work

- You own **only** the slide files assigned to you: `src/slides/<id>.tsx` plus optional `src/slides/<id>.css` (prefix every class with the slide id, e.g. `.know-car__bar`) and optional helpers in `src/slides/_<yourgroup>/`. Import your CSS from your slide file.
- Do **not** edit `src/deck/*`, `src/ui/*`, `src/world/*`, `src/styles/*`, `src/data/*`, `src/slides/index.ts`, `src/config.ts`, `tools/*`, `package.json`. If you need a shared change, describe it in your final report.
- Keep `export const slide: SlideDef` with the same `id`, `scene` and `lap` unless your brief says otherwise. Set `steps`, `notes`, `title` and `chapter`.
- `notes` are speaker notes. For each click, give what to say (2–4 sentences, conversational), the time budget (for example `[~60s]`), and the key number to say out loud. Write for a presenter who is not an F1 expert.
- Verify:
  1. `npx tsc --noEmit -p tsconfig.json`: zero errors in your files.
  2. `npx vite build --mode single`
  3. `OUT=/private/tmp/claude-501/s/637441543139/scratchpad/<yourgroup> node tools/capture.mjs <first> <last>`: slide numbers are 1-based positions in `src/slides/index.ts`. It prints `PAGE ERROR`/`CONSOLE` lines; fix them all.
  4. **Look at every PNG** with the Read tool. Check overflow, overlap, clipped text, unreadable sizes, empty areas, misaligned axes and wrong numbers. Iterate until each slide could sit next to the reference decks. To see intermediate steps, use `STEPS=0` or temporarily lower the step count.
  - Other agents build at the same time, so a failing build may be someone else's file. Re-run once. If it is still someone else's error, ignore it and judge your own slides from the dev server instead: `npx vite --port <unique 52xx>` in the background, then `URL=http://localhost:<port>/ node tools/capture.mjs`.
- British/plain English. Short sentences. No hype words. Say "we estimate" where it is an estimate.

## 5. Slide list

| # | id | scene | lap | owner |
|---|---|---|---|---|
| 1 | cold-open | black | – | A |
| 2 | cover | pitwall | – | A |
| 3 | race-so-far | pitwall | 47 | A |
| 4 | the-call | pitwall | 47 | D |
| 5 | four-questions | pitwall | 47 | A |
| 6 | decomposition | sim | 47 | A |
| 7 | know-car | factory | 47 | B |
| 8 | car-hungary | factory | 47 | B |
| 9 | know-driver | driver | 47 | B |
| 10 | driver-vs-car | driver | 47 | B |
| 11 | know-tyres | tyres | 47 | C |
| 12 | tyre-clock | tyres | 47 | C |
| 13 | know-circuit | circuit | 47 | C |
| 14 | dirty-air | circuit | 47 | C |
| 15 | simulator | sim | 48 | D |
| 16 | call-again | pitwall | 47 | D |
| 17 | replay | race | 48 | E |
| 18 | verdict | podium | 70 | E |
| 19 | model-limits | sim | 70 | E |
| 20 | dashboards | sim | – | F |
| 21 | close | black | – | E |
| A1–A4 | a1-pipeline, a2-models, a3-limits, a4-checklist | sim | – | F |

Detailed briefs are in each agent's prompt.

## 6. The story the data tells (agreed claims — every agent uses these, with values read from the data)

These come from `src/data/DATA.md` HEADLINE NUMBERS. Use the data files for exact values. Never retype them.

1. **The situation at lap 47.** HAM is P2, **1.0 s** behind VER, and has been on VER's tail since his lap-31 stop (laps 33–47), within ~1.1 s at the line on 8 of those 15 laps. His closest gap at the line was 0.35 s on lap 38. Both are on hards: VER's are **22 laps** old, HAM's 16. 23 laps remain.
2. **The stop is free.** HAM is **38.9 s** ahead of P3 (LEC) and a stop costs about **19–22 s**, so pitting cannot cost P2. That makes the risk asymmetric: stay out and P2 is almost certain; pit and it's P2 at worst, P1 if the tyres pay. This is the core strategic insight.
3. **The decision comes down to one number.** To win, the fresh tyres must be worth more than about (net stop loss) / (laps left) ≈ **0.9 s per lap**, plus a margin to actually pass. That threshold is the simulator's break-even line.
4. **Car.** The Mercedes is the faster car, but only by **0.14 s per lap** at Hungary 2019 (structural pace −1.304 vs −1.161, with overlapping CIs). That's nowhere near enough to pass on track.
5. **Driver.** On teammate-relative ratings for 2019, **VER rates ahead of HAM**. Neither driver can simply out-drive the other, so the race won't be won by the driver alone.
6. **Circuit and traffic.** The Hungaroring is the **3rd hardest of 32 venues to pass on**. Following closely costs time (dirty air). HAM spent 15 laps on VER's tail (within ~1.1 s on 8 of them) and never got past. Never say "15 laps within a second".
7. **Tyres.** After the stop, HAM was **1.11 s per lap** faster (observed, laps 50–66), with the gap growing as VER's hards aged. The dbt tyre component alone predicted only **0.37 s per lap**, and at that value the stop doesn't pay. *This is the model's honest blind spot.*
8. **The outcome.** HAM pitted on lap 48 (in-lap) and was **19.2 s** behind after the stop. He caught and **passed VER on lap 67**. VER pitted for softs to chase the fastest lap, and HAM won by **17.8 s**.
9. **The model verdict.** Our tyre-life model labels the stop "early", with a 15.4 s opportunity cost and an optimal pit lap of "never". It optimises tyre life and doesn't see track position, the inability to pass, or the asymmetric risk. That's the closing lesson: **data informs the call, but you have to model the right question.**
10. **Safety car.** P(≥1 SC/VSC in the final 23 laps) ≈ **42%**, from the circuit's hazard history. None happened. It's a risk factor for both plans.

Wording conventions:
- "pit stop loss" (not "pit delta")
- "fresh mediums", "22-lap-old hards"
- "structural pace" = the car's pace once fuel, tyres and driver are removed
- explain "dirty air" once: turbulent air behind a car that robs the follower of grip

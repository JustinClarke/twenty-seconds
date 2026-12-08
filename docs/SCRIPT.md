# Presentation script: Twenty Seconds

Group: Justin Clarke, Devsen Sanil, Nikhil Kumar. Budget 14:00, current plan 12:20. Slide numbers match `exports/slides/`. Click-by-click notes with the exact wording are in each slide's speaker notes (press **P** in the deck for the presenter window).

**The story in one line:** it is lap 47 of the 2019 Hungarian GP, Hamilton is 1.0 s behind Verstappen, and a pit stop costs about 19 s. Is the stop worth it? The stop needs fresh tyres to be worth about **0.9 s a lap** to pay back. Our model said 0.37; the real race gave 1.11, and Hamilton passed on lap 67.

## The parts

| Part | Slides | Speaker | Time |
|---|---|---|---|
| 1. Hook and data | 1 to 5 | Justin, then Nikhil | 2:55 |
| 2. The race and the first vote | 6 to 9 | Justin | 2:35 |
| 3. Know your car, driver, tyres | 10 to 12 | Devsen | 1:55 |
| 4. Know your circuit, simulate, second vote | 13 to 15 | Nikhil | 2:15 |
| 5. The replay and the verdict | 16 to 17 | Justin | 1:45 |
| 6. Lessons and close | 18 to 19 | Justin | 1:00 |
| **Total** | | | **12:25** |

Per person: Justin 6:45, Nikhil 3:40, Devsen 1:55. Devsen's share is short; consider giving Devsen the pipeline slide (3) or the four-questions slide (9) when you rehearse.

## Part 1: Hook and data

| # | Slide | Speaker | Time | What to explain | Key number |
|---|---|---|---|---|---|
| 1 | cold-open | Justin | 0:25 | Set the scene quietly: Mercedes pit wall, Hungaroring, 4 Aug 2019, end of lap 47. Hamilton P2, 1.0 s behind. Show the timing screen (both on hards, theirs 22 laps old, ours 16, 23 to go). End on "What do you do?" and pause. Give no answer. | +1.023 s |
| 2 | cover | Justin | 0:15 | Welcome, names, who covers what. Premise: you are the Mercedes strategist. The 19.2 s gap after a stop is the "twenty seconds" in the title; do not explain yet. | 19.2 s |
| 3 | a1-pipeline | Justin | 0:45 | Five stages, one sentence each: collect (official F1 timing, 8 seasons), store raw (19.5k files), clean and test (1,400+ tests, lap times must add up), learn (5 models), serve (in the browser). Hand over: "Power BI gets it as CSV, which is where Nikhil picks up." | 1,433 tests |
| 4 | power-query | Nikhil | 0:45 | We cleaned real untidy FastF1 laps in Power Query. Funnel: seven steps remove rows (no time, deleted, pit, safety-car, first lap, unknown tyre, slower than 107%). Six steps remove nothing (units, types, merges, sectors unpivoted; one fix: HAM lap 49 compound). Honest check: our rules land near the warehouse's own count. | raw laps to clean laps, % kept |
| 5 | data-model | Nikhil | 0:40 | Star schema: `laps_clean` fact in the middle; dimensions race, driver, compound, lap; each one-to-many, single direction so a slicer filters everything. Circuits link via race. Tidy Hungary tables sit beside it on purpose. Hand to Justin: "That's the data. Now, the race." | fact table row count |

## Part 2: The race and the first vote

| # | Slide | Speaker | Time | What to explain | Key number |
|---|---|---|---|---|---|
| 6 | f1-primer | Justin | 0:35 | Four rules for non-fans: 20 cars, 70 laps; soft is fast and wears, hard is slow and lasts, two types required; a pit stop costs about 20 s; passing is hard (DRS only within 1 s, dirty air costs grip). Land the question: "is a pit stop worth 20 seconds?" | 20 s |
| 7 | race-so-far | Justin | 0:35 | Play laps 1 to 47 on the gap chart. After the stops Hamilton is on new hards and within 1 s from lap 34, closest 0.35 s on lap 38: DRS range, yet no pass. Fifteen laps stuck; his car is only about 0.14 s a lap faster. | 1.0 s at lap 47 |
| 8 | the-call (vote 1) | Justin | 0:55 | Restate: lap 47 of 70, P2, 1.0 s back, 23 laps to go, a stop costs about 19 s, Leclerc is 38.9 s behind. Frame it as a payback decision (invest 19 s now, earn it back each lap, break-even about 0.9 s a lap), under uncertainty (safety car about 42%). Vote: A stay out, B pit now, C wait then pit. Count hands and remember the split. | 19 s, 0.9 s/lap, 42% |
| 9 | four-questions | Justin | 0:30 | Instinct is not enough; a strategist needs four answers: know your car, driver, tyres, circuit. All four feed one number: after a stop he rejoins 19.2 s back with 21 laps left, so he needs about 0.9 s a lap. Hold that number. | 0.9 s/lap |

## Part 3: Know your car, driver and tyres (Devsen)

| # | Slide | Speaker | Time | What to explain | Key number |
|---|---|---|---|---|---|
| 10 | car-hungary | Devsen | 0:35 | Role: performance engineer. Is the Mercedes faster, and by how much? Dots are estimated car speed with 95% ranges: Mercedes, Red Bull, then Ferrari. Merc minus Red Bull is 0.14 s a lap and the ranges overlap, so "probably quicker, by a bit". Qualifying agrees (0.31 s). Bridge: a real pass needs an edge above 2 s a lap, so the car will not do it for us. | 0.14 s/lap |
| 11 | know-driver | Devsen | 0:35 | Role: driver analyst. Is it the driver or the car? Rating vs own teammate: Verstappen +0.47 s on top, Hamilton fifth at +0.12 s. Be honest: every range overlaps, so it is a lean, not a proof. Corner by corner neither has an edge that wins alone, so the answer is not the driver. | VER +0.47, HAM +0.12 |
| 12 | know-tyres | Devsen | 0:45 | Role: tyre engineer. What are fresh tyres worth? Verstappen's 22-lap hards are not visibly fading; Hamilton gains only about 0.04 s a lap. Our model says fresh mediums are worth about 0.37 s a lap (no hard-tyre history at Hungary, so defaults). We need about 0.9. Donut: about half the laps were on hards, so the durable tyre carried the race. | 0.37 vs 0.9 |

## Part 4: Know your circuit, simulate, second vote (Nikhil)

| # | Slide | Speaker | Time | What to explain | Key number |
|---|---|---|---|---|---|
| 13 | know-circuit | Nikhil | 0:40 | Role: trackside analyst. Can Hamilton simply pass? Track drawn from telemetry, one real passing place (Turn 1), DRS zones green. Passing measured at 32 circuits (overtakes per 100 laps): Monaco hardest, Hungaroring third hardest, Las Vegas easiest. So no. Wildcard: safety car about 42%; none happened, so it is a simulator risk, not a plan. | 38.4, third of 32 |
| 14 | simulator | Nikhil | 0:50 | "Can fresh tyres win the race?" Drag the slider (seconds a lap the fresh mediums gain). At our model's 0.37 he finishes about 12 s short. Dashed break-even is about 0.9 s a lap; above it we catch Verstappen by lap 70. Grey lines are the other plans (stay out: safe but P2). Caveat: illustrative, no safety cars or warm-up. Do not mention 1.11 yet. | 0.9 s/lap |
| 15 | call-again (vote 2) | Nikhil | 0:45 | Same lap, three new facts: Merc only 0.14 s faster and passing is hard; the stop is nearly free (Leclerc 38.9 s behind vs about 19 s cost); plan B pays only if tyres beat 0.9 s a lap, our model said 0.37. Vote again, compare with the ghost bars of vote 1. Risk: stay out is almost certainly P2; pit worst case is P2, best is P1. Who moved and why? Hand to Justin for the replay. | 38.9 s vs 19 s |

## Part 5: The replay and the verdict (Justin)

| # | Slide | Speaker | Time | What to explain | Key number |
|---|---|---|---|---|---|
| 16 | replay | Justin | 0:55 | Say little, let the race play (rebuilt from timing and GPS). It stops at lap 48 pit entry: "Box now or stay out?" Then: Hamilton pits, loses 19.2 s, rejoins P2 far back, fresh mediums close about 1.1 s a lap on Verstappen's fading 22-lap hards, passes on lap 67, wins by 17.8 s. Speed button or X changes playback speed. | 19.2 s, 1.1 s/lap, lap 67 |
| 17 | verdict | Justin | 0:50 | What we knew: model 0.37 and break-even 0.9. What happened: he took about 1.11 s a lap off, three times our model. Pass on lap 67; official margin 17.8 s because Verstappen pitted for softs. Whoever voted B made the winning call. Be honest about our tool: our pit model scored this stop "early" because it models tyre life, not track position, passing difficulty or the free-stop risk. | 1.11 vs 0.37 |

## Part 6: Lessons and close (Justin)

| # | Slide | Speaker | Time | What to explain | Key number |
|---|---|---|---|---|---|
| 18 | recommendations | Justin | 0:40 | Four rules. (1) Take the free stop when risk is asymmetric (38.9 s clear, stop costs 19). (2) Measure the fresh-tyre gain from live laps (1.11 observed vs 0.37 modelled). (3) Model track position and passing difficulty, not only tyre life. (4) Decide against a break-even you computed beforehand (0.9 s a lap). Business lesson: any invest-now, recover-later decision is a payback problem. | 0.9 s/lap |
| 19 | close | Justin | 0:20 | Slow down. "The driver won the race on lap 67." "The strategy that made it possible was called on lap 48." Pause, thank you, take questions. | laps 67 and 48 |

## Appendix (do not present; for questions)

| # | Slide | Use it when asked about |
|---|---|---|
| 20 | decomposition | How lap time splits into base, fuel, tyres, car, dirty air, driver (sums exactly; tested on every lap). Lap 47: 0.03 s apart. |
| 21 | know-car | Season view of car pace: Mercedes quickest in 12 of 20 races, season lead about 0.6 s, Ferrari won 6 races; Hungary lead is only 0.14. |
| 22 | driver-vs-car | The "ghost car" model: swapping drivers between cars, teammate gaps, why we suppress the pure-skill score (zero confidence). |
| 23 | tyre-clock | Tyre-life model: median remaining life about 14 laps vs 23 to run, wide range 5 to 38, cliff probabilities; no fitted Hungary hard curve. |
| 24 | dirty-air | Why he could not pass: in or near DRS range for 8 of 15 laps, about 20 km/h slower through Turn 5 in one lap, modelled 0.331 s a lap (flat constant). |
| 25 | model-limits | Why our pit model called the winning stop "early" and what we would add. |
| 26 | a2-models | Validation: by season, never shuffled; 2025 fold used for feature choice; all five models beat baseline; 2026 is the true holdout. |
| 27 | a3-limits | Data, model and story limitations; licence (unofficial FastF1, education only). |
| 28 | a4-checklist | The nine tables behind the deck and assessment criteria mapped to slides. |

## Likely Q&A

- **Why did the model get 0.37 but reality gave 1.11?** The Hungary hard-tyre curve is a class default, not fitted, and the model sees tyre life, not track position. Slides 17 and 25.
- **Was the driver the difference?** No; both elite, ranges overlap, car edge only 0.14 s. Slides 11 and 22.
- **Is the break-even 0.9 right?** 19.2 s cost over about 21 laps; assumes no safety car or traffic. Slide 14.
- **Where is the Power BI dashboard?** Shown to the lecturer separately; recipe in `powerbi/BUILD_GUIDE.md`.

// Slide order. Each slide lives in its own file and exports `slide: SlideDef`.
// Main talk first (budget 14:00, see the [~Ns] markers in each slide's notes), then the appendix.
import type { SlideDef } from '../deck/types';
import { slide as coldOpen } from './cold-open';
import { slide as cover } from './cover';
import { slide as f1Primer } from './f1-primer';
import { slide as raceSoFar } from './race-so-far';
import { slide as theCall } from './the-call';
import { slide as fourQuestions } from './four-questions';
import { slide as carHungary } from './car-hungary';
import { slide as knowDriver } from './know-driver';
import { slide as knowTyres } from './know-tyres';
import { slide as knowCircuit } from './know-circuit';
import { slide as simulator } from './simulator';
import { slide as callAgain } from './call-again';
import { slide as replay } from './replay';
import { slide as verdict } from './verdict';
import { slide as powerQuery } from './power-query';
import { slide as dataModel } from './data-model';
import { slide as recommendations } from './recommendations';
import { slide as close } from './close';
// appendix
import { slide as decomposition } from './decomposition';
import { slide as knowCar } from './know-car';
import { slide as driverVsCar } from './driver-vs-car';
import { slide as tyreClock } from './tyre-clock';
import { slide as dirtyAir } from './dirty-air';
import { slide as modelLimits } from './model-limits';
import { slide as a1 } from './a1-pipeline';
import { slide as a2 } from './a2-models';
import { slide as a3 } from './a3-limits';
import { slide as a4 } from './a4-checklist';

export const SLIDES: SlideDef[] = [
  coldOpen, cover,
  a1, powerQuery, dataModel, // the data, up front: pipeline ~45 s, then Nikhil: power-query 45 s + data-model 40 s
  f1Primer, raceSoFar, theCall, fourQuestions,
  carHungary, knowDriver, knowTyres, knowCircuit,
  simulator, callAgain,
  replay, verdict,
  recommendations, close, // dashboards (live Power BI demo) removed: shown to the lecturer separately
  decomposition, knowCar, driverVsCar, tyreClock, dirtyAir, modelLimits, a2, a3, a4,
];

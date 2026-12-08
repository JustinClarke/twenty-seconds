import type { FC } from 'react';

/** Background scenes of the World layer (see src/world/World.tsx). */
export type SceneId =
  | 'black'      // cold open: pure black, faint track
  | 'pitwall'    // dark carbon, track glowing teal, cars frozen at the slide's lap
  | 'factory'    // KNOW YOUR CAR: blueprint grid, wind-tunnel streaks
  | 'driver'     // KNOW YOUR DRIVER: spotlight, visor glow
  | 'tyres'      // KNOW YOUR TYRES: heat haze, warm glow
  | 'circuit'    // KNOW YOUR CIRCUIT: big aerial track, sectors lit
  | 'sim'        // the simulator: purple model grid
  | 'race'       // the replay: live track, cars moving
  | 'podium';    // the verdict: golden light

export interface SlideProps {
  /** current click-step, 0..steps */
  step: number;
  /** true while this slide is the current one (false while animating out) */
  active: boolean;
}

export interface SlideDef {
  id: string;                 // stable kebab id, used in the URL hash
  title: string;              // short title for overview / presenter
  chapter: string;            // e.g. 'The call', 'Know your car'
  steps: number;              // number of clicks inside the slide (0 = none)
  notes: string;              // speaker notes (plain text, ~what to say, with timings)
  scene: SceneId;             // background scene
  lap?: number | null;        // race clock shown in the HUD (null = hide HUD)
  appendix?: boolean;
  Component: FC<SlideProps>;
}

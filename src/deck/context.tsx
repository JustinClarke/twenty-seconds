import { createContext, useContext } from 'react';

export interface DeckState {
  index: number;
  step: number;
  codeMode: boolean;     // C — flip every panel that has code to its code
  powerBI: boolean;      // B — show Power BI instead of React visuals in dashboard panels
  hideTodo: boolean;     // H — hide amber placeholder outlines
  capture: boolean;      // ?capture — headless screenshot mode (no idle animation loops)
  presenter: boolean;    // ?presenter — this window is the presenter view
}

export const DeckCtx = createContext<DeckState>({
  index: 0, step: 0, codeMode: false, powerBI: false, hideTodo: false, capture: false, presenter: false,
});
export const useDeck = () => useContext(DeckCtx);

/** Shared vote tallies (slide "the call" and "make the call again" both use them). */
export interface Votes { A: number; B: number; C: number }
export const voteStore = {
  first: { A: 0, B: 0, C: 0 } as Votes,
  second: { A: 0, B: 0, C: 0 } as Votes,
  listeners: new Set<() => void>(),
  set(round: 'first' | 'second', v: Votes) { this[round] = v; this.listeners.forEach((f) => f()); },
};

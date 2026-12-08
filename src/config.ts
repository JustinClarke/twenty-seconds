/**
 * Everything the team edits by hand lives here.
 */
export const CONFIG = {
  deckTitle: 'Twenty Seconds',
  course: 'Data Visualization', // TODO: confirm course name + code (e.g. "MPBA G5xx")
  presenters: [
    { name: 'Justin Clarke', id: '2025H1549071U', part: 'Opens, race, the call, verdict' },
    { name: 'Devsen Sanil', id: '2025H1549014U', part: 'Car, driver, tyres' },
    { name: 'Nikhil Kumar', id: '2025H1549017U', part: 'Circuit, simulator, Power BI' },
  ] as { name: string; id: string; part: string }[],
  institution: 'BITS Pilani, Dubai Campus',
  date: 'December 2026',
  appUrl: 'https://off-the-pace.web.app',
  docsUrl: 'https://offthepace.mintlify.app',
  repoUrl: 'https://github.com/justinclarke/off-the-pace',
};

/**
 * Power BI. Press B in the deck (or the per-panel toggle) to swap a React visual for its
 * Power BI version. Paste a "Publish to web" or "Embed" URL per page; empty = placeholder.
 * Page names match powerbi/README.md.
 */
export const POWERBI: Record<string, string> = {
  'Season & Car': '',
  'Driver vs Car': '',
  'Tyres & Degradation': '',
  'Circuit & Traffic': '',
  'Strategy & Pit Windows': '',
  'Race Replay & Review': '',
};

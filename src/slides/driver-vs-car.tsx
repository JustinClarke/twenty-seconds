import * as d3 from 'd3';
import type { SlideDef, SlideProps } from '../deck/types';
import { SlideFrame, Kicker, Radio } from '../ui/Chrome';
import { Panel } from '../ui/Panel';
import { DRIVER } from '../data/types';
import { Fade, sgn } from './_b/bits';
import './_b/b.css';

const W = 1010, H = 500, M = { l: 245, r: 36, t: 40, b: 100 };

const CODE = `-- fct_ghost_race_finish.sql (header, trimmed)
-- Ghost car race finish simulator.
-- For each (host_constructor, race) scenario, computes the projected finish
-- position if every driver had been in the given host constructor's car.
--
-- Method: rank drivers by predicted MEAN lap pace (not cumulative sum).
-- Mean pace is invariant to lap count, so a driver who completed 10 laps
-- is compared fairly against one who ran the full race.
-- ...
-- Var(mu_i - mu_j) = var_self_i + var_self_j
--                  + (host_slope_term_i - host_slope_term_j)^2
--                  + (host_cliff_term_i - host_cliff_term_j)^2
-- P(i ahead of j)  = Phi( (mu_j - mu_i) / sqrt(Var(mu_i - mu_j)) )
--                    (lower pace = ahead)
--
-- fct_driver_isolation_race.sql: "Sign: every *_gain_s is seconds per
-- lap, positive = faster / better."  pure_skill trust = 'suppress'
-- (confidence 0 %) means: do not publish.`;

const SHORT: Record<string, string> = { McLaren: 'McLaren', Ferrari: 'Ferrari', 'Toro Rosso': 'Toro R.', Renault: 'Renault', 'Racing Point': 'R.Point', 'Haas F1 Team': 'Haas', 'Alfa Romeo Racing': 'Alfa', Williams: 'Williams' };

function DriverVsCar({ step }: SlideProps) {
  const ghost = DRIVER.ghost;
  const row = (ego: string, host: string) => ghost.find((g) => g.ego === ego && g.host === host)!;
  const egos = [
    { code: 'HAM', own: 'Mercedes', other: 'Red Bull Racing', ownLabel: 'Mercedes', otherLabel: 'Red Bull', col: 'var(--merc)', otherCol: 'var(--rbr)' },
    { code: 'VER', own: 'Red Bull Racing', other: 'Mercedes', ownLabel: 'Red Bull', otherLabel: 'Mercedes', col: 'var(--rbr)', otherCol: 'var(--merc)' },
  ];
  const allLaps = ghost.map((g) => g.predMeanLapS!);
  const x = d3.scaleLinear().domain([84.0, 80.6]).range([M.l, W - M.r]); // right = faster
  const rowY = [150, 320];
  const deltas = egos.map((e) => row(e.code, e.other).predMeanLapS! - row(e.code, e.own).predMeanLapS!);
  const maxDelta = Math.max(...deltas.map(Math.abs));
  const hamHosts = ghost.filter((g) => g.ego === 'HAM').map((g) => g.predMeanLapS!);
  const spread = Math.max(...hamHosts) - Math.min(...hamHosts);
  const iso = Object.fromEntries(DRIVER.isolation.map((r) => [r.code, r]));
  const pairs = [{ a: 'HAM', b: 'BOT' }, { a: 'VER', b: 'GAS' }];
  const TW = 600, tx = d3.scaleLinear().domain([0, 1.6]).range([150, TW - 30]);
  void allLaps;

  return (
    <SlideFrame
      kicker={<Kicker n="03" chapter="Know your driver" role="Driver performance analyst" />}
      title={<>Swap the cars and neither driver moves by more than <em>{maxDelta.toFixed(2)} s</em> a lap</>}
      radio={<Radio tone="amber" who="Pit wall">Both drivers are elite and neither will out-drive the other. The answer to the lap-47 call is not on the driver.</Radio>}
      source="Source: driver.ghost (fct_ghost_race_finish, 2019_12, 63 laps counted), driver.isolation (fct_driver_isolation_race). Predicted positions rank mean pace only."
    >
      <Panel
        label="What if they swapped cars?" meta="mean lap, s · right = faster"
        powerbi={{ page: 'Driver vs Car', visual: 'Ghost finish: each driver in each car' }}
        code={{ lang: 'sql', caption: 'transform/models/marts/fct_ghost_race_finish.sql', text: CODE }}
        style={{ width: 1060, flex: 'none' }}
      >
        <svg className="b-chart" viewBox={`0 0 ${W} ${H}`} width="100%" height="100%" style={{ display: 'block' }}>
          {[81, 82, 83, 84].map((v) => (
            <g key={v}>
              <line x1={x(v)} x2={x(v)} y1={M.t} y2={H - M.b} stroke="rgba(255,255,255,0.07)" />
              <text x={x(v)} y={H - M.b + 24} textAnchor="middle">{v}</text>
            </g>
          ))}
          <text x={(M.l + W - M.r) / 2} y={H - 10} textAnchor="middle" className="lbl">driver's predicted mean lap time in each car, s</text>
          <text x={M.l} y={M.t - 14} style={{ fill: 'var(--red)' }}>← slower car</text>
          <text x={W - M.r} y={M.t - 14} textAnchor="end" style={{ fill: 'var(--green)' }}>faster car →</text>

          {egos.map((e, ei) => {
            const y0 = rowY[ei];
            const hosts = ghost.filter((g) => g.ego === e.code);
            const own = row(e.code, e.own), oth = row(e.code, e.other);
            const greys = hosts.filter((g) => SHORT[g.host]).sort((a, b) => a.predMeanLapS! - b.predMeanLapS!);
            return (
              <g key={e.code}>
                <rect x={0} y={y0 - 70} width={W} height={140} fill="rgba(255,255,255,0.025)" />
                <text x={20} y={y0 - 10} className="big" style={{ fontSize: 44, fill: e.col, fontFamily: 'var(--f-display)', fontStyle: 'italic', fontWeight: 700 }}>{e.code}</text>
                <Fade on={step >= 1}>
                  <text x={20} y={y0 + 16} className="lbl" style={{ fontSize: 15 }}>in the {e.otherLabel}:</text>
                  <text x={20} y={y0 + 40} className="strong" style={{ fontSize: 18, fill: 'var(--amber)' }}>{Math.abs(deltas[ei]).toFixed(2)} s/lap {deltas[ei] > 0 ? 'slower' : 'faster'}</text>
                  <text x={20} y={y0 + 62} style={{ fontSize: 15 }}>finish P{own.predPos} → P{oth.predPos}</text>
                </Fade>
                <line x1={M.l - 10} x2={W - M.r} y1={y0} y2={y0} stroke="var(--line-2)" strokeWidth={1.5} />
                {greys.map((g, i) => (
                  <g key={g.host}>
                    <circle cx={x(g.predMeanLapS!)} cy={y0} r={6} fill="var(--field)" stroke="#0a0e13" strokeWidth={1.5} />
                    <text x={x(g.predMeanLapS!)} y={y0 + (i % 2 === 0 ? -16 : 28)} textAnchor="middle" style={{ fontSize: 15, fill: 'var(--text-2)' }}>{SHORT[g.host]}</text>
                  </g>
                ))}
                {/* swapped car */}
                <Fade on={step >= 1}>
                  <line x1={x(own.predMeanLapS!)} x2={x(oth.predMeanLapS!)} y1={y0} y2={y0} stroke="var(--amber)" strokeWidth={4} />
                </Fade>
                <circle cx={x(oth.predMeanLapS!)} cy={y0} r={step >= 1 ? 9 : 6} fill={step >= 1 ? '#0a0e13' : 'var(--field)'} stroke={step >= 1 ? e.otherCol : '#0a0e13'} strokeWidth={step >= 1 ? 4 : 1.5} style={{ transition: 'all .5s' }} />
                <circle cx={x(own.predMeanLapS!)} cy={y0} r={10} fill={e.col} stroke="#fff" strokeWidth={2} />
                <text x={x(own.predMeanLapS!)} y={y0 - 22} textAnchor="middle" className="strong" style={{ fontSize: 18, fill: e.col }}>{e.ownLabel}</text>
                <Fade on={step >= 1}>
                  <text x={x(oth.predMeanLapS!)} y={y0 + 40} textAnchor="middle" className="strong" style={{ fontSize: 18, fill: e.otherCol }}>{e.otherLabel}</text>
                </Fade>
              </g>
            );
          })}
          <circle cx={M.l} cy={H - 40} r={8} fill="var(--text-2)" /><text x={M.l + 16} y={H - 34} className="lbl">real car</text>
          <circle cx={M.l + 130} cy={H - 40} r={8} fill="#0a0e13" stroke="var(--text-2)" strokeWidth={3} /><text x={M.l + 146} y={H - 34} className="lbl">swapped car</text>
        </svg>
      </Panel>

      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 18, minWidth: 0 }}>
        <Panel label="Teammate gap · Hungary" meta="s/lap, right = faster" style={{ flex: 'none' }}>
          <svg className="b-chart" viewBox={`0 0 ${TW} 196`} width="100%" style={{ display: 'block' }}>
            {[0, 0.5, 1, 1.5].map((v) => (
              <g key={v}><line x1={tx(v)} x2={tx(v)} y1={4} y2={132} stroke={v === 0 ? 'rgba(255,255,255,0.3)' : 'rgba(255,255,255,0.07)'} />
                <text x={tx(v)} y={156} textAnchor="middle">{v === 0 ? '0' : `+${v}`}</text></g>
            ))}
            <text x={TW - 30} y={186} textAnchor="end" style={{ fontSize: 14 }}>95% interval (±1.96 SE)</text>
            {pairs.map((p, i) => {
              const r = iso[p.a], y0 = 36 + i * 62, c = p.a === 'HAM' ? 'var(--merc)' : 'var(--rbr)';
              const v = r.relPaceGainS!, se = r.relPaceSe! * 1.96;
              return (
                <g key={p.a}>
                  <text x={0} y={y0 + 2} className="strong" style={{ fontSize: 20, fill: c }}>{p.a}</text>
                  <text x={0} y={y0 + 24} style={{ fontSize: 15 }}>vs {p.b}</text>
                  <line x1={tx(v - se)} x2={tx(v + se)} y1={y0} y2={y0} stroke={c} strokeWidth={4} strokeLinecap="round" />
                  <circle cx={tx(v)} cy={y0} r={9} fill={c} stroke="#0a0e13" strokeWidth={2} />
                  <text x={tx(v + se) + 12} y={y0 + 6} className="strong" style={{ fontSize: 18 }}>{sgn(v, 2)}</text>
                </g>
              );
            })}
          </svg>
          <div style={{ fontSize: 20, color: step >= 2 ? 'var(--amber)' : 'var(--text-2)', lineHeight: 1.3, transition: 'color .5s' }}>
            {step >= 2 ? 'Both beat their teammate. But BOT started P2 and finished P8 after a lap-5 stop, so HAM’s margin is flattered.' : 'Both drivers are clearly ahead of their teammates.'}
          </div>
        </Panel>

        <Panel label={step >= 3 ? 'Pure skill, car removed' : 'Car vs driver'} meta={step >= 3 ? 'trust: suppress' : undefined} style={{ flex: 1 }}
          bodyStyle={{ display: 'flex', flexDirection: 'column', justifyContent: 'center' }}>
          {step < 3 ? (
            <div style={{ fontSize: 25, lineHeight: 1.35, color: 'var(--text-2)' }}>
              Put HAM in any of the ten cars and his lap time spans <b className="mono c-amber" style={{ fontSize: 24 }}>{spread.toFixed(1)} s</b>. Between the top two cars it moves by <b className="mono c-amber" style={{ fontSize: 24 }}>{Math.abs(deltas[0]).toFixed(2)} s</b>.
              <div style={{ marginTop: 10 }}>The car sets the scale. At the front, the drivers are inside the noise.</div>
            </div>
          ) : (
            <div>
              {['HAM', 'VER', 'BOT', 'GAS'].map((c) => (
                <div key={c} style={{ display: 'flex', alignItems: 'center', gap: 16, padding: '4px 0', borderBottom: '1px solid var(--line)' }}>
                  <span className="mono" style={{ width: 56, fontSize: 20, fontWeight: 700, color: 'var(--dim)' }}>{c}</span>
                  <span className="mono" style={{ width: 110, fontSize: 22, color: 'var(--faint)', textDecoration: 'line-through' }}>{sgn(iso[c].pureSkillGainS!, 2)}</span>
                  <span className="mono" style={{ flex: 1, fontSize: 16, color: 'var(--red)', letterSpacing: '0.04em' }}>NOT PUBLISHED · LOW CONFIDENCE</span>
                </div>
              ))}
              <div style={{ fontSize: 20, color: 'var(--text-2)', marginTop: 8, lineHeight: 1.3 }}>The model refuses to score skill without the car. We follow it.</div>
            </div>
          )}
        </Panel>
      </div>
    </SlideFrame>
  );
}

export const slide: SlideDef = {
  id: 'driver-vs-car', title: 'Driver vs car', chapter: 'Know your driver', steps: 3, scene: 'driver', lap: 47, appendix: true,
  notes: `Can we separate the driver from the car? One trick: the "ghost car" model puts each driver in every team's car and predicts his mean lap time.
[~20s] Each row is one driver. Each dot is a car. Filled is his real car. Grey dots are the other eight teams: put Hamilton in a Williams and he is about 2.7 seconds a lap slower. The car sets the scale.
CLICK 1 [~20s] Now swap the top two. Hamilton in the Red Bull is only 0.06 s a lap slower. Verstappen in the Mercedes would be 0.16 s a lap faster. Key number: 0.16 s, the biggest swing. The predicted finishing positions barely change either, though those only rank mean pace and ignore strategy.
CLICK 2 [~15s] Against their own teammates, both were clearly ahead. HAM is +1.08 s a lap on Bottas, VER +0.83 on Gasly. A caution: Bottas had a bad race, started second and finished eighth, so Hamilton's margin looks bigger than it is.
CLICK 3 [~15s] A data-literacy moment. The model can also try to score pure skill with the car removed. Its own trust label says suppress, zero percent confidence. So we do not show it. Both drivers are elite, neither can out-drive the other, and the answer to our call is not on the driver.`,
  Component: DriverVsCar,
};

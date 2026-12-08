import * as d3 from 'd3';
import type { SlideDef, SlideProps } from '../deck/types';
import { SlideFrame, Kicker, Radio } from '../ui/Chrome';
import { Panel } from '../ui/Panel';
import { DRIVER } from '../data/types';
import { Fade, sgn } from './_b/bits';
import './_b/b.css';

const W = 1010, H = 520, M = { l: 120, r: 30, t: 44, b: 58 };

const CODE = `-- mart_driver_season_summary.sql: rank the teammate-relative rating
ratings AS (
  SELECT r.driver_id, r.season AS race_year,
         r.era_adjusted_rating AS rating_s,          -- negative = faster
         r.era_adjusted_rating_ci_low_s  AS ci_low,
         r.era_adjusted_rating_ci_high_s AS ci_high,
         r.n_races, r.rating_se_s, r.rating_confidence
  FROM int_era_normalized_driver_rating AS r
  INNER JOIN primary_team AS p
    ON r.driver_id = p.driver_id AND r.season = p.race_year
),
ranked AS (
  SELECT *,
    RANK() OVER (PARTITION BY race_year ORDER BY rating_s)
      AS teammate_gap_rank,   -- 1 = furthest ahead of OWN teammate
    LEAD(ci_low) OVER (PARTITION BY race_year
      ORDER BY rating_s, driver_id) AS next_ranked_ci_low
  FROM ratings
)
-- rank_separated_from_next = ci_high < next_ranked_ci_low
-- (FALSE for every 2019 driver: adjacent ranks overlap)`;

const ROLE: Record<string, string> = { BOT: "HAM's teammate", GAS: "VER's teammate" };
const colOf = (c: string) => (c === 'VER' ? 'var(--rbr)' : c === 'HAM' ? 'var(--merc)' : c === 'GAS' ? '#8fa0ff' : c === 'BOT' ? '#4fb8ae' : 'var(--field)');

function KnowDriver({ step }: SlideProps) {
  const rows = [...DRIVER.ratings2019].sort((a, b) => a.ratingS - b.ratingS);
  const adv = (v: number) => -v;
  const x = d3.scaleLinear().domain([-0.75, 0.75]).range([M.l, W - M.r]);
  const rowH = (H - M.t - M.b) / rows.length;
  const yi = (i: number) => M.t + rowH * i + rowH / 2;
  const ver = rows.find((r) => r.code === 'VER')!, ham = rows.find((r) => r.code === 'HAM')!;
  const corners = ['VER', 'HAM'].map((c) => DRIVER.cornerSkill.find((r) => r.code === c)!);
  const phases: { k: 'brakingS' | 'midS' | 'exitS'; se: 'brakingSe' | 'midSe' | 'exitSe'; label: string; sub: string }[] = [
    { k: 'brakingS', se: 'brakingSe', label: 'Braking', sub: 'into the corner' },
    { k: 'midS', se: 'midSe', label: 'Mid-corner', sub: 'at the apex' },
    { k: 'exitS', se: 'exitSe', label: 'Exit', sub: 'back on power' },
  ];
  const CW = 600, cx = d3.scaleLinear().domain([-170, 130]).range([190, CW - 20]);

  return (
    <SlideFrame
      kicker={<Kicker n="03" chapter="Know your driver" role="Driver performance analyst" />}
      title={<><span className="them">Verstappen</span> rates ahead of <em>Hamilton</em> against his teammate, but no rank is clearly separated</>}
      radio={<Radio who="Pit wall">Maybe VER is the sharper driver, but the gap to HAM sits inside the error bars. Not enough to bet the call on.</Radio>}
      source="Source: driver.ratings2019 (mart_driver_season_summary, 95% CI, 20 drivers), driver.cornerSkill (mart_corner_skill_driver, 2019, ±1 SE)."
    >
      <Panel
        label="Driver ratings 2019" meta="vs own teammate" 
        powerbi={{ page: 'Driver vs Car', visual: 'Teammate-relative driver rating, 2019' }}
        code={{ lang: 'sql', caption: 'transform/models/marts/mart_driver_season_summary.sql', text: CODE }}
        style={{ width: 1060, flex: 'none' }}
      >
        <svg className="b-chart" viewBox={`0 0 ${W} ${H}`} width="100%" height="100%" style={{ display: 'block' }}>
          {[-0.6, -0.4, -0.2, 0, 0.2, 0.4, 0.6].map((v) => (
            <g key={v}>
              <line x1={x(v)} x2={x(v)} y1={M.t - 6} y2={H - M.b} stroke={v === 0 ? 'rgba(255,255,255,0.3)' : 'rgba(255,255,255,0.07)'} />
              <text x={x(v)} y={H - M.b + 24} textAnchor="middle">{v > 0 ? `+${v.toFixed(1)}` : v < 0 ? `−${(-v).toFixed(1)}` : '0'}</text>
            </g>
          ))}
          <text x={(M.l + W - M.r) / 2} y={H - 8} textAnchor="middle" className="lbl">gap to own teammate, s/lap (95% CI)</text>
          <text x={x(0) - 8} y={M.t - 18} textAnchor="end" style={{ fill: 'var(--red)' }}>← slower than teammate</text>
          <text x={x(0) + 8} y={M.t - 18} style={{ fill: 'var(--green)' }}>faster than teammate →</text>
          <text x={8} y={M.t - 18}>rank</text>

          {rows.map((r, i) => {
            const hi = r.code === 'VER' || r.code === 'HAM';
            const tm = r.code === 'BOT' || r.code === 'GAS';
            const showTm = tm && step >= 1;
            const c = hi || showTm ? colOf(r.code) : 'var(--field)';
            return (
              <g key={r.code}>
                {hi && <rect x={0} y={yi(i) - rowH / 2} width={W} height={rowH} fill={r.code === 'VER' ? 'rgba(58,91,255,0.12)' : 'rgba(0,210,190,0.1)'} />}
                <text x={34} y={yi(i) + 5} textAnchor="end" style={{ fontSize: 15 }}>{i + 1}</text>
                <text x={M.l - 14} y={yi(i) + 6} textAnchor="end" className={hi || showTm ? 'strong' : 'lbl'} style={{ fontSize: hi ? 18 : 16 }}>{r.code}</text>
                <line x1={x(adv(r.ciHigh))} x2={x(adv(r.ciLow))} y1={yi(i)} y2={yi(i)} stroke={c} strokeWidth={hi ? 4 : 2.5} strokeLinecap="round" opacity={hi || showTm ? 1 : 0.8} />
                <circle cx={x(adv(r.ratingS))} cy={yi(i)} r={hi ? 7.5 : 5} fill={c} stroke="#0a0e13" strokeWidth={1.5} />
                {hi && <text x={x(adv(r.ciLow)) + 14} y={yi(i) + 6} className="strong" style={{ fontSize: 17 }}>{sgn(adv(r.ratingS), 2)}</text>}
                {tm && (
                  <g style={{ transition: 'opacity .6s', opacity: showTm ? 1 : 0 }}>
                    <text x={r.code === 'BOT' ? x(adv(r.ciHigh)) - 14 : x(adv(r.ciLow)) + 14} y={yi(i) + 6} textAnchor={r.code === 'BOT' ? 'end' : 'start'} style={{ fontSize: 15, fill: 'var(--text-2)' }}>{ROLE[r.code]}</text>
                  </g>
                )}
              </g>
            );
          })}

          <Fade on={step >= 1}>
            <g transform={`translate(${x(0.27)} ${yi(9) - 6})`}>
              <rect width={x(0.75) - x(0.27)} height={150} rx={8} fill="#0a0e13" stroke="var(--amber)" strokeWidth={1.5} />
              <text x={14} y={32} className="strong" style={{ fontSize: 18, fill: 'var(--amber)' }}>No rank is separated</text>
              <text x={14} y={62} className="lbl" style={{ fontSize: 15 }}>Each driver's CI overlaps</text>
              <text x={14} y={85} className="lbl" style={{ fontSize: 15 }}>the next rank's. VER and</text>
              <text x={14} y={108} className="lbl" style={{ fontSize: 15 }}>HAM overlap between</text>
              <text x={14} y={131} className="lbl" style={{ fontSize: 15 }}>+0.25 and +0.34 s/lap.</text>
            </g>
          </Fade>
        </svg>
      </Panel>

      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 18, minWidth: 0 }}>
        <Panel label="2019 season rating" meta="s/lap vs teammate" style={{ flex: 'none' }} bodyStyle={{ display: 'flex', gap: 24 }}>
          {[ver, ham].map((r) => (
            <div key={r.code} className="kpi" style={{ flex: 1 }}>
              <div className="v" style={{ color: colOf(r.code), fontSize: 72 }}>{sgn(adv(r.ratingS), 2)}</div>
              <div className="l">{r.code} vs {r.teammate} · #{r.gapRank}/{r.nDrivers}</div>
              <div className="mono" style={{ fontSize: 16, color: 'var(--text-2)' }}>CI {sgn(adv(r.ciHigh), 2)} to {sgn(adv(r.ciLow), 2)}</div>
            </div>
          ))}
        </Panel>
        <Panel label={step >= 2 ? 'Corner skill' : 'How to read this'} meta={step >= 2 ? 'ms vs car benchmark' : undefined} style={{ flex: 1 }}
          bodyStyle={{ display: 'flex', flexDirection: 'column', justifyContent: 'center' }}>
          {step < 2 ? (
            <div style={{ fontSize: 24, lineHeight: 1.35, color: 'var(--text-2)' }}>
              Each rating is a gap to the driver's <b style={{ color: 'var(--text)' }}>own teammate</b>, not to the whole field. VER (vs GAS) and HAM (vs BOT) were measured against different people.
              <div style={{ marginTop: 12 }}>BOT and GAS mirror their teammates by construction, which is why GAS is last.</div>
            </div>
          ) : (
            <svg className="b-chart" viewBox={`0 0 ${CW} 330`} width="100%" height="100%" style={{ display: 'block' }}>
              {[-100, -50, 0, 50, 100].map((v) => (
                <g key={v}><line x1={cx(v)} x2={cx(v)} y1={34} y2={262} stroke={v === 0 ? 'rgba(255,255,255,0.3)' : 'rgba(255,255,255,0.07)'} />
                  <text x={cx(v)} y={286} textAnchor="middle">{v > 0 ? `+${v}` : v < 0 ? `−${-v}` : '0'}</text></g>
              ))}
              <text x={cx(0) - 6} y={20} textAnchor="end" style={{ fill: 'var(--red)' }}>← worse</text>
              <text x={cx(0) + 6} y={20} style={{ fill: 'var(--green)' }}>better →</text>
              <text x={CW - 20} y={316} textAnchor="end" style={{ fontSize: 14 }}>ms per corner phase (whisker ±1 SE)</text>
              {phases.map((p, i) => {
                const y0 = 70 + i * 78;
                return (
                  <g key={p.k}>
                    <text x={0} y={y0 + 4} className="strong" style={{ fontSize: 18 }}>{p.label}</text>
                    <text x={0} y={y0 + 24} style={{ fontSize: 14 }}>{p.sub}</text>
                    {corners.map((c, j) => {
                      const v = -(c[p.k] as number) * 1000, se = (c[p.se] as number) * 1000;
                      const yy = y0 - 12 + j * 26, col = c.code === 'VER' ? 'var(--rbr)' : 'var(--merc)';
                      return (
                        <g key={c.code}>
                          <rect x={Math.min(cx(0), cx(v))} y={yy} width={Math.abs(cx(v) - cx(0))} height={20} fill={col} rx={3} opacity={0.9} />
                          <line x1={cx(v - se)} x2={cx(v + se)} y1={yy + 10} y2={yy + 10} stroke="#fff" strokeWidth={2} />
                          <text x={v >= 0 ? cx(v + se) + 8 : cx(v - se) - 8} y={yy + 16} textAnchor={v >= 0 ? 'start' : 'end'} style={{ fontSize: 15, fill: 'var(--text)' }}>{c.code} {sgn(v, 0)}</text>
                        </g>
                      );
                    })}
                  </g>
                );
              })}
            </svg>
          )}
        </Panel>
      </div>
    </SlideFrame>
  );
}

export const slide: SlideDef = {
  id: 'know-driver', title: 'Know your driver', chapter: 'Know your driver', steps: 2, scene: 'driver', lap: 47,
  notes: `SPEAKER: Devsen
You are the driver performance analyst. Question: is it the driver or the car?
CLICK 0 [~15s]
Each row is a 2019 driver: how much faster or slower than his own teammate, per lap, with the 95% range. Verstappen tops it at +0.47 s. Hamilton is fifth at +0.12 s.

CLICK 1 [~10s]
The honest part: every range overlaps the next one. No rank is statistically separated, so "VER rates ahead" is a lean, not a proof.

CLICK 2 [~10s]
Corner by corner: VER is better on braking, mid-corner and exit. HAM is better on braking and mid-corner too but loses about 100 ms on exit. Neither has an edge that wins the race alone, so the answer is not on the driver.`,
  Component: KnowDriver,
};

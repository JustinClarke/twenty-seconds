import type { SlideDef, SlideProps } from '../deck/types';
import { SlideFrame, Kicker, Radio, Reveal } from '../ui/Chrome';
import { Panel } from '../ui/Panel';
import { PROJECT } from '../data/types';
import './a2-models.css';

const M = PROJECT.mlModels;
const S = PROJECT.mlSummary;

/** What each model predicts (ml/README.md, model_card.yml `models[].objective`). */
const PREDICTS: Record<string, [string, string]> = {
  degradation_regressor_p10: ['Pace lost over the next 5 laps, optimistic case', 'quantile p10'],
  degradation_regressor_p50: ['Pace lost over the next 5 laps, median', 'quantile p50'],
  degradation_regressor_p90: ['Pace lost over the next 5 laps, pessimistic case', 'quantile p90'],
  cliff_classifier: ['Laps until the tyre cliff: 0-2 · 3-5 · 6+ · none', 'classifier'],
  stint_life_regressor: ['Laps of life left in this stint', 'survival (AFT)'],
};
const METRIC: Record<string, string> = { pinball: 'Pinball loss', macro_f1: 'Macro-F1', aft_nloglik: 'Neg. log-lik' };
/** Relative gain over the per-cohort baseline, positive = better (direction-aware). */
const gain = (m: (typeof M)[number]) => (m.higherIsBetter ? (m.eval - m.baseline) / m.baseline : (m.baseline - m.eval) / m.baseline);
const dp = (n: number) => n.toFixed(3);

/** Season-grouped expanding-window CV: ml/src/train.py `_season_folds`, docs/ml/validation.mdx. */
const FOLDS = [2021, 2022, 2023, 2024, 2025];
const YEARS = [...S.trainingSeasons, 2026];

function Timeline() {
  const x0 = 70, cw = 118, rh = 28, top = 34;
  const X = (y: number) => x0 + (y - 2018) * cw;
  return (
    <svg className="a2__svg" viewBox="0 0 1160 190" width="100%" style={{ display: 'block' }}>
      {YEARS.map((y) => <text key={y} x={X(y) + cw / 2} y={20} textAnchor="middle" style={{ fill: y === 2026 ? '#ffb81c' : '#7d8a97' }}>{y}</text>)}
      {FOLDS.map((v, i) => (
        <g key={v}>
          <text x={x0 - 12} y={top + i * rh + 19} textAnchor="end">fold {i + 1}</text>
          <rect x={X(2018)} y={top + i * rh} width={(v - 2018) * cw - 3} height={rh - 5} rx={4} fill="rgba(181,92,255,0.35)" stroke="#b55cff" />
          <rect x={X(v)} y={top + i * rh} width={cw - 3} height={rh - 5} rx={4} fill={v === 2025 ? '#ffb81c' : 'rgba(255,184,28,0.55)'} />
          {v === 2025 && <text x={X(v) + cw / 2} y={top + i * rh + 19} textAnchor="middle" style={{ fill: '#05070a', fontWeight: 700 }}>headline</text>}
        </g>
      ))}
      <rect x={X(2026)} y={top} width={cw - 3} height={5 * rh - 5} rx={4} fill="none" stroke="#ffb81c" strokeDasharray="6 5" strokeWidth={2} />
      <text x={X(2026) + cw / 2} y={top + 2 * rh + 10} textAnchor="middle" style={{ fill: '#ffb81c' }}>holdout</text>
      <text x={X(2026) + cw / 2} y={top + 2 * rh + 30} textAnchor="middle" style={{ fill: '#ffb81c' }}>no races yet</text>
      <g transform={`translate(${X(2018)}, ${top + 5 * rh + 14})`}>
        <rect width={22} height={14} rx={3} fill="rgba(181,92,255,0.35)" stroke="#b55cff" /><text x={30} y={12}>train (whole seasons)</text>
        <rect x={260} width={22} height={14} rx={3} fill="rgba(255,184,28,0.55)" /><text x={290} y={12}>validate (next season, unseen)</text>
      </g>
    </svg>
  );
}

function A2Models({ step }: SlideProps) {
  return (
    <SlideFrame
      kicker={<Kicker n="A2" chapter="Appendix · The five models" />}
      title={<>Five tyre models, each tested on a <em>season they never saw</em></>}
      radio={<Radio who="Model card" tone="purple">All five beat a per-cohort baseline on the 2025 fold. That fold is a validation set, not a true holdout.</Radio>}
      source="Source: ml/model_card.yml v14 (project.json mlModels). Eval = final fold 2025; baseline = per-cohort. Scored on the pre-bump label."
    >
      <div className="a2">
        <div style={{ height: 236, flex: 'none' }}>
          <Panel label="Validation · season-grouped time-series CV" meta={`${S.trainingSeasons[0]}-${S.trainingSeasons[S.trainingSeasons.length - 1]} · ${S.nTrainingRows.toLocaleString('en-GB')} rows · ${S.featureCount} features`} variant="model" style={{ height: '100%' }} bodyStyle={{ overflow: 'hidden' }}>
            <div className="a2__top">
              <Timeline />
              <ul className="a2__pts">
                <li><b>No shuffling.</b> Whole seasons move together; each fold validates on the next year.</li>
                <li><b>2025 headline.</b> Train 2018-24, test 2025. It also admitted features, so it is a validation fold.</li>
                <li><b>2026 holdout.</b> Reserved; scores switch to it when races are ingested.</li>
              </ul>
            </div>
          </Panel>
        </div>
        <Reveal at={1} step={step} style={{ flex: 1, minHeight: 0, display: 'flex' }}>
          <Panel label="Headline metric vs baseline" meta="eval fold 2025" variant="model" style={{ flex: 1 }}>
            <table className="a2__tbl">
              <thead>
                <tr>
                  <th>Model</th><th>Predicts</th><th>Metric</th><th className="n">Baseline</th><th className="n">Model</th><th className="n">CV mean</th><th>Better than baseline by</th>
                </tr>
              </thead>
              <tbody>
                {M.map((m) => {
                  const g = gain(m);
                  const [what, kind] = PREDICTS[m.name] ?? [m.family, m.kind];
                  return (
                    <tr key={m.name}>
                      <td><span className="a2__name">{m.name.replace('degradation_regressor_', 'degradation_')}</span><span className="a2__tag">{kind}</span></td>
                      <td className="a2__pred">{what}</td>
                      <td>{METRIC[m.metric] ?? m.metric}<span className="a2__tag">{m.higherIsBetter ? 'higher is better' : 'lower is better'}</span></td>
                      <td className="n">{dp(m.baseline)}</td>
                      <td className="n a2__good">{dp(m.eval)}</td>
                      <td className="n">{dp(m.cv)}</td>
                      <td><div className="a2__bar"><i style={{ width: `${Math.min(100, Math.abs(g) * 100)}%` }} /><span style={Math.abs(g) > 0.6 ? { right: 10, left: 'auto' } : { left: `calc(${Math.abs(g) * 100}% + 8px)` }}>{g >= 0 ? '+' : '−'}{(Math.abs(g) * 100).toFixed(0)}%</span></div></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </Panel>
        </Reveal>
      </div>
    </SlideFrame>
  );
}

export const slide: SlideDef = {
  id: 'a2-models', title: 'A2 · The five models', chapter: 'Appendix', steps: 1, scene: 'sim', lap: null, appendix: true,
  notes: `Q&A backup. Click 0: we validate by season, never by shuffling laps. Train on earlier years, test on the next, five folds. The headline is the 2025 fold. Be honest: 2025 also helped choose features, so it is a validation fold. 2026 is the real holdout and has no races yet.
Click 1: all five models beat a per-cohort baseline. Pinball loss for the p10/p50/p90 trio falls 12 to 31 percent, the cliff classifier roughly doubles macro-F1 (0.388 vs 0.196), stint-life improves 8 percent. Not available in the data layer: per-model p-values; the model card reports 5 of 5 folds won for every model. The scores come from the pre-bump label, so they are not rebuilt on the final label.`,
  Component: A2Models,
};

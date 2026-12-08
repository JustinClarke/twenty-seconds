import type { ReactNode } from 'react';
import type { SlideDef, SlideProps } from '../deck/types';
import { SlideFrame, Kicker, Radio, Reveal } from '../ui/Chrome';
import { TrackMap } from '../world/TrackMap';
import { CAR, DRIVER, PROJECT, TRAFFIC, RACE } from '../data/types';
import { breakEven } from './_a/shared';
import './four-questions.css';

const S = { stroke: '#dfe8ee', strokeWidth: 3.2, fill: 'none', strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const };
const ACC = '#00d2be';

/** hand-drawn, line-art icons (no assets) */
function CarIcon() {
  return (
    <svg viewBox="0 0 300 100">
      <path {...S} d="M20 70 L20 56 L52 54 L96 50 L130 40 L150 30 L172 30 L184 40 L214 44 L262 52 L276 56 L276 70" />
      <path {...S} d="M150 30 L158 18 L176 18 L184 30" stroke={ACC} />
      <path {...S} d="M12 36 L12 56 M12 36 L40 36" />
      <path {...S} d="M252 22 L286 22 M258 22 L258 54" />
      <path {...S} d="M104 72 L196 72" />
      <circle cx="78" cy="72" r="22" {...S} fill="#0b0d10" /><circle cx="78" cy="72" r="8" {...S} stroke={ACC} />
      <circle cx="226" cy="72" r="22" {...S} fill="#0b0d10" /><circle cx="226" cy="72" r="8" {...S} stroke={ACC} />
    </svg>
  );
}
function HelmetIcon() {
  return (
    <svg viewBox="0 0 140 110">
      <path {...S} d="M16 78 C10 40 38 12 76 12 C108 12 130 36 128 68 L128 86 C128 92 122 96 116 96 L40 96 C28 96 18 90 16 78 Z" />
      <path {...S} stroke={ACC} d="M62 52 L126 52 C128 52 128 70 126 70 L66 70 C56 70 54 54 62 52 Z" />
      <path {...S} d="M30 96 L30 106 L100 106 L100 96" />
      <path {...S} d="M40 40 C52 26 74 22 92 26" opacity="0.6" />
    </svg>
  );
}
function TyreIcon2() {
  return (
    <svg viewBox="0 0 130 130">
      <circle cx="65" cy="65" r="58" {...S} fill="#0b0d10" strokeWidth="5" />
      <circle cx="65" cy="65" r="40" {...S} stroke={ACC} />
      <circle cx="65" cy="65" r="14" {...S} />
      {Array.from({ length: 12 }, (_, i) => { const a = (i / 12) * Math.PI * 2; return <line key={i} x1={65 + Math.cos(a) * 46} y1={65 + Math.sin(a) * 46} x2={65 + Math.cos(a) * 55} y2={65 + Math.sin(a) * 55} {...S} strokeWidth="3" />; })}
      <path {...S} d="M65 51 L65 25 M79 65 L105 65 M65 79 L65 105 M51 65 L25 65" opacity="0.55" strokeWidth="2.4" />
    </svg>
  );
}
function TrackIcon() {
  return <TrackMap showField={false} highlight={[]} color={ACC} width={26} style={{ height: '100%', width: 'auto' }} />;
}

const nRaces = new Set(CAR.pace2019.map((r) => r.raceId)).size;
const nTeams = new Set(CAR.pace2019.map((r) => r.team)).size;

interface Q { n: string; chapter: string; icon: ReactNode; q: string; role: string; data: ReactNode }
const QS: Q[] = [
  { n: '02', chapter: 'Know your car', icon: <CarIcon />, q: 'Is our car faster? By how much?', role: 'Performance engineer',
    data: <>structural pace<br /><span>{nRaces} races · {nTeams} teams · 2019</span></> },
  { n: '03', chapter: 'Know your driver', icon: <HelmetIcon />, q: 'Is it the driver or the car?', role: 'Driver performance analyst',
    data: <>teammate-relative ratings<br /><span>{DRIVER.ratings2019.length} drivers · 2019 season</span></> },
  { n: '04', chapter: 'Know your tyres', icon: <TyreIcon2 />, q: 'What are fresh tyres worth per lap?', role: 'Tyre engineer',
    data: <>wear model + stint pace<br /><span>{RACE.meta.laps} laps · both cars</span></> },
  { n: '05', chapter: 'Know your circuit', icon: <TrackIcon />, q: 'Can we pass on track?', role: 'Trackside analyst',
    data: <>overtaking difficulty<br /><span>{TRAFFIC.circuitDifficulty.hungaroring.of} venues · 2018–{PROJECT.live.seasonTo}</span></> },
];

function Gauge({ perLap }: { perLap: number }) {
  const W = 860, x0 = 20, x1 = W - 20, MAX = 2, sx = (v: number) => x0 + (v / MAX) * (x1 - x0), tx = sx(perLap);
  return (
    <svg className="fq__gauge" viewBox={`0 0 ${W} 116`} style={{ width: '100%', height: 'auto' }}>
      <rect x={x0} y={56} width={tx - x0} height={20} rx={4} fill="rgba(255,70,85,0.38)" />
      <rect x={tx} y={56} width={x1 - tx} height={20} rx={4} fill="rgba(34,214,107,0.38)" />
      <text x={x0 + 2} y={44} fontSize={17} fill="#ff8d97" letterSpacing="0.08em">STOP COSTS THE RACE</text>
      <text x={x1} y={44} fontSize={17} fill="#6fe6a1" textAnchor="end" letterSpacing="0.08em">STOP CAN WIN IT</text>
      <line x1={tx} x2={tx} y1={30} y2={90} stroke="var(--amber)" strokeWidth={4} />
      <text x={tx} y={20} fontSize={24} fontWeight={700} fill="var(--amber)" textAnchor="middle">~{perLap.toFixed(1)} s/lap needed</text>
      {[0, 0.5, 1, 1.5, 2].map((v) => <g key={v}><line x1={sx(v)} x2={sx(v)} y1={76} y2={84} stroke="#6b7886" strokeWidth={2} /><text x={sx(v)} y={104} fontSize={16} fill="#8a97a4" textAnchor={v === 2 ? 'end' : 'middle'}>{v === 0 ? '0' : v === 2 ? '2.0 s/lap' : v.toFixed(1)}</text></g>)}
      
    </svg>
  );
}

function FourQuestions({ step }: SlideProps) {
  const be = breakEven();
  return (
    <SlideFrame
      kicker={<Kicker n="01" chapter="The call" role="Chief strategist" />}
      title={<>To make the call, you need <em>four answers</em></>}
      radio={<Radio tone="amber">Four questions, one number: if fresh tyres are worth more than about {be.perLap.toFixed(1)} s a lap, the stop can win the race.</Radio>}
      source={`Source: race.gapHamVer (gap at end of lap ${be.outLap}, after HAM's stop) · race.meta.laps · car, driver, tyres and traffic tables (dataset lines above). Break-even = ${be.gapAfter.toFixed(1)} s ÷ ${be.lapsToCatch} laps.`}
      bodyStyle={{ flexDirection: 'column', gap: 0 }}
    >
      <div className="fq__cards">
        {QS.map((c, i) => (
          <Reveal key={c.n} at={i + 1} step={step} style={{ flex: 1, minWidth: 0, display: 'flex' }}>
            <div className="fq__card" style={{ width: '100%' }}>
              <div className="fq__chap"><span className="n">{c.n}</span>{c.chapter}</div>
              <div className="fq__icon">{c.icon}</div>
              <p className="fq__q">{c.q}</p>
              <div className="fq__role">Your role<b>{c.role}</b></div>
              <div className="fq__rule" />
              <div className="fq__data-l">Answered by</div>
              <div className="fq__data">{c.data}</div>
            </div>
          </Reveal>
        ))}
      </div>
      <Reveal at={5} step={step}>
        <div className="fq__bar">
          <div className="fq__bar-t"><small>…and one number decides it</small>What fresh tyres are worth per lap, versus the <b>~{be.perLap.toFixed(1)} s per lap</b> we need.<em style={{ display: 'block', fontStyle: 'normal', fontFamily: 'var(--f-mono)', fontSize: 16, letterSpacing: '0.04em', color: 'var(--text-2)', marginTop: 8 }}>{be.gapAfter.toFixed(1)} s gap after the stop ÷ {be.lapsToCatch} laps to win it back · a payback decision: invest now, recover per lap</em></div>
          <Gauge perLap={be.perLap} />
        </div>
      </Reveal>
    </SlideFrame>
  );
}

export const slide: SlideDef = {
  id: 'four-questions', title: 'To make the call, you need four answers', chapter: 'The call', steps: 5, scene: 'pitwall', lap: 47,
  notes: `SPEAKER: Justin
CLICK 0 [~4s]
You have voted on instinct. A strategist needs four answers, each a job in the pit lane.

CLICK 1, car [~4s]
Know your car. Is the Mercedes faster, and by how much?

CLICK 2, driver [~4s]
Know your driver. Is it the driver or the car?

CLICK 3, tyres [~4s]
Know your tyres. What is a fresh set worth per lap?

CLICK 4, circuit [~4s]
Know your circuit. Can we pass at the Hungaroring? Say each role name; you will play it.

CLICK 5, the one number [~10s]
All four feed one number. After a stop Hamilton rejoins 19.2 s behind with 21 laps to win it back: about 0.9 s a lap. Payback logic: cost divided by laps left is the return you need each lap. Below it the stop costs the race, above it the stop can win it. Hold that number.`,
  Component: FourQuestions,
};

import { useDeck } from '../deck/context';
import type { SceneId } from '../deck/types';
import { TrackMap } from './TrackMap';
import './world.css';

/**
 * The background world. Every scene is a lighting state of the same place: the Hungaroring.
 * The track (real telemetry) is the constant; the camera moves between scenes, and the cars
 * sit where they really were at the end of the slide's lap.
 */
const SCENES: SceneId[] = ['black', 'pitwall', 'factory', 'driver', 'tyres', 'circuit', 'sim', 'race', 'podium'];

/** where the track sits for each scene on the 1920x1080 stage */
const CAMERA: Record<SceneId, { x: number; y: number; w: number; o: number }> = {
  black:   { x: 680,  y: 230, w: 560, o: 0.10 },
  pitwall: { x: 1150, y: 170, w: 680, o: 0.22 },
  factory: { x: 1460, y: 610, w: 400, o: 0 },
  driver:  { x: 1460, y: 610, w: 400, o: 0 },
  tyres:   { x: 1460, y: 610, w: 400, o: 0 },
  circuit: { x: 1040, y: 140, w: 760, o: 0 },
  sim:     { x: 1460, y: 610, w: 400, o: 0 },
  race:    { x: 1110, y: 160, w: 700, o: 0 },
  podium:  { x: 1380, y: 560, w: 460, o: 0 },
};

export function World({ scene, lap }: { scene: SceneId; lap: number | null; slideId: string; step: number }) {
  const { capture } = useDeck();
  const cam = CAMERA[scene];
  return (
    <div className={`world ${capture ? 'still' : ''}`} aria-hidden>
      {SCENES.map((s) => (
        <div key={s} className={`world-scene ws-${s}`} style={{ opacity: s === scene ? 1 : 0 }}>
          {s === 'factory' && <Streamlines />}
          {s === 'podium' && <div className="ws-podium-sun" />}
          {s === 'tyres' && <div className="ws-tyres-haze" />}
        </div>
      ))}
      <div className="world-track" style={{ transform: `translate(${cam.x}px, ${cam.y}px)`, width: cam.w, opacity: cam.o }}>
        <TrackMap lap={lap ?? 47} highlight={scene === 'black' ? [] : ['HAM', 'VER']} showField={scene !== 'black'}
          color="rgba(255,255,255,0.9)" width={12} labelSize={30} dotSize={10} style={{ width: '100%', height: 'auto', display: 'block' }} />
      </div>
      <div className="world-vignette" />
      <div className="world-grain" />
    </div>
  );
}

function Streamlines() {
  return (
    <svg className="ws-streams" viewBox="0 0 1920 1080" preserveAspectRatio="none">
      {Array.from({ length: 16 }, (_, i) => {
        const y = 120 + i * 58;
        const a = 18 + (i % 5) * 9;
        return <path key={i} d={`M -100 ${y} C 500 ${y - a}, 900 ${y + a}, 1300 ${y - a * 0.6} S 1900 ${y + a * 0.4}, 2100 ${y}`} style={{ animationDelay: `${-i * 0.7}s` }} />;
      })}
    </svg>
  );
}

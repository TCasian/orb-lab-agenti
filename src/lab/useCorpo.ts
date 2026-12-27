import { useEffect, useState } from 'react';
import type { OrbHandPose, OrbMood, OrbMouthMode, OrbRotation } from '../components/OrbMascot';
import type { RoomInteractionMode } from '../components/stanzaTipi';

/** L'aspetto di Orb: umore, mani, bocca, e come la si guarda. */
export type BackdropMode = 'dark' | 'transparent' | 'light';
export type StageMode = 'room' | 'solo';
export type SizeOption = 140 | 240 | 320;
export type SpeedOption = 0.7 | 1 | 1.4;

export function useCorpo() {
  const [stageMode, setStageMode] = useState<StageMode>('room');
  const [roomMode, setRoomMode] = useState<RoomInteractionMode>('interact');
  const [backdrop, setBackdrop] = useState<BackdropMode>('dark');
  const [size, setSize] = useState<SizeOption>(320);
  const [speed, setSpeed] = useState<SpeedOption>(1);
  const [mood, setMood] = useState<OrbMood>('curious');
  const [mouth, setMouth] = useState<OrbMouthMode>('talk');
  const [handPose, setHandPose] = useState<OrbHandPose>('auto');
  const [rotation, setRotation] = useState<OrbRotation>({ yaw: 0, pitch: 0, roll: 0 });
  const [autoSpin, setAutoSpin] = useState(false);
  useEffect(() => {
    if (!autoSpin) return;
    let raf = 0;
    let last = performance.now();
    const step = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      setRotation((prev) => ({
        ...prev,
        yaw: (prev.yaw + dt * 65) % 360,
      }));
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [autoSpin]);
  return { stageMode, setStageMode, roomMode, setRoomMode, backdrop, setBackdrop, size, setSize, speed, setSpeed, mood, setMood, mouth, setMouth, handPose, setHandPose, rotation, setRotation, autoSpin, setAutoSpin };
}

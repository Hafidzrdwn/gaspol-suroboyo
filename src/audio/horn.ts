import type { VehicleClass } from '../sim/types';
import { soundBus } from './soundBus';

/** Klakson motor satu nada, klakson mobil dua nada yang dibunyikan bersama. */
const NOTES_HZ: Record<VehicleClass, readonly number[]> = { bike: [515], car: [405, 508] };
const GAIN: Record<VehicleClass, number> = { bike: 0.16, car: 0.13 };
const RAMP_S = 0.015;
const BRIGHTNESS_HZ = 2600;

/** Berbunyi selama tombolnya ditahan. */
export class Horn {
  private stopSound: (() => void) | null = null;

  hold(isHeld: boolean, cls: VehicleClass): void {
    if (isHeld === (this.stopSound !== null)) return;
    if (isHeld) this.stopSound = startHorn(cls);
    else {
      this.stopSound?.();
      this.stopSound = null;
    }
  }
}

function startHorn(cls: VehicleClass): (() => void) | null {
  const bus = soundBus();
  if (!bus) return null;
  const { context, out } = bus;
  const volume = context.createGain();
  volume.gain.setValueAtTime(0, context.currentTime);
  volume.gain.linearRampToValueAtTime(GAIN[cls], context.currentTime + RAMP_S);
  const filter = context.createBiquadFilter();
  filter.frequency.value = BRIGHTNESS_HZ;
  filter.connect(volume).connect(out);
  const reeds = NOTES_HZ[cls].flatMap((hertz) =>
    // Dua gelombang yang sedikit sumbang terdengar seperti membran klakson.
    [1, 1.006].map((detune) => {
      const reed = context.createOscillator();
      reed.type = 'sawtooth';
      reed.frequency.value = hertz * detune;
      reed.connect(filter);
      reed.start();
      return reed;
    }),
  );
  return () => {
    const end = context.currentTime + RAMP_S;
    volume.gain.cancelScheduledValues(context.currentTime);
    volume.gain.setTargetAtTime(0, context.currentTime, RAMP_S / 3);
    for (const reed of reeds) reed.stop(end + RAMP_S);
  };
}

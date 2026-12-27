import type { ImpactTier } from '../sim/damage';
import type { VehicleClass } from '../sim/types';
import { hiss, tone } from './shortSounds';
import { soundBus } from './soundBus';
import { playVoice, type Voice } from './soundPack';

/** Benturan sekeras ini sudah memakai volume penuh. */
const LOUDEST_MS = 20;
/** Kaca retak sesaat setelah bodinya tertekuk. */
const GLASS_AFTER_S = 0.04;

const loudness = (speed: number, quiet: number, full: number) =>
  quiet + (full - quiet) * Math.min(1, speed / LOUDEST_MS);

/** Hentakan rendah yang terasa di dada, untuk semua bahan. */
function thud(gain: number, decayS: number): void {
  const bus = soundBus();
  if (!bus) return;
  tone(bus, 'sine', 120, 42, { gain, decayS });
  hiss(bus, 'lowpass', 700, 0.5, { gain: gain * 0.6, decayS: decayS * 0.7 });
}

const TAP: Record<VehicleClass, Voice> = { car: { clip: 'carTap' }, bike: { clip: 'plastic', rate: 1.35 } };
const CRASH: Record<VehicleClass, Voice> = { car: { clip: 'carCrash' }, bike: { clip: 'bikeCrash' } };

/** Bodi kendaraan pemain. Hanya mobil yang punya kaca, dan retaknya mulai dari benturan `hard`. */
export function playBodyHit(cls: VehicleClass, tier: ImpactTier, speed: number): void {
  if (tier === 'none') return;
  const gain = loudness(speed, 0.2, 0.9);
  if (tier === 'light') {
    thud(gain * 0.7, 0.16);
    playVoice(TAP[cls], gain);
    return;
  }
  thud(gain, tier === 'severe' ? 0.5 : 0.22);
  playVoice({ ...CRASH[cls], rate: tier === 'severe' ? 0.88 : 1.05 }, gain);
  if (cls === 'car') playVoice({ clip: 'glass' }, gain * (tier === 'severe' ? 0.6 : 0.35), GLASS_AFTER_S);
}

/** Benda yang ditabrak, pecah atau tidak. */
export function playStruck(voice: Voice, speed: number): void {
  const gain = loudness(speed, 0.18, 0.75);
  if (!playVoice(voice, gain)) thud(gain, 0.18);
}

/** Ban menghantam lubang, polisi tidur, atau kerb. `strength` 0 sampai 1. */
export function playThump(strength: number): void {
  const bus = soundBus();
  if (!bus) return;
  tone(bus, 'sine', 95, 48, { gain: 0.12 + 0.5 * strength, decayS: 0.13 });
  hiss(bus, 'lowpass', 420, 0.5, { gain: 0.08 + 0.25 * strength, decayS: 0.09 });
}

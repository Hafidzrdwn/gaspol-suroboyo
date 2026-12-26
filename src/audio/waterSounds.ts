import { between, hiss, tone } from './shortSounds';
import { soundBus } from './soundBus';

/** Hantaman sekeras ini sudah memakai volume penuh. */
const LOUDEST_MS = 13;

/** Tamparan ke air, semburan yang naik, lalu hujan percikan yang jatuh lagi. */
export function playSplash(speed: number): void {
  const bus = soundBus();
  if (!bus) return;
  const gain = 0.35 + 0.65 * Math.min(1, speed / LOUDEST_MS);
  tone(bus, 'sine', 88, 34, { gain: gain * 0.9, decayS: 0.4 });
  hiss(bus, 'lowpass', 900, 0.4, { gain, decayS: 0.5 });
  hiss(bus, 'bandpass', 2300, 0.5, { gain: gain * 0.55, decayS: 0.9, delayS: 0.05 });
  hiss(bus, 'highpass', 3600, 0.5, { gain: gain * 0.2, decayS: 1.5, delayS: 0.3 });
  for (let i = 0; i < 9; i++)
    hiss(bus, 'bandpass', between(700, 2400), 3, {
      gain: gain * between(0.06, 0.16),
      decayS: between(0.04, 0.12),
      delayS: between(0.6, 1.7),
    });
}

/** Beberapa letupan gelembung. Nadanya naik karena gelembung mengecil saat pecah. */
export function playBubbles(): void {
  const bus = soundBus();
  if (!bus) return;
  for (let i = 0; i < 3; i++) {
    const hertz = between(150, 420);
    tone(bus, 'sine', hertz, hertz * between(1.6, 2.4), {
      gain: between(0.05, 0.13),
      decayS: between(0.05, 0.11),
      delayS: between(0, 0.3),
    });
  }
}

import type { ImpactTier } from '../sim/damage';
import { type SoundBus, soundBus } from './soundBus';

const SILENT = 0.0001;
const ATTACK_S = 0.004;
/** Benturan sekeras ini sudah memakai volume penuh. */
const LOUDEST_MS = 20;

interface Shape {
  gain: number;
  decayS: number;
  /** Detik dari sekarang. */
  delayS?: number;
}

/** Hentakan volume yang meluruh. Mengembalikan simpul untuk disambungi sumber suaranya. */
function envelope({ context, out }: SoundBus, { gain, decayS, delayS = 0 }: Shape) {
  const start = context.currentTime + delayS;
  const end = start + ATTACK_S + decayS;
  const node = context.createGain();
  node.gain.setValueAtTime(SILENT, start);
  node.gain.exponentialRampToValueAtTime(Math.max(SILENT, gain), start + ATTACK_S);
  node.gain.exponentialRampToValueAtTime(SILENT, end);
  node.connect(out);
  return { node, start, end };
}

/** Derau yang disaring: rendah untuk bodi, tengah untuk plat, tinggi untuk kaca. */
function hiss(bus: SoundBus, type: BiquadFilterType, hertz: number, q: number, shape: Shape): void {
  const { node, start, end } = envelope(bus, shape);
  const source = bus.context.createBufferSource();
  source.buffer = bus.noise;
  source.loop = true;
  const filter = bus.context.createBiquadFilter();
  filter.type = type;
  filter.frequency.value = hertz;
  filter.Q.value = q;
  source.connect(filter).connect(node);
  source.start(start, Math.random());
  source.stop(end);
}

function tone(bus: SoundBus, type: OscillatorType, from: number, to: number, shape: Shape): void {
  const { node, start, end } = envelope(bus, shape);
  const source = bus.context.createOscillator();
  source.type = type;
  source.frequency.setValueAtTime(from, start);
  source.frequency.exponentialRampToValueAtTime(to, end);
  source.connect(node);
  source.start(start);
  source.stop(end);
}

const between = (low: number, high: number) => low + Math.random() * (high - low);

function glass(bus: SoundBus, gain: number, pieces: number): void {
  hiss(bus, 'highpass', 4500, 0.7, { gain: gain * 0.5, decayS: 0.22 });
  for (let i = 0; i < pieces; i++) {
    const hertz = between(2600, 7200);
    tone(bus, 'sine', hertz, hertz * 0.97, {
      gain: gain * between(0.08, 0.2),
      decayS: between(0.05, 0.2),
      delayS: between(0.02, 0.5),
    });
  }
}

/** Plat yang melengkung: beberapa nada sumbang yang cepat mati. */
function metal(bus: SoundBus, gain: number): void {
  const base = between(150, 210);
  for (const ratio of [1, 1.51, 2.27, 3.13])
    tone(bus, 'square', base * ratio, base * ratio * 0.8, { gain: (gain * 0.14) / ratio, decayS: 0.25 });
  hiss(bus, 'bandpass', 1900, 1.1, { gain: gain * 0.7, decayS: 0.16 });
}

/** Tiga tingkat benturan kendaraan. */
export function playImpact(tier: ImpactTier, speed: number): void {
  const bus = soundBus();
  if (!bus || tier === 'none') return;
  const gain = 0.25 + 0.75 * Math.min(1, speed / LOUDEST_MS);
  tone(bus, 'sine', 120, 42, { gain, decayS: tier === 'severe' ? 0.5 : 0.2 });
  hiss(bus, 'lowpass', 700, 0.5, { gain: gain * 0.8, decayS: tier === 'severe' ? 0.4 : 0.14 });
  metal(bus, tier === 'light' ? gain * 0.4 : gain);
  if (tier === 'light') return;
  glass(bus, gain, tier === 'severe' ? 16 : 7);
  if (tier !== 'severe') return;
  // Serpihan berjatuhan setelah benturan utamanya.
  for (let i = 0; i < 7; i++)
    hiss(bus, 'bandpass', between(900, 3200), 3, {
      gain: between(0.06, 0.2),
      decayS: between(0.03, 0.09),
      delayS: between(0.25, 1.1),
    });
}

export type Material = 'pottery' | 'wood' | 'plastic' | 'metal' | 'concrete';

/** Benda jalan yang pecah, terguling, atau roboh. */
export function playSmash(material: Material, speed: number): void {
  const bus = soundBus();
  if (!bus) return;
  const gain = 0.15 + 0.45 * Math.min(1, speed / LOUDEST_MS);
  if (material === 'metal') metal(bus, gain * 1.4);
  if (material === 'plastic') {
    tone(bus, 'triangle', 240, 110, { gain, decayS: 0.12 });
    hiss(bus, 'bandpass', 900, 1.4, { gain, decayS: 0.08 });
  }
  if (material === 'concrete') {
    tone(bus, 'sine', 95, 45, { gain: gain * 1.4, decayS: 0.22 });
    hiss(bus, 'lowpass', 1100, 0.6, { gain, decayS: 0.2 });
  }
  if (material !== 'pottery' && material !== 'wood') return;
  const [low, high] = material === 'pottery' ? [1300, 3100] : [320, 900];
  for (let i = 0; i < 6; i++)
    hiss(bus, 'bandpass', between(low, high), 5, {
      gain: gain * 2,
      decayS: between(0.03, 0.1),
      delayS: i === 0 ? 0 : between(0, 0.3),
    });
}

/** Ban menghantam lubang, polisi tidur, atau kerb. `strength` 0 sampai 1. */
export function playThump(strength: number): void {
  const bus = soundBus();
  if (!bus) return;
  tone(bus, 'sine', 95, 48, { gain: 0.12 + 0.5 * strength, decayS: 0.13 });
  hiss(bus, 'lowpass', 420, 0.5, { gain: 0.08 + 0.25 * strength, decayS: 0.09 });
}

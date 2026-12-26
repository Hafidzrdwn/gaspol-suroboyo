import type { SoundBus } from './soundBus';

const SILENT = 0.0001;
const ATTACK_S = 0.004;

export interface Shape {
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
export function hiss(bus: SoundBus, type: BiquadFilterType, hertz: number, q: number, shape: Shape): void {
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

export function tone(bus: SoundBus, type: OscillatorType, from: number, to: number, shape: Shape): void {
  const { node, start, end } = envelope(bus, shape);
  const source = bus.context.createOscillator();
  source.type = type;
  source.frequency.setValueAtTime(from, start);
  source.frequency.exponentialRampToValueAtTime(to, end);
  source.connect(node);
  source.start(start);
  source.stop(end);
}

export const between = (low: number, high: number) => low + Math.random() * (high - low);

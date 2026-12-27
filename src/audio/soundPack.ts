import { between } from './shortSounds';
import { soundBus, soundOpened } from './soundBus';

/** Nama kelompok bunyi di `data/sounds.json`. */
export type ClipName =
  | 'clay'
  | 'stone'
  | 'plastic'
  | 'wood'
  | 'pole'
  | 'sheet'
  | 'tree'
  | 'carTap'
  | 'carCrash'
  | 'bikeCrash'
  | 'glass';

export interface Voice {
  clip: ClipName;
  /** Di bawah 1 lebih rendah dan lebih panjang, seperti benda yang lebih besar. */
  rate?: number;
}

interface PackIndex {
  /** Letak ketukan penanda di awal berkas. */
  markS: number;
  /** Awal dan lama tiap variasi, dalam detik. */
  clips: Record<ClipName, [number, number][]>;
}

const FOLDER = '/sounds';
const MARK_LEVEL = 0.3;
const MARK_WITHIN_S = 0.35;
/** Potongan dimulai sedikit lebih awal supaya hentakannya tidak terpotong. */
const LEAD_S = 0.005;
const RATE_SPREAD = 0.06;

let pack: { buffer: AudioBuffer; index: PackIndex; shiftS: number } | null = null;
const lastTake = new Map<ClipName, number>();

/** Tiap browser menambah jeda MP3 yang berbeda di awal berkas, jadi dihitung dari ketukan penandanya. */
function shiftOf(buffer: AudioBuffer, { markS }: PackIndex): number {
  const head = buffer.getChannelData(0).subarray(0, Math.round(MARK_WITHIN_S * buffer.sampleRate));
  const found = head.findIndex((v) => Math.abs(v) > MARK_LEVEL);
  return found < 0 ? 0 : found / buffer.sampleRate - markS;
}

/** Dipanggil setelah kota tampil. Kalau gagal, game tetap jalan dengan bunyi sederhana. */
export async function loadSounds(): Promise<void> {
  if (pack) return;
  const [index, sound] = await Promise.all([fetch(`${FOLDER}/crash.json`), fetch(`${FOLDER}/crash.mp3`)]);
  if (!index.ok || !sound.ok) return;
  const [parsed, bytes] = await Promise.all([index.json() as Promise<PackIndex>, sound.arrayBuffer()]);
  const context = await soundOpened;
  const buffer = await context.decodeAudioData(bytes);
  pack = { buffer, index: parsed, shiftS: shiftOf(buffer, parsed) };
}

/** Variasi acak yang tidak pernah sama dua kali berturut-turut. */
function pickTake(clip: ClipName, count: number): number {
  const last = lastTake.get(clip) ?? Math.floor(Math.random() * count);
  const take = (last + 1 + Math.floor(Math.random() * (count - 1))) % count;
  lastTake.set(clip, take);
  return take;
}

/** `false` kalau rekamannya belum siap. */
export function playVoice({ clip, rate = 1 }: Voice, gain: number, delayS = 0): boolean {
  const bus = soundBus();
  if (!bus || !pack) return false;
  const takes = pack.index.clips[clip];
  const [startS, lengthS] = takes[pickTake(clip, takes.length)]!;
  const source = bus.context.createBufferSource();
  source.buffer = pack.buffer;
  source.playbackRate.value = rate * between(1 - RATE_SPREAD, 1 + RATE_SPREAD);
  const volume = bus.context.createGain();
  volume.gain.value = gain;
  source.connect(volume).connect(bus.out);
  source.start(bus.context.currentTime + delayS, startS + pack.shiftS - LEAD_S, lengthS + LEAD_S);
  return true;
}

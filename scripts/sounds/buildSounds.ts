import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { extname, join } from 'node:path';

/** Sepotong rekaman di dalam satu bunyi. */
interface Layer {
  source: string;
  atS: number;
  lengthS: number;
  /** Di bawah 1 lebih lambat dan lebih rendah, seperti benda yang lebih besar. */
  rate?: number;
  gain?: number;
  delayS?: number;
  /** Batas nada yang dibiarkan lewat, dalam hertz. */
  above?: number;
  below?: number;
}
interface Recipe {
  sources: Record<string, string>;
  clips: Record<string, Layer[][]>;
}

const CACHE = '.tools/sounds';
const OUT = 'public/sounds';
const RATE_HZ = 32_000;
const FADE_S = 0.12;
const GAP_S = 0.12;
/** Ketukan di awal berkas. Tiap browser menyisipkan jeda MP3 yang berbeda, jadi letaknya dicari dari sini. */
const MARK = { atS: 0.1, lengthS: 0.004, untilS: 0.35 } as const;
const LOUD_WINDOW_S = 0.05;
const TARGET_RMS = 0.3;
const PEAK = 0.92;

function ffmpeg(args: string[], input?: Buffer): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const run = spawn('ffmpeg', ['-v', 'error', '-y', ...args], { stdio: ['pipe', 'pipe', 'inherit'] });
    const parts: Buffer[] = [];
    run.stdout.on('data', (part: Buffer) => parts.push(part));
    run.on('error', reject);
    run.on('close', (code) =>
      code === 0 ? resolve(Buffer.concat(parts)) : reject(new Error('ffmpeg gagal')),
    );
    run.stdin.end(input);
  });
}

const { sources, clips } = JSON.parse(readFileSync('data/sounds.json', 'utf8')) as Recipe;
const paths = new Map<string, string>();
mkdirSync(CACHE, { recursive: true });
mkdirSync(OUT, { recursive: true });

async function fetchSource(name: string, url: string): Promise<string> {
  const path = join(CACHE, name + extname(new URL(url).pathname));
  if (existsSync(path)) return path;
  const response = await fetch(url);
  if (!response.ok) throw new Error(`${name} gagal diunduh: ${response.status}`);
  writeFileSync(path, Buffer.from(await response.arrayBuffer()));
  return path;
}

async function cut(path: string, layer: Layer): Promise<Float32Array> {
  const { atS, lengthS, rate = 1, above, below } = layer;
  const filters = [
    'aresample=44100',
    `asetrate=${Math.round(44_100 * rate)}`,
    `aresample=${RATE_HZ}`,
    ...(above ? [`highpass=f=${above}`] : []),
    ...(below ? [`lowpass=f=${below}`, `lowpass=f=${below}`] : []),
    `afade=t=out:st=${lengthS / rate - FADE_S}:d=${FADE_S}`,
  ];
  const span = ['-ss', String(atS), '-t', String(lengthS), '-i', path];
  const raw = await ffmpeg([...span, '-ac', '1', '-af', filters.join(','), '-f', 'f32le', '-']);
  return new Float32Array(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength));
}

/** Tenaga di bagian terkerasnya, lebih dekat ke yang terdengar daripada puncak gelombang. */
function loudest(samples: Float32Array): number {
  const span = Math.round(LOUD_WINDOW_S * RATE_HZ);
  let most = 0;
  for (let from = 0; from < samples.length; from += span) {
    const part = samples.subarray(from, from + span);
    most = Math.max(most, part.reduce((sum, v) => sum + v * v, 0) / span);
  }
  return Math.sqrt(most) || 1;
}

async function mix(layers: Layer[]): Promise<Float32Array> {
  const cuts = layers.map(async (layer) => {
    const samples = await cut(paths.get(layer.source)!, layer);
    const gain = (layer.gain ?? 1) / loudest(samples);
    return { samples, gain, from: Math.round((layer.delayS ?? 0) * RATE_HZ) };
  });
  const parts = await Promise.all(cuts);
  const out = new Float32Array(Math.max(...parts.map(({ samples, from }) => samples.length + from)));
  for (const { samples, gain, from } of parts)
    for (let i = 0; i < samples.length; i++) out[from + i]! += samples[i]! * gain;
  const level = TARGET_RMS / loudest(out);
  // Puncak yang lewat batas ditekuk halus, bukan dipotong.
  return out.map((v) => PEAK * Math.tanh((v * level) / PEAK));
}

for (const [name, url] of Object.entries(sources)) paths.set(name, await fetchSource(name, url));

const mark = new Float32Array(MARK.untilS * RATE_HZ).fill(0);
mark.fill(PEAK, MARK.atS * RATE_HZ, (MARK.atS + MARK.lengthS) * RATE_HZ);
const pieces: Float32Array[] = [mark];
let seconds: number = MARK.untilS;
const index: Record<string, [number, number][]> = {};
for (const [name, takes] of Object.entries(clips)) {
  index[name] = (await Promise.all(takes.map(mix))).map((samples) => {
    pieces.push(samples, new Float32Array(GAP_S * RATE_HZ));
    const span: [number, number] = [
      Number(seconds.toFixed(4)),
      Number((samples.length / RATE_HZ).toFixed(4)),
    ];
    seconds += samples.length / RATE_HZ + GAP_S;
    return span;
  });
}
const pcm = Buffer.concat(
  pieces.map(({ buffer, byteOffset, byteLength }) => Buffer.from(buffer, byteOffset, byteLength)),
);
const input = ['-f', 'f32le', '-ar', String(RATE_HZ), '-ac', '1', '-i', 'pipe:0'];
// MP3 dibuka semua browser, termasuk Safari lama. Lagu dan sampul tidak ada, jadi tanpa ID3.
await ffmpeg(
  [...input, '-c:a', 'libmp3lame', '-b:a', '64k', '-id3v2_version', '0', join(OUT, 'crash.mp3')],
  pcm,
);
writeFileSync(join(OUT, 'crash.json'), `${JSON.stringify({ markS: MARK.atS, clips: index })}\n`);
console.log(`${Object.values(index).flat().length} bunyi, ${seconds.toFixed(1)} detik`);

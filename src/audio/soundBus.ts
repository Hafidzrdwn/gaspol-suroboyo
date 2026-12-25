const NOISE_S = 2;
const MASTER_GAIN = 0.7;

export interface SoundBus {
  context: AudioContext;
  /** Semua suara masuk ke sini. */
  out: AudioNode;
  noise: AudioBuffer;
}

let bus: SoundBus | null = null;

function createNoise(context: AudioContext): AudioBuffer {
  const buffer = context.createBuffer(1, NOISE_S * context.sampleRate, context.sampleRate);
  const samples = buffer.getChannelData(0);
  for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
  return buffer;
}

function wake(): void {
  if (bus && !document.hidden && bus.context.state !== 'running') void bus.context.resume();
}

function followPage(): void {
  if (document.hidden) void bus?.context.suspend();
  else wake();
}

/** Harus dipanggil dari ketukan atau tombol, karena browser menolak suara sebelum itu. */
export function openSound(): void {
  if (bus || typeof AudioContext !== 'function') {
    wake();
    return;
  }
  const context = new AudioContext({ latencyHint: 'interactive' });
  const master = context.createGain();
  master.gain.value = MASTER_GAIN;
  // Tabrakan beruntun tidak sampai pecah.
  const limiter = context.createDynamicsCompressor();
  master.connect(limiter).connect(context.destination);
  bus = { context, out: master, noise: createNoise(context) };
  document.addEventListener('visibilitychange', followPage);
  // Safari menghentikan suara setelah telepon masuk dan baru mau menyala lagi dari ketukan.
  addEventListener('pointerup', wake);
  addEventListener('keydown', wake);
}

/** `null` sampai suara dibuka dan benar-benar berjalan. */
export const soundBus = (): SoundBus | null => (bus?.context.state === 'running' ? bus : null);

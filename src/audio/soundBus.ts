const NOISE_S = 2;
const MASTER_GAIN = 0.7;
/** Di bawah air hanya nada rendah yang tersisa. */
const MUFFLE = { openHz: 20_000, sunkHz: 380, turnS: 0.06 } as const;

export interface SoundBus {
  context: AudioContext;
  /** Semua suara masuk ke sini. */
  out: AudioNode;
  noise: AudioBuffer;
  /** Saringan sebelum pengeras suara, terbuka penuh kecuali kamera di bawah air. */
  muffle: BiquadFilterNode;
}

let bus: SoundBus | null = null;
let announce: (context: AudioContext) => void = () => {};
/** Selesai begitu pemain membuka suara. */
export const soundOpened = new Promise<AudioContext>((done) => {
  announce = done;
});
let isMuffled = false;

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
  const muffle = context.createBiquadFilter();
  muffle.frequency.value = MUFFLE.openHz;
  master.connect(muffle).connect(limiter).connect(context.destination);
  bus = { context, out: master, noise: createNoise(context), muffle };
  isMuffled = false;
  announce(context);
  document.addEventListener('visibilitychange', followPage);
  // Safari menghentikan suara setelah telepon masuk dan baru mau menyala lagi dari ketukan.
  addEventListener('pointerup', wake);
  addEventListener('keydown', wake);
}

/** Boleh dipanggil tiap frame. */
export function muffleSound(on: boolean): void {
  if (!bus || on === isMuffled) return;
  isMuffled = on;
  const { muffle, context } = bus;
  muffle.frequency.setTargetAtTime(on ? MUFFLE.sunkHz : MUFFLE.openHz, context.currentTime, MUFFLE.turnS);
}

/** `null` sampai suara dibuka dan benar-benar berjalan. */
export const soundBus = (): SoundBus | null => (bus?.context.state === 'running' ? bus : null);

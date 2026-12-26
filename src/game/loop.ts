export const STEP_S = 1 / 120;
const MAX_FRAME_S = 0.1;

export interface LoopHooks {
  /** Frame yang datang lebih cepat dari ini dilewati. Sim tetap mengejar waktunya. */
  readonly shortestFrameMs: number;
  /** Dipanggil sekali per frame sebelum langkah sim. Mengembalikan detik yang dijalankan sim. */
  beforeSteps(frameSeconds: number): number;
  step(): void;
  /** `alpha` 0 sampai 1 di antara dua langkah sim terakhir. */
  render(alpha: number, frameSeconds: number): void;
}

/** Menjalankan sim dengan langkah tetap. Tab tersembunyi berarti jeda. */
export function startLoop(hooks: LoopHooks): () => void {
  let last = performance.now();
  let pending = 0;
  let request = 0;
  const frame = (now: number) => {
    request = requestAnimationFrame(frame);
    if (now - last < hooks.shortestFrameMs) return;
    const seconds = Math.min(MAX_FRAME_S, Math.max(0, (now - last) / 1000));
    last = now;
    for (pending += hooks.beforeSteps(seconds); pending >= STEP_S; pending -= STEP_S) hooks.step();
    hooks.render(pending / STEP_S, seconds);
  };
  const onVisibility = () => {
    cancelAnimationFrame(request);
    if (document.hidden) return;
    last = performance.now();
    request = requestAnimationFrame(frame);
  };
  document.addEventListener('visibilitychange', onVisibility);
  onVisibility();
  return () => {
    cancelAnimationFrame(request);
    document.removeEventListener('visibilitychange', onVisibility);
  };
}

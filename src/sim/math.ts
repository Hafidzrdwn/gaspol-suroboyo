export const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
export const approach = (v: number, to: number, step: number) => v + clamp(to - v, -step, step);
export const lag = (v: number, to: number, dt: number, tau: number) =>
  v + (to - v) * (1 - Math.exp(-dt / tau));

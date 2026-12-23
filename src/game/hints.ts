import { signal } from '@preact/signals';
import type { ControlInput } from '../sim/types';

const STEPS = ['gas', 'steer', 'brake', 'camera', 'map'] as const;
export type Hint = (typeof STEPS)[number];

const STEER_USED = 0.4;
const LINGER_S = 0.8;

/** Petunjuk yang sedang tampil, atau `null` kalau semuanya sudah dicoba. */
export const hint = signal<Hint | null>(null);

/** Menampilkan satu petunjuk sampai pemain mencobanya, lalu lanjut ke berikutnya. */
export class Hints {
  private readonly onDone: () => void;
  private linger = 0;

  constructor(isDone: boolean, onDone: () => void) {
    this.onDone = onDone;
    hint.value = isDone ? null : STEPS[0];
  }

  /** Untuk aksi sekali tekan. */
  used(done: Hint): void {
    if (hint.value !== done) return;
    hint.value = STEPS[STEPS.indexOf(done) + 1] ?? null;
    if (hint.value === null) this.onDone();
  }

  update({ throttle, steer, brake }: ControlInput, dt: number): void {
    const current = hint.value;
    const isUsed =
      (current === 'gas' && throttle > 0) ||
      (current === 'steer' && Math.abs(steer) > STEER_USED) ||
      (current === 'brake' && brake > 0);
    if (!isUsed) return;
    this.linger += dt;
    if (this.linger < LINGER_S) return;
    this.linger = 0;
    this.used(current);
  }
}

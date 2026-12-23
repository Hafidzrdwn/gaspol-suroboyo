import { signal } from '@preact/signals';

/** Papan baru dipasang setelah pemain cukup lama di jalan baru, supaya tidak berkedip di persimpangan. */
const SETTLE_S = 0.6;
const UNNAMED_SETTLE_S = 4;
const CHECK_EVERY_S = 0.1;

/** Nama di papan jalan. Kosong berarti jalan tanpa nama. */
export const roadSign = signal('');

export const shortRoadName = (name: string) => name.replace(/^Jalan /, 'Jl. ');

export class RoadSignWatcher {
  private readonly nameAt: (x: number, y: number) => string;
  private candidate = '';
  private heldS = 0;
  private waited = 0;

  constructor(nameAt: (x: number, y: number) => string) {
    this.nameAt = nameAt;
  }

  update({ x, y }: { x: number; y: number }, dt: number): void {
    this.waited += dt;
    if (this.waited < CHECK_EVERY_S) return;
    const name = shortRoadName(this.nameAt(x, y));
    this.heldS = name === this.candidate ? this.heldS + this.waited : 0;
    this.candidate = name;
    this.waited = 0;
    if (this.heldS >= (name ? SETTLE_S : UNNAMED_SETTLE_S)) roadSign.value = name;
  }

  /** Setelah kendaraan dipindah, papan langsung mengikuti. */
  reset({ x, y }: { x: number; y: number }): void {
    this.candidate = shortRoadName(this.nameAt(x, y));
    roadSign.value = this.candidate;
  }
}

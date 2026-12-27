import { lag } from '../../sim/math';

/** Di tempat teduh mata membuka: gambarnya naik sebanyak ini, lalu jalan yang terbuka sebentar menyilaukan. */
const SHADE_GAIN = 0.3;
const OPENS_S = 1.7;
const CLOSES_S = 0.8;

/** Mata yang pelan-pelan menyesuaikan diri saat keluar masuk tempat teduh. */
export class Eye {
  /** Pengali terang layar. */
  exposure = 1;

  /** `shade` 0 di tempat terbuka, 1 di tempat teduh saat matahari paling terik. */
  update(shade: number, dt: number): void {
    const target = 1 + SHADE_GAIN * shade;
    this.exposure = lag(this.exposure, target, dt, target > this.exposure ? OPENS_S : CLOSES_S);
  }
}

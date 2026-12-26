import type { Basin } from '../sim/basin';
import { isOverEdge } from '../sim/buoyancy';
import type { Impact } from '../sim/collide';
import {
  createFlightSpot,
  FLIGHT_S,
  type Flight,
  type FlightSpot,
  flightAt,
  flingOver,
  hasSplashed,
  type Velocity,
  velocityOf,
} from '../sim/flungRider';
import { createPlunge, startPlunge, stepPlunge } from '../sim/plunge';
import type { VehicleSpec, VehicleState } from '../sim/types';

/** Lama layar penyelamatan, dan kapan kendaraannya dipindahkan di baliknya. */
const RESCUE = { seconds: 3, liftAtS: 1.4 } as const;
/** Mesin yang baru terendam: sisa kondisinya paling banyak, dan lama tersendatnya. */
const SOAKED = { engine: 0.2, wetS: 20 } as const;
/** Di bawah ini kendaraan tidak lagi menyentuh pagar dan benda di jalan. */
const CLEAR_OF_ROAD_M = -0.3;
/** Orang jauh lebih kecil daripada mobil, jadi percikannya juga. */
const RIDER_SPLASH_MS = 3.5;

/** Hantaman ke air di satu langkah: letak dan kerasnya, 0 kalau tidak ada. */
export interface Splash {
  x: number;
  y: number;
  speed: number;
}

/** Yang diangkat dari sungai: kendaraannya, atau pengendara yang terlempar dari motor. */
export type Rescue = 'vehicle' | 'rider';

/** Tercebur, dari lepas dari tepi sampai diangkat lagi ke jalan. */
export class RiverFall {
  readonly plunge = createPlunge();
  /** Pengendara yang terlempar melewati pagar. Motornya tetap di jalan. */
  flight: Flight | null = null;
  flightS = 0;
  readonly splash: Splash = { x: 0, y: 0, speed: 0 };
  /** Sisa layar penyelamatan. */
  rescueS = 0;
  rescued: Rescue = 'vehicle';
  private readonly basin: Basin | undefined;
  private readonly before: Velocity = { vx: 0, vy: 0 };
  private readonly spot = createFlightSpot();

  constructor(basin: Basin | undefined) {
    this.basin = basin;
  }

  /** Pemain tidak lagi memegang kendali. */
  get isHolding(): boolean {
    return this.rescueS > 0 || this.flight !== null || this.plunge.phase === 'sunk';
  }

  get isFalling(): boolean {
    return this.plunge.phase !== 'dry';
  }

  get isClearOfRoad(): boolean {
    return this.plunge.z < CLEAR_OF_ROAD_M;
  }

  /** Dipanggil sebelum langkah kendaraan. Benar kalau rodanya masih mencengkeram. */
  fall(spec: VehicleSpec, s: VehicleState, impact: Impact, dt: number): boolean {
    const { basin, plunge, splash } = this;
    splash.speed = 0;
    velocityOf(this.before, s);
    if (!basin) return true;
    if (plunge.phase === 'dry') {
      if (!isOverEdge(spec, s, basin)) return true;
      startPlunge(plunge, spec, s);
    }
    const hasGrip = stepPlunge(plunge, { spec, s, basin }, impact, dt);
    if (plunge.splash > 0) Object.assign(splash, { x: s.x, y: s.y, speed: plunge.splash });
    return hasGrip;
  }

  /** Setelah tabrakan: apakah pengendaranya terlempar ke sungai. */
  fling(spec: VehicleSpec, s: VehicleState, impact: Impact): boolean {
    const { basin, before } = this;
    this.flight = basin && !this.isFalling ? flingOver(spec, s, { before, impact, basin }) : null;
    this.flightS = 0;
    return this.flight !== null;
  }

  /** Dipanggil selama `isHolding`. Benar tepat saat kendaraan harus dipindahkan. */
  wait(spec: VehicleSpec, s: VehicleState, impact: Impact, dt: number): boolean {
    if (this.isFalling) this.fall(spec, s, impact, dt);
    if (this.flight) this.fly(this.flight, dt);
    const isReady = this.plunge.phase === 'sunk' || this.flightS > FLIGHT_S;
    if (this.rescueS === 0) {
      if (isReady) this.rescueS = RESCUE.seconds;
      this.rescued = this.flight ? 'rider' : 'vehicle';
      return false;
    }
    const wasBehind = this.rescueS > RESCUE.seconds - RESCUE.liftAtS;
    this.rescueS = Math.max(0, this.rescueS - dt);
    return wasBehind && this.rescueS <= RESCUE.seconds - RESCUE.liftAtS;
  }

  /** Letak pengendara yang terlempar pada umur `ageS`. */
  riderAt(ageS: number): FlightSpot | null {
    return this.flight && flightAt(this.spot, this.flight, ageS);
  }

  /** Kendaraan sudah di jalan lagi. Layar penyelamatannya boleh masih tertutup. */
  clear(): void {
    Object.assign(this.plunge, createPlunge());
    this.flight = null;
    this.flightS = 0;
    this.splash.speed = 0;
  }

  private fly(flight: Flight, dt: number): void {
    const wasDry = !hasSplashed(this.flightS);
    this.flightS += dt;
    this.splash.speed = 0;
    if (!wasDry || !hasSplashed(this.flightS)) return;
    const { x, y } = flightAt(this.spot, flight, this.flightS);
    Object.assign(this.splash, { x, y, speed: RIDER_SPLASH_MS });
  }
}

/** Mesinnya baru terendam. */
export function soakEngine(s: VehicleState): void {
  s.condition.engine = Math.min(s.condition.engine, SOAKED.engine);
  s.wetS = SOAKED.wetS;
}

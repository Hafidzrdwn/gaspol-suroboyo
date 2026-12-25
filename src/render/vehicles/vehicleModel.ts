import type { Group, Mesh, Object3D } from 'three';
import type { ImpactSide } from '../../sim/collide';
import type { FallenPart } from './looseParts';
import type { Rider } from './rider';

/** Benturan keras atau parah di badan kendaraan. */
export interface Blow {
  aheadM: number;
  leftM: number;
  side: ImpactSide;
  isSevere: boolean;
}

export interface VehicleModel {
  root: Group;
  wheels: Array<{ node: Object3D; steers: boolean }>;
  body: Object3D;
  /** Setang motor atau setir. */
  steering: Object3D;
  /** Garpu dan spatbor motor, berputar di as roda depan. */
  fork: Object3D | null;
  /** Hanya motor. Pengemudi mobil tidak terlihat dari luar. */
  rider: Rider | null;
  headlights: Mesh;
  brakeLights: Mesh;
  setPaint(hex: string): void;
  /** 1 berarti utuh lagi: penyok, retak, dan bagian yang lepas ikut pulih. */
  setCondition(body: number): void;
  strike(blow: Blow): void;
  /** Bagian yang lepas sejak dipanggil terakhir. */
  takeFallen(): readonly FallenPart[];
  dispose(): void;
}

import type { Group, Mesh, Object3D } from 'three';
import type { Rider } from './rider';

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
  setCondition(body: number): void;
  dispose(): void;
}

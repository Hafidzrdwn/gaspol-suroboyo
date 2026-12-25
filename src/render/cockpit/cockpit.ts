import type { Group, Object3D } from 'three';
import type { InstrumentPanel } from './instrumentPanel';

/** Gerak tangan dan setang, semuanya sudah dihaluskan. */
export interface CockpitMotion {
  steerAngle: number;
  /** 0 sampai 1. */
  throttle: number;
  leftLever: number;
  rightLever: number;
}

/** Model terpisah di depan mata. Titik nol di mata, depan ke +X, atas +Y, kanan +Z. */
export interface Cockpit {
  root: Group;
  panel: InstrumentPanel;
  /** Retak di kaca depan, tampil setelah benturan keras dari depan. */
  cracks: Object3D | null;
  animate(motion: CockpitMotion): void;
  dispose(): void;
}

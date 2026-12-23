import type { DirectionalLight, HemisphereLight, PerspectiveCamera, Scene } from 'three';

/** Dunia beserta cahayanya, supaya kokpit memakai cahaya yang sama. */
export interface WorldScene {
  scene: Scene;
  sun: DirectionalLight;
  sky: HemisphereLight;
  /** Dipanggil tepat sebelum dunia digambar. */
  update?(camera: PerspectiveCamera): void;
}

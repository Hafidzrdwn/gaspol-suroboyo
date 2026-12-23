import type { DirectionalLight, HemisphereLight, Scene } from 'three';

/** Dunia beserta cahayanya, supaya kokpit memakai cahaya yang sama. */
export interface WorldScene {
  scene: Scene;
  sun: DirectionalLight;
  sky: HemisphereLight;
}

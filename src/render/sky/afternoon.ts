import { Color, DirectionalLight, Fog, HemisphereLight, Scene } from 'three';
import type { WorldScene } from '../worldScene';

export const SKY = { top: '#4B78A8', bottom: '#FFC48A', sun: '#FFB765', ground: '#8a7a68' } as const;
const SUN_INTENSITY = 2.6;
const SKY_INTENSITY = 1.1;

/** Scene kosong dengan suasana sore: matahari hangat rendah dari barat. */
export function createAfternoon(fogNearM: number, fogFarM: number): WorldScene & { fog: Fog } {
  const scene = new Scene();
  const fog = new Fog(SKY.bottom, fogNearM, fogFarM);
  const sun = new DirectionalLight(SKY.sun, SUN_INTENSITY);
  const sky = new HemisphereLight(SKY.top, SKY.ground, SKY_INTENSITY);
  sun.position.set(-60, 45, 40);
  scene.background = new Color(SKY.bottom);
  scene.fog = fog;
  scene.add(sun, sky);
  return { scene, sun, sky, fog };
}

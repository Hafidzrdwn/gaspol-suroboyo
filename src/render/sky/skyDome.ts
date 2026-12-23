import type { Vector3 } from 'three';
import { BackSide, Color, Float32BufferAttribute, Mesh, MeshBasicMaterial, SphereGeometry } from 'three';

const RADIUS_M = 1200;
/** Di bawah garis ini langit persis sewarna kabut, supaya gedung jauh melebur. */
const HAZE_TOP = 0.03;
const FULL_BLUE = 0.62;
const SUN_GLOW = 0.55;

/** Kubah langit bergradasi yang ikut kamera, dengan pendar di sekitar matahari. */
export function createSkyDome(top: string, bottom: string, sunColor: string, sun: Vector3): Mesh {
  const geometry = new SphereGeometry(RADIUS_M, 48, 32);
  const position = geometry.getAttribute('position');
  const [high, low, warm, mixed] = [new Color(top), new Color(bottom), new Color(sunColor), new Color()];
  const toSun = sun.clone().normalize();
  const colors: number[] = [];
  for (let i = 0; i < position.count; i++) {
    const [x, y, z] = [position.getX(i), position.getY(i), position.getZ(i)].map((v) => v / RADIUS_M) as [
      number,
      number,
      number,
    ];
    const climb = Math.min(1, Math.max(0, (y - HAZE_TOP) / (FULL_BLUE - HAZE_TOP)));
    const facing = Math.max(0, x * toSun.x + y * toSun.y + z * toSun.z);
    mixed.lerpColors(low, high, climb ** 0.7);
    mixed.lerp(warm, SUN_GLOW * facing ** 10 * Math.min(1, climb * 6));
    colors.push(mixed.r, mixed.g, mixed.b);
  }
  geometry.setAttribute('color', new Float32BufferAttribute(colors, 3));
  const material = new MeshBasicMaterial({
    vertexColors: true,
    side: BackSide,
    fog: false,
    toneMapped: false,
    depthWrite: false,
  });
  const dome = new Mesh(geometry, material);
  dome.renderOrder = -1;
  dome.frustumCulled = false;
  return dome;
}

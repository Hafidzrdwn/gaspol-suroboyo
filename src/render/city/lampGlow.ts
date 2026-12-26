import { AdditiveBlending, BufferGeometry, Color, type IUniform, ShaderMaterial } from 'three';
import { attributesOf, glowingSpots, HALO_FRAGMENT, HALO_VERTEX, haloQuads } from '../halo';

export interface LampUniforms {
  uLamps: IUniform<number>;
  uFogFar: IUniform<number>;
  /** 0 menyembunyikan pendar lampunya. Lingkaran di aspal tetap ada. */
  uHalos: IUniform<number>;
}

const VERTEX = /* glsl */ `
attribute vec2 corner;
attribute float halo;
uniform float uFogFar;
uniform float uHalos;
varying vec2 vSpread;
varying float vClear;
varying float vHalo;
${HALO_VERTEX}
void main() {
  vSpread = corner;
  vHalo = step(0.001, halo);
  vec4 seen = modelViewMatrix * instanceMatrix * vec4(position, 1.0);
  // Lampu yang roboh tidak lagi menerangi aspal.
  float upright = step(0.99, normalize(instanceMatrix[1].xyz).y);
  float far = mix(0.75, 1.0, vHalo);
  vClear = upright - upright * smoothstep(uFogFar * 0.2, uFogFar * far, -seen.z);
  if (vHalo > 0.5) seen = faceEye(seen, corner, halo * uHalos);
  gl_Position = projectionMatrix * seen;
}
`;
const FRAGMENT = /* glsl */ `
uniform vec3 uColor;
uniform float uLamps;
varying vec2 vSpread;
varying float vClear;
varying float vHalo;
${HALO_FRAGMENT}
void main() {
  float reach = max(0.0, 1.0 - dot(vSpread, vSpread));
  float power = vHalo > 0.5 ? haloAt(vSpread) : reach * reach * 0.45;
  vec3 color = mix(uColor, vec3(1.0, 0.9, 0.72), vHalo * smoothstep(0.35, 0.0, length(vSpread)));
  gl_FragColor = vec4(onScreen(color * power * uLamps * vClear), 1.0);
}
`;

/** Cahaya lampu jalan di aspal dan pendar di lampunya. Ditambahkan ke gambar, bukan lampu sungguhan. */
export const createLampGlow = ({ uLamps, uFogFar, uHalos }: LampUniforms) =>
  new ShaderMaterial({
    vertexShader: VERTEX,
    fragmentShader: FRAGMENT,
    uniforms: { uLamps, uFogFar, uHalos, uColor: { value: new Color(1, 0.72, 0.4) } },
    blending: AdditiveBlending,
    transparent: true,
    depthWrite: false,
  });

/** Sedikit di atas trotoar yang ditinggikan. */
const HEIGHT_M = 0.15;
/** Lingkaran cahaya di tanah, memanjang searah jalan. Lampu taman lebih kecil dan persis di bawahnya. */
const POOLS = {
  streetLamp: { centerX: 2.6, halfAcrossM: 6, halfAlongM: 9.5 },
  gardenLamp: { centerX: 0, halfAcrossM: 4, halfAlongM: 4 },
} as const;
export type LampKind = keyof typeof POOLS;
export const isLampKind = (kind: string): kind is LampKind => kind in POOLS;

export function createGlowShape(kind: LampKind, post: BufferGeometry): BufferGeometry {
  const { centerX, halfAcrossM, halfAlongM } = POOLS[kind];
  const ground = [
    [-1, -1],
    [-1, 1],
    [1, 1],
    [-1, -1],
    [1, 1],
    [1, -1],
  ] as const;
  const { position, corner, halo } = haloQuads(glowingSpots(post));
  return attributesOf(new BufferGeometry(), {
    position: [
      [...ground.flatMap(([u, v]) => [centerX + u * halfAcrossM, HEIGHT_M, v * halfAlongM]), ...position],
      3,
    ],
    corner: [[...ground.flat(), ...corner], 2],
    halo: [[...ground.map(() => 0), ...halo], 1],
  });
}

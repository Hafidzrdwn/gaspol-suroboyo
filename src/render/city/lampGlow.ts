import { AdditiveBlending, BufferGeometry, type IUniform, ShaderMaterial } from 'three';
import { attributesOf, glowingSpots, HALO_FRAGMENT, HALO_VERTEX, haloQuads } from '../halo';
import { type LampKind, poolOf } from '../lamps/lampPools';
import { LAMP_LEVEL } from './propMaterial';

export interface LampUniforms {
  uLamps: IUniform<number>;
  uFogFar: IUniform<number>;
  /** 0 menyembunyikan pendar lampunya. */
  uHalos: IUniform<number>;
}

const VERTEX = /* glsl */ `
attribute vec2 corner;
attribute float halo;
attribute float warmth;
uniform float uFogFar;
uniform float uHalos;
varying vec2 vSpread;
varying vec3 vPower;
${HALO_VERTEX}
void main() {
  vSpread = corner;
  vec4 seen = modelViewMatrix * instanceMatrix * vec4(position, 1.0);
  float clear = 1.0 - smoothstep(uFogFar * 0.2, uFogFar, -seen.z);
  vPower = mix(vec3(0.92, 0.95, 1.0), vec3(1.0, 0.72, 0.4), warmth) * clear * ${LAMP_LEVEL};
  gl_Position = projectionMatrix * faceEye(seen, corner, halo * uHalos);
}
`;
const FRAGMENT = /* glsl */ `
uniform float uLamps;
varying vec2 vSpread;
varying vec3 vPower;
${HALO_FRAGMENT}
void main() {
  // Tengahnya selalu nyaris putih, warnanya baru terbaca di pinggir.
  vec3 color = mix(vPower, vec3(max(vPower.r, vPower.b)), 0.75 * smoothstep(0.35, 0.0, length(vSpread)));
  gl_FragColor = vec4(onScreen(color * haloAt(vSpread) * uLamps), 1.0);
}
`;

/** Pendar di kepala lampu. Cahayanya ke jalan dan dinding datang dari peta cahaya. */
export const createLampGlow = ({ uLamps, uFogFar, uHalos }: LampUniforms) =>
  new ShaderMaterial({
    vertexShader: VERTEX,
    fragmentShader: FRAGMENT,
    uniforms: { uLamps, uFogFar, uHalos },
    blending: AdditiveBlending,
    transparent: true,
    depthWrite: false,
  });

export function createGlowShape(kind: LampKind, form: number, post: BufferGeometry): BufferGeometry {
  const { position, corner, halo } = haloQuads(glowingSpots(post));
  return attributesOf(new BufferGeometry(), {
    position: [position, 3],
    corner: [corner, 2],
    halo: [halo, 1],
    warmth: [halo.map(() => poolOf(kind, form).warmth), 1],
  });
}

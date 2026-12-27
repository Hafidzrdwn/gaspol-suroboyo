import { AdditiveBlending, BufferGeometry, Float32BufferAttribute, Points, ShaderMaterial } from 'three';
import { ON_SCREEN } from '../halo';
import { LAMP_HEAD, lampUniforms } from '../lamps/lampShader';
import { PLAYER_ONLY_LAYER } from '../layers';
import { AIR_HEAD, airUniform } from '../sky/air';
import type { Daylight } from '../sky/daylight';
import { randomFrom } from '../textures/noise';

const MOST = 170;
/** Butirnya mengisi kotak di sekeliling kamera, dan muncul lagi di sisi seberang saat keluar. */
const BOX_M = 'vec3(13.0, 5.0, 13.0)';
const GRAIN_PX_AT_1M = 9;

const VERTEX = /* glsl */ `
uniform float uTime;
uniform float uSun;
varying vec3 vShine;
${AIR_HEAD}
${LAMP_HEAD}
void main() {
  vec3 drift = vec3(uTime * 0.21, uTime * 0.05 + 0.3 * sin(uTime * 0.4 + position.x * 40.0), uTime * 0.13);
  vec3 spot = mod(position * ${BOX_M} + drift - cameraPosition, ${BOX_M}) - ${BOX_M} * 0.5;
  vec3 at = cameraPosition + spot;
  vec4 seen = viewMatrix * vec4(at, 1.0);
  gl_Position = projectionMatrix * seen;
  float away = length(spot);
  gl_PointSize = clamp(${GRAIN_PX_AT_1M.toFixed(1)} / away, 1.2, 4.0);
  // Paling terang saat cahayanya datang dari depan, seperti debu di sela daun.
  float toSun = max(dot(spot / away, uAir[3].xyz), 0.0);
  vec3 light = uAir[2].rgb * uSun * (0.05 + 0.5 * toSun * toSun * toSun);
  light += 0.16 * lampLight(at, -spot / away);
  float clear = smoothstep(0.5, 1.4, away) * smoothstep(6.4, 3.5, away) * step(0.05, at.y);
  vShine = light * clear * (0.4 + 0.6 * fract(position.y * 91.7));
}
`;
const FRAGMENT = /* glsl */ `
varying vec3 vShine;
${ON_SCREEN}
void main() {
  float edge = 1.0 - 2.0 * length(gl_PointCoord - 0.5);
  if (edge <= 0.0) discard;
  gl_FragColor = vec4(onScreen(min(vShine, vec3(0.8)) * edge), 1.0);
}
`;

/** Debu halus yang melayang dan baru terlihat saat melewati berkas cahaya. */
export class Motes {
  readonly points: Points<BufferGeometry, ShaderMaterial>;

  constructor(uTime: { value: number }) {
    const random = randomFrom(77);
    const shape = new BufferGeometry();
    const seeds = Array.from({ length: MOST * 3 }, random);
    shape.setAttribute('position', new Float32BufferAttribute(seeds, 3));
    const material = new ShaderMaterial({
      vertexShader: VERTEX,
      fragmentShader: FRAGMENT,
      uniforms: { ...lampUniforms, uAir: airUniform, uTime, uSun: { value: 0 } },
      blending: AdditiveBlending,
      transparent: true,
      depthWrite: false,
    });
    this.points = new Points(shape, material);
    this.points.frustumCulled = false;
    this.points.layers.set(PLAYER_ONLY_LAYER);
  }

  /** `share` 0 sampai 1 dari semua butir. */
  update({ sunny, lamps, effects, isUnderwater }: Daylight, share: number): void {
    this.points.visible = share > 0 && effects.dust && !isUnderwater && sunny + lamps > 0.05;
    this.points.geometry.setDrawRange(0, Math.round(MOST * share));
    this.points.material.uniforms.uSun!.value = sunny;
  }
}

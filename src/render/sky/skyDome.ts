import {
  BackSide,
  type IUniform,
  Mesh,
  ShaderMaterial,
  SphereGeometry,
  type Texture,
  type Vector3,
} from 'three';
import { SURFACE_TILE_M } from '../textures/surfacePixels';
import { AIR_HEAD, airUniform } from './air';

const RADIUS_M = 1200;
const CLOUD_LAYER = Object.keys(SURFACE_TILE_M).indexOf('clouds').toFixed(1);

const VERTEX = /* glsl */ `
varying vec3 vToSky;
void main() {
  vToSky = position;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  // Selalu paling belakang, juga untuk kamera spion yang jarak pandangnya pendek.
  gl_Position.z = gl_Position.w * 0.99999;
}
`;

const CLOUDS = /* glsl */ `
float cloudAt(vec2 at) {
  return texture(uSurfaces, vec3(at, ${CLOUD_LAYER})).r;
}

// Awan di bidang datar tinggi, jadi barisnya mengecil ke arah kaki langit.
vec3 withClouds(vec3 sky, vec3 look) {
  float rise = look.y + 0.12;
  vec2 at = look.xz / rise * 0.12 + uTime * vec2(0.00042, 0.00021);
  float fine = texture(uSurfaces, vec3(at * 2.3 - uTime * 0.0003, ${CLOUD_LAYER})).a - 0.5;
  float body = cloudAt(at) + 0.5 * fine;
  float cover = smoothstep(0.6, 0.72, body) * smoothstep(0.02, 0.15, look.y) * uClouds;
  if (cover <= 0.0) return sky;
  // Tepi atasnya terkena matahari, alasnya abu-abu.
  vec2 sunward = (normalize(uAir[3].xz + 1e-4) * 0.35 - normalize(look.xz + 1e-4)) * 0.022;
  float lit = clamp(0.55 + 3.2 * (body - cloudAt(at + sunward) - 0.25 * fine), 0.0, 1.0);
  float thin = 1.0 - smoothstep(0.64, 0.86, body);
  float toSun = max(dot(look, uAir[3].xyz), 0.0);
  vec3 sunlight = mix(uAir[2].rgb, vec3(1.0), 0.4);
  vec3 shade = mix(uAir[1].rgb, uAir[0].rgb, 0.4) * 0.72;
  vec3 bright = sunlight * mix(0.05, 1.5, uDay);
  vec3 cloud = mix(shade, bright, lit * mix(0.35, 1.0, thin));
  cloud += sunlight * uAir[2].w * 1.2 * thin * pow(toSun, 12.0);
  return mix(sky, cloud, cover * 0.94);
}
`;

// Kabut memakai `airColor` yang sama, jadi gedung jauh melebur ke langit di belakangnya.
const FRAGMENT = /* glsl */ `
precision highp sampler2DArray;
uniform sampler2DArray uSurfaces;
uniform vec3 uToMoon;
uniform float uDay;
uniform float uClouds;
uniform float uTime;
varying vec3 vToSky;
${AIR_HEAD}
${CLOUDS}
void main() {
  vec3 look = normalize(vToSky);
  vec3 toSun = uAir[3].xyz;
  float clear = smoothstep(0.0, 0.04, look.y);
  vec3 color = airColor(vec3(look.x, max(look.y, 0.0), look.z));
  float moon = max(dot(look, uToMoon), 0.0);
  float disc = smoothstep(0.9993, 0.9996, moon);
  color += vec3(0.78, 0.84, 0.95) * clear * (1.0 - uDay) * (disc + 0.05 * pow(moon, 180.0));
  color += uAir[2].rgb * 12.0 * clear * uDay * smoothstep(0.9982, 0.9996, dot(look, toSun));
  gl_FragColor = vec4(withClouds(color, look), 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  // Sedikit derau supaya gradasi malam tidak bergaris.
  gl_FragColor.rgb += (fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - 0.5) / 255.0;
}
`;

export interface DomeUniforms extends Record<string, IUniform> {
  uSurfaces: IUniform<Texture>;
  uToMoon: IUniform<Vector3>;
  /** 1 siang, 0 malam. */
  uDay: IUniform<number>;
  /** 0 menyembunyikan awan. */
  uClouds: IUniform<number>;
  uTime: IUniform<number>;
}

/** Kubah langit yang ikut kamera, dengan matahari, bulan, dan awan yang bergerak. */
export function createSkyDome(uniforms: DomeUniforms): Mesh {
  const material = new ShaderMaterial({
    vertexShader: VERTEX,
    fragmentShader: FRAGMENT,
    uniforms: { ...uniforms, uAir: airUniform },
    side: BackSide,
    depthWrite: false,
  });
  const dome = new Mesh(new SphereGeometry(RADIUS_M, 24, 16), material);
  // Digambar setelah benda padat, jadi langit yang tertutup gedung tidak dihitung.
  dome.renderOrder = 1;
  dome.frustumCulled = false;
  return dome;
}

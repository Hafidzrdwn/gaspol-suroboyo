import {
  AdditiveBlending,
  BufferGeometry,
  Color,
  Float32BufferAttribute,
  type IUniform,
  MeshLambertMaterial,
  ShaderMaterial,
} from 'three';

export interface PropUniforms {
  uTime: IUniform<number>;
  uSway: IUniform<number>;
  uLamps: IUniform<number>;
  /** Jarak kabut penuh, supaya cahaya lampu ikut hilang di kabut. */
  uFogFar: IUniform<number>;
}

/** Tiang bengkok di ketinggian ini. Bagian di bawahnya tetap tegak. */
export const KINK_M = 0.4;

const SWAY = /* glsl */ `
#include <begin_vertex>
vec3 upright = normalize(vec3(instanceMatrix[0].y, instanceMatrix[1].y, instanceMatrix[2].y));
float bent = step(0.86, upright.y) * step(upright.y, 0.9995);
transformed += bent * (upright - vec3(0.0, 1.0, 0.0)) * min(transformed.y - ${KINK_M}, 0.0);
vGlow = traits.y;
float gust = uTime * 1.6 + instanceMatrix[3].x * 0.7 + instanceMatrix[3].z * 0.4;
transformed.xz += traits.x * uSway * vec2(sin(gust) + 0.4 * sin(gust * 2.7), cos(gust * 0.83));
`;
const GLOW = /* glsl */ `
#include <emissivemap_fragment>
totalEmissiveRadiance += diffuseColor.rgb * vGlow * uLamps;
`;

/** `traits`: seberapa jauh titik bergoyang (m) dan seberapa terang ia menyala di malam hari. */
export function createPropMaterial(uniforms: PropUniforms): MeshLambertMaterial {
  const material = new MeshLambertMaterial({ vertexColors: true });
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = `
      attribute vec2 traits;
      uniform float uTime;
      uniform float uSway;
      varying float vGlow;
      ${shader.vertexShader.replace('#include <begin_vertex>', SWAY)}`;
    shader.fragmentShader = `
      uniform float uLamps;
      varying float vGlow;
      ${shader.fragmentShader.replace('#include <emissivemap_fragment>', GLOW)}`;
  };
  return material;
}

const POOL_VERTEX = /* glsl */ `
uniform float uFogFar;
varying vec2 vSpread;
varying float vClear;
void main() {
  vSpread = uv;
  vec4 seen = modelViewMatrix * instanceMatrix * vec4(position, 1.0);
  // Lampu yang roboh tidak lagi menerangi aspal.
  float upright = step(0.99, normalize(instanceMatrix[1].xyz).y);
  vClear = upright - upright * smoothstep(uFogFar * 0.2, uFogFar * 0.75, -seen.z);
  gl_Position = projectionMatrix * seen;
}
`;
const POOL_FRAGMENT = /* glsl */ `
uniform vec3 uColor;
uniform float uLamps;
varying vec2 vSpread;
varying float vClear;
void main() {
  float reach = max(0.0, 1.0 - dot(vSpread, vSpread));
  gl_FragColor = vec4(uColor, reach * reach * 0.45 * uLamps * vClear);
}
`;

/** Lingkaran cahaya lampu jalan di aspal. Ditambahkan ke warna jalan, bukan lampu sungguhan. */
export const createPoolMaterial = ({ uLamps, uFogFar }: PropUniforms) =>
  new ShaderMaterial({
    vertexShader: POOL_VERTEX,
    fragmentShader: POOL_FRAGMENT,
    uniforms: { uLamps, uFogFar, uColor: { value: new Color(1, 0.72, 0.4) } },
    blending: AdditiveBlending,
    transparent: true,
    depthWrite: false,
  });

/** Sedikit di atas trotoar yang ditinggikan. */
const POOL = { centerX: 2.6, height: 0.15, halfAcrossM: 6, halfAlongM: 9.5 } as const;

/** Bidang datar di bawah lampu, memanjang searah jalan. */
export function createPoolShape(): BufferGeometry {
  const { centerX, height, halfAcrossM, halfAlongM } = POOL;
  const corners = [
    [-1, -1],
    [-1, 1],
    [1, 1],
    [1, -1],
  ] as const;
  const position = corners.flatMap(([u, v]) => [centerX + u * halfAcrossM, height, v * halfAlongM]);
  return new BufferGeometry()
    .setAttribute('position', new Float32BufferAttribute(position, 3))
    .setAttribute('uv', new Float32BufferAttribute(corners.flat(), 2))
    .setIndex([0, 1, 2, 0, 2, 3]);
}

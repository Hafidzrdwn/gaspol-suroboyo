import { Color, type DataTexture, DoubleSide, ShaderMaterial } from 'three';
import { FLAT_CELL_PX, SIDE_VIEWS } from './flattenTree';
import { cellUv, FLAT_HEAD, type FlatUniforms, type TreeUniforms } from './treeMaterials';

/** Sedikit di atas trotoar yang ditinggikan. */
const SHADE_HEIGHT_M = '0.14';
const SHADE_VERTEX = (rows: number, forms: number) => /* glsl */ `
${FLAT_HEAD}
uniform vec3 uToLight;
uniform vec3 uShade;
uniform vec2 uFrames[${forms}];
varying vec2 vSpot;
varying float vDark;
void main() {
  vec2 frame = uFrames[int(look.w)] * place.w;
  float steep = max(uToLight.y, 0.34);
  vec2 lean = -uToLight.xz / steep;
  vec2 along = normalize(lean + 1e-4);
  vec2 spread = position.xy * frame.x;
  spread = vec2(cos(place.z) * spread.x + sin(place.z) * spread.y, cos(place.z) * spread.y - sin(place.z) * spread.x);
  spread += along * dot(spread, along) * 0.5 * (1.0 / steep - 1.0);
  float away = distance(vec3(place.x, 0.0, place.y), uEye);
  vDark = uShade.z * smoothstep(uShade.x, uShade.y, away) * (1.0 - smoothstep(110.0, 160.0, away));
  vec2 ground = place.xy + (lean * frame.y * 0.64 + spread) * step(1e-4, vDark);
  ${cellUv(`${SIDE_VIEWS}.0`, 'position.xy * 0.5 + 0.5', rows)}
  vSpot = cellSpot;
  gl_Position = projectionMatrix * viewMatrix * vec4(ground.x, ${SHADE_HEIGHT_M}, ground.y, 1.0);
}
`;
const SHADE_FRAGMENT = /* glsl */ `
uniform sampler2D map;
uniform vec3 uColor;
varying vec2 vSpot;
varying float vDark;
void main() {
  gl_FragColor = vec4(uColor, smoothstep(0.1, 0.75, texture2D(map, vSpot, 0.8).a) * vDark);
}
`;

/** Bayangan daun palsu: tampak atas pohon yang direbahkan ke tanah menjauhi matahari. */
export const createShadeMaterial = (
  { uEye, uToLight, uShade, uTreeFar, uFrames }: TreeUniforms & FlatUniforms,
  map: DataTexture,
) =>
  new ShaderMaterial({
    vertexShader: SHADE_VERTEX(map.image.height / FLAT_CELL_PX, uFrames.value.length),
    fragmentShader: SHADE_FRAGMENT,
    uniforms: {
      uEye,
      uToLight,
      uShade,
      uTreeFar,
      uFrames,
      map: { value: map },
      uColor: { value: new Color(0.01, 0.014, 0.024) },
    },
    side: DoubleSide,
    transparent: true,
    depthWrite: false,
  });

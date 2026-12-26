import { layerOf } from './looks';

/** Yang terlihat di kaca: gedung seberang yang bergeser saat pemain lewat, langit, dan awannya. */
export const GLASS_HEAD = /* glsl */ `
uniform float uTime;

vec3 seenInGlass(vec3 bounce) {
  vec3 sky = airColor(vec3(bounce.x, max(bounce.y, 0.0), bounce.z));
  float rise = max(bounce.y, 0.0) + 0.12;
  float cloud = textureLod(uSurfaces, vec3(bounce.xz / rise * 0.12 + uTime * vec2(0.00042, 0.00021), ${layerOf('clouds')}), 2.0).r;
  sky += uAir[2].rgb * 0.5 * smoothstep(0.52, 0.72, cloud) * smoothstep(0.02, 0.2, bounce.y) * (1.0 - uLamps);
  float level = max(length(bounce.xz), 0.05);
  vec3 across = vPlace + bounce * (24.0 / level);
  vec2 block = floor(across.xz / 13.0);
  float roof = 6.0 + 15.0 * hash21(block);
  float shade = mix(0.2, 0.6, hash21(block + 5.0));
  float isSky = smoothstep(roof - 0.4, roof + 0.4, across.y);
  // Dari jauh gedung seberangnya melebur supaya tidak berkedip.
  float far = smoothstep(70.0, 220.0, length(vViewPosition));
  isSky = mix(isSky, smoothstep(4.0, 24.0, across.y), far);
  vec3 street = airColor(vec3(bounce.x, 0.0, bounce.z)) * mix(shade, 0.4, far);
  street = mix(street, vec3(dot(street, vec3(0.33))), 0.6);
  return mix(street, sky, isSky);
}
`;

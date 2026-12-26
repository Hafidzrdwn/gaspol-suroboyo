import {
  BufferGeometry,
  CircleGeometry,
  Color,
  CustomBlending,
  MeshBasicMaterial,
  OneFactor,
  OneMinusSrcAlphaFactor,
} from 'three';
import type { SignalColor } from '../../sim/signals';
import { attributesOf, HALO_FRAGMENT, HALO_VERTEX, haloQuads } from '../halo';
import { box, rod, type Vec3 } from '../vehicles/shapes';
import type { LampUniforms } from './lampGlow';
import { bendyPost, painted } from './propShapes';

/** Urutan lensa dari atas ke bawah. */
export const LENS_ROWS: readonly SignalColor[] = ['red', 'yellow', 'green'];
const LENS_COLOR: Record<SignalColor, string> = { red: '#ff3322', yellow: '#ffb81f', green: '#23e07a' };
const LENS_GAP_M = 0.31;
const HALO_M = 0.75;
const POLE = '#6b7378';
const HEAD = '#1d2226';
const BAND = '#d9a21b';

/** Muka lampu mengarah ke +X, ke kendaraan yang datang. Lengan menjulur ke -Z, ke atas lajur. */
const HEADS: Record<'plain' | 'arm', readonly Vec3[]> = {
  plain: [[0.16, 3.35, 0]],
  arm: [
    [0.16, 3.2, 0],
    [0.16, 5.72, -4.3],
  ],
};
const headsOf = (hasArm: boolean) => HEADS[hasArm ? 'arm' : 'plain'];

const head = ([x, y, z]: Vec3): BufferGeometry[] => [
  painted(box([0.2, 1.02, 0.36], [x - 0.02, y, z]), HEAD),
  ...LENS_ROWS.map((_, row) =>
    painted(box([0.16, 0.03, 0.27], [x + 0.15, y + LENS_GAP_M * (1 - row) + 0.14, z]), HEAD),
  ),
];

const ARM_PATH: readonly Vec3[] = [
  [0, 4.4, 0],
  [0, 5.3, -0.25],
  [0, 5.95, -0.95],
  [0, 6.25, -2.1],
  [0, 6.32, -4.7],
];

export function signalPole(hasArm: boolean): BufferGeometry[] {
  const top = hasArm ? 4.4 : 3.9;
  const [foot, tip] = hasArm ? [0.11, 0.085] : [0.07, 0.055];
  const arm = ARM_PATH.slice(1).map((to, i) =>
    painted(rod(ARM_PATH[i]!, to, tip - i * 0.01, tip - (i + 1) * 0.01, 6), POLE),
  );
  return [
    ...bendyPost(top, foot, tip, 7, POLE),
    painted(rod([0, 0, 0], [0, 0.9, 0], foot + 0.015, foot + 0.012, 7), BAND),
    ...(hasArm ? arm : []),
    ...headsOf(hasArm).flatMap(head),
  ];
}

/** Lensa dengan nomor barisnya dan bidang pendar di depannya. Materialnya memilih baris yang menyala. */
export function signalLenses(hasArm: boolean): BufferGeometry[] {
  return headsOf(hasArm).flatMap(([x, y, z]) =>
    LENS_ROWS.flatMap((color, row) => {
      const at: Vec3 = [x + 0.09, y + LENS_GAP_M * (1 - row), z];
      const lens = new CircleGeometry(0.115, 12)
        .rotateY(Math.PI / 2)
        .translate(...at)
        .toNonIndexed();
      const { position, corner, halo } = haloQuads([{ at, sizeM: HALO_M }]);
      const { r, g, b } = new Color(LENS_COLOR[color]);
      const lensCount = lens.getAttribute('position').count;
      const count = lensCount + halo.length;
      const blank = (size: number) => Array.from({ length: lensCount * size }, () => 0);
      return attributesOf(new BufferGeometry(), {
        position: [[...lens.getAttribute('position').array, ...position], 3],
        corner: [[...blank(2), ...corner], 2],
        halo: [[...blank(1), ...halo], 1],
        color: [Array.from({ length: count }, () => [r, g, b]).flat(), 3],
        row: [Array.from({ length: count }, () => row), 1],
      });
    }),
  );
}

const LENS_VERTEX = /* glsl */ `
#include <project_vertex>
vSpread = corner;
vHalo = step(0.001, halo);
if (vHalo > 0.5) {
  float facing = dot(normalize((modelViewMatrix * instanceMatrix * vec4(1.0, 0.0, 0.0, 0.0)).xyz), normalize(-mvPosition.xyz));
  vPower = smoothstep(0.0, 0.5, facing) * (0.3 + 0.7 * uLamps) * uHalos * smoothstep(320.0, 60.0, -mvPosition.z);
  gl_Position = projectionMatrix * faceEye(mvPosition, corner, halo * step(abs(row - lit), 0.5));
}
`;

/**
 * Lensa menyala tanpa terpengaruh cahaya sekitar. Yang padam tinggal warna redupnya. Pendarnya beralfa
 * nol, jadi campuran yang sama menutup untuk lensa dan menambah untuk pendar.
 */
export function createLensMaterial(uniforms: Pick<LampUniforms, 'uLamps' | 'uHalos'>): MeshBasicMaterial {
  const material = new MeshBasicMaterial({
    vertexColors: true,
    transparent: true,
    depthWrite: false,
    blending: CustomBlending,
    blendSrc: OneFactor,
    blendDst: OneMinusSrcAlphaFactor,
  });
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, { uLamps: uniforms.uLamps, uHalos: uniforms.uHalos });
    shader.vertexShader = `
      attribute float row;
      attribute float lit;
      attribute float halo;
      attribute vec2 corner;
      uniform float uLamps;
      uniform float uHalos;
      varying vec2 vSpread;
      varying float vHalo;
      varying float vPower;
      ${HALO_VERTEX}
      ${shader.vertexShader
        .replace(
          '#include <color_vertex>',
          '#include <color_vertex>\nvColor.rgb *= abs(row - lit) < 0.5 ? 1.6 : 0.1;',
        )
        .replace('#include <project_vertex>', LENS_VERTEX)}`;
    shader.fragmentShader = `
      varying vec2 vSpread;
      varying float vHalo;
      varying float vPower;
      ${HALO_FRAGMENT}
      ${shader.fragmentShader.replace(
        '#include <dithering_fragment>',
        'if (vHalo > 0.5) gl_FragColor = vec4(onScreen(vColor.rgb * vPower * haloAt(vSpread)), 0.0);',
      )}`;
  };
  return material;
}

import { type BufferGeometry, CircleGeometry, Color, Float32BufferAttribute, MeshBasicMaterial } from 'three';
import type { SignalColor } from '../../sim/signals';
import { box, rod, type Vec3 } from '../vehicles/shapes';
import { painted } from './propShapes';

/** Urutan lensa dari atas ke bawah. */
export const LENS_ROWS: readonly SignalColor[] = ['red', 'yellow', 'green'];
const LENS_COLOR: Record<SignalColor, string> = { red: '#ff3322', yellow: '#ffb81f', green: '#23e07a' };
const LENS_GAP_M = 0.31;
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
    painted(rod([0, -0.1, 0], [0, top, 0], foot, tip, 7), POLE),
    painted(rod([0, 0, 0], [0, 0.9, 0], foot + 0.015, foot + 0.012, 7), BAND),
    ...(hasArm ? arm : []),
    ...headsOf(hasArm).flatMap(head),
  ];
}

/** Lensa dengan nomor barisnya, supaya materialnya tahu mana yang menyala. */
export function signalLenses(hasArm: boolean): BufferGeometry[] {
  return headsOf(hasArm).flatMap(([x, y, z]) =>
    LENS_ROWS.map((color, row) => {
      const lens = new CircleGeometry(0.115, 12).rotateY(Math.PI / 2);
      const { count } = lens.translate(x + 0.09, y + LENS_GAP_M * (1 - row), z).getAttribute('position');
      const { r, g, b } = new Color(LENS_COLOR[color]);
      const colors = Array.from({ length: count }, () => [r, g, b]).flat();
      const rows = Array.from({ length: count }, () => row);
      return lens
        .setAttribute('color', new Float32BufferAttribute(colors, 3))
        .setAttribute('row', new Float32BufferAttribute(rows, 1));
    }),
  );
}

/** Lensa menyala tanpa terpengaruh cahaya sekitar. Yang padam tinggal warna redupnya. */
export function createLensMaterial(): MeshBasicMaterial {
  const material = new MeshBasicMaterial({ vertexColors: true });
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = `
      attribute float row;
      attribute float lit;
      ${shader.vertexShader.replace(
        '#include <color_vertex>',
        '#include <color_vertex>\nvColor.rgb *= abs(row - lit) < 0.5 ? 1.6 : 0.1;',
      )}`;
  };
  return material;
}

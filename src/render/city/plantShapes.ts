import { BufferGeometry, Float32BufferAttribute } from 'three';
import { hash } from '../textures/noise';
import { painted } from './propShapes';

const DEEP = '#2c5526';
/** Perdu rapat lebih sedikit meneruskan cahaya daripada selembar daun. */
const THIN = 0.7;

/** Rimbun dari daun lepas yang menghadap ke segala arah. `bloom` mewarnai pucuk luarnya. */
export function bush(y: number, size: number, leaf: string, bloom = leaf, leaves = 64): BufferGeometry[] {
  const sheets = { [DEEP]: [] as number[], [leaf]: [] as number[], [bloom]: [] as number[] };
  for (let i = 0; i < leaves; i++) {
    const [turn, lift, out] = [
      hash(i, 1, 5) * 2 * Math.PI,
      hash(i, 2, 5) * 1.75 - 0.35,
      0.45 + 0.55 * hash(i, 3, 5),
    ];
    const flat = Math.cos(lift) * out * size;
    const [x, up, z] = [Math.cos(turn) * flat, y + Math.sin(lift) * out * size, Math.sin(turn) * flat];
    const spin = hash(i, 4, 5) * 2 * Math.PI;
    const [a, b, c] = [0, 1.9, 4.1].map((corner) => {
      const reach = size * (0.17 + 0.14 * hash(i, corner * 10, 6));
      const along = spin + corner;
      return [
        x + Math.cos(along) * reach * 0.8,
        up + Math.sin(along) * reach,
        z + Math.sin(along * 1.7) * reach * 0.8,
      ];
    }) as [number[], number[], number[]];
    const color = out < 0.62 ? DEEP : i % 2 ? bloom : leaf;
    sheets[color]!.push(...a, ...b, ...c, ...a, ...c, ...b);
  }
  return Object.entries(sheets)
    .filter(([, points]) => points.length > 0)
    .map(([color, points]) => {
      const foliage = new BufferGeometry().setAttribute('position', new Float32BufferAttribute(points, 3));
      // Cahaya jatuh seperti pada tajuk bulat, bukan per helai.
      const normals = points.map((value, n) => (n % 3 === 1 ? value - y + size * 0.5 : value) / size);
      return painted(
        foliage.setAttribute('normal', new Float32BufferAttribute(normals, 3)),
        color,
        color,
        0,
        THIN,
      );
    });
}

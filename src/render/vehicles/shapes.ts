import { BoxGeometry, BufferGeometry, ExtrudeGeometry, Float32BufferAttribute, Shape, Vector3 } from 'three';

export type Vec3 = readonly [x: number, y: number, z: number];
type Outline = ReadonlyArray<readonly [x: number, y: number]>;

/** Permukaan bersegi yang menyambung beberapa cincin titik, dengan ujung tertutup. */
export function loft(rings: ReadonlyArray<readonly Vec3[]>): BufferGeometry {
  const points: number[] = [];
  const triangle = (a: Vec3, b: Vec3, c: Vec3) => points.push(...a, ...b, ...c);
  const cap = (ring: readonly Vec3[], flip: boolean) => {
    for (let i = 1; i < ring.length - 1; i++) {
      if (flip) triangle(ring[0]!, ring[i + 1]!, ring[i]!);
      else triangle(ring[0]!, ring[i]!, ring[i + 1]!);
    }
  };
  for (let r = 1; r < rings.length; r++) {
    const from = rings[r - 1]!;
    const to = rings[r]!;
    from.forEach((a, i) => {
      const n = (i + 1) % from.length;
      triangle(a, from[n]!, to[n]!);
      triangle(a, to[n]!, to[i]!);
    });
  }
  cap(rings[0]!, true);
  cap(rings.at(-1)!, false);
  return faceOutward(points);
}

/** Membalik urutan titik kalau volumenya negatif, supaya sisi luar selalu terlihat. */
function faceOutward(points: number[]): BufferGeometry {
  let volume = 0;
  for (let i = 0; i < points.length; i += 9) {
    const [ax, ay, az, bx, by, bz, cx, cy, cz] = points.slice(i, i + 9) as [
      number,
      number,
      number,
      number,
      number,
      number,
      number,
      number,
      number,
    ];
    volume += ax * (by * cz - bz * cy) + ay * (bz * cx - bx * cz) + az * (bx * cy - by * cx);
  }
  if (volume < 0) {
    for (let i = 0; i < points.length; i += 9) {
      const second = points.slice(i + 3, i + 6);
      points.splice(i + 3, 6, ...points.slice(i + 6, i + 9), ...second);
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(points, 3));
  geometry.computeVertexNormals();
  return geometry;
}

/** Cincin simetris dari titik sisi kanan [z, y], urut dari bawah ke atas. */
export const mirrored = (x: number, half: Outline): Vec3[] => [
  ...half.map(([z, y]): Vec3 => [x, y, z]),
  ...[...half].reverse().map(([z, y]): Vec3 => [x, y, -z]),
];

/** Batang mengecil dari titik a ke b. */
export function rod(a: Vec3, b: Vec3, radiusA: number, radiusB = radiusA, sides = 6): BufferGeometry {
  const start = new Vector3(...a);
  const axis = new Vector3(...b).sub(start).normalize();
  const helper = Math.abs(axis.y) > 0.9 ? new Vector3(1, 0, 0) : new Vector3(0, 1, 0);
  const u = new Vector3().crossVectors(axis, helper).normalize();
  const v = new Vector3().crossVectors(axis, u);
  const ring = (center: Vec3, radius: number) =>
    Array.from({ length: sides }, (_, i): Vec3 => {
      const angle = ((i + 0.5) / sides) * 2 * Math.PI;
      const [c, s] = [Math.cos(angle) * radius, Math.sin(angle) * radius];
      return [center[0] + u.x * c + v.x * s, center[1] + u.y * c + v.y * s, center[2] + u.z * c + v.z * s];
    });
  return loft([ring(a, radiusA), ring(b, radiusB)]);
}

/** Bentuk samping yang ditebalkan ke kiri dan kanan, dengan tepi miring. */
export function slab(shape: Shape | Outline, width: number, bevel: number): BufferGeometry {
  const outline = shape instanceof Shape ? shape : outlineShape(shape);
  const geometry = new ExtrudeGeometry(outline, {
    depth: width - 2 * bevel,
    bevelEnabled: bevel > 0,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelOffset: -bevel,
    bevelSegments: 1,
    curveSegments: 8,
  });
  return geometry.translate(0, 0, bevel - width / 2);
}

function outlineShape(points: Outline): Shape {
  const shape = new Shape();
  points.forEach(([x, y], i) => {
    if (i === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  });
  return shape;
}

export const box = (size: Vec3, center: Vec3) => new BoxGeometry(...size).translate(...center);

/** Menggeser tiap titik lalu menghitung ulang arah permukaannya. */
export function warp(geometry: BufferGeometry, move: (p: Vector3) => void): BufferGeometry {
  const flat = geometry.index ? geometry.toNonIndexed() : geometry;
  const position = flat.getAttribute('position');
  const p = new Vector3();
  for (let i = 0; i < position.count; i++) {
    move(p.fromBufferAttribute(position, i));
    position.setXYZ(i, p.x, p.y, p.z);
  }
  flat.computeVertexNormals();
  return flat;
}

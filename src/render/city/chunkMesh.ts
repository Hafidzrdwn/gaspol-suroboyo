import { BufferAttribute, BufferGeometry, type Material, Mesh, Sphere, Vector3 } from 'three';
import { CHUNK_SIZE_M, chunkCenter } from '../../world/mapFormat';
import { chunkMatrix } from '../coords';
import { PLAYER_ONLY_LAYER } from '../layers';
import type { ReadyChunk } from './readyChunk';

/** Jarak mendatar dari mata ke tepi chunk yang berpusat di (x, z) dunia Three. 0 kalau di dalamnya. */
export const gapToChunk = (eye: Vector3, x: number, z: number) =>
  Math.max(0, Math.max(Math.abs(eye.x - x), Math.abs(eye.z - z)) - CHUNK_SIZE_M / 2);

/** Lebih jauh dari ini gedungnya kecil di layar, jadi mengisi kedalaman dulu tidak menghemat apa-apa. */
const DEPTH_FIRST_M = 100;

/** Satu chunk kota. Ornamen kecil ada di akhir daftar segitiga, jadi bisa dilewati tanpa mesh kedua. */
export class ChunkMesh extends Mesh<BufferGeometry, Material> {
  private readonly farCount: number;
  private readonly depthFirst: Mesh;

  constructor({ cx, cy, mesh, cover }: ReadyChunk, material: Material, depth: Material) {
    const { position, normal, detail, index, farCount } = mesh;
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new BufferAttribute(position, 4));
    geometry.setAttribute('normal', new BufferAttribute(normal, 4, true));
    geometry.setAttribute('detail', new BufferAttribute(detail, 4));
    geometry.setIndex(new BufferAttribute(index, 1));
    // Dari hitungan worker, karena mencarinya di sini berarti membaca semua titik lagi.
    const [left, low, right, high] = cover.box;
    const middle = new Vector3((left + right) / 2 - chunkCenter(cx), (low + high) / 2 - chunkCenter(cy));
    middle.z = cover.top / 2;
    const radiusM = Math.hypot(right - left, high - low, cover.top + 1) / 2;
    geometry.boundingSphere = new Sphere(middle.multiplyScalar(100), radiusM * 100);
    super(geometry, material);
    this.farCount = farCount;
    this.matrixAutoUpdate = false;
    this.receiveShadow = true;
    chunkMatrix(this.matrix, chunkCenter(cx), chunkCenter(cy));
    this.depthFirst = new Mesh(geometry, depth);
    this.depthFirst.renderOrder = -1;
    this.depthFirst.layers.set(PLAYER_ONLY_LAYER);
    this.add(this.depthFirst);
  }

  /** Jarak mendatar dari mata ke tepi chunk. */
  gapFrom(eye: Vector3): number {
    const { 12: x = 0, 14: z = 0 } = this.matrix.elements;
    return gapToChunk(eye, x, z);
  }

  /** Ornamen digambar kalau tepi chunk lebih dekat dari `partsM`. */
  show(eye: Vector3, partsM: number, isDepthFirst: boolean): void {
    const gap = this.gapFrom(eye);
    this.depthFirst.visible = isDepthFirst && gap < DEPTH_FIRST_M;
    this.geometry.setDrawRange(0, gap < partsM ? Number.POSITIVE_INFINITY : this.farCount);
  }
}

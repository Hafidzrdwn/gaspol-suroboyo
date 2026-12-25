import { BufferAttribute, BufferGeometry, type Material, Mesh, type Vector3 } from 'three';
import { CHUNK_SIZE_M, chunkCenter } from '../../world/mapFormat';
import { chunkMatrix } from '../coords';
import type { ReadyChunk } from './readyChunk';

/** Jarak mendatar dari mata ke tepi chunk yang berpusat di (x, z) dunia Three. 0 kalau di dalamnya. */
export const gapToChunk = (eye: Vector3, x: number, z: number) =>
  Math.max(0, Math.max(Math.abs(eye.x - x), Math.abs(eye.z - z)) - CHUNK_SIZE_M / 2);

/** Satu chunk kota. Ornamen kecil ada di akhir daftar segitiga, jadi bisa dilewati tanpa mesh kedua. */
export class ChunkMesh extends Mesh<BufferGeometry, Material> {
  private readonly farCount: number;

  constructor({ cx, cy, mesh }: ReadyChunk, material: Material) {
    const { position, normal, detail, index, farCount } = mesh;
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new BufferAttribute(position, 4));
    geometry.setAttribute('normal', new BufferAttribute(normal, 4, true));
    geometry.setAttribute('detail', new BufferAttribute(detail, 4));
    geometry.setIndex(new BufferAttribute(index, 1));
    super(geometry, material);
    this.farCount = farCount;
    this.matrixAutoUpdate = false;
    this.receiveShadow = true;
    chunkMatrix(this.matrix, chunkCenter(cx), chunkCenter(cy));
  }

  /** Ornamen digambar kalau tepi chunk lebih dekat dari `partsM`. Di luar `farM` semuanya tertutup kabut. */
  show(eye: Vector3, partsM: number, farM: number): void {
    const { 12: x = 0, 14: z = 0 } = this.matrix.elements;
    const gap = gapToChunk(eye, x, z);
    this.visible = gap < farM;
    this.geometry.setDrawRange(0, gap < partsM ? Number.POSITIVE_INFINITY : this.farCount);
  }
}

import { BufferAttribute, BufferGeometry, type Material, Mesh, type Vector3 } from 'three';
import type { DecodedChunk } from '../../world/decodeChunk';
import { CHUNK_SIZE_M, chunkCenter } from '../../world/mapFormat';
import { chunkMatrix } from '../coords';
import { packChunk } from './packChunk';

/** Satu chunk kota. Ornamen kecil ada di akhir daftar segitiga, jadi bisa dilewati tanpa mesh kedua. */
export class ChunkMesh extends Mesh<BufferGeometry, Material> {
  private readonly farCount: number;

  constructor(chunk: DecodedChunk, material: Material) {
    const { position, normal, detail, index, farCount } = packChunk(chunk);
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new BufferAttribute(position, 4));
    geometry.setAttribute('normal', new BufferAttribute(normal, 4, true));
    geometry.setAttribute('detail', new BufferAttribute(detail, 4));
    geometry.setIndex(new BufferAttribute(index, 1));
    super(geometry, material);
    this.farCount = farCount;
    this.matrixAutoUpdate = false;
    this.receiveShadow = true;
    chunkMatrix(this.matrix, chunkCenter(chunk.cx), chunkCenter(chunk.cy));
  }

  /** Ornamen digambar kalau tepi chunk lebih dekat dari `reachM`. */
  showParts(eye: Vector3, reachM: number): void {
    const { 12: x = 0, 14: z = 0 } = this.matrix.elements;
    const gap = Math.max(Math.abs(eye.x - x), Math.abs(eye.z - z)) - CHUNK_SIZE_M / 2;
    this.geometry.setDrawRange(0, gap < reachM ? Number.POSITIVE_INFINITY : this.farCount);
  }
}

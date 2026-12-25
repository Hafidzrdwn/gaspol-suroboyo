import {
  BufferGeometry,
  Float32BufferAttribute,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  type Material,
  Mesh,
  type Scene,
} from 'three';

const GROWTH = 1.4;
const FLOATS = 4;

/** Dua segitiga. `low` tepi bawahnya: 0 untuk berdiri dari tanah, -1 untuk bidang di sekitar pusat. */
function quad(low: 0 | -1): BufferGeometry {
  const position = [-1, low, 0, 1, low, 0, 1, 1, 0, -1, 1, 0];
  return new BufferGeometry()
    .setAttribute('position', new Float32BufferAttribute(position, 3))
    .setAttribute('normal', new Float32BufferAttribute([0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1], 3))
    .setAttribute('uv', new Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 1], 2))
    .setIndex([0, 1, 2, 0, 2, 3]);
}

/** Semua pohon yang termuat, sebagai gambar datar dan bayangannya. Shader yang memilih mana yang tampil. */
export class FlatTrees {
  private readonly meshes: Mesh<InstancedBufferGeometry>[];
  private room = 0;

  constructor(scene: Scene, standing: Material, lying: Material) {
    this.meshes = [
      { shape: quad(0), material: standing },
      { shape: quad(-1), material: lying },
    ].map(({ shape, material }) => {
      const mesh = new Mesh(new InstancedBufferGeometry().copy(shape as InstancedBufferGeometry), material);
      mesh.frustumCulled = false;
      mesh.visible = false;
      return mesh;
    });
    scene.add(...this.meshes);
  }

  /** `write` mengisi `place` dan `look` untuk semua pohon. */
  fill(count: number, write: (place: Float32Array, look: Float32Array) => void): void {
    if (count > this.room) this.makeRoom(Math.ceil(count * GROWTH));
    const { place, look } = this.meshes[0]!.geometry.attributes as Record<string, InstancedBufferAttribute>;
    if (place && look) {
      write(place.array as Float32Array, look.array as Float32Array);
      place.needsUpdate = true;
      look.needsUpdate = true;
    }
    for (const mesh of this.meshes) {
      mesh.geometry.instanceCount = count;
      mesh.visible = count > 0;
    }
  }

  set shaded(on: boolean) {
    this.meshes[1]!.visible = on && this.meshes[1]!.geometry.instanceCount > 0;
  }

  private makeRoom(room: number): void {
    this.room = room;
    const place = new InstancedBufferAttribute(new Float32Array(room * FLOATS), FLOATS);
    const look = new InstancedBufferAttribute(new Float32Array(room * FLOATS), FLOATS);
    for (const mesh of this.meshes) {
      // Buffer lama di GPU dilepas bersama geometri lamanya.
      const old = mesh.geometry;
      mesh.geometry = old.clone().setAttribute('place', place).setAttribute('look', look);
      old.dispose();
    }
  }
}

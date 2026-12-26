import type { InstancedBufferAttribute } from 'three';

/** Menyalin `size` angka ke `out` mulai `at`. Mengembalikan `false` kalau isinya sudah sama. */
export function copyChanged(
  out: Float32Array,
  at: number,
  from: ArrayLike<number>,
  start: number,
  size: number,
): boolean {
  let isChanged = false;
  for (let n = 0; n < size; n++) {
    const value = Math.fround(from[start + n]!);
    if (out[at + n] === value) continue;
    out[at + n] = value;
    isChanged = true;
  }
  return isChanged;
}

/** Bagian isi yang berubah sejak dikirim terakhir. Mengirim semuanya membuat GPU menunggu. */
export class ChangedRange {
  private from = Number.POSITIVE_INFINITY;
  private to = 0;

  mark(from: number, size: number): void {
    this.from = Math.min(this.from, from);
    this.to = Math.max(this.to, from + size);
  }

  send(attribute: InstancedBufferAttribute): void {
    if (this.to <= this.from) return;
    attribute.addUpdateRange(this.from, this.to - this.from);
    attribute.needsUpdate = true;
    this.from = Number.POSITIVE_INFINITY;
    this.to = 0;
  }
}
